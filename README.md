<div align="center">

<img src="web/src-tauri/icons/128x128@2x.png" width="76" height="76" alt="OpenMind Icon" />

# OpenMind

**学科无关的自适应学习工作台 · Web / Windows / Android 三端同源**

[![Release v0.1.0](https://img.shields.io/github/v/release/Koala-No/openmind?style=flat-square&color=18181B&label=Release)](https://github.com/Koala-No/openmind/releases/latest)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)](pyproject.toml)
[![FastAPI](https://img.shields.io/badge/FastAPI-SSE-009688?style=flat-square&logo=fastapi&logoColor=white)](openmind/main.py)
[![LangGraph](https://img.shields.io/badge/LangGraph-Checkpointer-18181B?style=flat-square)](openmind/workflow.py)
[![PostgreSQL pgvector](https://img.shields.io/badge/PostgreSQL_17-pgvector_1024d-336791?style=flat-square&logo=postgresql&logoColor=white)](openmind/vault.py)
[![React 19 + Tauri v2](https://img.shields.io/badge/React_19-Tauri_v2-1D4ED8?style=flat-square&logo=react&logoColor=white)](web/package.json)
[![Docker Sandbox](https://img.shields.io/badge/Docker-Network--Disabled_Verifier-2496ED?style=flat-square&logo=docker&logoColor=white)](verifier/Dockerfile)
[![Verified](https://img.shields.io/badge/Verified-279_Backend_%C2%B7_197_Playwright-15803D?style=flat-square)](scripts/check.py)

<p>
  <a href="#界面预览">界面预览</a> ·
  <a href="#下载客户端">下载客户端</a> ·
  <a href="#系统架构">系统架构</a> ·
  <a href="#核心能力">核心能力</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#进阶与三端打包">进阶与三端打包</a> ·
  <a href="#贡献者">贡献者</a>
</p>

</div>

---

OpenMind 面向个人讲义、教材、论文与技术文档，将**确定性学习账本**与**生成式辅导**严格分离：程序负责资料隔离检索、客观判分、事件重放掌握度推导与无网代码验算；外部模型仅在显式授权后负责溯源追问与变式出题。

仓库自带一组轻量演示数据（数据结构「栈与队列」样例），拉取后无需额外配置即可完整运行；用户可随时新建任意学科的独立学习空间（`Space`）并导入个人 PDF 或正文资料。

## 界面预览

<table>
  <tr>
    <td width="73%" align="center">
      <img src="docs/assets/desktop-workbench.png" alt="OpenMind 桌面三栏工作台 1440x900" />
      <br />
      <sub><strong>桌面三栏工作台（1440 × 900）</strong> · Web 浏览器 / Windows 桌面 App</sub>
    </td>
    <td width="27%" align="center">
      <img src="docs/assets/mobile-workbench.png" alt="OpenMind 移动端单栏视图 360x800" />
      <br />
      <sub><strong>窄屏单栏视图（360 × 800）</strong> · 移动端 / Android App</sub>
    </td>
  </tr>
</table>

## 下载客户端

前往 [GitHub Releases (`v0.1.0`)](https://github.com/Koala-No/openmind/releases/latest) 直接下载预构建客户端（均已内置方案 A 三栏工作台与规范化学术文案；客户端需连接自托管或本机运行的 FastAPI 后端）：

| 平台 | 文件 | 说明 | 下载 |
|---|---|---|---|
| **Windows x64（安装版）** | `OpenMind_0.1.0_x64-setup.exe` | NSIS 安装包（约 `1.9 MiB`，未签名） | [下载安装包](https://github.com/Koala-No/openmind/releases/download/v0.1.0/OpenMind_0.1.0_x64-setup.exe) |
| **Windows x64（便携版）** | `openmind.exe` | 免安装单文件可执行程序（约 `8.0 MiB`） | [下载便携版](https://github.com/Koala-No/openmind/releases/download/v0.1.0/openmind.exe) |
| **Android（arm64 正式版）** | `OpenMind_0.1.0_android-arm64.apk` | `arm64-v8a` Release 签名版（约 `10.8 MiB`，可直接安装） | [下载 APK](https://github.com/Koala-No/openmind/releases/download/v0.1.0/OpenMind_0.1.0_android-arm64.apk) |

## 系统架构

```mermaid
flowchart LR
    subgraph Clients["三端统一前端 (React 19 + Vite + IndexedDB)"]
        W["Web SPA"]
        Win["Windows App (Tauri v2)"]
        And["Android App (Tauri v2)"]
    end

    subgraph API["FastAPI + SSE 服务端"]
        L["LearningLedger\n纯函数判分 / 事件重放 / 排程"]
        V["KnowledgeVault\nPDF 解析 / 排除页 / RRF 混合检索"]
        T["TutorWorkflow\nLangGraph 挂起恢复 / 外发授权"]
        S["VerificationSandbox\n无网受限 Docker 验算"]
    end

    PG[("PostgreSQL 17\npgvector 1024d + tsvector GIN\n+ LangGraph Checkpointer")]
    LLM["OpenAI-Compatible LLM / Embedding\n(默认关闭，按空间显式授权)"]

    W & Win & And -->|"HTTP + SSE"| API
    V --> PG
    T --> PG
    T -->|"仅授权片段"| LLM
    T --> S
```

- **五大深模块与预确认接缝**：全栈收敛为 `LearningLedger`、`KnowledgeVault`、`VerificationSandbox`、`TutorWorkflow`、`WorkbenchUI` 五个低耦合深模块，所有自动化验收均沿公开接缝执行（详见 [AGENTS.md](AGENTS.md)）。
- **零黑盒混合检索**：基于官方 `pgvector/pgvector:pg17`，结合 Python `jieba` 分词 `tsvector` 与 `1024` 维向量执行单 SQL RRF 混合召回，在排序前强制执行空间隔离与排除页硬过滤（详见 [ADR-0002](docs/adr/0002-postgres-hybrid-rag-over-llamaindex.md)）。
- **事件重放掌握账本**：考点掌握状态不存可变计数器，而是由有效作答、争议标记与空间生效约定重放推导；AI 变式题须经无网受限 Docker 容器验算通过后，方可计入掌握证据（详见 [ADR-0003](docs/adr/0003-event-replay-mastery-and-sandbox-verified-variants.md)）。

## 核心能力

| 维度 | 实现细节 |
|---|---|
| **多空间与资料检索** | 任意学科独立 `Space`；支持文本型 PDF/正文导入、扫描页识别与补录、`ExcludedPage` 硬过滤、带页码原文 `Citation` 回查及空间级联彻底删除（`T01`、`T08`）。 |
| **高效测验与离线恢复** | 内嵌 `BatchAnswerSheet` 支持点选与 `A, B?, ?, 跳, D` 速填，空位不前移、超长拦截、按批次幂等交卷；IndexedDB 与服务端双端保留草稿，断网刷新不丢卷（`T02`、`T03`、`T06`）。 |
| **补弱复测与限时冲刺** | 区分独立掌握证据、提示辅助完成与自评跳过；提供两步提示（`TwoStepHint`）、未见变式题独立复测，以及不覆盖原草稿的 10 分钟 `SprintOverlay`（`T04`、`T06`）。 |
| **约定冲突与题目异议** | 同空间多份教材定义冲突时自动挂起受影响考点计分并并列对照原文，锁定 `ActiveConvention` 或提出/撤回 `Dispute` 后即时重放重算（`T05`）。 |
| **隐私边界与流式编排** | LangGraph + PostgreSQL Checkpointer 管理统测挂起与恢复；外部模型默认关闭，外发前逐次预览服务商与精确原文片段，支持断流取消与重试（`T07`）。 |
| **跨端与无障碍体验** | 单一静态前端同步打包 Web、Windows（NSIS `.exe`）与 Android（`.apk`）；零悬浮遮挡按钮、宽公式块内横向滚动、全键盘操作，九种视口（`360×800` 至 `1920×1080`）均无横向溢出。 |

## 快速开始

### 1. 准备依赖

环境要求：`uv`、Python `3.12`、Node `24`、`pnpm`、运行中的 Docker（以下命令适用于 Windows PowerShell）：

```powershell
uv sync --locked
pnpm --dir web install --frozen-lockfile
```

### 2. 一键隔离验收

每次运行自动拉起独立 `pgvector/pgvector:pg17` 容器、构建 `openmind-verifier:1` 镜像并随机分配端口，退出后自动清理：

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
uv run --locked scripts/check.py
```

> 若使用 Playwright 自带 Chromium，先运行 `pnpm --dir web exec playwright install chromium --only-shell` 并省略 `PLAYWRIGHT_CHANNEL`。可在末尾追加 `backend`、`web` 或 `golden`（`T01–T08` 黄金评测）单独运行。

### 3. 本地开发启动

```powershell
# 终端 1：启动开发数据库（独立持久卷）与 FastAPI 后端
$env:OPENMIND_DB_PASSWORD = Read-Host '本地数据库密码' -MaskInput
$env:OPENMIND_DB_PORT = '55432'
docker compose up -d --wait db
$env:OPENMIND_DATABASE_URL = "postgresql://openmind:${env:OPENMIND_DB_PASSWORD}@127.0.0.1:${env:OPENMIND_DB_PORT}/openmind"
uv run --locked python -m openmind

# 终端 2：启动前端开发服务
pnpm --dir web dev
```

打开 [http://127.0.0.1:5173/](http://127.0.0.1:5173/) 进入工作台，[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) 查看 OpenAPI 接口文档。

---

## 进阶与三端打包

<details>
<summary><strong>Windows &amp; Android 原生客户端打包（Tauri v2）</strong></summary>

两个原生客户端共用同一份 `web/dist` 静态产物，打包会自动执行 `pnpm build`。安装包仅包含客户端，FastAPI 与 PostgreSQL 运行在服务端。

- **环境前置**：Windows 需 MSVC、Windows SDK、WebView2 与 Rust MSVC（[Tauri 前置条件](https://v2.tauri.app/start/prerequisites/)）；Android 需 JDK、Android SDK Platform 36、Build-Tools 36.0.0、NDK 与四个 Rust Android 目标（`aarch64`、`armv7`、`i686`、`x86_64`），并配置 `JAVA_HOME`、`ANDROID_HOME`、`NDK_HOME`。
- **构建命令**（已在 Windows x64 使用 Rust 1.100.1、JDK 25、NDK 29.0.14206865、Gradle 9.9.2 验证）：

```powershell
pnpm --dir web install --frozen-lockfile
pnpm --dir web tauri build --bundles nsis
pnpm --dir web tauri android build --apk --debug
```

- **产物路径**：
  - Windows 安装包：`web/src-tauri/target/release/bundle/nsis/OpenMind_0.1.0_x64-setup.exe`（便携程序：`web/src-tauri/target/release/openmind.exe`）
  - Android 调试包：`web/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`（正式分发前需另行配置[应用签名](https://developer.android.com/studio/publish/app-signing)）

</details>

<details>
<summary><strong>跨设备连接、访问令牌与 HTTPS 反向代理</strong></summary>

- **客户端连接**：Web 默认请求同源 `/api/`；Windows App 可连本机 `http://127.0.0.1:8000`；Android 端在「连接设置」填入可访问的 HTTPS `Server URL`（不带 `/api`、凭据或查询参数）与可选令牌，通过 `GET /api/health` 自检后切换。地址与离线草稿按服务隔离存于 IndexedDB，令牌仅存当前会话内存。
- **服务端鉴权**：跨设备使用时在后端终端设置单用户令牌，并通过可信 HTTPS 反向代理转发 `/api/`（保留 `Authorization` 头并关闭 SSE 缓冲）：

```powershell
$env:ACCESS_TOKEN = Read-Host 'OpenMind 单用户访问令牌' -MaskInput
```

- **跨源限制**：前后端分站部署时设置 `OPENMIND_WEB_ORIGIN` 为精确来源（不含通配符）；默认仅允许本机 Vite（`5173`）与 Tauri 来源。

</details>

<details>
<summary><strong>外部模型接入、外发隐私授权与 Docker 验算器</strong></summary>

- **默认模式**：不配任何模型即可完整使用本地检索、讲义阅读、个人题库、离线变式题池与确定性判分。
- **本机演示模型**：设置 `$env:OPENMIND_FAKE_LLM = '1'`（设为 `fail_once` 可模拟首次流式中断与重试）。
- **接入外部 Chat Completions**：清除 `OPENMIND_FAKE_LLM`，配置 `OPENMIND_LLM_BASE_URL`（非本机须 HTTPS）、`OPENMIND_LLM_MODEL` 与可选 `OPENMIND_LLM_API_KEY`。
- **接入外部 Embedding**：配置 `OPENMIND_EMBEDDING_BASE_URL`、`OPENMIND_EMBEDDING_MODEL`（需支持 1024 维向量）与可选 `OPENMIND_EMBEDDING_API_KEY`。每次外发前均在界面预览提供方、模型与完整片段，且按空间独立授权、随时可撤。
- **Docker 确定性验算沙箱**：生产限制为非特权用户、只读根文件系统、禁用网络、`0.5 CPU`、`128 MiB` 内存、最多 32 进程与 5 秒超时。单独测试沙箱：

```powershell
docker build -t openmind-verifier:1 verifier
$env:OPENMIND_TEST_DOCKER = '1'
uv run --locked pytest tests/test_sandbox.py -q
```

</details>

<details>
<summary><strong>个人题库、记录删除与工单 01–10 验收明细</strong></summary>

- **个人题库与删除**：导入资料后可从单页录入单选/判断题；「删除学习记录」仅清本空间已交卷记录与异议，保留资料与未交卷草稿；删除资料或空间时级联清理对应正文、向量索引与依赖变式。
- **全量验收记录（工单 01–10 全部合入）**：
  - 后端 `pytest`（含 `T01–T08` 黄金评测与 Docker 验算正反例）：`279 / 279` 通过
  - Playwright 桌面视口（`1440 × 900`）：`105 / 105` 通过
  - Playwright 移动视口（`360 × 800`）：`92 / 92` 通过
  - 九视口无横向溢出矩阵（`360×800` 至 `1920×1080`）：`9 / 9` 通过

</details>

## 文档索引

- **领域词典**：[GLOSSARY.md](GLOSSARY.md)
- **设计系统**：[DESIGN.md](DESIGN.md)
- **架构决策记录**：[ADR-0001（React/Vite + Tauri 三端选型）](docs/adr/0001-vite-spa-and-tauri-over-nextjs-ssr.md) · [ADR-0002（PostgreSQL 混合检索）](docs/adr/0002-postgres-hybrid-rag-over-llamaindex.md) · [ADR-0003（事件重放与沙箱核验）](docs/adr/0003-event-replay-mastery-and-sandbox-verified-variants.md)
- **需求与验收基线**：[docs/product-requirements.md](docs/product-requirements.md)
- **工程与测试接缝规范**：[AGENTS.md](AGENTS.md)

## 贡献者

- **Koa**（项目作者 · 产品需求、架构决策与验收把关）
- **ChatGPT**（核心模块实现、自动化测试与多端构建协作）
- **Gemini**（系统规划、规格拆解、视觉设计探索与多代理编排）
- **Claude**（界面重构决策与审查把关）
