# Atoms Demo — AI 建站器

> 一个对话式 AI 应用生成器：用自然语言描述你想要的网页应用，Agent 实时生成代码并在右侧沙箱中运行预览。

**在线体验**：`http://120.76.57.111:37890/atoms-demo/`

## 功能

- 💬 **对话生成**：描述需求，Agent 流式生成完整的单文件 HTML 应用
- ⚡ **实时预览**：生成的应用立即在右侧 iframe 沙箱中运行，可交互
- 🔄 **多轮迭代**：基于已有应用继续提修改意见
- 📺 **流式可视化**：生成过程中实时显示代码写入动画
- 🎨 **现代 UI**：深色主题双栏布局，Agent 状态卡片

## 技术架构

```
浏览器
  │  HTTP
  ▼
Nginx (Docker, :37890)  ──剥前缀反代──►  Next.js (Docker, :3000)
                                              │  服务端调用 LLM（API key 保护）
                                              ▼
                                    127.0.0.1:31001（frp 隧道，仅回环）
                                              ▲
                                          frpc（本机）──► llama-server
                                                          Qwen4-35B-A3B（本地）
```

### 关键设计决策

| 决策 | 理由 |
|------|------|
| **LLM 用本地 Qwen4-35B-A3B** | 不依赖外部 API，数据不出本机；通过 frp 隧道安全暴露给服务器 |
| **frp 隧道仅绑回环** | LLM 端口不暴露公网，公网无 key 不可达（纵深防御） |
| **纯文本流 + `<app>` 标记提取** | 绕开 llama.cpp 流式 tool-call 与 AI SDK 的 schema 兼容问题，对本地模型最稳 |
| **单文件 HTML 应用（iframe 沙箱）** | 零构建、零逃逸风险，生成即可运行；`sandbox="allow-scripts"` 隔离 |
| **Next.js standalone + Docker** | 一个 `docker compose up -d` 完成部署，Nginx 统一入口 |

### 能力边界（取舍）

生成的应用是**纯前端单页应用**，状态用 `localStorage` 持久化。支持：效率工具、小游戏、数据可视化、表单、落地页、学习卡片等。不支持：需要真实后端/数据库/付费 API 的应用。

## 本地开发

```bash
npm install
cp .env.example .env   # 填入 LLM_API_KEY，LLM_BASE_URL 指向本地 llama-server
npm run dev            # http://localhost:3000/atoms-demo/
```

## 部署（Docker）

```bash
cp .env.example .env       # 服务器上 LLM_BASE_URL=http://127.0.0.1:31001/v1
docker compose up -d --build
# 访问 http://<server>:37890/atoms-demo/
```

## 环境依赖

- 本机运行 llama-server（Qwen4-35B-A3B，OpenAI 兼容 API，带 `--api-key`）
- frpc 隧道将本机 LLM 转发到服务器回环端口
- 服务器：Docker + Docker Compose