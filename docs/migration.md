# 升级到 VeraFolio · 知隅

## 保留本机资料

- **Web** 使用原浏览器配置和同一来源，协议、主机名和端口都要一致。关闭旧标签页再打开新版。更换来源或设备前，在原独立工作台的「同步」中导出全部空间。归档未加密，密钥、设备偏好和本机目录授权需单独设置。
- **Windows 和 Android** 保留应用数据，使用原用户安装更新。Android 正式版需沿用发布证书。不要卸载、清除数据或手动改名 SQLite 文件。新版会在原位置打开旧库，保留恢复日志、笔迹、媒体、目录关联、设备标识和同步历史。v0.1.0 客户端的服务端学习记录仍在原 Hub，更新后请连接同一服务。
- **中断或冲突** 先关闭旧版，再重试。如果同一位置有新旧两个数据库，打开操作会停止。分别保留两个完整副本及其日志，在隔离配置中逐一确认空间、附件和最近作答，确认原位置只留目标库后再打开。不要以空库覆盖旧库。
- **离线备份** 可直接导入旧版 ZIP。两代格式共用 SHA-256 校验与空间冲突确认。先核对目标空间，再确认合并。远端同步仍沿用原事件和文件摘要。恢复后，先检查最近一次提交和一份带图资料，再同步其他设备。

## 升级已有 Hub

1. 备份 PostgreSQL，记录原 Compose 项目名、卷名、数据库名和角色名。原数据库仍在运行时直接沿用连接，无需另建实例。使用 Compose 重新启动时，设置 `COMPOSE_PROJECT_NAME` 为原项目名，确认原卷为 `<原项目名>_study`。不要删除卷或对同一卷同时启动两个数据库进程。
2. 在本机私有配置或部署平台中，把 `OPENMIND_*` 的前缀改为 `VERAFOLIO_*`，保留各项的值，尤其是完整的 `VERAFOLIO_DATABASE_URL`。保留原主机、端口、角色、密码和库名。Compose 设置 `VERAFOLIO_DB_USER`、`VERAFOLIO_DB_NAME` 为原值，旧版默认均为 `openmind`。沿用端口和密码，将它们分别配置到 `VERAFOLIO_DB_PORT`、`VERAFOLIO_DB_PASSWORD`。不要打印连接串或把密钥写入仓库。
3. 将单用户令牌变量 `ACCESS_TOKEN` 改为 `VERAFOLIO_ACCESS_TOKEN`，值不变。为防升级时失去访问控制，旧令牌变量仍有效，新变量非空时优先。使用 `uv sync --locked` 更新依赖，启动命令改为 `uv run --locked python -m verafolio`。旧脚本中的包导入也改为 `verafolio`。
4. 使用原浏览器来源和服务地址验证授权、旧空间及最近一次作答。若出现空列表，先停写并核对原连接与卷名。Qdrant 继续连接原端点。若同一空间的同一版本出现两个集合，请先分别备份，确认保留的版本后再重试。

## Upgrading an existing installation

Keep the same browser profile and origin, or update the native app in place. Keep the original Android certificate. Close older clients first. Both backup formats use the same verification and merge checks. If two databases are detected, back up both before resolving the conflict and reopening the app.

For a Hub upgrade, back up PostgreSQL. Keep the original Compose project, volume, role and database. Change only the environment variable names as shown above. Keep the connection string and credentials private. Run `uv sync --locked`, then `uv run --locked python -m verafolio`. Confirm that the latest submission is visible before resuming sync.

## 兼容标识清单

以下路径均相对于仓库根目录。测试中的旧值用于模拟升级。删除这些样例会让相应的兼容性回归失去覆盖。

| 保留项 | 实现与验证位置 | 移除后的影响 |
|---|---|---|
| `local.openmind.workbench` | `web/src-tauri/tauri.conf.json`、`web/src-tauri/gen/android/app/build.gradle.kts`、同一模块的 `src/main/java/MainActivity.kt` | Android 无法原位升级或加载原生入口，Windows 也会切换应用数据目录。 |
| `openmind.db`、旧 IndexedDB 配置名、旧偏好与主题键 | `web/src-tauri/src/lib.rs`、`web/src/persistence.ts`、`web/public/appearance.js`。验证见 `web/src-tauri/tests/native_vault.rs` 和 `web/tests/standalone-migration.spec.ts` | 旧 SQLite、OPFS、IndexedDB、草稿、连接、会话令牌、主题和语言将无法按原位置读取。 |
| `.openmind.zip` 中的 `openmind-1` | `web/src/workspaceZip.ts`、`web/tests/standaloneArchive.spec.ts` | 旧版归档无法导入。 |
| `openmind_` 集合前缀 | `verafolio/vectors.py`、`web/src/vectorStores.ts`、`tests/test_tutor.py`、`web/tests/standalone-retrieval.spec.ts` | 已发布的旧向量索引无法检索或清理。 |
| `openmind-` 图示代码块 | `verafolio/study.py`、`web/src/study.ts`、`web/src/Tutor.tsx`、`tests/test_study.py`、`web/tests/standalone-study.spec.ts` | 历史讲义和回答的图示会被当成普通文字。重写原文会改变引用位置和指纹。 |
| 本文及[迁移验收记录](../.scratch/v0.2-full-platform-upgrade/issues/22-verafolio-project-migration.md) | 本文对照旧配置、旧库名和兼容标识，验收记录保留旧包名与旧备份扩展名。 | 现有部署者无法据此核对数据卷、安装身份和备份来源。 |
