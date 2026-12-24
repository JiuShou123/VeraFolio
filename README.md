<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/dark-full.svg" />
  <img src="docs/assets/brand/color-full.svg" width="440" alt="VeraFolio · 知隅" />
</picture>

<h1>用自己的讲义出题，带着错题回到原文</h1>

<p>在 Windows、Android 和 Web 上读书、批注、做题、安排复习。独立模式把资料和进度保存在本机。</p>

<p><strong><a href="https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_x64-setup.exe">下载 Windows x64 安装版</a></strong> · <a href="#downloads">其他下载</a> · <a href="#web">运行 Web 版</a> · <a href="docs/migration.md">升级前备份</a></p>
</div>

<a href="docs/assets/v03/graded-1440.png"><img src="docs/assets/v03/graded-1440.png" alt="桌面逐题回顾，第 1 题答错可以回到原文并补弱，第 2 题答对但标了不确定" /></a>
<p align="center"><sub>同一章的两道题，一道答错，一道答对却没把握。点「回到原文」核对出处。</sub></p>

<p align="center"><a href="#lesson">跟做一章</a> · <a href="#materials">换成自己的教材</a> · <a href="#privacy">离线与外发</a> · <a href="#sync">换设备</a> · <a href="#bank">11408 题库</a> · <a href="#development">开发与部署</a></p>

<a id="downloads"></a>
## 安装知隅 v0.3.0

首次使用 Windows，选择安装版即可。已有学习记录请先按[升级指南](docs/migration.md)备份，保留原应用数据。

