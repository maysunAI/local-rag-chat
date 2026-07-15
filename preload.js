const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // 文件 / 文件夹选择
  selectFiles: () => ipcRenderer.invoke('dialog:select-files'),
  selectFolder: () => ipcRenderer.invoke('dialog:select-folder'),

  // 知识库管理
  buildKnowledgeBase: (filePaths) => ipcRenderer.invoke('kb:build', filePaths),
  getKnowledgeStatus: () => ipcRenderer.invoke('kb:status'),
  clearKnowledgeBase: () => ipcRenderer.invoke('kb:clear'),
  onKbProgress: (callback) => {
    ipcRenderer.on('kb:progress', (_event, data) => callback(data));
  },

  // 问答
  queryLocal: (question) => ipcRenderer.invoke('kb:query', question),
  queryCloud: (payload) => ipcRenderer.invoke('cloud:query', payload),

  // Ollama 状态
  checkOllama: () => ipcRenderer.invoke('ollama:check'),
});
