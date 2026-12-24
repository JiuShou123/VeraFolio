# VeraFolio · 知隅版本沿革

[版本与下载](releases/README.md) · [升级与数据保留](migration.md) · [使用指南](v0.3-study-guide.md)

第二版与第三版合并为 [v0.3.0](releases/v0.3.0.md) 发布。第二版没有单独的安装包。合并版涵盖[第二版](../.scratch/v0.2-full-platform-upgrade/spec.md)的 #01 至 #17、已完成的 #22 迁移，以及[第三版](../.scratch/v0.3-study-workbench/spec.md)的 #18 至 #21。[发布验收](../.scratch/v0.2-full-platform-upgrade/issues/15-three-platform-packaging-and-v0.2-release.md)包括生产构建实测、Windows 和 Android 端到端检查、工程规范审查和需求审查。

英文适配仅限界面。切换界面语言时保留学习资料、题目、讲义和生成结果的原文。README、用户指南和发布说明只提供中文版。

## 里程碑

| 版本 | 进度 | 范围 |
|---|---|---|
| **[v0.1.0](releases/v0.1.0.md)** | **已发布** | 首次发布 Web、Windows `.exe` 和 Android `.apk`。三栏学习界面适用于不同学科，支持批量答题（`BatchAnswerSheet`）、`LearningLedger` 事件确定性回放、教材约定冲突（`ConventionConflict`）和题目异议（`Dispute`）处理、Docker 核验沙箱（`VerificationSandbox`）及外发授权（`OutboundConsent`）。 |
| **第二版** | **18 项，合入 v0.3.0** | 见下方[第二版范围](#第二版范围)。 |
| **[v0.3.0](releases/v0.3.0.md)** | **已发布，共 22 项** | 在第二版 18 项工作的基础上，增加[阅读与辅导、错题复习与计划、模型可靠性与用量、检索与来源诊断](../.scratch/v0.3-study-workbench/spec.md)。 |

## 第二版范围

1. **本地主库 `LocalVault`**。Web 使用 `wa-sqlite` 和 OPFS，Windows 与 Android 使用 `tauri-plugin-sql` 存储 SQLite 数据。三端都能独立离线学习。需要调用模型时，学习者可使用自己的 API 密钥。Python 和 TypeScript 的 `LearningLedger` 回放结果须一致。
2. **跨设备同步**。`SyncEnvelope` 按混合逻辑时钟（HLC）记录事件，文件按 `SHA-256` 去重。可通过 FastAPI 同步服务、自行配置的 WebDAV 或 S3 兼容存储（坚果云、Nextcloud、R2）同步，也可导入和导出 `.verafolio.zip` 归档。
3. **个人资料与设置**。从侧栏查看 `ReadinessMatrix`，分别设置主模型和任务模型，选择向量库与嵌入模型，或使用本地方案。保存前检查连接。界面语言（`zh-CN` / `en-US`）和模型输出语言分别设置。
4. **资料导入**。显示 PDF、DOCX、PPTX、XLSX、Markdown、思维导图（`.xmind`、`.mm`、`.opml`）、PNG、JPG 及扫描件的处理进度。支持 OCR，外发给视觉模型前可预览内容。按 `SHA-256` 保存插图，用 `WorkspaceManifest` 核对清单。可单独移除导入失败的文件，也可用原图练习（`VisualPractice`）。Windows 按内容哈希同步关联文件夹和 Obsidian 笔记库。
5. **手写、追问与复习**。用 `PointerEvents` 记录原文批注（`InkLayer`）和演算草稿（`Scratchpad`），可请求诊断手写步骤。选中文本后可追问（`MicroTutorThread`）或朗读。`StudySummary` 先列提纲，原文变化时提醒。支持按需出题（`GeneratedQuiz`），并从摘要、错题或标记为不确定的作答生成 `FlashcardDeck`，导出为 Anki `.apkg` 或 TSV。
6. **交互图解与代码轨迹**。`InteractiveWidget` 支持 SVG、Mermaid、Chart.js、GeoGebra 和带 `postMessage` 追问的沙箱 HTML。`ExecutionTraceDiagram` 在沙箱中记录链表、树、图和栈的执行步骤。
7. **学科包与主动辅导**。按 `agentskills.io` 的 `SKILL.md` 规范加载 11408 和国考 `DomainPack`，国考题库支持 `Obsidian-v2` 与 `DeepTutor-v2`。学习者可查看和编辑三层 `LearnerMemory`。`ProactiveBrief` 根据学习记录决定何时提醒。
8. **工作台**。首次启动时内容为空。导入后可浏览资料、复用已缓存的解析。升级时按[迁移指南](migration.md)保留已有数据。
