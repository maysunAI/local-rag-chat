(() => {
  const tabApiKey = document.getElementById('tabApiKey');
  const tabLocal = document.getElementById('tabLocal');
  const panelApiKey = document.getElementById('panelApiKey');
  const panelLocal = document.getElementById('panelLocal');

  const providerSelect = document.getElementById('providerSelect');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const modelInput = document.getElementById('modelInput');

  const btnSelectFiles = document.getElementById('btnSelectFiles');
  const btnSelectFolder = document.getElementById('btnSelectFolder');
  const btnClearKb = document.getElementById('btnClearKb');
  const ollamaStatusEl = document.getElementById('ollamaStatus');
  const kbStatusEl = document.getElementById('kbStatus');
  const fileListEl = document.getElementById('fileList');
  const buildProgressEl = document.getElementById('buildProgress');

  const chatArea = document.getElementById('chatArea');
  const questionInput = document.getElementById('questionInput');
  const btnSend = document.getElementById('btnSend');

  let currentMode = 'apiKey'; // 'apiKey' | 'local'
  let cloudHistory = []; // 简单维护云端模式的多轮上下文

  // ---------------- 模式切换 ----------------

  function setMode(mode) {
    currentMode = mode;
    if (mode === 'apiKey') {
      tabApiKey.classList.add('active');
      tabLocal.classList.remove('active');
      panelApiKey.classList.remove('hidden');
      panelLocal.classList.add('hidden');
    } else {
      tabLocal.classList.add('active');
      tabApiKey.classList.remove('active');
      panelLocal.classList.remove('hidden');
      panelApiKey.classList.add('hidden');
    }
  }

  tabApiKey.addEventListener('click', () => setMode('apiKey'));
  tabLocal.addEventListener('click', () => setMode('local'));

  // ---------------- 聊天区渲染 ----------------

  function clearEmptyHint() {
    const hint = chatArea.querySelector('.empty-hint');
    if (hint) hint.remove();
  }

  function appendMessage(role, text, sources) {
    clearEmptyHint();
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.textContent = text;
    if (sources && sources.length > 0) {
      const src = document.createElement('div');
      src.className = 'sources';
      src.textContent = `引用来源：${sources.join('、')}`;
      div.appendChild(src);
    }
    chatArea.appendChild(div);
    chatArea.scrollTop = chatArea.scrollHeight;
    return div;
  }

  // ---------------- Ollama 状态 ----------------

  async function refreshOllamaStatus() {
    ollamaStatusEl.textContent = '检测 Ollama 中...';
    ollamaStatusEl.className = 'status-badge';
    try {
      const status = await window.api.checkOllama();
      if (!status.reachable) {
        ollamaStatusEl.textContent = 'Ollama 未连接（本地模式不可用）';
        ollamaStatusEl.className = 'status-badge error';
        return;
      }
      const missing = [];
      if (!status.hasChatModel) missing.push('qwen3:8b');
      if (!status.hasEmbedModel) missing.push('nomic-embed-text');
      if (missing.length > 0) {
        ollamaStatusEl.textContent = `Ollama 已连接，但缺少模型: ${missing.join(', ')}`;
        ollamaStatusEl.className = 'status-badge error';
      } else {
        ollamaStatusEl.textContent = 'Ollama 已连接，模型就绪';
        ollamaStatusEl.className = 'status-badge ok';
      }
    } catch (e) {
      ollamaStatusEl.textContent = `检测失败: ${e.message || e}`;
      ollamaStatusEl.className = 'status-badge error';
    }
  }

  // ---------------- 知识库状态 ----------------

  async function refreshKbStatus() {
    try {
      const status = await window.api.getKnowledgeStatus();
      kbStatusEl.textContent = `知识库：${status.chunkCount} 段，来自 ${status.sourceFiles.length} 个文件`;
      fileListEl.innerHTML = '';
      status.sourceFiles.forEach((f) => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.textContent = `- ${f}`;
        fileListEl.appendChild(item);
      });
    } catch (e) {
      kbStatusEl.textContent = `获取知识库状态失败: ${e.message || e}`;
    }
  }

  window.api.onKbProgress((data) => {
    buildProgressEl.classList.remove('hidden');
    const name = data.file ? data.file.split(/[\\/]/).pop() : '';
    if (data.status === 'reading') {
      buildProgressEl.textContent = `正在读取 (${data.processed + 1}/${data.total}): ${name}`;
    } else if (data.status === 'embedding') {
      buildProgressEl.textContent = `正在生成向量 (${data.processed + 1}/${data.total}) ${name} — 片段 ${data.chunkIndex}/${data.chunkTotal}`;
    } else if (data.status === 'error') {
      buildProgressEl.textContent = `处理失败: ${name} — ${data.error}`;
    } else if (data.status === 'done') {
      buildProgressEl.textContent = `处理完成，共 ${data.total} 个文件`;
      setTimeout(() => buildProgressEl.classList.add('hidden'), 3000);
    }
  });

  btnSelectFiles.addEventListener('click', async () => {
    try {
      const files = await window.api.selectFiles();
      if (files.length === 0) return;
      await buildKb(files);
    } catch (e) {
      appendMessage('error', `选择文件失败: ${e.message || e}`);
    }
  });

  btnSelectFolder.addEventListener('click', async () => {
    try {
      const files = await window.api.selectFolder();
      if (files.length === 0) {
        appendMessage('error', '所选文件夹中没有找到 txt/md/pdf 文件');
        return;
      }
      await buildKb(files);
    } catch (e) {
      appendMessage('error', `选择文件夹失败: ${e.message || e}`);
    }
  });

  btnClearKb.addEventListener('click', async () => {
    if (!confirm('确定要清空本地知识库吗？此操作不可撤销。')) return;
    try {
      await window.api.clearKnowledgeBase();
      await refreshKbStatus();
    } catch (e) {
      appendMessage('error', `清空知识库失败: ${e.message || e}`);
    }
  });

  async function buildKb(filePaths) {
    btnSelectFiles.disabled = true;
    btnSelectFolder.disabled = true;
    try {
      const result = await window.api.buildKnowledgeBase(filePaths);
      await refreshKbStatus();
      appendMessage(
        'assistant',
        `已处理 ${result.fileCount} 个文件，新增 ${result.addedChunks} 个片段，知识库共 ${result.totalChunks} 段。`
      );
    } catch (e) {
      appendMessage('error', `知识库构建失败: ${e.message || e}`);
    } finally {
      btnSelectFiles.disabled = false;
      btnSelectFolder.disabled = false;
    }
  }

  // ---------------- 发送问题 ----------------

  async function sendQuestion() {
    const question = questionInput.value.trim();
    if (!question) return;

    appendMessage('user', question);
    questionInput.value = '';
    btnSend.disabled = true;

    const thinkingEl = appendMessage('assistant', '思考中...');

    try {
      if (currentMode === 'apiKey') {
        const provider = providerSelect.value;
        const apiKey = apiKeyInput.value.trim();
        const model = modelInput.value.trim();

        const result = await window.api.queryCloud({
          provider,
          apiKey,
          model,
          question,
          history: cloudHistory,
        });

        thinkingEl.textContent = result.answer;
        cloudHistory.push({ role: 'user', content: question });
        cloudHistory.push({ role: 'assistant', content: result.answer });
      } else {
        const result = await window.api.queryLocal(question);
        thinkingEl.textContent = result.answer;
        if (result.sources && result.sources.length > 0) {
          const src = document.createElement('div');
          src.className = 'sources';
          src.textContent = `引用来源：${result.sources.join('、')}`;
          thinkingEl.appendChild(src);
        }
      }
    } catch (e) {
      thinkingEl.className = 'msg error';
      thinkingEl.textContent = `出错了: ${e.message || e}`;
    } finally {
      btnSend.disabled = false;
      chatArea.scrollTop = chatArea.scrollHeight;
    }
  }

  btnSend.addEventListener('click', sendQuestion);
  questionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion();
    }
  });

  // ---------------- 初始化 ----------------

  refreshOllamaStatus();
  refreshKbStatus();
})();
