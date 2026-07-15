/**
 * 文本切块工具
 * 按大约 size 个字符为一段切块，段与段之间保留 overlap 个字符的重叠，
 * 以避免语义在切块边界被截断导致检索质量下降。
 */

function chunkText(text, options = {}) {
  const size = options.size || 650;
  const overlap = options.overlap || 50;

  if (!text || typeof text !== 'string') return [];

  // 统一换行符，去掉多余空白行，减少无意义的切块
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const chunks = [];
  const len = normalized.length;
  let start = 0;

  while (start < len) {
    let end = Math.min(start + size, len);
    const piece = normalized.slice(start, end).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }
    if (end >= len) break;
    // 下一段从 end - overlap 开始，形成重叠；确保 start 严格递增，防止 overlap 配置不当导致死循环
    const nextStart = end - overlap;
    start = nextStart > start ? nextStart : end;
  }

  return chunks;
}

module.exports = { chunkText };
