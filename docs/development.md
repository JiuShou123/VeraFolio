# 知隅的开发与部署

[项目首页](../README.md) · [本地运行 Web 版](../README.md#web) · [版本与下载](releases/README.md)

Web、Windows、Linux 和 Android 共用 React 19 与 Vite 前端。桌面客户端和 Android 应用由 Tauri v2 打包。独立模式使用本机 SQLite，自托管服务使用 PostgreSQL 17。

[自托管](#hub) · [模型与验算](#models) · [学科包](#packs) · [客户端打包](#build) · [增量测试](#tests)

<a id="hub"></a>
## 运行可选的 FastAPI 服务端

**已有数据库请先按[升级说明](migration.md)保留原连接和数据卷。** 以下示例用于新建本地服务。准备 Python 3.12、uv 和 Docker。保持 Web 版运行，另开 PowerShell 7.1 或更高版本的终端，在仓库根目录执行以下命令。首次启动会创建持久化数据库，后续启动请使用同一密码。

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

<a id="models"></a>
## 模型、检索与代码验算

外部模型默认关闭。[连接模型](setup.md#models)后，发送问题会授权本次请求。在学习空间里可以先点眼睛核对接收方与原文片段，也可以在「记忆与同步」撤销授权。进入「设置」→「模型与检索」可选择本地词项向量或已探测的嵌入模型。更换模型、维度或数据库后，点「重建索引」。重建完成前仍可查看原文和使用旧索引。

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

<a id="packs"></a>
## 为新学科添加练习方式

参考[学科包目录](../web/src/packs/)。在新目录的 `pack.json` 中声明课程、约定和练习视图，在技能子目录中编写 `SKILL.md`，并将子目录名列入 `skills`。重新构建前端后即可在「记忆与技能」选用。只需调整辅导方法时，在空间中点「添加 SKILL.md」即可。

<a id="build"></a>
## 构建桌面与 Android 客户端

先按[Web 版](../README.md#web)的步骤安装前端依赖，再按 [Tauri 前置条件](https://v2.tauri.app/start/prerequisites/) 准备目标平台的工具链。

- Windows x64 需要 MSVC、Windows SDK、WebView2 和 Rust MSVC。构建后可在 `web/src-tauri/target/release/` 找到 `verafolio.exe`，在 `bundle/msi/` 和 `bundle/nsis/` 找到安装包。
- Linux amd64 版使用 Ubuntu 26.04 构建，需要 Rust、WebKitGTK 4.1 和 Tauri 的 Linux 构建依赖。安装包在 `web/src-tauri/target/release/bundle/deb/`。
- Android arm64 需要 JDK、Android SDK Platform 36、Build-Tools 36.0.0、NDK 与目标架构 Rust 工具链。配置 `JAVA_HOME`、`ANDROID_HOME`、`NDK_HOME`。构建产物在 `web/src-tauri/gen/android/app/build/outputs/apk/` 下，未签名 APK 需[对齐和签名](https://developer.android.com/studio/publish/app-signing)后安装。

在仓库根目录选择对应平台的命令。

```powershell
# Windows x64
pnpm --dir web tauri build --bundles msi,nsis

# Linux amd64
pnpm --dir web tauri build --bundles deb

# Android arm64
pnpm --dir web tauri android build --apk --target aarch64
```

<a id="tests"></a>
## 按变更运行隔离测试

独立端检查需要前端依赖和浏览器。后端与 Hub 隔离用例另需 uv、Python 3.12 和 Docker。

默认复用已有结果。需要补查时，按改动选一个相关用例。只有用户明确要求时才运行完整套件。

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

## 设计与实现

- [产品需求与验收](product-requirements.md) · [领域术语](../GLOSSARY.md) · [工程约定](../AGENTS.md)
- [界面设计](../DESIGN.md) · [设计档案](../Aesthetics/README.md) · [交互图示](interactive-widgets.md)
- [三端架构](adr/0001-vite-spa-and-tauri-over-nextjs-ssr.md) · [离线存储与同步](adr/0005-local-first-clients-and-event-log-sync.md)
- [混合检索](adr/0002-postgres-hybrid-rag-over-llamaindex.md) · [向量与嵌入模型](adr/0004-pluggable-vector-and-embedding-ports.md)
- [掌握记录与验算](adr/0003-event-replay-mastery-and-sandbox-verified-variants.md) · [图解与执行轨迹](adr/0006-declarative-sandboxed-visuals-and-trace-driven-code-diagrams.md) · [学科包与学习记忆](adr/0007-subject-agnostic-core-with-pluggable-domain-packs-and-transparent-memory.md)
