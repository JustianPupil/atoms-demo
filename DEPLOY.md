# 部署说明

本文档面向运维/接手者，描述如何把 atoms-demo 部署到一台公网服务器。

## 架构概览

```
浏览器 ──HTTP──► Nginx (Docker, :37890) ──► Next.js (Docker, :3000)
                                                   │ 服务端调用 LLM（API key 保护）
                                                   ▼
                                            LLM_BASE_URL（OpenAI 兼容端点）
```

- 应用数据（生成的 HTML）存在 Docker 卷 `apps-data` 中（容器内 `/data/apps/*.json`），**不在代码目录里**，同步代码不会覆盖数据。
- LLM 调用全部在服务端完成，API key 不出浏览器。

## 前置条件

| 项 | 要求 |
|----|------|
| 服务器 | Docker + Docker Compose（本项目验证于 Docker 29.x） |
| LLM | 任意 OpenAI 兼容 API（线上 API 或自建服务均可），地址与 key 由 `.env` 提供 |

## LLM 配置（地址与 key）

LLM 的 base URL 和 API key **不写在代码里**，统一放在 `.env` 文件中（`.gitignore` 已排除，不会入库）。`docker-compose.yml` 通过 `${LLM_BASE_URL}`、`${LLM_API_KEY}`、`${LLM_MODEL}` 注入容器。

`.env` 模板（放在服务器项目根目录 `/home/admin/atoms-demo/.env`）：

```bash
LLM_API_KEY=<LLM 服务的 api key>
LLM_BASE_URL=<OpenAI 兼容端点，注意带 /v1>
LLM_MODEL=<模型名，如 deepseek-chat、qwen-plus 等>
```

修改 `.env` 后执行 `docker compose up -d` 重启容器即生效，无需重新构建。

## 首次部署

```bash
# 1. 同步代码到服务器（排除数据与本地配置）
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude .git \
  --exclude data --exclude '.env*' --exclude tsconfig.tsbuildinfo \
  -e ssh ./ <user>@<server>:/home/admin/atoms-demo/

# 2. 在服务器上配置环境变量（见上一节"LLM 配置"）
#    /home/admin/atoms-demo/.env

# 3. 构建并启动
cd /home/admin/atoms-demo
docker compose up -d --build
```

访问 `http://<server>:37890/atoms-demo/` 验证。

## 日常更新（代码变更）

```bash
# 开发机：同步代码
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude .git \
  --exclude data --exclude '.env*' --exclude tsconfig.tsbuildinfo \
  -e ssh ./ <user>@<server>:/home/admin/atoms-demo/

# 服务器：重建
ssh <user>@<server> 'cd ~/atoms-demo && docker compose up -d --build'
```

> ⚠️ `data/` 和 `.env` 必须排除在 rsync 之外，否则会覆盖服务器上的应用数据和密钥。

## 应用数据管理

每个保存的应用是卷里的一个 JSON 文件：`/data/apps/<id>.json`（字段：`id`、`html`、`title`、`created_at`）。

```bash
# 列出应用
docker exec atoms-demo-app-1 ls /data/apps

# 从容器导出某个应用
docker cp atoms-demo-app-1:/data/apps/<id>.json ./

# 删除某个应用（首页示例区只显示 title 非空的应用）
docker exec atoms-demo-app-1 rm /data/apps/<id>.json

# 迁移数据到另一台服务器：docker cp 导出 → 上传 → docker cp 导入卷
```

应用也可通过 HTTP API 管理：

| 接口 | 方法 | 说明 |
|------|------|------|
| `/atoms-demo/api/apps` | GET | 列表（`?limit=N`） |
| `/atoms-demo/api/app/<id>` | GET | 取单个应用的 HTML |
| `/atoms-demo/api/save` | POST | 保存 `{html, title}`，返回 `{id, url}` |
| `/atoms-demo/api/cancel` | POST | 取消进行中的生成 |

## 常见问题

**页面能开但生成的应用白屏？**
生成的单文件 HTML 若引用了外部 CDN（unpkg 等），国内浏览器可能加载失败。让 LLM 生成零依赖版本，或把依赖内联进 HTML。

**复制按钮没反应？**
`navigator.clipboard` 仅在 HTTPS/localhost 可用，HTTP 部署下代码已回退到 `execCommand`。若仍不行，检查浏览器是否禁用了剪贴板权限。

**容器起不来 / 502？**
`docker compose logs app` 看日志；多半是 `.env` 缺失或 `LLM_BASE_URL` 指向的 LLM 服务不可达。