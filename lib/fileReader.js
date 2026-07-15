/**
 * 文件读取工具：支持 txt / md 直接读取，pdf 用 pdf-parse 解析文字。
 */

const fs = require('fs/promises');
const path = require('path');

const SUPPORTED_EXT = ['.txt', '.md', '.pdf'];

async function readFileContent(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === '.txt' || ext === '.md') {
    return await fs.readFile(filePath, 'utf-8');
  }

  if (ext === '.pdf') {
    let pdfParse;
    try {
      // 延迟加载，避免未安装该依赖时影响其他功能
      pdfParse = require('pdf-parse');
    } catch (e) {
      throw new Error('未安装 pdf-parse 库，无法解析 PDF 文件（请运行 npm install）');
    }
    const buffer = await fs.readFile(filePath);
    const data = await pdfParse(buffer);
    return data.text || '';
  }

  throw new Error(`不支持的文件类型: ${ext}（仅支持 txt / md / pdf）`);
}

/** 递归遍历文件夹，收集所有受支持类型的文件路径 */
async function collectFilesFromFolder(folderPath) {
  const results = [];

  async function walk(dir) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (e) {
      return; // 无权限或已被删除的目录，跳过
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (SUPPORTED_EXT.includes(ext)) {
          results.push(fullPath);
        }
      }
    }
  }

  await walk(folderPath);
  return results;
}

module.exports = { readFileContent, collectFilesFromFolder, SUPPORTED_EXT };
