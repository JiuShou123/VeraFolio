# OpenMind

OpenMind 是一个学科无关的自适应学习工作台，面向个人讲义、教材、论文与技术文档，支持 Web、Windows 与 Android 三端共用同一套客户端代码与后端服务。系统将资料检索、客观判分、掌握度推导与生成式讲解分离：程序负责确定性的状态计算与溯源边界，模型负责讲解、追问与变式出题。

仓库自带一组轻量演示数据（计算机数据结构「栈与队列」样例），方便拉取代码后无需额外准备资料即可直接运行并验证完整链路；用户可随时新建任意学科的独立学习空间（`Space`）并导入自有文档。

## 核心设计

- **空间强隔离与混合检索（`KnowledgeVault`）**：每个学习空间独立管理资料、章节范围（`Scope`）、排除页（`ExcludedPage`）与作答历史。基于 PostgreSQL `pgvector`（`1024` 维）与 `jieba` 分词 `tsvector` 的单 SQL RRF 混合检索，在排序前强制执行空间隔离与排除页过滤，返回带页码的原文证据（`Citation`）；删除空间时级联清理正文、索引与记录。
- **事件重放式掌握账本（`LearningLedger`）**：支持行内按钮点选与批量速填（如 `A, B?, ?, 跳, D`），保留空位对齐、拦截超长输入、按批次幂等交卷，并通过 IndexedDB 与服务端双端保留未交卷草稿。考点掌握状态（`MasteryState`）不存可变计数器，而是由有效作答、争议标记（`Dispute`）与空间生效约定（`ActiveConvention`）重放推导。
- **可信边界与冲突处理**：同一空间的多份资料出现定义冲突时，系统自动挂起受影响考点的计分并并列展示双份原文，待用户选定生效约定后按历史记录重算；AI 生成的变式题须通过无网受限 Docker 验算沙箱核验后，方可进入计分复测队列。

## 当前实现状态

| 模块 | 当前状态 | 已验证能力 |
|---|---|---|
| 多空间工作台与讲解流（工单 01） | 已合入 | 任意学科独立空间创建与切换、学习模式切换、单步推导展开、桌面三栏（`1440 × 900`）与窄屏单栏（`360 × 800`）自适应布局 |
| 批量答题、判分与重放账本（工单 02） | 已合入 | 批量答题卡空位对齐与超长拦截、幂等交卷、IndexedDB/服务端草稿恢复、事件重放掌握状态与补弱队列 |
| 资料导入、排除页与混合检索（工单 04） | 已合入 | 文本型 PDF/正文导入、无文本层扫描页识别与补录、排除页硬过滤、带页码 RRF 检索与空间级联删除 |
| 教材约定冲突与题目异议（工单 05） | 已合入 | 同一空间内的 `rear` 定义冲突时暂停相关题目计分，对照两处原文选定约定后重算。可提出或撤回异议、更正答案并保留原始作答 |
| 离线补弱变式与 10 分钟冲刺（工单 03） | 已合入 | 两步提示与原文查证、首次复测区分独立通过与辅助完成、缺题提示、冲刺覆盖预览与草稿恢复 |
| 无网 Docker 验算沙箱（工单 06） | 已合入 | 题池耗尽后按需核验 AI 变式，首次独立答对已核验新题可计入掌握证据，待核验题仅供练习，不影响复测统计 |
| LangGraph 流式编排与评测集（工单 07） | 已合入 | PostgreSQL 测验中断与恢复、单题疑问、逐次预览与撤销、SSE 追问与按需出题、T01–T08 黄金评测 |
| Tauri v2 跨端封装（工单 08） | 已合入 | 服务地址配置、连接自检、草稿恢复和双视口验收，生成 Windows x64 安装包及 Android 四架构调试 APK |
| 三栏工作台改版（工单 09） | 已合入 | 桌面端分栏展示资料、学习任务与证据，窄屏可切换三个面板。支持键盘操作，九种视口均无横向溢出 |
| 界面与讲义文案规范化（工单 10） | 已合入 | 界面标签、样例讲义与辅导系统提示统一为规范学术表述，保留领域术语、公式、页码引用及对应测试断言 |

