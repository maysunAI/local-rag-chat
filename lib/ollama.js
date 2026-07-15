/**
 * Ollama 本地推理 API 封装（http://localhost:11434）
 * - /api/tags        查询已安装模型
 * - /api/embeddings  文本向量化
 * - /api/chat        对话生成
 *
 * 使用 Electron/Node 自带的全局 fetch，无需额外依赖。
 */

const OLLAMA_BASE = 'http://localhost:11434';
const CHAT_MODEL = 'qwen3:8b';
const EMBED_MODEL = 'nomic-embed-text';

/** 检查 Ollama 是否可访问，以及所需模型是否已下载 */
async function checkStatus() {
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return { reachable: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const models = (data.models || []).map((m) => m.name);
    return {
      reachable: true,
      models,
      hasChatModel: models.some((m) => m.startsWith('qwen3')),
      hasEmbedModel: models.some((m) => m.startsWith('nomic-embed-text')),
    };
  } catch (e) {
    return { reachable: false, error: e.message || String(e) };
  }
}

/** 调用 /api/embeddings 生成向量 */
async function embed(text, model = EMBED_MODEL) {
  let res;
  try {
    res = await fetch(`${OLLAMA_BASE}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: text }),
    });
  } catch (e) {
    throw new Error(
      `无法连接 Ollama（${OLLAMA_BASE}），请确认 Ollama 已启动: ${e.message || e}`
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ollama embeddings 请求失败 (HTTP ${res.status}): ${errText}`);
  }
  const data = await res.json();
  if (!data.embedding) {
    throw new Error('Ollama 未返回 embedding，请确认已下载模型: ollama pull nomic-embed-text');
  }
  return data.embedding;
}

/** 调用 /api/chat 生成回答（非流式，一次性返回完整内容） */
async function chat(messages, model = CHAT_MODEL) {
  let res;
  try {
    res = await fetch(`${OLLAMA_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false }),
    });
  } catch (e) {
    throw new Error(
      `无法连接 Ollama（${OLLAMA_BASE}），请确认 Ollama 已启动: ${e.message || e}`
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ollama chat 请求失败 (HTTP ${res.status}): ${errText}`);
  }
  const data = await res.json();
  return (data.message && data.message.content) || '';
}

module.exports = { checkStatus, embed, chat, OLLAMA_BASE, CHAT_MODEL, EMBED_MODEL };
