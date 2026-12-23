<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/dark-full.png" />
  <img src="docs/assets/brand/color-full.png" width="480" alt="VeraFolio · 知隅" />
</picture>

<h1>VeraFolio · 知隅</h1>

<p><strong>举一隅而以三隅反 · Evidence-grounded adaptive study workbench</strong></p>
<p>用自己的资料精读、练习和复测。每次讲解都能回到原文，学习记录保存在本机。</p>

<p>
  <a href="https://github.com/Koala-No/openmind/releases"><img src="https://img.shields.io/badge/version-v0.2.0-18181B?style=flat-square" alt="v0.2.0" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Web-React_19-1D4ED8?style=flat-square" alt="Web" /></a>
  <a href="#client-downloads"><img src="https://img.shields.io/badge/Windows-x64-1D4ED8?style=flat-square" alt="Windows x64" /></a>
  <a href="#client-downloads"><img src="https://img.shields.io/badge/Android-arm64-00836A?style=flat-square" alt="Android arm64" /></a>
</p>

<p>
  <a href="#interface-preview">界面预览</a> &nbsp;·&nbsp;
  <a href="#client-downloads">客户端下载</a> &nbsp;·&nbsp;
  <a href="#system-architecture">系统架构</a> &nbsp;·&nbsp;
  <a href="#key-capabilities">核心特性</a> &nbsp;·&nbsp;
  <a href="#quick-start">快速开始</a> &nbsp;·&nbsp;
  <a href="#contributors">贡献者</a>
</p>

</div>

---

## 概述

VeraFolio 在 Web、Windows 和 Android 上都能独立运行。打开内置的「栈与队列」示例即可开始学习，也可以新建任意学科的空间，导入讲义、教材或笔记。每个空间单独保存资料、学习范围与作答记录。只有经过核验的作答才可能计入掌握证据。

外部模型默认关闭。需要模型辅导时，先核对服务商和待发送的原文片段，再按空间授权。跨设备学习可使用 WebDAV、S3 兼容存储、自托管 FastAPI 服务或 `.openmind.zip` 存档。

---

<a id="interface-preview"></a>
## 界面预览

打开「栈与队列」示例，沿左栏目录切换考点，在正文下方翻页，或在右栏核对讲义原文并逐步演示队列变化。小屏通过「资料与目录」「学习主区」「证据与账本」切换。进入测验后，资料和讲义暂时隐藏，交卷摘要会列出优先回顾的题目。

点击右上角或资料栏底部的头像，进入[个人中心](docs/assets/desktop-profile.png)。填写显示名称后，头像会显示首字。学习目标和语言偏好会自动保存在当前设备上。输入「嵌入模型」并按回车可直接定位到对应设置。在[外观](docs/assets/desktop-appearance.png)中可选择浅色、深色或跟随系统。

<table>
  <thead>
    <tr>
      <th width="72%" align="center">桌面三栏（1440 × 900）</th>
      <th width="28%" align="center">手机单栏（360 × 800）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center" valign="middle">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="docs/assets/desktop-workbench-dark.png" />
          <img src="docs/assets/desktop-workbench.png" alt="桌面工作台的章节目录、栈与队列讲解和原文证据" />
        </picture>
      </td>
      <td align="center" valign="middle">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="docs/assets/mobile-workbench-dark.png" />
          <img src="docs/assets/mobile-workbench.png" alt="手机学习主区的手写工具、顺序对照表和翻页按钮" />
        </picture>
      </td>
    </tr>
  </tbody>
</table>

以上为独立 Web 工作台的 Chrome 实拍。可分别查看 [浅色桌面](docs/assets/desktop-workbench.png)、[浅色手机](docs/assets/mobile-workbench.png)、[深色桌面](docs/assets/desktop-workbench-dark.png)和[深色手机](docs/assets/mobile-workbench-dark.png)。

---

<a id="client-downloads"></a>
## 客户端下载

