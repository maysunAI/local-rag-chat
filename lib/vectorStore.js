/**
 * 本地向量库：JSON 文件持久化 + 内存暴力余弦相似度检索。
 * 数据规模为个人知识库（几百~几千段），暴力搜索足够快，避免引入 native 依赖。
 */

const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');

function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

class VectorStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.chunks = []; // [{id, sourceFile, text, embedding}]
  }

  async load() {
    try {
      if (fsSync.existsSync(this.filePath)) {
        const raw = await fs.readFile(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        this.chunks = Array.isArray(parsed) ? parsed : [];
      }
    } catch (e) {
      console.error('加载知识库文件失败，将从空知识库开始:', e);
      this.chunks = [];
    }
    return this.chunks;
  }

  async save() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(this.chunks), 'utf-8');
  }

  addChunk(chunk) {
    this.chunks.push(chunk);
  }

  clear() {
    this.chunks = [];
  }

  getChunkCount() {
    return this.chunks.length;
  }

  getSourceFiles() {
    return Array.from(new Set(this.chunks.map((c) => c.sourceFile)));
  }

  /** 返回与 queryEmbedding 最相似的 topK 个片段（附带 score 字段） */
  search(queryEmbedding, topK = 4) {
    if (this.chunks.length === 0) return [];
    const scored = this.chunks.map((c) => ({
      ...c,
      score: cosineSimilarity(queryEmbedding, c.embedding),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }
}

module.exports = { VectorStore, cosineSimilarity };