工单 01–10 均已合入并通过隔离验证：后端 `279/279`、桌面视口 `105/105`、移动视口 `92/92`、九视口布局矩阵 `9/9`，并已重新打包 Windows x64 安装包与 Android 调试 APK。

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

每次运行会构建 `openmind-verifier:1`，在后端测试中启用本地和 Docker 两套核验器，并启动独立的 `pgvector/pgvector:pg17` 容器。数据库、API 与 Web 使用随机端口，退出时自动移除容器。后端 HTTP 与 SSE 用例使用独立临时库。前端依次执行 TypeScript 检查、Vite 构建与 Playwright 验证（覆盖 `1440 × 900` 与 `360 × 800`）。布局截图保存在 `web/test-results/`。

单独验证后端或前端时，在命令末尾追加 `backend` 或 `web`。测试脚本自动注入 `OPENMIND_TEST_DATABASE_URL`，不依赖本地开发库凭据。

单独运行黄金评测可执行 `uv run --locked scripts/check.py golden`。它通过 HTTP 和 SSE 运行自编 408 讲义、5 道章末题、6 道新题、扫描页和刻意制造的教材冲突，覆盖 T01–T08 及真实 Docker 脚本核验的正反例。测试使用本机模拟模型，无需供应商账号。

## 连接自托管服务

Web 默认向当前站点的 `/api/` 发送请求。开发时 Vite 已转发到本机 FastAPI。其他设备上的客户端需填写可从设备访问的 Server URL，例如 `https://study.example.org`，不带 `/api`、用户名、口令或查询参数。手机上的 `localhost` 指向手机本身。

打开「连接设置」，输入地址和可选访问令牌，点击「检查并连接」。只有自检成功才会切换服务。地址和各服务的独立草稿保存在本机 IndexedDB，令牌只在当前标签页会话中使用。更换地址需重新填写令牌。看到「尚未保存」时，请按提示保留页面，待网络或存储恢复后点击「重试保存」。

若启动时无法读取本机设置，工作台会先让你确认临时连接地址，刷新后需再次检查连接。本机存储不可用期间请保留页面，直到确认保存成功。切换到非本机 HTTP 地址并填写令牌时，还需单独确认明文传输风险，建议改用 HTTPS。

FastAPI 默认只监听 `127.0.0.1:8000`。本机试用可不设令牌。跨设备使用时，请先在后端终端设置独立的随机访问令牌，再按下方「本地开发」启动。使用可信的 HTTPS 反向代理转发 `/api/`，保留 `Authorization` 请求头，关闭 SSE 响应缓冲。请勿在 URL、构建变量、日志或仓库中保存令牌。

```powershell
$env:ACCESS_TOKEN = Read-Host 'OpenMind 单用户访问令牌' -MaskInput
```

若 Web 页面与后端分属两个站点，在启动后端前将 `OPENMIND_WEB_ORIGIN` 设为页面的精确来源（协议、主机和可选端口），例如 `https://workbench.example.org`。默认允许本机 Vite 的 `http://127.0.0.1:5173`、`http://localhost:5173` 及 Tauri 的 `http://tauri.localhost`、`https://tauri.localhost`、`tauri://localhost`，不接受通配符。

连接自检通过 `GET /api/health` 检查访问权限和数据库连接，成功返回 `{"status":"ok"}`。设置非空 `ACCESS_TOKEN` 后，健康检查、学习数据和两类事件流都需要 `Authorization: Bearer <令牌>`。缺失或错误时返回 401。该令牌仅用于登录本人的工作台，向模型发送资料仍需在对应空间单独确认。

自动验收在 Chrome 两个视口中连接两台本机测试服务，每个服务使用独立数据库。接口测试还模拟 Tauri 来源进行跨源预检。这些检查未覆盖原生安装包、真机网络或 Android 明文 HTTP 策略。

## Windows 与 Android 打包

两个原生客户端都通过 Tauri v2 运行同一份 `web/dist`。打包会自动执行 `pnpm build`。首次打开时，填写 Server URL 和可选令牌，点击「检查并连接」。Windows 可连接同机的 `http://127.0.0.1:8000`，手机请使用设备能访问且证书受信任的 HTTPS 地址。安装包只包含客户端，FastAPI 和 PostgreSQL 仍在服务器上运行。

