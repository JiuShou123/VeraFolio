# OpenMind

OpenMind 是一个学科无关的自适应学习工作台。用户可以按学科创建相互隔离的学习空间（`Space`），导入自己的文本型 PDF 或正文资料，完成章节讲解、批量测验、原文溯源、约定冲突处理与错题复测。首版内置 408 数据结构「栈与队列」作为演示样例和验收基准，其余空间支持任意学科与自定义章节。

## 当前实现状态

以下能力已合入当前分支（`feat/p0-adaptive-workbench`），所有状态均对应已有接口与自动化用例：

- **多空间与讲解工作台（工单 01）**：首页直接进入 408「栈与队列」四张讲解卡，支持切换「先学后测」与「直接测」、单步展开推导、查看循环队列回绕图示，以及新建任意学科的独立空间。
- **批量答题、确定性判分与重放账本（工单 02）**：支持按钮点选和行内速填（如 `A, B?, ?, 跳, D`），保留空位对齐、拦截超长输入、按批次幂等交卷，并通过 IndexedDB 与服务端双端保留未交卷草稿；考点掌握状态（`MasteryState`）由历史作答重放算出。
- **资料导入、排除页与混合检索（工单 04）**：支持在空间内导入文本型 PDF 或粘贴正文，标记无文本层扫描页并允许补录，设置排除页（`ExcludedPage`），基于 PostgreSQL `pgvector` 与 `jieba` 分词 `tsvector` 的 RRF 混合检索返回带页码的原文证据（`Citation`），删除空间时级联清理对应数据。
- **教材约定冲突与题目异议（工单 05，代码已合入待收口核验）**：同一空间存在相悖定义时挂起关联考点的自动计分并并列展示双份原文；锁定空间生效约定或标记/撤销作答异议后，自动重算受影响考点。

以下模块仍在规划或分支开发中，尚未合入当前分支：离线补弱变式闭环与 10 分钟冲刺视图（工单 03）、Docker 无网变式验算沙箱（工单 06）、LangGraph 流式编排与外发隐私授权及黄金评测套件（工单 07）、Tauri v2 Windows/Android 封装（工单 08）。

## 准备环境

在仓库根目录准备 `uv`、Python 3.12、Node 24、`pnpm` 与运行中的 Docker。以下命令适用于 PowerShell：

```powershell
uv sync --locked
pnpm --dir web install --frozen-lockfile
```

## 隔离验证

本机已安装 Google Chrome 时可直接复用。若改用 Playwright 自带 Chromium，先执行 `pnpm --dir web exec playwright install chromium --only-shell`，并省略下面的 `PLAYWRIGHT_CHANNEL` 设置：

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
uv run --locked scripts/check.py
```

每次运行会启动独立的 `pgvector/pgvector:pg17` 容器，随机分配数据库、API 与 Web 端口，退出时自动移除容器，支持多工作树并行测试。后端 HTTP 与 SSE 用例使用独立临时库；前端依次执行 TypeScript 检查、Vite 构建与 Playwright 验证（覆盖 `1440 × 900` 桌面三栏与 `360 × 800` 窄屏单栏）。布局截图保存在 `web/test-results/`。

单独验证后端或前端时，在命令末尾追加 `backend` 或 `web`。测试脚本会自动注入 `OPENMIND_TEST_DATABASE_URL`，不依赖本地开发库凭据。

## 本地开发

为开发库设置独立密码（建议使用仅含字母和数字的随机串，便于直接拼入连接地址）；同一工作树再次启动时沿用原密码。该开发库挂载持久卷，与测试临时库互相隔离：

```powershell
$env:OPENMIND_DB_PASSWORD = Read-Host '本地数据库密码' -MaskInput
$env:OPENMIND_DB_PORT = '55432'
docker compose up -d --wait db
$env:OPENMIND_DATABASE_URL = "postgresql://openmind:${env:OPENMIND_DB_PASSWORD}@127.0.0.1:${env:OPENMIND_DB_PORT}/openmind"
uv run --locked python -m openmind
```

在另一终端执行 `pnpm --dir web dev` 后，访问 [工作台](http://127.0.0.1:5173/)。[FastAPI 文档](http://127.0.0.1:8000/docs) 列出空间、资料、测验与 SSE 接口。验证生产静态包时，可依次运行 `pnpm --dir web build` 与 `pnpm --dir web exec vite preview`。

多工作树并行开发时，为每个工作树分配不同的 `COMPOSE_PROJECT_NAME` 与 `OPENMIND_DB_PORT`。前后端终端的 `OPENMIND_API_PORT` 须保持一致（默认 `8000`），前端 `OPENMIND_WEB_PORT` 默认为 `5173`。结束开发后关闭前后端进程，并在原数据库终端运行 `docker compose down`（数据卷保持不变）。

## 仓库文档索引

- 领域术语表：[GLOSSARY.md](GLOSSARY.md)
- 架构决策记录：[ADR-0001](docs/adr/0001-vite-spa-and-tauri-over-nextjs-ssr.md)（前端与三端选型）、[ADR-0002](docs/adr/0002-postgres-hybrid-rag-over-llamaindex.md)（PostgreSQL 混合检索）、[ADR-0003](docs/adr/0003-event-replay-mastery-and-sandbox-verified-variants.md)（事件重放与沙箱核验）
- 产品需求与验收脚本（`R01–R10`、`T01–T08`）：[docs/product-requirements.md](docs/product-requirements.md)
- 工程协作与测试接缝规范：[AGENTS.md](AGENTS.md)
