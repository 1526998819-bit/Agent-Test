const { contextBridge, ipcRenderer } = require("electron");

// 暴露给前端（renderer.js）使用的方法
contextBridge.exposeInMainWorld("electronAPI", {
    sendMessage: (text) => ipcRenderer.send("chat-message", text),
    onStreamChunk: (callback) => ipcRenderer.on("stream-chunk", (event, content) => callback(content)),
    onStreamEnd: (callback) => ipcRenderer.on("stream-end", () => callback())
});