按 [Tauri 前置条件](https://v2.tauri.app/start/prerequisites/) 准备 Windows x64 的 MSVC、Windows SDK、WebView2 和稳定版 Rust MSVC。Android 构建还需要 JDK、Android SDK Platform 36、Build-Tools 36.0.0、Platform-Tools、Command-line Tools 和 NDK。在新终端确认 `JAVA_HOME`、`ANDROID_HOME` 和 `NDK_HOME` 分别指向 JDK、SDK 和带版本号的 NDK 目录。新增 Android 目标时可按 [Rust Android 平台说明](https://doc.rust-lang.org/rustc/platform-support/android.html) 准备 `aarch64-linux-android`、`armv7-linux-androideabi`、`i686-linux-android` 和 `x86_64-linux-android`。

以下命令从仓库根目录执行。Android 工程已纳入版本控制，首次构建会下载 Cargo、Gradle 和 Maven 依赖。已在 Windows x64 上使用 Rust 1.100.1、JDK 25、NDK 29.0.14206865 和项目内的 Gradle 9.9.2 验证构建。

```powershell
pnpm --dir web install --frozen-lockfile
pnpm --dir web tauri build --bundles nsis
pnpm --dir web tauri android build --apk --debug
```

Windows x64 安装包位于 `web/src-tauri/target/release/bundle/nsis/`。默认没有代码签名，也可直接启动同一构建的 `web/src-tauri/target/release/openmind.exe`。Android 调试包位于 `web/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。调试包供本地验证，正式分发前需另行配置[应用签名](https://developer.android.com/studio/publish/app-signing)。

## 删除学习记录

在当前空间选择「删除学习记录」并再次确认，会永久删除本空间已交卷的测验、已完成的练习和相关异议。已导入的资料、未交卷的答题卡和其他空间保持不变。若冲刺仍在进行或有未完成的复测依赖本轮成绩，系统会提示先退出冲刺或完成对应练习。

在「逐题回顾」可继续完成冲刺前的练习，即使冲刺中跳过了同一考点的新题。单独删除整份资料后，依赖该资料生成的变式从回顾中移除，仅显示考点和「题源已删除」。

## 模型配置与外发控制

默认只使用本地检索、讲义与离线题池。按下文准备开发数据库后，在启动后端的终端选择一种模式。

如需使用外部向量服务，单独配置 `OPENMIND_EMBEDDING_BASE_URL`、`OPENMIND_EMBEDDING_MODEL` 和可选的 `OPENMIND_EMBEDDING_API_KEY`。服务须支持兼容 OpenAI 的 `embeddings` 接口与 1024 维向量。导入、补录和查原文时，每次均需核对提供方、模型及完整片段，确认只对这次请求生效。辅导预览在本机检索，启用外部向量服务时仅用关键词，向辅导模型发送内容需另行授权。

- 使用本机演示时设置 `$env:OPENMIND_FAKE_LLM = '1'`。改成 `fail_once` 可在首次追问中模拟断流，再点「重试生成」。演示每次等待约 2.3 秒，便于验证进度与取消。
- 接入兼容 Chat Completions 的服务时，先清除 `OPENMIND_FAKE_LLM`，再设置 `OPENMIND_LLM_BASE_URL` 与 `OPENMIND_LLM_MODEL`。地址填写服务根路径，例如 `http://127.0.0.1:8080/v1/`，服务端会追加 `chat/completions`。非本机地址须使用 HTTPS。需要密钥时仅在服务端设置 `OPENMIND_LLM_API_KEY`，请勿把密钥写入地址、页面或仓库。上游需支持 SSE 增量响应和 `[DONE]` 结束标记。

新建任意学科空间并导入资料，确认章节位于当前学习范围。在资料卡上追问或生成变式，先核对服务提供方、模型、提问或考点与逐段原文。当前页的考点可能包含文件名。只有点击确认才会发出请求，取消预览不会调用模型。可以随时撤销本空间的授权，已经发出的内容无法收回，其保存和使用取决于所选服务的政策。切换空间不会沿用授权。

工作台使用 `POST /api/spaces/{id}/tutor/preview` 获取当前预览，再以该空间最新的令牌和 `confirm: true` 请求 `POST /api/spaces/{id}/tutor/stream`。事件包括进度 `progress`、回答增量 `delta`、完成 `done` 和失败 `error`。取消会关闭流。失败后可重试当前步骤。修改范围、排除来源或切换模式后需要重新预览。`DELETE /api/spaces/{id}/tutor/consent` 撤销授权。

统测中可逐题标记疑问，交卷后再追问。确认将某题转为辅助练习后可立即查看该题解析，本题不再计为独立证据。LangGraph 在 PostgreSQL 保存待交卷的批次，重启服务后可恢复。交卷与检查点恢复在同一事务中完成，重复提交同一批次不会新增作答。删除空间时清除测验与辅导线程，排除或删除资料页时清除依赖该页的练习内容。

## 个人题库与作答记录

导入资料后，在学习资料中核对章节和考点，确保章节已纳入当前学习范围。打开资料卡上的「从本页录入试题」，选择考点，录入单选题或判断题。核对答案和出处并确认后，选择「直接测」或「逐题练」。批量答题卡接受 `A,B?,√,×` 等混合输入。录入时已知答案，原题可判分，答对后仍需用未见过的已核验新题独立验证。

在逐题回顾或个人作答记录中可提出、撤回异议或更正答案。浏览器按服务器和空间保存答题卡、当前练习与交卷反馈。后端暂时不可用时，刷新仍可查看本机已保存的内容。排除资料页或删除资料时，相关题目和作答会从当前设备的待交卷草稿中移除。删除学习记录会清除已交卷反馈，保留待交卷草稿。

## AI 变式的核验与练习

首次使用前在仓库根目录构建核验镜像。首次构建需取得 Python 基础镜像和锁定版本的依赖。已有镜像时，核验过程禁用网络，也不会自动拉取镜像。

```powershell
docker build -t openmind-verifier:1 verifier
$env:OPENMIND_TEST_DOCKER = '1'
uv run --locked pytest tests/test_sandbox.py -q
```

在 408 样例中点「直接测」，交卷 `?,跳,跳,?,跳`。对「栈的先进后出」和「共享栈」各做完三道自编变式，可连续选「不会」。回到逐题回顾，选择相应的「AI 变式」。栈的样例附有整数验算脚本，共享栈样例没有脚本。两道均为离线 AI 生成样例，不调用外部模型。重新作答原卷后再打开 AI 变式，能观察本轮首道已核验新题的供给和独立通过情况。

服务端可用 `create_app(database_url, candidates=[...])` 提供同一空间的候选。每条记录带 `space_id`、`parent_id`、`topic`、`prompt`、四个不同的 `options`、`answer`（A–D）、两步 `hints`、`explanation` 和可选 `script`。示例见 `openmind/curated.py` 中的 `SAMPLE_CANDIDATES`。工作台按原题和主考点匹配引用，排除同题干和仅重排选项的重复题。原题约定不适用时暂停相关变式的判分。样例空间优先使用未见过的已核验题，题池耗尽后可按需生成。个人资料空间可从所选资料页生成练习，保留选项和提示进度，作答后可回看原文。学生端不能上传脚本或声明核验状态。

工作台先依据已支持的题型模板，从题干提取参数和所求量，独立推导算式。当前覆盖部分栈操作、共享栈、循环队列长度和等差数列第二项题型。模板中的条件和所求量相同，改写标点或重排选项仍视为同一道题。无法确定算式或脚本与算式不一致时，题目仅供练习。

核验器按受限语法解析计算，并与答案字母所指向的选项文本逐字比较。支持不超过 512 个 ASCII 字符的单条 `print(12 - 4)` 一类整数算式，允许负号、括号、`+`、`-`、`*`、`//`、`%`。也可用 `from sympy import sqrt` 后另起一行写 `print(sqrt(81))`，根号内须为完全平方数。直接打印常量、额外语句、文件和网络操作不会通过。

生产使用 Docker 的非特权用户、只读根文件系统、0.5 CPU、128 MiB 内存和最多 32 个进程，验算时限最长 5 秒。`LocalDeterministicSandboxAdapter` 只供快速测试。镜像或 Docker 不可用、缺少脚本、语法不支持、答案不符、计算失败或超时，均保留为「待核验 · 仅供练习」。提交后可看参考答案和出处，不计成绩、掌握证据或复测供给。没有候选时仍显示「待补题」。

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
