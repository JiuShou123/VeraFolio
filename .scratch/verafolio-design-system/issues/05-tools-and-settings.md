# UI-05 二级工具与设置

**What to build:** 将学生在学习过程中使用的辅助工具和管理界面迁移至同一组件体系。按[共同规格](../spec.md)保持离线、授权、原生输入和数据契约。

**Blocked by:** 04

**Status:** wontfix

[六阶段计划](../spec.md)已停止，本项未执行，未通过验收。改版由[主线 17](../../v0.2-full-platform-upgrade/issues/17-verafolio-workbench-redesign.md) 单独推进。以下验收项仅供追溯。

## Acceptance Criteria

- [ ] 左下与右上两处入口打开同一可收起抽屉，保留 32px 图形和至少 44px 触控区。个人设置、ReadinessMatrix、中间件探测、技能、关于、语言与主题均可达。验证键盘和系统返回关闭抽屉，焦点回到触发处。
- [ ] 同步中心保留本地、Hub、WebDAV、S3 和归档路径，连接、待同步、冲突、失败和恢复信息清晰。多格式资料逐文件展示读取、解析、提取插图、切块、向量化和就绪进度，保留错误重试、移除、扫描与文件夹操作。不可绕过 OutboundConsent 或暴露凭据。
- [ ] InkLayer 与 Scratchpad 工具栏在文档流内，笔、荧光笔、橡皮、滚动、手指开关、撤销、重做、清空和步骤诊断操作清楚。验证笔压、防误触、触控滚动、重复操作不误清空、授权及保存恢复。局部笔迹提交低于 50ms，画布全实色。
- [ ] 统一 InteractiveWidget、ExecutionTraceDiagram 步进与重置、VisualPractice、MicroTutorThread、StudySummary、GeneratedQuiz、FlashcardDeck 导出、11408 与国考 DomainPack、L1/L2/L3 LearnerMemory、可关闭的 ProactiveBrief。保留沙箱边界和领域插件隔离。
- [ ] 全站按钮、表单、徽章、空态、错误态、骨架和提示复用公共组件。验证 360px 双语长内容、至少 44px 触控区、安全区、软键盘与无障碍焦点。保留独立模式、Hub 和同步回归，按 Seam 5 实操上述工具，跑完整矩阵并补拍迁移界面，逐张审查、修复复拍。
