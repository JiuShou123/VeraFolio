# UI-02 公共组件与开发画廊

**What to build:** 在 `web/src/ui/` 建立可被业务直接复用的组件，在同一画廊用真实交互检查外观、状态和键盘行为。遵循[共同规格](../spec.md)。

**Blocked by:** 01

**Status:** wontfix

[六阶段计划](../spec.md)已停止，本项未执行，未通过验收。改版由[主线 17](../../v0.2-full-platform-upgrade/issues/17-verafolio-workbench-redesign.md) 单独推进。以下验收项仅供追溯。

## Acceptance Criteria

- [ ] 交付 14 组组件并在 `docs/design/components.md` 记录实际属性、语义和使用场合。分组为 Button 与 IconButton、Input 与 Textarea、Select 与 Switch、Badge 与 StatusPill、Card 与 Surface、Tabs 与 SegmentedControl、Dialog 与 Drawer、Popover 与 ContextMenu、CommandPalette、Accordion 与 Collapsible、Skeleton、EmptyState、Toast、Icon。保留原生语义，避免无实质行为的透传层。
- [ ] Lucide 图标统一 1.75 线宽，徽章、按钮、导航分别为 14、16、18px。导入、搜索、同步、设置、手写、证据、账本、异议和主题分别映射 Upload、Search、RefreshCw、Settings、PenTool、BookOpenCheck、BarChart3、Flag、Moon 或 Sun。更新图标表，不用表情符号代替图标。折叠箭头旋转 180 度，同步和勾选有克制的状态反馈。装饰图标不重复朗读，纯图标按钮有可访问名称。
- [ ] 分段控件有随选择滑动的指示器。临时面板按第三级材质与降级规则渲染。验证方向键、Tab、确认、逐层 Esc 退出、焦点恢复与减少动效。禁用、加载和错误状态可被辅助技术识别，触控无需悬停。
- [ ] 用现有 Vite 提供仅开发与测试可访问的 `web/gallery.html` 和 `web/src/gallery/`，不引入独立构建系统或重型动效依赖。验证生产包不包含画廊。对每个组件呈现默认、悬停、聚焦、按下、禁用、加载、错误、空白八态，组合示例承载上下文状态，覆盖超长双语内容。
- [ ] 用 Playwright 实际操作画廊，覆盖双主题和双视口，核对每一组的状态图与交互，修复后复拍。记录 `shortcut: 内建 Vite 画廊覆盖单人及 AI 审查，多团队对外发布设计系统时再升级 Storybook`。
