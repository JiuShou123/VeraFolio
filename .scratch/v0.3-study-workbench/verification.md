# v0.3.0 学习工作台验收记录

2026-12-24 · [范围](spec.md) · [工单索引](map.md) · [测试约定](../../AGENTS.md#测试范围)

本记录覆盖第 18 至 21 项，共 37 条验收标准。下文链接到相应的公开接口用例和实际画面。复用未变部分的有效结果，后续按改动选最少的代表场景。不同轮次有重叠，数字不累加。

生产构建从空资料库开始，通过界面导入[交互图示说明](../../docs/interactive-widgets.md)和[客户端架构说明](../../docs/adr/0001-vite-spa-and-tauri-over-nextjs-ssr.md)。桌面为 1440 × 900，手机为 Chrome 触摸模拟 360 × 800。合成资料、模拟模型和故障注入只用于隔离测试。设备与安装包另见[三端交付工单](../v0.2-full-platform-upgrade/issues/15-three-platform-packaging-and-v0.2-release.md)。

<a id="reading"></a>
## 18 · 阅读与辅导

- [阅读与选区](../../web/tests/standalone-adaptive.spec.ts)覆盖收放栏、四个主题、字号与行宽重置、手势关闭、PDF 局部放大、记忆图层和两跳证据。长对话在选区上下较宽的一侧滚动。手机键盘弹起后，末行和输入框仍能同时看到。[阅读录屏](../../Aesthetics/Interactions/README.md#reading) · [主题对照](../../Aesthetics/References/README.md#themes)
- [对话](../../web/tests/standalone-runtime.spec.ts)核对问题跳转、排队撤回、上下文占比和澄清卡片。[摘录与笔记](../../web/tests/standalone-study.spec.ts)核对接受、拒绝、继续讨论，以及已变更或排除的原文无法沿用旧建议。
- [学习工具](../../web/tests/production-products.spec.ts)复现打开播客后顶部按钮只露出 26 像素。改为[二级卡片页](../../Aesthetics/References/README.md#tools)后，用英文深色桌面和中文手机检查首尾章节、完整按钮、工具切换及返回。[键盘与草稿](../../web/tests/standalone-outputs.spec.ts)单独核对 Tab、Enter、前进后退、阅读位置及题干、标题、闪卡编辑。

<a id="planning"></a>
## 19 · 错题与计划

- [共享样例](../../tests/planning.json)与[错题和计划](../../web/tests/standalonePlan.spec.ts)核对同一时段重复练习、首个到期日、独立掌握证据、分类、手动攻克与恢复。部分排除后再恢复原页，已提交批次、记录和异议在原端与新设备上相符。英文重练能区分系统反馈和同文原文。
- [同步](../../web/tests/standaloneStorageSync.spec.ts)和[关联资料](../../web/tests/standalone-sources.spec.ts)检查同名资料独立冲刺、同一页两端离线恢复、重复投递和不同页面分别修改。两端恢复后原先会出现四道主问题，修正后得到应有的三道，各自作答仍在。
- [到期复习](../../Aesthetics/Interactions/README.md#mobile)仍可一键启动。[键盘移列与恢复](../../Aesthetics/Interactions/README.md#board)保持任务焦点。日历导出区分全天任务和定时复习，并核对稳定标识、转义、折行及归档过滤。未使用个人日历账户。

<a id="models"></a>
## 20 · 模型与用量

- [服务端模型请求](../../tests/test_runtime.py)和[客户端流式交互](../../web/tests/standalone-runtime.spec.ts)分别模拟首个输出前的故障、流中断、冷却、额度耗尽、缺字段及截断工具调用。开始输出后只允许同一模型继续。每次续写重新核对预览、接收方和授权，撤回后停止发送。
- [学习请求](../../tests/test_study.py)和[解析](../../web/tests/standalone-insights.spec.ts)覆盖选段、笔记和图解的续写边界。无效工具最多纠正一次。历史中的推理片段与提供方要求的重放状态分开，数值用量记录不含提示词、回答或密钥。
- 检查中英文界面的模型顺序、恢复选项和中断提示。[手机模型设置](evidence/providers-zh-light-mobile.png)使用空配置。故障由测试提供方触发，未调用真实付费模型。

<a id="sources"></a>
## 21 · 检索、资料与诊断

- [KnowledgeVault](../../tests/test_vault.py)与[LocalVault](../../web/tests/standalone-retrieval.spec.ts)验证先选有效章节、再取正文和有限预览。模型重排不可用时保留原分数，改写超时沿用原查询，评估报告记录实际结果。原生预览、插图和音视频通过附件接口读取。[原生存储](../../web/src-tauri/tests/native_vault.rs)覆盖中断、提交失败与重新打开。
- [媒体](../../web/tests/standalone-media.spec.ts)与[共享媒体样例](../../tests/media_sync.json)核对字幕定位、时间笔记、分集和授权。可获得播放时钟时自动跟随，B 站嵌入页按手选字幕跳转。无语音依赖仍可导出脚本。[就绪页](evidence/readiness-en-dark-desktop.png)按输出语言提示所需语音包。
- [服务端组卷](../../tests/test_outputs.py)和[本地练习](../../web/tests/standalone-recall.spec.ts)曾从样式和图示源码取题。两端各用一个混合正文样例复验，保留公式、交互组件和原文偏移。[播客引文对照](../../Aesthetics/Anti-patterns/README.md#quotes)
- [关联来源与只读论文检索](../../tests/test_sources.py)核对来源授权、内容散列、删除、重启恢复和空间隔离。检索结果不自动入库。新作答和冲刺记录不再保存自动生成的文件标题，已有外部归档保持原状。
- [CLI](../../tests/test_cli.py)核对诊断脱敏与每行一个 JSON 事件。实际离线 `doctor` 返回存储、沙箱就绪，模型检查跳过。`run` 使用公开项目文档核对出处。在线探测采用测试端点。

## Standards

按 [AGENTS.md](../../AGENTS.md)、[DESIGN.md](../../DESIGN.md) 和 Ponytail 独立检查。已处理原生附件读写与中断恢复、异常媒体事件、自动标题、同名资料、原始代码误作题干及选区遮挡。上述发现中的严重和主要问题均已修复。

## Spec

独立对照[四项工单](map.md)复核。页级更新、续写授权、按语言检查语音包、局部排除后的交卷记录和更正提示均有受影响用例。上述范围内没有未解决的严重或主要问题。此结论不延伸到第三方在线服务可用性或未执行的设备场景。
