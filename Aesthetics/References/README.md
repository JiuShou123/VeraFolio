# 值得再看的界面

[从空白开始](#start) · [阅读](#reading) · [检索](#sources) · [学习工具](#tools) · [主题](#themes) · [复习](#review) · [看板与日历](#plan) · [小屏反馈](#widget) · [返回目录](../README.md)

2026-12-24，在 Chrome 中打开知隅 v0.3.0 生产构建，从空白资料库开始，记录了常驻检索框、按需检索和工具归入二级页面三个阶段。早期截图仍保留当时的入口。导入的是知隅仓库公开的交互图示说明和客户端架构说明。日期由浏览器测试时钟推进，画面中的答题和计划通过界面完成。点击图片可以查看原始尺寸。

<a id="start"></a>
## 首页给第一次操作留空间

<a href="home-zh-desktop.png"><img src="home-zh-desktop.png" width="74%" alt="桌面白色首页，左侧为工作区和零条历史，中央是对话输入框"></a>
<a href="home-en-mobile.png"><img src="home-en-mobile.png" width="21%" alt="手机深色首页，右上角直接新建空间"></a>

**观察**　桌面把导航靠左放，中央的输入框能直接使用。手机收起侧栏，仍然露出新建空间。没有用假对话填满历史。

**可借用**　适合创作、笔记和检索产品。若首页主要用来处理一列紧急任务，先展示待办对象，会比居中的问候更有用。

<a id="reading"></a>
## 把原文和工具分出层次

[![英文深色精读界面，左侧长章节标题换行，中央显示正文，右侧保留原文入口](reading-en-desktop.png)](reading-en-desktop.png)

**观察**　正文和控制区有不同的字形与行距。设置和笔只占标题旁的两个位置。文件名、章节标题和检索提示都完整可读。没有模型时，右侧仍标明如何继续。

**可借用**　适用于阅读器、文档比对和代码审阅。两个对象同等重要时，可把中心换成并列视图。看看[收起两栏之后的正文](../Interactions/README.md#reading)。

<a id="sources"></a>
## 目录优先时，让搜索按需展开

| 正在阅读 | 点放大镜后 |
| --- | --- |
| [![收起文件详情和检索栏后，首章和学习工具都在屏内](reading-en-compact-desktop.png)](reading-en-compact-desktop.png) | [![检索输入框就地展开，焦点环落在输入框上](search-en-desktop.png)](search-en-desktop.png) |

**观察**　对照上面的早期界面。左栏宽 272 像素，导入、搜索和链接资料共用一行。搜索框打开后，目录向下移动，文章和右栏位置不变。文件名允许缩略，作为阅读入口的章节名仍然完整换行。点文件名可以看详情。

**可借用**　适合在一篇长文里反复切换章节。若使用者需要同时区分多个同名前缀的文件，要把文件名和路径放在更显眼的位置。搜索本身是主要任务时，应让输入框直接可用。

<a id="tools"></a>
## 把四个去处放在一个入口里

<a href="tools-en-desktop.png"><img src="tools-en-desktop.png" width="74%" alt="左下角的 Study tools 打开两列卡片，11 个章节和资料工具都完整可见"></a>
<a href="tools-zh-mobile.png"><img src="tools-zh-mobile.png" width="21%" alt="手机上的学习工具页展示四张带说明的单列卡片"></a>

**观察**　左下角的「学习工具」和「设置」上下相邻。桌面用两列区分四项任务，手机把图标移到标题左侧，为说明留出一行。打开任意一项后都能回到原来的学习位置。要查某一页时，仍然直接点目录。

**可借用**　写作工具里的排版、引用和导出也可以这样归组。判断成效时，比较[修改前后的左上角](../Anti-patterns/README.md#source-tools)，再看[手机目录滚到底](outline-end-zh-mobile.png)时是否还能导入资料、打开工具和设置。[卡片细节](../Components/README.md#tools)

<a id="themes"></a>
## 切换外观后还能接着读

| 奶油 | 玻璃 | 雪白 | 深色 |
| --- | --- | --- | --- |
| [![暖色底与深色字](reading-zh-cream-mobile.png)](reading-zh-cream-mobile.png) | [![玻璃主题下仍有实色阅读底](reading-zh-glass-mobile.png)](reading-zh-glass-mobile.png) | [![白色纸面和细灰分隔](reading-zh-snow-mobile.png)](reading-zh-snow-mobile.png) | [![石墨色底搭配浅色文字](reading-zh-dark-mobile.png)](reading-zh-dark-mobile.png) |

**观察**　先对照第一行的结尾，再找“回到原文”和“下一张”。四次切换都停在第 1 张，文字断行与按钮位置保持一致。玻璃与雪白在这张图上很接近。半透明只用于侧栏等区域，正文和手写底面始终不透明。

**可借用**　用同一段文字验证主题，内容、进度和视口保持不变。再看一眼[较长的英文标题](../Anti-patterns/README.md#titles)，把窄屏断行与配色分开判断。

<a id="review"></a>
## 回顾时先给出下一步，数字留在旁边

<a href="review-en-desktop.png"><img src="review-en-desktop.png" width="74%" alt="桌面错题本，右侧列出最先需要回顾的问题"></a>
<a href="review-zh-mobile.png"><img src="review-zh-mobile.png" width="21%" alt="手机将到期数量和开始复习放在列表前"></a>

**观察**　“开始复习”紧邻到期数量。查看分类、历史或进度都有入口，开始本轮无需逐项展开。若用户正做统计分析，汇总表应当回到主区。

<a id="plan"></a>
## 看板和日历分别回答什么问题

<a href="board-zh-desktop.png"><img src="board-zh-desktop.png" width="74%" alt="三列看板中有一项进行中的任务，已归档列表可恢复"></a>
<a href="calendar-en-mobile.png"><img src="calendar-en-mobile.png" width="21%" alt="同一天内分别显示全天任务和带时刻的复习"></a>

**观察**　桌面看板回答“进行到哪一步”，日期列表回答“哪天要做”。要追踪同一项任务，可以把[英文任务卡](../Components/task.png)上的 Trace a client request 和右图的日历条目对照，核对名称和日期。日历左侧把全天与具体时刻分开，右侧为长标题留出换行空间。

[新版桌面看板](board-zh-compact-desktop.png)采用收起详情的资料栏。比较两次截图时，先找“进行中”的任务，再找“已归档”。两次都能从看板直接恢复刚才的任务。

<a id="widget"></a>
## 小屏上让输入和反馈一起出现

<a href="widget-zh-mobile.png"><img src="widget-zh-mobile.png" width="260" alt="调节边长后，两个正方形的面积结果为 32"></a>

**观察**　边长、正方形数量和结果在同一区域。下面还留有回到原文、录题和翻页的入口。两个选项就能说清楚的关系，值得现场试一次。若结果需要等待运算，先明确标出计算状态。
