/**
 * 云端 API Key 模式：直接调用 Anthropic 或 OpenAI 的标准 chat/messages 接口。
 * 使用 Node/Electron 自带的全局 fetch，无需额外依赖（如 axios）。
 */

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';

const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-4-8';
const DEFAULT_OPENAI_MODEL = 'gpt-4o';

async function callAnthropic({ apiKey, model, question, history = [] }) {
  const messages = [...history, { role: 'user', content: question }];

  let res;
  try {
    res = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model: model || DEFAULT_ANTHROPIC_MODEL,
        max_tokens: 4096,
        messages,
      }),
    });
  } catch (e) {
    throw new Error(`网络请求失败，无法连接 Anthropic API: ${e.message || e}`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `HTTP ${res.status}`;
    throw new Error(`Anthropic API 错误: ${msg}`);
  }

  const textBlock = (data.content || []).find((b) => b.type === 'text');
  return textBlock ? textBlock.text : '';
}

async function callOpenAI({ apiKey, model, question, history = [] }) {
  const messages = [...history, { role: 'user', content: question }];

  let res;
  try {
    res = await fetch(OPENAI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || DEFAULT_OPENAI_MODEL,
        messages,
      }),
    });
  } catch (e) {
    throw new Error(`网络请求失败，无法连接 OpenAI API: ${e.message || e}`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `HTTP ${res.status}`;
    throw new Error(`OpenAI API 错误: ${msg}`);
  }

  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
}

async function callCloud({ provider, apiKey, model, question, history }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('请先在上方填写 API Key');
  }
  if (provider === 'anthropic') {
    return callAnthropic({ apiKey, model, question, history });
  }
  if (provider === 'openai') {
    return callOpenAI({ apiKey, model, question, history });
  }
  throw new Error(`不支持的服务商: ${provider}`);
}

module.exports = { callCloud, DEFAULT_ANTHROPIC_MODEL, DEFAULT_OPENAI_MODEL };
