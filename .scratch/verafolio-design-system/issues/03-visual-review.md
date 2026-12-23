# UI-03 实拍审查与项目设计技能

**What to build:** 从一条命令启动工作台和画廊，生成可追溯的实拍记录。把[共同规格](../spec.md)与审查方法写入团队可复用的项目技能。

**Blocked by:** 02

**Status:** wontfix

[六阶段计划](../spec.md)已停止，本项未执行，未通过验收。改版由[主线 17](../../v0.2-full-platform-upgrade/issues/17-verafolio-workbench-redesign.md) 单独推进。以下验收项仅供追溯。

## Acceptance Criteria

- [ ] `web/scripts/visual-capture.mjs` 使用 Playwright 和 Chrome 驱动真实界面，以合成资料复现空态、精读、批量答题、设置与就绪度、手写、错误提示及组件画廊。在浅色与深色分别拍摄 1440x900、360x800，至少覆盖七类状态的全部四种组合，长页面分段拍清，补充分辨中英文的文件名与清单。场景未就绪或缺图时明确失败。结果存入 `.scratch/visual-review/<timestamp>/`，原始批次不进版本库。
- [ ] 支持 Android 真机或模拟器通过 `adb exec-out screencap -p` 采集并标明来源，打包后的实机记录随主线 15 验证。浏览器移动视口与设备证据分开标识。
- [ ] `docs/design/visual-review-protocol.md` 的 12 步依次覆盖确定范围、准备合成数据、启动、设定矩阵、实际操作、确认就绪、截图编目、逐图查看、动态交互检查、记录缺陷、修复复拍、核对结论。14 项检查覆盖遮挡、溢出、滚动、间距、视觉重心、图文对齐、嵌套圆角、双主题对比、状态可辨性、焦点、触控、安全区、动效跳变、空态与错误恢复。
- [ ] `.agents/skills/verafolio-design/SKILL.md` 是 Codex、Claude Code、Gemini 共用入口，`AGENTS.md` 明确指向它。内容涵盖审美原则、材质、主题变量、公共组件复用、图标、动效、12 步检查和档案路径。不得把脚本成功当作视觉验收。
- [ ] 建立 `docs/design/taste-vault/` 的 `PREFERENCES.md`、`FEEDBACK-LOG.md` 及 references、good-cases、anti-patterns、baselines 索引。只记录真实反馈及日期，明确区分用户确认与自行检查。长期确认的原则同步到偏好和技能，临时单页指令细节仅保留在对应工单。
- [ ] 实跑完整矩阵并逐张看图，给出每张图的结论与修复复拍记录。确认三种工具共用的路径、画廊路径和文档中的命令可用。
