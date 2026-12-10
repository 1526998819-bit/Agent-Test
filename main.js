require('dotenv').config();
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const OpenAI = require("openai");

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL: "https://api.deepseek.com/v1"
});

function getWeather(city){ return `${city}的天气是25度，晴，体感20度`; }
function getCry(animal){ return animal.includes("狗") ? "汪汪" : "嗷呜"; }
function getColor(vegetable){ return `${vegetable}的颜色是绿色`;}

//测试新版本提交

//测试拉取代码

/*远程仓库更改测试拉取代码
此处为远程修改*/


const tools = [
    {
        type: "function",
        function: {
            name: "get_weather",
            description: "获取指定城市天气",
            parameters: {
                type: "object",
                properties: { city: { type: "string", description: "城市名称" } },
                required: ["city"] // ⭐ 修复：加引号
            }
        }
    },
    {
        type: "function",
        function: {
            name: "get_cry",
            description: "获取指定动物的叫声",
            parameters: {
                type: "object",
                properties: { animal: { type: "string", description: "动物名称" } },
                required: ["animal"] // ⭐ 修复：加引号
            }
        }
    },
    {
        type:"function",
        function:{
            name:"get_color",
            description:"获取蔬菜颜色",
            parameters:{
                type:"object",
                properties:{vegetable:{type:"string",description:"蔬菜名称"}},
                required:["vegetable"]
            }
        }
    }
];

const toolMap = { "get_weather": getWeather, "get_cry": getCry ,"get_color":getColor};
let messages = [{ role: "system", content: "你是智能助手林夕" }];

function createWindow() {
    const win = new BrowserWindow({
        width: 800,
        height: 600,
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    win.loadFile("index.html");

    ipcMain.on("chat-message", async (event, userInput) => {
        messages.push({ role: "user", content: userInput });

        // ⭐ 核心改造：使用 while 循环支持多轮工具调用
        while (true) {
            try {
                const stream = await openai.chat.completions.create({
                    model: "deepseek-v4-pro",
                    messages: messages,
                    tools: tools, // ⭐ 别忘了传 tools
                    stream: true
                });

                let fullContent = "";
                let toolCallsBuffer = [];
                let finishReason = null;

                for await (const chunk of stream) {
                    const delta = chunk.choices[0]?.delta;
                    const reason = chunk.choices[0]?.finish_reason;
                    if (reason) finishReason = reason;

                    if (delta?.content) {
                        win.webContents.send("stream-chunk", delta.content);
                        fullContent += delta.content;
                    }

                    if (delta?.tool_calls) {
                        for (const toolCallChunk of delta.tool_calls) {
                            const index = toolCallChunk.index;
                            if (!toolCallsBuffer[index]) {
                                toolCallsBuffer[index] = { id: "", name: "", arguments: "" };
                            }
                            if (toolCallChunk.id) toolCallsBuffer[index].id += toolCallChunk.id;
                            if (toolCallChunk.function?.name) toolCallsBuffer[index].name += toolCallChunk.function.name;
                            if (toolCallChunk.function?.arguments) toolCallsBuffer[index].arguments += toolCallChunk.function.arguments;
                        }
                    }
                }

                // 如果这轮流里包含工具调用
                if (finishReason === "tool_calls" || toolCallsBuffer.length > 0) {
                    console.log("🤖 [系统] 检测到工具调用，正在执行...");
                    
                    // 1. 把模型的决定存入历史
                    messages.push({
                        role: "assistant",
                        content: fullContent || null,
                        tool_calls: toolCallsBuffer.map(tc => ({
                            id: tc.id,
                            type: "function",
                            function: { name: tc.name, arguments: tc.arguments }
                        }))
                    });

                    // 2. 执行工具
                    for (const tc of toolCallsBuffer) {
                        const executor = toolMap[tc.name];
                        let result = "";
                        if (executor) {
                            try {
                                const args = JSON.parse(tc.arguments);
                                result = executor(args.city || args.animal || args.vegetable);
                            } catch (e) {
                                result = "参数解析失败";
                            }
                        } else {
                            result = `未找到工具 ${tc.name}`;
                        }

                        // 3. 把结果存入历史
                        messages.push({
                            role: "tool",
                            tool_call_id: tc.id,
                            content: result
                        });
                    }
                    // ⭐ 执行完后，不 break，直接进入下一圈 while 循环，把工具结果发给模型！
                    continue; 
                } else {
                    // 如果没有工具调用，说明是最终回答，存入历史并跳出循环
                    messages.push({ role: "assistant", content: fullContent });
                    break;
                }

            } catch (error) {
                win.webContents.send("stream-chunk", "\n[请求出错] " + error.message);
                break;
            }
        }
        
        win.webContents.send("stream-end");
    });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
