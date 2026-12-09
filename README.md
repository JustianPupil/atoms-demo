# Atoms Demo — AI 建站器

> 一个对话式 AI 应用生成器：用自然语言描述你想要的网页应用，Agent 实时生成代码并在右侧沙箱中运行预览。

**在线体验**：见 [DEPLOY.md](DEPLOY.md) 末尾"部署信息"（地址不入库，部署后自行补充）。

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
                                    LLM_BASE_URL（OpenAI 兼容 API）
                                    线上 API 或自建服务均可
```

### 关键设计决策

| 决策 | 理由 |
|------|------|
| **LLM 走 OpenAI 兼容 API** | 不绑定特定模型/厂商；线上 API（如 DeepSeek、通义等）或自建推理服务均可，只改 `.env` 即可切换 |
| **LLM 地址/密钥只存 `.env`** | 配置与代码分离，换 LLM 服务只改 `.env`，无需动代码 |
| **纯文本流 + `<app>` 标记提取** | 绕开流式 tool-call 与 AI SDK 的 schema 兼容问题，对各类模型都稳 |
| **单文件 HTML 应用（iframe 沙箱）** | 零构建、零逃逸风险，生成即可运行；`sandbox="allow-scripts"` 隔离 |
| **Next.js standalone + Docker** | 一个 `docker compose up -d` 完成部署，Nginx 统一入口 |

### 能力边界（取舍）

生成的应用是**纯前端单页应用**，状态用 `localStorage` 持久化。支持：效率工具、小游戏、数据可视化、表单、落地页、学习卡片等。不支持：需要真实后端/数据库/付费 API 的应用。

## 本地开发

```bash
npm install
cp .env.example .env   # 填入 LLM_API_KEY 和 LLM_BASE_URL（OpenAI 兼容端点）
npm run dev            # http://localhost:3000/atoms-demo/
```

## 部署（Docker）

详细步骤见 **[DEPLOY.md](DEPLOY.md)**（首次部署、日常更新、应用数据管理、常见问题）。

```bash
cp .env.example .env       # 填入 LLM_API_KEY 和 LLM_BASE_URL（见 DEPLOY.md）
docker compose up -d --build
# 访问 http://<server>:37890/atoms-demo/
```

## 环境依赖

- LLM：任意 OpenAI 兼容 API（线上 API 或自建服务均可），地址与 key 由 `.env` 提供
- 服务器：Docker + Docker Compose