<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/dark-full.png" />
  <img src="docs/assets/brand/color-full.png" width="480" alt="VeraFolio · 知隅" />
</picture>

<h1>VeraFolio · 知隅</h1>

<p><strong>举一隅而以三隅反 · Evidence-grounded adaptive study workbench</strong></p>
<p>导入自己的讲义，边读边批注。交卷后，从错题回到原文，再用新题检验理解。</p>

<p>
  <a href="#quick-start">运行开发版</a> ·
  <a href="#interface-preview">界面预览</a> ·
  <a href="#client-downloads">客户端下载</a> ·
  <a href="#bank">11408 题库</a> ·
  <a href="#sync">备份与同步</a> ·
  <a href="#english">English</a>
</p>

</div>

| 版本 | 适合谁 | 入口 |
|---|---|---|
| **v0.2.0 开发版**（`main`，尚未发布） | 想离线学习，或体验下方截图中的新工作台 | [从源码启动 Web 版](#quick-start) · [自行构建 Windows 和 Android 客户端](#build) |
| **v0.1.0 已发布** | 已有配套服务端，需要 Windows 或 Android 客户端 | [下载历史版本](#client-downloads) · [配套服务端说明](https://github.com/Koala-No/VeraFolio/blob/v0.1.0/README.md#快速开始) |

<a id="english"></a>
**English quick start** · To study offline with your own notes, use the unreleased v0.2.0 workbench on `main`. Install Git, Node.js 24 and pnpm 12.15.0, then [run the commands below](#quick-start). Open the avatar menu and set **界面语言** to English. Try **Quiz now** in the sample chapter. The [v0.1.0 downloads](#client-downloads) require a backend and still display the previous app name.

If upgrading, [keep the existing vault and Hub database](docs/migration.md). From the v0.2.0 standalone workbench, export a `.verafolio.zip` from **Sync** before switching devices. Both archive generations can be imported.

<a id="quick-start"></a>
## 从源码启动独立工作台

准备 Git、Node.js 24 和 pnpm 12.15.0。首次下载源码和安装依赖需要联网，独立学习无需 Python、Docker 或模型密钥。

```sh
git clone https://github.com/Koala-No/VeraFolio.git
cd VeraFolio
pnpm --dir web install --frozen-lockfile
pnpm --dir web dev
```

打开 [本地工作台](http://127.0.0.1:5173/)。保留运行 Vite 的终端，断开外网后也能继续学习。下次在仓库根目录运行 `pnpm --dir web dev`，用同一浏览器和地址打开工作台。清除站点数据前请先[导出学习空间](#sync)。

<a id="key-capabilities"></a>
### 试一次离线测验

1. 打开内置的「栈与队列」示例，选择「直接测」。答题时工作台会暂时隐藏讲义和原文。
2. 逐题点选，也可以在「批量作答」里输入 `A, B?, ?, 跳, D`。`B?` 表示选 B 但不确定，`?` 表示不会，`跳` 表示跳过。
3. 选择「确认交卷」，从「交卷摘要」进入错题。点「补弱」回看原文、查看提示或做变式练习。掌握账本会区分借助提示完成和独立答对。

换成自己的资料时，点「新建空间」，填写学科与章节，选择「创建并进入」。在「资料与目录」中粘贴文字或选择文件，核对学习范围，排除无需复习的页。支持 PDF、Word（DOCX）、PowerPoint（PPTX）、Excel（XLSX）、Markdown、EPUB、思维导图（XMind、MM、OPML）和图片（PNG、JPEG、WebP）。

<a id="interface-preview"></a>
## 工作台预览

以下是 v0.2.0 开发版在 Chrome 中的实拍。桌面左栏选章节，中间阅读和手写批注，右栏对照原文或逐步演示队列变化。手机上通过「资料与目录」「学习主区」「证据与账本」切换。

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

查看原图 · [浅色桌面](docs/assets/desktop-workbench.png) · [浅色手机](docs/assets/mobile-workbench.png) · [深色桌面](docs/assets/desktop-workbench-dark.png) · [深色手机](docs/assets/mobile-workbench-dark.png)

点击右上角或资料栏底部的头像进入[个人中心](docs/assets/desktop-profile.png)，可分别设置界面语言和模型输出语言。在[外观](docs/assets/desktop-appearance.png)中选择浅色、深色或跟随系统。要查找某个选项，可直接搜索「嵌入模型」并按回车。

<a id="client-downloads"></a>
## 下载 v0.1.0 客户端

**这些客户端需要连接配套的 FastAPI 与 PostgreSQL 服务端。** 附件已更名，程序内容未变，安装后仍显示旧名称。请在 [v0.1.0 发布页](https://github.com/Koala-No/VeraFolio/releases/tag/v0.1.0) 核对 SHA-256。

| 平台 | 下载 |
|---|---|
| Windows x64 安装版（NSIS，未签名） | [VeraFolio_0.1.0_x64-setup.exe](https://github.com/Koala-No/VeraFolio/releases/download/v0.1.0/VeraFolio_0.1.0_x64-setup.exe) |
| Windows x64 便携版 | [verafolio.exe](https://github.com/Koala-No/VeraFolio/releases/download/v0.1.0/verafolio.exe) |
| Android arm64-v8a（已签名） | [VeraFolio_0.1.0_android-arm64.apk](https://github.com/Koala-No/VeraFolio/releases/download/v0.1.0/VeraFolio_0.1.0_android-arm64.apk) |

<a id="bank"></a>
## 可选题库 · 11408 考研

下载 [VeraFolio-11408-MD-v2.zip](https://github.com/Koala-No/VeraFolio/releases/download/bank-11408-v2.0/VeraFolio-11408-MD-v2.zip)，可直接阅读 Markdown，或在 **v0.2.0 开发版**中练习。应用不会自动下载题库。来源、许可和校验值见[题库发布页](https://github.com/Koala-No/VeraFolio/releases/tag/bank-11408-v2.0)。

1. 解压题库，保留 `_assets` 目录及原有文件结构。
2. 在本地独立模式下打开「设置 → 记忆与技能」，将「学科包」设为「11408 考研」。
3. 切换到「先学后测」，在「11408 考研」下展开「使用示例题 · 打开本机题库」，选择包含 `_assets` 的 Obsidian-v2 或 DeepTutor-v2 题库根目录。

自备题库请参照[单题 Markdown 题卡示例](web/src/packs/11408/examples/q001.md)，一题一个文件。整卷 Markdown 不会自动拆题。要恢复已提交的练习与批注，请重新选择原题库，保留题卡的父目录、文件名、科目、题干和材料。

题库共 5,206 张题卡，涵盖 408、数学一、英语一和政治。4,078 张附有全部或部分答案。题库中有 2,297 张暂停使用，其余 2,909 张仅供练习。全部题卡均按未核验处理，不计入掌握证据。

<a id="sync"></a>
## 备份与同步

在 v0.2.0 独立模式下，点击头像进入「同步」。第一次同步前，建议先导出一份 `.verafolio.zip` 归档。旧版备份可直接导入，详见[升级与数据保留](docs/migration.md)。在线同步会合并全部空间的原文件、学习记录和删除操作。

- 在「**离线归档**」中勾选空间，点「导出所选空间」，在另一台设备上选择「导入归档」。归档包含原文件和学习历史，不含设置与密钥。文件未加密，解压后上限为 256 MB。
- 选择 **WebDAV 或 S3**，输入自己的 HTTPS 文件夹或存储桶地址和凭据。S3 还需填写区域，R2 填 `auto`。网页端需允许跨域请求。点「检查读写并保存」，再点「立即同步」。
- 在 **FastAPI Sync Hub** 中填写同步中心地址和所需令牌，点「同步全部空间」。同页的「连接设置」会切换到服务端的独立空间，本机资料仍留在设备上。

<a id="system-architecture"></a>
## 开发与部署

Web、Windows 和 Android 共用 React 19 与 Vite 前端。Windows 和 Android 由 Tauri v2 打包。独立模式使用本机 SQLite，自托管服务使用 PostgreSQL 17。以下说明适用于 `main`。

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

外部模型默认关闭。需要辅导时，先核对服务商和待发送的原文片段，再按空间授权。点头像进入「中间件」可选择本地词项向量或已探测的嵌入模型。更换模型、维度或数据库后，点「重建索引」。重建完成前仍可查看原文和使用旧索引。

| 服务端选项 | 配置 |
|---|---|
| 本机演示 | `VERAFOLIO_FAKE_LLM` 设为 `1`，或设为 `fail_once` 验证断流恢复。接入真实模型前先移除此变量。 |
| 兼容 OpenAI 的模型 | `VERAFOLIO_LLM_BASE_URL`、`VERAFOLIO_LLM_MODEL`、`VERAFOLIO_LLM_API_KEY` |
| 嵌入模型 | `VERAFOLIO_EMBEDDING_BASE_URL`、`VERAFOLIO_EMBEDDING_MODEL`、`VERAFOLIO_EMBEDDING_API_KEY` |
| Qdrant | `VERAFOLIO_QDRANT_BASE_URL` 和可选的 `VERAFOLIO_QDRANT_API_KEY`。保留旧端点访问权限直至旧索引清理完成。 |

在「证据与图示」打开代码执行轨迹图。离线示例支持逐行 Python 赋值、整数数组和 `Node(值)`。服务端通过禁用网络的 Docker 沙箱运行 Python 或编译带 `main` 的 C/C++ 程序。原生程序从标准输入读取空格分隔的整数，建议每行只写一条语句，便于观察栈帧、数组和指针。

在仓库根目录构建并测试沙箱。

```powershell
docker build -t verafolio-verifier:2 verifier
$env:VERAFOLIO_TEST_DOCKER = '1'
uv run --locked pytest tests/test_sandbox.py tests/test_trace.py -q
```

</details>

<a id="build"></a>
<details>
<summary><strong>构建 Windows 与 Android 客户端</strong></summary>

先按[独立工作台](#quick-start)的步骤安装前端依赖，再按 [Tauri 前置条件](https://v2.tauri.app/start/prerequisites/) 准备目标平台的工具链。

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
<summary><strong>运行隔离测试</strong></summary>

安装前端依赖，准备 uv、Python 3.12、Docker 和 Chrome。测试脚本会构建验算镜像，创建临时 pgvector 数据库，分配随机端口并在退出时清理测试容器。

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
uv run --locked scripts/check.py all
```

将 `all` 改为 `backend`、`web` 或 `golden` 可单独运行对应套件。使用 Playwright 内置 Chromium 时，先运行 `pnpm --dir web exec playwright install chromium --only-shell` 并省略 `PLAYWRIGHT_CHANNEL`。

</details>

## 项目文档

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