请在 [GitHub Releases](https://github.com/Koala-No/openmind/releases) 核对版本与文件名。v0.2.0 的 Windows x64 客户端提供 MSI、NSIS 安装包和便携版 `verafolio.exe`，Android 使用 `arm64-v8a` APK。独立学习无需启动 Python、PostgreSQL 或 Docker。

### 可选题库 · 11408 考研

[下载独立的 Markdown 题库及校验信息](https://github.com/Koala-No/openmind/releases/tag/bank-11408-v2.0)。`VeraFolio-11408-MD-v2.zip` 含 5,206 张题卡和 23 张配图，覆盖 408（846 张）、数学一（893 张）、英语一（2,052 张）和政治（1,415 张）。其中 4,078 张附有全部或部分答案。题库不含第三方解析，来源与许可见压缩包。所有题卡均未经核验，2,297 张暂停使用，另有 2,909 张仅供练习，均不计入掌握证据。

1. 解压题库，保留 `_assets` 目录及原有文件结构。
2. 在本地独立模式下打开「设置 → 记忆与技能」，将「学科包」设为「11408 考研」。
3. 切换到「先学后测」，在「11408 考研」下展开「使用示例题 · 打开本机题库」，选择包含 `_assets` 的 DeepTutor-v2 题库根目录。下次打开时重选同一目录，可恢复已提交的练习与批注。

---

<a id="system-architecture"></a>
## 系统架构

```mermaid
flowchart LR
    subgraph Clients["Standalone clients (React 19 · Vite · SQLite)"]
        W["Web SPA"]
        Win["Windows Desktop (Tauri v2)"]
        And["Android Client (Tauri v2)"]
    end

    subgraph Backend["Optional FastAPI + SSE Hub"]
        L["LearningLedger\nGrading · Event Replay · Sprint Planner"]
        V["KnowledgeVault\nPDF Ingestion · Excluded Pages · RRF Search"]
        T["TutorWorkflow\nLangGraph Checkpoints · Outbound Consent"]
        S["VerificationSandbox\nNetwork-Disabled Docker Verifier"]
    end

    PG[("PostgreSQL 17\npgvector (1024d) + tsvector GIN\n+ LangGraph Checkpointer")]
    LLM["OpenAI-Compatible Provider\n(Opt-in per Space)"]

    W & Win & And -.->|"Optional HTTP / SSE"| Backend
    V --> PG
    T --> PG
    T -->|"Approved Passages Only"| LLM
    T --> S
```

| 架构决策 | 核心实现 | 决策文档 |
|---|---|---|
| **三端同源前端** | 单一 `React 19 + Vite` 静态 SPA，经 `Tauri v2` 打包为 Windows 与 Android 原生客户端，各端使用本机 SQLite 保存学习记录，可按需连接 FastAPI。 | [ADR-0001](docs/adr/0001-vite-spa-and-tauri-over-nextjs-ssr.md) |
| **SQL 原生混合检索** | 基于官方 `pgvector/pgvector:pg17`，结合 Python `jieba` 分词 `tsvector` 与按版本保存的向量执行 RRF 融合，在排序前强制执行空间隔离与排除页过滤。 | [ADR-0002](docs/adr/0002-postgres-hybrid-rag-over-llamaindex.md) |
| **事件重放与沙箱验算** | 考点掌握状态由作答、异议与生效约定重放推导；AI 生成的变式题须经无网受限 Docker 容器验算通过后，方可晋升为计分题并产生掌握证据。 | [ADR-0003](docs/adr/0003-event-replay-mastery-and-sandbox-verified-variants.md) |

---

<a id="key-capabilities"></a>
## 核心特性

- **空间强隔离与资料溯源**：每个学习空间独立维护资料、范围、排除页（`ExcludedPage`）与作答记录；支持文本型 PDF 解析、无文本层扫描页识别与手动补录，删除空间时级联清理正文、向量索引与衍生记录。
- **确定性批量测验与草稿恢复**：内嵌 `BatchAnswerSheet` 支持点选与 `A, B?, ?, 跳, D` 批量速填，严格保留空位对齐并拦截超长输入；按批次幂等交卷，结合 IndexedDB 与服务端双端存储保证刷新或断网不丢卷。
- **分层证据与补弱复测**：区分首次无提示独立掌握证据、提示辅助完成与自评跳过；提供两步提示（`TwoStepHint`）、未见变式题独立复测，以及不破坏原范围与草稿的限时冲刺叠加视图（`SprintOverlay`）。
- **教材约定冲突与题目异议**：同一空间的多份资料出现定义冲突时自动挂起相关考点计分并并列展示双份原文，选定生效约定（`ActiveConvention`）或提出/撤回异议（`Dispute`）后即时按历史记录重算。
- **可控外发隐私与流式编排**：基于 LangGraph 与 PostgreSQL Checkpointer 管理统测挂起与恢复；外部模型调用按空间显式授权，发送前逐次预览服务商与精确原文片段，支持断流取消与无重复重试。
- **全视口无障碍适配**：桌面端三栏与移动端三段切换均保持操作按钮位于正常文档流内（零悬浮遮挡），支持宽公式横向滚动、全键盘操作与双编码状态提示，通过 `360×800` 至 `1920×1080` 九种视口无横向溢出校验。

---

<a id="quick-start"></a>
## 快速开始

仅运行 Web 独立端时，安装 Node.js 24 和 pnpm，在仓库根目录执行 `pnpm --dir web install --frozen-lockfile` 和 `pnpm --dir web dev`，然后打开 [本地工作台](http://127.0.0.1:5173/)。下列步骤适用于同时运行自托管服务和隔离测试。

### 自托管环境要求

- Python `3.12`（使用 `uv` 管理依赖）
- Node.js `24` 与 `pnpm`
- 运行中的 Docker（用于 PostgreSQL `pgvector` 与无网验算沙箱）

### 1. 安装依赖

以下命令在仓库根目录的 Windows PowerShell 中执行：

```powershell
uv sync --locked
pnpm --dir web install --frozen-lockfile
```

### 2. 启动本地开发环境

```powershell
# 终端 1：启动持久化开发数据库与 FastAPI 服务端
$env:OPENMIND_DB_PASSWORD = Read-Host '本地数据库密码' -MaskInput
$env:OPENMIND_DB_PORT = '55432'
docker compose up -d --wait db
$env:OPENMIND_DATABASE_URL = "postgresql://openmind:${env:OPENMIND_DB_PASSWORD}@127.0.0.1:${env:OPENMIND_DB_PORT}/openmind"
uv run --locked python -m openmind

# 终端 2：启动前端开发服务器
pnpm --dir web dev
```

启动后访问 [http://127.0.0.1:5173/](http://127.0.0.1:5173/) 打开工作台，访问 [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) 查阅 OpenAPI 文档。

### 3. 运行全量隔离验收

脚本会自动构建 `openmind-verifier:2` 镜像并拉起临时 `pgvector/pgvector:pg17` 容器，随机分配端口，退出后自动清理，不影响本地开发数据卷：

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
uv run --locked scripts/check.py
```

> 若使用 Playwright 内置 Chromium，先运行 `pnpm --dir web exec playwright install chromium --only-shell` 并省略 `PLAYWRIGHT_CHANNEL`。可在命令末尾追加 `backend`、`web` 或 `golden` 单独运行对应套件。

---

## 进阶配置与构建说明

<details>
<summary><strong>Windows 与 Android 原生构建（Tauri v2）</strong></summary>

两个原生客户端共用同一份 `web/dist` 静态产物，打包命令会自动触发 `pnpm build`。

- **前置依赖**：Windows 需 MSVC、Windows SDK、WebView2 与 Rust MSVC（见 [Tauri 前置条件](https://v2.tauri.app/start/prerequisites/)）；Android 需 JDK、Android SDK Platform 36、Build-Tools 36.0.0、NDK 与目标架构 Rust 工具链，并配置 `JAVA_HOME`、`ANDROID_HOME`、`NDK_HOME`。
- **构建命令**（已于 Windows x64 + Rust 1.100.1 + JDK 25 + NDK 29.0.14206865 + Gradle 9.9.2 验证）：

```powershell
pnpm --dir web install --frozen-lockfile
pnpm --dir web tauri build --bundles msi,nsis
pnpm --dir web tauri android build --apk --target aarch64
```

- **产物位置**：
  - Windows 安装包：`web/src-tauri/target/release/bundle/nsis/VeraFolio_0.2.0_x64-setup.exe`
  - Android Release 未签名 APK：`web/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk`（通过 `zipalign` 与 `apksigner` 使用本地密钥库签名后即可安装，参见 [Android 应用签名文档](https://developer.android.com/studio/publish/app-signing)）

</details>

<details>
<summary><strong>自托管部署、单用户令牌与反向代理</strong></summary>

- **客户端配置**：Web 默认同源请求 `/api/`；Windows 客户端可直连 `http://127.0.0.1:8000`；Android 端在「连接设置」中填入受信任的 HTTPS `Server URL`（不含 `/api`、凭据或查询参数）与可选令牌，通过 `GET /api/health` 校验后生效。
- **单用户访问令牌**：跨设备访问前在后端设置独立随机令牌，并通过 HTTPS 反向代理转发 `/api/`（保留 `Authorization` 请求头并关闭 SSE 缓冲）：

```powershell
$env:ACCESS_TOKEN = Read-Host 'VeraFolio 单用户访问令牌' -MaskInput
```

- **跨域来源控制**：前后端分站部署时设置 `OPENMIND_WEB_ORIGIN` 为精确来源（不含通配符）；默认允许本机 Vite（`5173`）与 Tauri 协议来源。

</details>

<details>
<summary><strong>外部模型接入、外发授权与 Docker 验算沙箱</strong></summary>

- **离线默认模式**：不配置外部模型即可完整使用本地检索、讲义精读、个人题库录入与确定性判分。
- **本机演示模式**：设置 `$env:OPENMIND_FAKE_LLM = '1'`（设为 `fail_once` 可验证断流恢复与重试）。
- **检索设置。** 独立端默认使用 SQLite，Hub 默认使用 pgvector。打开「设置」中的「中间件」可选择本地词项向量或已探测的嵌入模型。更换模型、维度或数据库后，点「重建索引」。重建成功前仍可查看原文和使用旧索引。
- **Qdrant。** 独立端填入允许跨域的 HTTPS 地址和可选密钥。Hub 由管理员设置 `OPENMIND_QDRANT_BASE_URL` 和可选的 `OPENMIND_QDRANT_API_KEY`。请保留旧端点访问权限直到旧索引清理完成。外发前可预览待处理的文本。Qdrant 接收向量、空间及片段标识，不接收正文。
- **外部 LLM / Embedding**：清除 `OPENMIND_FAKE_LLM`，按需配置 `OPENMIND_LLM_BASE_URL`（非本机须 HTTPS）、`OPENMIND_LLM_MODEL`、`OPENMIND_LLM_API_KEY`，以及 1024 维兼容服务 `OPENMIND_EMBEDDING_BASE_URL`、`OPENMIND_EMBEDDING_MODEL`、`OPENMIND_EMBEDDING_API_KEY`。每次外发前均需在界面核对提供方、模型与完整片段，且支持随时按空间撤销授权。
- **Docker 验算沙箱**：使用非特权用户、只读根文件系统、禁用网络、`0.5 CPU`、`128 MiB` 内存、最多 32 进程。答案核验最多 5 秒。代码轨迹最多 8 秒、128 步、32 个可达节点，每个数组最多 64 项。
- **代码执行轨迹图**：在「证据与图示」打开。离线示例支持逐行 Python 赋值、整数数组和 `Node(值)`，输入从 `input[0]` 开始。连接服务器后，可明确选择 Docker 运行 Python 或编译带 `main` 的 C/C++ 程序。原生程序从标准输入读取空格分隔的整数，每行写一条语句以便逐步观察。GDB 展示当前栈帧、数值数组和结构体指针。请使用确定性代码，避免随机数、未初始化内存和悬空指针。选择指针并用笔划到预测目标，也可直接选目标。预测只在当前视图生效。

单独验证沙箱：

```powershell
docker build -t openmind-verifier:2 verifier
$env:OPENMIND_TEST_DOCKER = '1'
uv run --locked pytest tests/test_sandbox.py tests/test_trace.py -q
```

</details>

---

## 项目文档

- [领域术语表 (`GLOSSARY.md`)](GLOSSARY.md)
- [设计系统规范 (`DESIGN.md`)](DESIGN.md)
- [工程约束与测试接缝 (`AGENTS.md`)](AGENTS.md)
- [产品需求与验收基线 (`docs/product-requirements.md`)](docs/product-requirements.md)
- [架构决策记录 (`docs/adr/`)](docs/adr/)

---

<a id="contributors"></a>
## 贡献者

| 贡献者 | 角色与职责 |
|---|---|
| **Koa** | 项目发起人 · 产品需求定义、架构决策与最终验收 |
| **ChatGPT** | 核心模块实现、自动化测试构建与跨端打包协作 |
| **Gemini** | 系统规划、规格拆解、界面视觉探索与多代理编排 |
| **Claude** | 界面重构决策与双轴代码审查把关 |
