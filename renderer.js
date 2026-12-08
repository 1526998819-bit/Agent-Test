const chatBox = document.getElementById("chat-box");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");

let currentAiSpan = null;

// 发送消息
function sendMessage() {
    const text = userInput.value.trim();
    if (!text) return;

    // 1. 显示用户消息
    chatBox.innerHTML += `<div class="user-msg"><span>${text}</span></div>`;
    userInput.value = "";

    // 2. 准备 AI 的空白气泡
    const aiMsgDiv = document.createElement("div");
    aiMsgDiv.className = "ai-msg";
    currentAiSpan = document.createElement("span");
    aiMsgDiv.appendChild(currentAiSpan);
    chatBox.appendChild(aiMsgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;

    // 3. 调用桥接方法，发给后台
    window.electronAPI.sendMessage(text);
}

// 绑定点击和回车事件
sendBtn.addEventListener("click", sendMessage);
userInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") sendMessage();
});

// 接收后台流式传回的碎片
window.electronAPI.onStreamChunk((content) => {
    if (currentAiSpan) {
        currentAiSpan.textContent += content; 
        chatBox.scrollTop = chatBox.scrollHeight; 
    }
});

// 流结束
window.electronAPI.onStreamEnd(() => {
    currentAiSpan = null; 
});