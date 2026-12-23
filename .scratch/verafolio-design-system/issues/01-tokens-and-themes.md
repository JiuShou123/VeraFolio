# UI-01 双主题与设计变量

**What to build:** 让学生能在工作台切换浅色、深色与低功耗纯色材质，重开后首帧沿用选择。按[共同规格](../spec.md)分拆样式，让业务页面通过语义变量取得一致的外观。

**Blocked by:** None

**Status:** wontfix

[六阶段计划](../spec.md)已停止，本项实现中断，未通过验收。改版由[主线 17](../../v0.2-full-platform-upgrade/issues/17-verafolio-workbench-redesign.md) 单独推进。以下验收项仅供追溯。

## Acceptance Criteria

- [ ] 更新 `DESIGN.md` 和 `docs/design/` 下的 `tokens.md`、`iconography.md`、`components.md`、`motion-and-interaction.md`、`visual-review-protocol.md`。规范覆盖 15 个领域，清楚区分当期可用项与后续阶段交付。
- [ ] 将 `web/src/styles.css` 拆入 `web/src/styles/` 的 `tokens.primitives.css`、`tokens.semantic.css`、`motion.css`、`base.css` 和 `workbench.css` 等职责明确的文件。原子值经语义层映射到组件，业务层不直接取原子色值。避免重复定义和尾部覆盖。
- [ ] 按画布、阅读、导航、凹槽或抬升面、边框、主次文字顺序，浅色采用 `#FAFAF9 #FFFFFF #F4F4F2 #ECECE8 #E5E5E0 #131C2E #57534E`。深色采用 `#0B0F17 #111827 #161F30 #1E293B`、9% 白边和 6% 白色顶缘高光、`#F3F4F6 #9CA3AF`。钴蓝、青玉、暖金、朱红的浅色与深色分别为 `#1D4ED8/#60A5FA`、`#0F766E/#34D399`、`#B45309/#FBBF24`、`#B91C1C/#F87171`。按实际背景检查对比度。
- [ ] 本机字体栈用 Noto Serif SC、Songti SC、Georgia 作章节标题与品牌标语，Inter、PingFang SC、Microsoft YaHei UI、Segoe UI 作正文与控件，JetBrains Mono、Cascadia Mono、Consolas 作等宽内容，均有通用后备字体。标注、次级控件、常规控件、精读、卡片标题分别为 12、13、14、15.5、18px，章标题 22 至 24px。精读行高 1.78、字距 0.01em、限宽 740px，题号、计时与掌握率采用等宽数字，宽公式仅在本块内横向滚动。
- [ ] 4px 间距网格至 48px，卡片桌面和移动内距分别 20px 与 16px，紧凑区 8 至 12px。圆角 6、8、12、16、9999px，贴合嵌套时内角取外角减内距且至少 4px。E0 至 E3 对应平面、细边轻影、双影高光、模态暗幕。
- [ ] 阅读、答题、手写全实色。导航使用 85% 表面、16px 模糊、160% 饱和与 1px 内高光，临时面板使用 24px 模糊、180% 饱和与边缘高光。无滤镜支持、降低透明度偏好、低功耗设置均降为实色。切换两种主题无闪烁并正确展示已批准字标。
- [ ] 按压、微切换、展开、大面板进入时长依次 100、160、240、320ms，退出用进入的 75%。进入、滑移、轻微回弹曲线分别为 `cubic-bezier(0.16,1,0.3,1)`、`cubic-bezier(0.4,0,0.2,1)`、`cubic-bezier(0.34,1.4,0.64,1)`。主要动画只改变变换和透明度，禁止宽高动画，菜单或弹窗位移至多 8px。支持减少动效。
- [ ] 在 `scripts/check.py web` 接入轻量静态检查，递归拦截非变量 CSS 和 TSX 新增裸十六进制颜色、裸圆角、可由样式表表达的内联样式，验证阻断与正常通过。按共同规格测试切换、重开、降级与双语，逐张审查实拍并复拍修正。
