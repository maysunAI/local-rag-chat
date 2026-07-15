const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');

const { chunkText } = require('./lib/chunker');
const { readFileContent, collectFilesFromFolder } = require('./lib/fileReader');
const ollama = require('./lib/ollama');
const { VectorStore } = require('./lib/vectorStore');
const { callCloud } = require('./lib/cloudApi');

let mainWindow;
let store;

function getKnowledgeBasePath() {
  return path.join(app.getPath('userData'), 'knowledge_base.json');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 780,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  mainWindow.loadFile('index.html');
}

app.whenReady().then(async () => {
  store = new VectorStore(getKnowledgeBasePath());
  await store.load();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ========== IPC: 文件 / 文件夹选择 ==========

ipcMain.handle('dialog:select-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: '文档 (txt/md/pdf)', extensions: ['txt', 'md', 'pdf'] }],
  });
  if (result.canceled) return [];
  return result.filePaths;
});

ipcMain.handle('dialog:select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (result.canceled) return [];
  const folder = result.filePaths[0];
  try {
    return await collectFilesFromFolder(folder);
  } catch (e) {
    throw new Error(`读取文件夹失败: ${e.message || e}`);
  }
});

// ========== IPC: Ollama 状态检查 ==========

ipcMain.handle('ollama:check', async () => {
  return await ollama.checkStatus();
});

// ========== IPC: 知识库构建 ==========

ipcMain.handle('kb:build', async (event, filePaths) => {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    return { fileCount: 0, addedChunks: 0, totalChunks: store.getChunkCount(), sourceFiles: store.getSourceFiles() };
  }

  const status = await ollama.checkStatus();
  if (!status.reachable) {
    throw new Error('无法连接 Ollama（http://localhost:11434），请确认 Ollama 已启动');
  }
  if (!status.hasEmbedModel) {
    throw new Error('未找到 nomic-embed-text 模型，请先运行: ollama pull nomic-embed-text');
  }

  let processed = 0;
  const total = filePaths.length;
  let addedChunks = 0;

  const send = (payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('kb:progress', payload);
    }
  };

  for (const filePath of filePaths) {
    try {
      send({ status: 'reading', file: filePath, processed, total });
      const content = await readFileContent(filePath);
      const chunks = chunkText(content, { size: 650, overlap: 50 });

      for (let i = 0; i < chunks.length; i++) {
        send({
          status: 'embedding',
          file: filePath,
          chunkIndex: i + 1,
          chunkTotal: chunks.length,
          processed,
          total,
        });
        const embedding = await ollama.embed(chunks[i]);
        store.addChunk({
          id: `${path.basename(filePath)}-${Date.now()}-${i}`,
          sourceFile: filePath,
          text: chunks[i],
          embedding,
        });
        addedChunks++;
      }
    } catch (err) {
      send({ status: 'error', file: filePath, error: err.message || String(err), processed, total });
    }
    processed++;
  }

  await store.save();
  send({ status: 'done', processed, total });

  return {
    fileCount: total,
    addedChunks,
    totalChunks: store.getChunkCount(),
    sourceFiles: store.getSourceFiles(),
  };
});

ipcMain.handle('kb:status', async () => {
  return {
    chunkCount: store.getChunkCount(),
    sourceFiles: store.getSourceFiles().map((f) => path.basename(f)),
    dbPath: getKnowledgeBasePath(),
  };
});

ipcMain.handle('kb:clear', async () => {
  store.clear();
  await store.save();
  return { chunkCount: 0 };
});

// ========== IPC: 本地知识库问答 ==========

ipcMain.handle('kb:query', async (event, question) => {
  if (!question || !question.trim()) {
    throw new Error('请输入问题');
  }
  if (store.getChunkCount() === 0) {
    throw new Error('知识库为空，请先在上方选择文件或文件夹加载知识库');
  }

  const status = await ollama.checkStatus();
  if (!status.reachable) {
    throw new Error('无法连接 Ollama（http://localhost:11434），请确认 Ollama 已启动且服务正在运行');
  }
  if (!status.hasEmbedModel) {
    throw new Error('未找到 nomic-embed-text 模型，请先运行: ollama pull nomic-embed-text');
  }
  if (!status.hasChatModel) {
    throw new Error('未找到 qwen3 模型，请先运行: ollama pull qwen3:8b');
  }

  const queryEmbedding = await ollama.embed(question);
  const allChunks = store.search(queryEmbedding, 4);

  // 相似度阈值：过滤掉跟问题不相关的片段，避免检索结果本身就文不对题时，
  // 模型转而用自己训练时学到的通用知识"编"答案（RAG只是加参考资料，
  // 不会让模型忘记自己已经学过的东西）。阈值0.6是用 nomic-embed-text
  // 实测校准出来的，相关问题通常 >=0.62，不相关问题通常 <=0.57。
  const SIMILARITY_THRESHOLD = 0.6;
  const topChunks = allChunks.filter((c) => c.score >= SIMILARITY_THRESHOLD);

  if (topChunks.length === 0) {
    return {
      answer: '知识库里没有找到跟这个问题相关的内容，无法根据你选择的文件回答。',
      sources: [],
    };
  }

  const context = topChunks
    .map((c, idx) => `[片段${idx + 1}，来源: ${path.basename(c.sourceFile)}]\n${c.text}`)
    .join('\n\n');

  const prompt =
    `请根据以下参考资料回答用户问题。如果参考资料中没有相关信息，请如实告知，不要编造。\n\n` +
    `参考资料：\n${context}\n\n用户问题：${question}`;

  const answer = await ollama.chat([{ role: 'user', content: prompt }]);
  const sources = [...new Set(topChunks.map((c) => path.basename(c.sourceFile)))];

  return { answer, sources };
});

// ========== IPC: 云端 API Key 问答 ==========

ipcMain.handle('cloud:query', async (event, { provider, apiKey, model, question, history }) => {
  if (!question || !question.trim()) {
    throw new Error('请输入问题');
  }
  const answer = await callCloud({ provider, apiKey, model, question, history });
  return { answer };
});