| 平台 | 从 [v0.3.0 发布页](https://github.com/Koala-No/VeraFolio/releases/tag/v0.3.0)下载 |
| --- | --- |
| Windows x64 安装版，推荐 | [VeraFolio_0.3.0_x64-setup.exe](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_x64-setup.exe) |
| Windows x64 MSI | [VeraFolio_0.3.0_x64_en-US.msi](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_x64_en-US.msi) |
| Windows x64 免安装 | [verafolio.exe](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/verafolio.exe) |
| Android arm64-v8a 已签名安装包 | [VeraFolio_0.3.0_android-arm64.apk](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_android-arm64.apk) |
| Web | [下载源码](https://github.com/Koala-No/VeraFolio/archive/refs/tags/v0.3.0.zip)，[从本地启动](#web) |

**Windows 文件未签名。** 在下载目录打开 PowerShell，运行 `Get-FileHash .\VeraFolio_0.3.0_x64-setup.exe -Algorithm SHA256`。将结果与 [SHA256SUMS.txt](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/SHA256SUMS.txt) 中同名文件的值逐位核对。校验其他安装包时请换成对应的文件名。

<a id="lesson"></a>
## 跟做一章 · 正方形的面积

边长变成两倍，面积也会变成两倍吗？下面用两句话做一次小测。第一次打开知隅时没有预置课程。安装后可以离线跟做，无需模型、账号或自托管服务。

### 1. 导入原文

点「新建空间」，在「学科名称」填“数学”，在「当前章节」填“正方形的面积”，点「创建并进入」。从资料栏打开「导入资料」→「粘贴文字」，把「资料名称」填成“面积与边长”，将下面这段粘进「资料正文」。

> 正方形的面积等于边长的平方。边长由 3 厘米变成 6 厘米，面积由 9 平方厘米变成 36 平方厘米。

点「导入文字」，核对学习范围。在右栏展开「查看原文出处」，确认资料名称和数字。手机上用「资料」「学习」「解析」切换三栏，点顶部的「更多学习操作」可调整范围和学习模式。

### 2. 把容易混淆的地方录成一道题

回到「学习」，展开「从本页录入试题」。保留默认考点和「单选题」，题干填“正方形的边长变为原来的 2 倍，面积变为原来的几倍？”在「四个选项」里按顺序粘贴，每行一个。

```text
2 倍
4 倍
6 倍
8 倍
```

面积从 9 变成 36，36 ÷ 9 = 4，所以「标准答案」选 B。勾选「我已核对题目、答案和出处」，点「确认录入」。

### 3. 答两道题，把没把握的答案标出来

选「直接测」。第 1 题问原文是否以题中引文结尾。回忆最后一句，相符选 `√`，不符选 `×`。第 2 题就是刚才的单选题。如果觉得选 B 却拿不准，选 B 后点「不确定」，答题卡会记成 `B?`。

也可以在「批量作答」中用逗号分隔两题。图中输入 `√,B?`。按题号核对后再点「确认交卷」。

[![桌面章节测验的两道题和批量答题卡，第 2 题标为 B?](docs/assets/v03/batch-1440.png)](docs/assets/v03/batch-1440.png)
<p align="center"><sub>图中的「正方形的面积等于边长的平方」在开头。为演示补弱，这里故意选错。你的题干可能不同，请按实际引文判断。</sub></p>

### 4. 找到错因，独立做一道新题

图中这一轮的「交卷摘要」显示答对 1 题、答错 1 题。点「先回顾第 1 题」，在「逐题回顾」里点「回到原文」，对照句尾。第 2 题虽然选对了，仍显示「答对（不确定）」。录题时已知答案，这次作答不计为独立通过。

点第 1 题下的「补弱」。这次问的是原文的**开头**。不看提示和答案，独立判断，再点「提交本题」。

[![补弱后的新判断题已独立答对一次，页面提示还需另一道已核验的新题](docs/assets/v03/first-pass-1440.png)](docs/assets/v03/first-pass-1440.png)
<p align="center"><sub>「新题独立通过 1 次」只记这次复测。还需独立答对另一道已核验的新题，重做原题不增加次数。</sub></p>

### 5. 安排下一次复习

点「返回逐题回顾」，在资料栏底部打开「学习工具」→「错题本与计划」。刚才答错的判断题会排在答题设备当地的次日零点。到期后点「开始复习」，也可以提前点「重做」。

[![桌面错题本列出刚才答错的判断题及下一次复习时间](docs/assets/v03/book-1440.png)](docs/assets/v03/book-1440.png)
<p align="center"><sub>新题复测已通过一次，原来的错题仍在复习计划里。</sub></p>

即使重做答对，仍会安排复习。选「标为已攻克」可暂停复习，掌握状态保持不变。想把复习放进手机日历，选「日历」→「导出日历」。[查看复习间隔、看板和日历用法](docs/v0.3-study-guide.md#review)

### 手机上只练刚录入的题

完成第 2 步后，也可以从「资料」→「学习工具」→「按需组卷」开始。保留本章和考点，把「题数」设为 1，点「生成测验」。这次只做边长与面积的单选题。

<p align="center">
  <a href="docs/assets/v03/chosen-360.png"><img src="docs/assets/v03/chosen-360.png" width="42%" alt="手机作答页，选中 B 的 4 倍，并点亮不确定" /></a>
  &nbsp;
  <a href="docs/assets/v03/result-360.png"><img src="docs/assets/v03/result-360.png" width="42%" alt="手机交卷摘要，单选题答对，仍待独立验证" /></a>
</p>
<p align="center"><sub>左图选 B 并标记「不确定」。点「核对并交卷」再点「确认交卷」，右图显示这次作答结果。它不计为新题独立通过。</sub></p>

<a id="materials"></a>
## 换成自己的教材

在「导入资料」点「选择文件」。支持 PDF、DOCX、PPTX、XLSX、Markdown、EPUB、XMind、MM、OPML、PNG、JPEG 和 WebP。先核对解析结果和章节，排除答案页，再录题。独立模式下，排除部分页面会隐藏相关试题，恢复原页后可再次查看已提交的作答。**Hub 会清除相关题目内容，已交卷的题目会显示「题源已删除」。**

| 想做什么 | 从哪里开始 |
| --- | --- |
| 读一章长教材 | 用「搜索资料」查找原句，点「进入精读」。在标题旁调字号、行宽和纸张，放大 PDF 插图，用触控笔批注。 |
| 看懂一道题 | 在「演算草稿纸」写下步骤，核对原图、表格和出处。带有[交互图示](docs/interactive-widgets.md)的讲义可以逐步操作，在「AI 解析与图解」还能查看代码执行轨迹。 |
| 整理复习资料 | 从「学习工具」打开「资料信息汇总」或「生成闪卡」。问答卡和填空卡可编辑后导出为 Anki `.apkg` 或 TSV。未核验的题只供练习。 |
| 回听一段课 | 导入音视频和字幕，点字幕跳到对应时刻，写时间笔记。把带出处的段落整理成双人复习播客脚本。 |

[阅读、追问与笔记](docs/v0.3-study-guide.md#reading) · [视频、播客、公开资料与论文](docs/v0.3-study-guide.md#sources) · [命令行检索与诊断](docs/v0.3-study-guide.md#cli)

<a id="privacy"></a>
## 哪些内容会离开设备

独立模式默认在本机保存和检索资料。**外部模型默认关闭。** 在资料栏底部点「设置」。进入「通用」可分别选择界面和模型输出语言，切换界面不会翻译资料、题目、讲义或已有回答。

- **离线可用**　阅读、答题、批注、错题复习和看板都可在本机完成。扫描页可用本机中英文 OCR，核对文字与公式后点「保存补录」。选段「朗读」需要设备安装对应语言的本地语音。
- **按需外发**　要向模型追问、识别图像或诊断草稿，先在「模型与检索」配置服务，再到「就绪度」检查。授权前核对接收方和内容。交卷前点「确认发送草稿」，本题就记为借助提示，不影响以往成绩。仅预览或取消不会标记。图像外发包含完整图片和元数据，外部嵌入服务会收到用于检索的内容。[备用模型、重试与用量](docs/v0.3-study-guide.md#models)
- **其他联网操作**　外部播放器、公开资料更新和论文查询会联系相应站点。导出播客脚本可以在本机完成，下载 MP3 需要自托管服务、对应语言的本地语音合成引擎（TTS）和支持 MP3 编码的 FFmpeg。

<a id="sync"></a>
## 备份与换设备

打开「设置」→「同步」。只转移部分空间时，用「离线归档」。**在线同步会双向合并全部空间的原文件、学习记录和删除操作。** 首次同步前，分别备份两端的资料。

| 方式 | 操作 |
| --- | --- |
| 离线归档 | 勾选空间，点「导出所选空间」。在另一台设备点「导入归档」。如目标空间已存在，先核对再「确认合并」。`.verafolio.zip` 含原文件和学习历史，不含设置和密钥。**归档未加密**，解压后上限为 256 MB。 |
| 坚果云 | 在「WebDAV / S3」点「坚果云」，地址固定为 `https://dav.jianguoyun.com/dav/VeraFolio`。填写坚果云账号和[应用密码](https://help.jianguoyun.com/?p=2064)，请勿填登录密码。点「检查读写并保存」，再点「立即同步」。另一台设备用同一账号重复操作。 |
| 其他 WebDAV 或 S3 | 填写自己的 HTTPS 文件夹或存储桶地址和凭据。S3 需填写区域，R2 填 `auto`。Web 端需允许跨域请求。点「检查读写并保存」，再点「立即同步」。 |
| FastAPI 同步中心 | 输入自己的同步中心地址和所需令牌，点「同步全部空间」。同页的「连接设置」用于切换到服务端空间，本机资料仍保留在设备上。 |

在坚果云网页端打开「账户信息 → 安全选项 → 第三方应用管理」，为 VeraFolio 添加应用密码。Windows 和 Android 客户端直连坚果云。用 `pnpm --dir web dev` 启动的[本机网页](http://127.0.0.1:5173/)由 Vite 将请求通过 HTTPS 转发到上述专用目录。纯静态网页需要坚果云允许跨域请求（CORS），如检查失败请改用本机网页或客户端。

如果坚果云单次列出目录达到 750 项，知隅会停止同步以免遗漏资料，请改用离线归档。

WebDAV、S3 的历史记录和旧备份可能保留已删除的原文。参见[数据保留与旧版恢复](docs/migration.md)。

<a id="bank"></a>
## 专项练习与 11408 题库

在「设置」→「记忆与技能」切换「学科包」。国考包提供行测限时训练和申论材料批注。11408 考研包可以读取本机单题 Markdown 题卡。

1. 单独下载 [VeraFolio-11408-MD-v2.zip](https://github.com/Koala-No/VeraFolio/releases/download/bank-11408-v2.0/VeraFolio-11408-MD-v2.zip)，解压并保留目录结构。来源、许可与校验值见[题库发布页](https://github.com/Koala-No/VeraFolio/releases/tag/bank-11408-v2.0)。
2. 在本地独立模式把「学科包」设为「11408 考研」。回到「先学后测」，选「专项练习」，展开「打开本机题库」。
3. 点「Obsidian-v2 / DeepTutor-v2」。只选其中一种格式的**题库根目录**，确认其中包含 `_assets`。下次重选原目录可恢复已提交的作答和批注。请保留题卡父目录、文件名、科目、题干和材料。整卷不会自动拆题。

**两种格式对应同一套 5,206 张题卡，全部未核验，不计入掌握记录。** 题库涵盖 408、数学一、英语一和政治。4,078 张附有全部或部分答案，2,297 张暂停使用，2,909 张仅供练习。应用不会自动下载题库。

<a id="web"></a>
## 从源码运行 Web 版

准备 Node.js 24 和 [pnpm 12.15.0](web/package.json)。解压 [v0.3.0 源码](https://github.com/Koala-No/VeraFolio/archive/refs/tags/v0.3.0.zip) 后，在仓库根目录执行以下命令。首次安装需联网，依赖版本由 [web/pnpm-lock.yaml](web/pnpm-lock.yaml) 锁定。

```sh
pnpm --dir web install --frozen-lockfile
pnpm --dir web dev
```

打开[本地工作台](http://127.0.0.1:5173/)，保持 Vite 运行。下次只需执行 `pnpm --dir web dev`，使用同一浏览器配置和地址。清除站点数据前请[导出学习空间](#sync)。

<a id="development"></a>
## 开发与部署

Web、Windows 和 Android 共用 React 19 与 Vite 前端。Windows 和 Android 由 Tauri v2 打包。独立模式使用本机 SQLite，自托管服务使用 PostgreSQL 17。

<details>
<summary><strong>为新学科添加练习方式</strong></summary>

参考[学科包目录](web/src/packs/)。在新目录的 `pack.json` 中声明课程、约定和练习视图，在技能子目录中编写 `SKILL.md`，并将子目录名列入 `skills`。重新构建前端后即可在「记忆与技能」选用。只需调整辅导方法时，在空间中点「添加 SKILL.md」即可。

</details>

<details>
<summary><strong>运行可选的 FastAPI 服务端</strong></summary>

**已有数据库请先按[升级说明](docs/migration.md)保留原连接和数据卷。** 以下示例用于新建本地服务。准备 Python 3.12、uv 和 Docker。保持 Web 版运行，另开 PowerShell 7.1 或更高版本的终端，在仓库根目录执行以下命令。首次启动会创建持久化数据库，后续启动请使用同一密码。

```powershell
uv sync --locked
$env:VERAFOLIO_DB_PASSWORD = Read-Host '本地数据库密码' -MaskInput
$env:VERAFOLIO_DB_PORT = '55432'
docker compose up -d --wait db
$password = [Uri]::EscapeDataString($env:VERAFOLIO_DB_PASSWORD)
$env:VERAFOLIO_DATABASE_URL = "postgresql://verafolio:${password}@127.0.0.1:${env:VERAFOLIO_DB_PORT}/verafolio"
uv run --locked python -m verafolio
```

打开 [API 文档](http://127.0.0.1:8000/docs) 确认服务可用。要在浏览器中使用服务端空间，进入「同步 → 连接设置」，选择「使用本站地址」和「检查并连接」。Vite 会将 `/api/` 转发到本机服务。

跨设备部署时，在启动后端前设置单用户令牌 `VERAFOLIO_ACCESS_TOKEN`，通过 HTTPS 反向代理转发 `/api/`，保留 `Authorization` 请求头并关闭 SSE 缓冲。前后端分站时，在 `VERAFOLIO_WEB_ORIGIN` 中填写前端的确切来源。客户端填写受信任的 HTTPS 服务地址，不含 `/api`、凭据或查询参数。

</details>

<details>
<summary><strong>模型、检索与代码验算</strong></summary>

外部模型默认关闭。需要辅导时，先核对服务商和待发送的原文片段，再按空间授权。进入「设置」→「模型与检索」可选择本地词项向量或已探测的嵌入模型。更换模型、维度或数据库后，点「重建索引」。重建完成前仍可查看原文和使用旧索引。

| 服务端选项 | 配置 |
|---|---|
| 兼容 OpenAI 的模型 | `VERAFOLIO_LLM_BASE_URL`、`VERAFOLIO_LLM_MODEL`、`VERAFOLIO_LLM_API_KEY` |
| 嵌入模型 | `VERAFOLIO_EMBEDDING_BASE_URL`、`VERAFOLIO_EMBEDDING_MODEL`、`VERAFOLIO_EMBEDDING_API_KEY` |
| Qdrant | `VERAFOLIO_QDRANT_BASE_URL` 和可选的 `VERAFOLIO_QDRANT_API_KEY`。保留旧端点访问权限直至旧索引清理完成。 |

在「AI 解析与图解」打开代码执行轨迹图。离线支持逐行 Python 赋值、整数数组和 `Node(值)`。服务端通过禁用网络的 Docker 沙箱运行 Python 或编译带 `main` 的 C/C++ 程序。原生程序从标准输入读取空格分隔的整数，建议每行只写一条语句，便于观察栈帧、数组和指针。

在仓库根目录构建沙箱。

```powershell
docker build -t verafolio-verifier:2 verifier
```

</details>

<details>
<summary><strong>构建 Windows 与 Android 客户端</strong></summary>

先按[Web 版](#web)的步骤安装前端依赖，再按 [Tauri 前置条件](https://v2.tauri.app/start/prerequisites/) 准备目标平台的工具链。

- Windows x64 需要 MSVC、Windows SDK、WebView2 和 Rust MSVC。构建后可在 `web/src-tauri/target/release/` 找到 `verafolio.exe`，在 `bundle/msi/` 和 `bundle/nsis/` 找到安装包。
- Android arm64 需要 JDK、Android SDK Platform 36、Build-Tools 36.0.0、NDK 与目标架构 Rust 工具链。配置 `JAVA_HOME`、`ANDROID_HOME`、`NDK_HOME`。构建产物在 `web/src-tauri/gen/android/app/build/outputs/apk/` 下，未签名 APK 需[对齐和签名](https://developer.android.com/studio/publish/app-signing)后安装。

在仓库根目录选择对应平台的命令。

```powershell
# Windows x64
pnpm --dir web tauri build --bundles msi,nsis

# Android arm64
pnpm --dir web tauri android build --apk --target aarch64
```

</details>

<details>
<summary><strong>按变更运行隔离测试</strong></summary>

独立端检查需要前端依赖和浏览器。后端与 Hub 隔离用例另需 uv、Python 3.12 和 Docker。

默认复用已有结果。需要补查时，按改动选一个相关用例。只有明确要求时才运行完整套件。

```powershell
# 后端选段续写与撤回授权
uv run --locked --no-env-file scripts/check.py backend tests/test_runtime.py::test_selection_continues_only_with_its_own_live_approval

# 使用本机 Chrome 运行浏览器用例
$env:PLAYWRIGHT_CHANNEL = 'chrome'

# Hub 桌面端就绪提示
uv run --locked --no-env-file scripts/check.py web desktop settings.spec.ts -g "hub readiness"

# 独立端图解被截断
pnpm --dir web test:standalone standalone-insights --project=desktop -g "truncated diagram"
```

使用 Playwright 内置 Chromium 时，先运行 `pnpm --dir web exec playwright install chromium --only-shell` 并省略 `PLAYWRIGHT_CHANNEL`。

</details>

## 项目文档

- [使用指南](docs/v0.3-study-guide.md) · [本版更新](docs/releases/v0.3.0.md) · [设计档案](Aesthetics/README.md) · [字体版权说明](web/public/fonts/NOTICE.txt) · [Noto 字体许可](web/public/fonts/OFL.txt)

- [产品需求与验收基线](docs/product-requirements.md) · [领域术语](GLOSSARY.md) · [设计规范](DESIGN.md) · [工程约束](AGENTS.md)
- [三端架构](docs/adr/0001-vite-spa-and-tauri-over-nextjs-ssr.md) · [混合检索](docs/adr/0002-postgres-hybrid-rag-over-llamaindex.md) · [掌握记录与验算](docs/adr/0003-event-replay-mastery-and-sandbox-verified-variants.md) · [向量与嵌入模型](docs/adr/0004-pluggable-vector-and-embedding-ports.md)
- [离线存储与同步](docs/adr/0005-local-first-clients-and-event-log-sync.md) · [交互图示](docs/interactive-widgets.md) · [学科包与学习记忆](docs/adr/0007-subject-agnostic-core-with-pluggable-domain-packs-and-transparent-memory.md) · [学科包示例](web/src/packs/)

<a id="contributors"></a>
## 贡献者

| 贡献者 | 角色与职责 |
|---|---|
| **Koa** | 项目发起人 · 产品需求定义、架构决策与最终验收 |
| **ChatGPT** | 核心模块实现、自动化测试构建与跨端打包协作 |
| **Gemini** | 系统规划、规格拆解、界面视觉探索与多代理编排 |
| **Claude** | 界面重构决策与双轴代码审查把关 |
