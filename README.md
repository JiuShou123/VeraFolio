# OpenMind

进入首页即可阅读 408 数据结构「栈与队列」的四张讲解卡。先学后测在末卡确认后打开五道单选题，直接测则立即显示题目。可在学习空间旁点加号，创建其他学科和章节。每个空间分别保存学习模式和阅读卡位。

当前样例使用自编的《OpenMind 数据结构讲义》。新空间初始为空。测验已支持选项操作和题号跳转，暂未接入交卷、评分和草稿恢复。

## 准备

在仓库根目录使用 uv、Python 3.12、Node 24、pnpm 和运行中的 Docker。以下命令适用于 PowerShell。

```powershell
uv sync --locked
pnpm --dir web install --frozen-lockfile
```

## 隔离验证

已安装 Google Chrome 时可直接使用本机浏览器。若使用 Playwright 自带的 Chromium，先运行 `pnpm --dir web exec playwright install chromium --only-shell` 并省略下面的频道设置。

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
uv run --locked scripts/check.py
```

每次运行会创建独立的 `pgvector/pgvector:pg17` 容器，随机分配本地数据库、API 和 Web 端口，在退出时移除本次容器。不同工作树可并行执行。后端 HTTP 和 SSE 用例分别使用临时数据库。前端先执行 TypeScript 检查和 Vite 构建，再以 Playwright 访问构建产物和真实 API，覆盖 1440 × 900 与 360 × 800。布局截图保存在 `web/test-results/`。

单独运行可在命令末尾加 `backend` 或 `web`。测试启动器自动设置 `OPENMIND_TEST_DATABASE_URL`，不需要开发库凭据。

## 本地开发

在本地设置独立的数据库密码，建议使用密码管理器生成仅含字母和数字的值，以便在连接地址中直接使用。相同工作树再次启动时应使用原密码。下面的开发库使用持久卷，和上述临时测试库分开。

```powershell
$env:OPENMIND_DB_PASSWORD = Read-Host '本地数据库密码' -MaskInput
$env:OPENMIND_DB_PORT = '55432'
docker compose up -d --wait db
$env:OPENMIND_DATABASE_URL = "postgresql://openmind:${env:OPENMIND_DB_PASSWORD}@127.0.0.1:${env:OPENMIND_DB_PORT}/openmind"
uv run --locked python -m openmind
```

在另一终端运行 `pnpm --dir web dev` 后打开 [工作台](http://127.0.0.1:5173/)。[FastAPI 文档](http://127.0.0.1:8000/docs) 提供空间、模式、讲解卡和 SSE 接口。验证静态构建时，可依次使用 `pnpm --dir web build` 和 `pnpm --dir web exec vite preview`。

并行开发时，给每个工作树分配不同的 `COMPOSE_PROJECT_NAME` 和 `OPENMIND_DB_PORT`。两终端的 `OPENMIND_API_PORT` 需一致，默认值为 8000。前端的 `OPENMIND_WEB_PORT` 默认值为 5173。结束后关闭两个进程，再在原数据库终端执行 `docker compose down`，保留开发数据卷。
