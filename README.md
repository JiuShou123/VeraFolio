# OpenMind

OpenMind 是一个学科无关的自适应学习工作台，面向个人讲义、教材、论文与技术文档，支持 Web、Windows 与 Android 三端共用同一套客户端代码与后端服务。系统将资料检索、客观判分、掌握度推导与生成式讲解分离：程序负责确定性的状态计算与溯源边界，模型负责讲解、追问与变式出题。

仓库自带一组轻量演示数据（计算机数据结构「栈与队列」样例），方便拉取代码后无需额外准备资料即可直接运行并验证完整链路；用户可随时新建任意学科的独立学习空间（`Space`）并导入自有文档。

## 核心设计

- **空间强隔离与混合检索（`KnowledgeVault`）**：每个学习空间独立管理资料、章节范围（`Scope`）、排除页（`ExcludedPage`）与作答历史。基于 PostgreSQL `pgvector`（`1024` 维）与 `jieba` 分词 `tsvector` 的单 SQL RRF 混合检索，在排序前强制执行空间隔离与排除页过滤，返回带页码的原文证据（`Citation`）；删除空间时级联清理正文、索引与记录。
- **事件重放式掌握账本（`LearningLedger`）**：支持行内按钮点选与批量速填（如 `A, B?, ?, 跳, D`），保留空位对齐、拦截超长输入、按批次幂等交卷，并通过 IndexedDB 与服务端双端保留未交卷草稿。考点掌握状态（`MasteryState`）不存可变计数器，而是由有效作答、争议标记（`Dispute`）与空间生效约定（`ActiveConvention`）重放推导。
- **可信边界与冲突处理**：同一空间的多份资料出现定义冲突时，系统自动挂起受影响考点的计分并并列展示双份原文，待用户选定生效约定后按历史记录重算；AI 生成的变式题须通过无网受限 Docker 验算沙箱核验后，方可进入计分复测队列。

## 当前分支实现状态（`feat/p0-adaptive-workbench`）

| 模块 | 当前状态 | 已验证能力 |
|---|---|---|
| 多空间工作台与讲解流（工单 01） | 已合入 | 任意学科独立空间创建与切换、学习模式切换、单步推导展开、桌面三栏（`1440 × 900`）与窄屏单栏（`360 × 800`）自适应布局 |
| 批量答题、判分与重放账本（工单 02） | 已合入 | 批量答题卡空位对齐与超长拦截、幂等交卷、IndexedDB/服务端草稿恢复、事件重放掌握状态与补弱队列 |
| 资料导入、排除页与混合检索（工单 04） | 已合入 | 文本型 PDF/正文导入、无文本层扫描页识别与补录、排除页硬过滤、带页码 RRF 检索与空间级联删除 |
| 教材约定冲突与题目异议（工单 05） | 已合入 | 同一空间内的 `rear` 定义冲突时暂停相关题目计分，对照两处原文选定约定后重算。可提出或撤回异议、更正答案并保留原始作答 |
| 离线补弱变式与 10 分钟冲刺（工单 03） | 代码已合入，待收口核验 | 两步提示（`TwoStepHint`）、未见变式题独立复测与非破坏性限时冲刺视图 |
| 无网 Docker 验算沙箱（工单 06） | 待开发 | Python/`SymPy` 受限容器确定性验算 AI 变式题 |
| LangGraph 流式编排与评测集（工单 07） | 待开发 | Postgres Checkpointer 流式会话、空间级外发隐私授权（`OutboundConsent`）与自动化黄金评测套件 |
| Tauri v2 跨端封装（工单 08） | 待开发 | Windows 与 Android 打包配置、后端地址配置与双视口全链路验收 |

## 环境准备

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

每次运行会启动独立的 `pgvector/pgvector:pg17` 容器，随机分配数据库、API 与 Web 端口，退出时自动移除容器，支持多工作树并行测试。后端 HTTP 与 SSE 用例使用独立临时库；前端依次执行 TypeScript 检查、Vite 构建与 Playwright 验证（覆盖 `1440 × 900` 与 `360 × 800`）。布局截图保存在 `web/test-results/`。

单独验证后端或前端时，在命令末尾追加 `backend` 或 `web`。测试脚本自动注入 `OPENMIND_TEST_DATABASE_URL`，不依赖本地开发库凭据。

## 本地开发

为开发库设置独立密码（建议使用仅含字母和数字的随机串，便于直接拼入连接地址）；同一工作树再次启动时沿用原密码。该开发库挂载持久卷，与测试临时库隔离：

```powershell
$env:OPENMIND_DB_PASSWORD = Read-Host '本地数据库密码' -MaskInput
$env:OPENMIND_DB_PORT = '55432'
docker compose up -d --wait db
$env:OPENMIND_DATABASE_URL = "postgresql://openmind:${env:OPENMIND_DB_PASSWORD}@127.0.0.1:${env:OPENMIND_DB_PORT}/openmind"
uv run --locked python -m openmind
```

在另一终端执行 `pnpm --dir web dev` 后，访问 [工作台](http://127.0.0.1:5173/)。[FastAPI 文档](http://127.0.0.1:8000/docs) 列出空间、资料、测验与 SSE 接口。验证静态构建时，可依次运行 `pnpm --dir web build` 与 `pnpm --dir web exec vite preview`。

多工作树并行开发时，为每个工作树分配不同的 `COMPOSE_PROJECT_NAME` 与 `OPENMIND_DB_PORT`。前后端终端的 `OPENMIND_API_PORT` 须保持一致（默认 `8000`），前端 `OPENMIND_WEB_PORT` 默认为 `5173`。结束开发后关闭前后端进程，并在原数据库终端运行 `docker compose down`（数据卷保持不变）。

## 文档索引

- 领域术语表：[GLOSSARY.md](GLOSSARY.md)
- 架构决策记录：[ADR-0001](docs/adr/0001-vite-spa-and-tauri-over-nextjs-ssr.md)（React/Vite + Tauri 三端选型）、[ADR-0002](docs/adr/0002-postgres-hybrid-rag-over-llamaindex.md)（PostgreSQL 混合检索）、[ADR-0003](docs/adr/0003-event-replay-mastery-and-sandbox-verified-variants.md)（事件重放与沙箱核验）
- 产品需求与验收基线（`R01–R10`、`T01–T08`）：[docs/product-requirements.md](docs/product-requirements.md)
- 工程协作与测试接缝规范：[AGENTS.md](AGENTS.md)
