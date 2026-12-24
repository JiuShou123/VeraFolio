# 审美笔记

把这个目录单独复制到另一个项目，图片、录屏和页间链接仍能打开。第一组素材取自 VeraFolio 知隅 v0.3.0。以后加入别的产品时，沿用问题和判断方法，保留各自的视觉语言。

[个人偏好](Preferences.md)　[设计原则](Principles.md)　[参考界面](References/README.md)　[反例](Anti-patterns/README.md)　[交互录屏](Interactions/README.md)　[组件](Components/README.md)　[决策记录](Decisions.md)

## 从一个具体问题开始

| 我正在做什么 | 先看哪里 | 看完试一次 |
| --- | --- | --- |
| 设计一个没有历史记录的首页 | [空白起点](References/README.md#start) | 删掉所有样例，看看第一步还清不清楚 |
| 新功能挤占了常用入口 | [二级工具页](References/README.md#tools) · [按钮被截断](Anti-patterns/README.md#source-tools) | 把同组低频操作收进一个入口，再走一次最常用的路径 |
| 判断卡片里的引文有没有用 | [标题与正文](Anti-patterns/README.md#quotes) | 先只读回答，再点出处查上下文 |
| 在长文旁加入新工具 | [阅读区](References/README.md#reading) · [收放侧栏](Interactions/README.md#reading) | 收起两栏，调窄正文，再恢复 |
| 在窄屏排长标题 | [手机上的英文标题](Anti-patterns/README.md#titles) | 读一遍最后一行，看看术语是否被拆散 |
| 给阅读器换主题 | [同一页的四套配色](References/README.md#themes) | 只换外观，核对正文位置、页码和下一个动作 |
| 让目录多露出几行 | [按需展开检索](References/README.md#sources) | 打开搜索，输入一个词，再收起搜索框 |
| 给列表加状态和次要操作 | [任务卡](Components/README.md#task) · [移动与恢复](Interactions/README.md#board) | 只用键盘把同一个对象移动两次 |
| 将桌面操作带到手机 | [复习入口](Components/README.md#due) · [手机复习](Interactions/README.md#mobile) | 做完一题，找出下次时间和刚才的记录 |
| 判断一个细节是否值得改 | [同一侧栏里的两种截断](Anti-patterns/README.md) | 对照中英文，判断丢掉了什么信息 |

<a href="References/tools-en-desktop.png"><img src="References/tools-en-desktop.png" width="74%" alt="桌面左下角只有一个学习工具入口，主区四张卡片按两列排列"></a>
<a href="References/tools-zh-mobile.png"><img src="References/tools-zh-mobile.png" width="21%" alt="同一组学习工具在手机上改成一列"></a>

桌面图来自 1440 × 900 的浏览器窗口。手机图和录屏来自 360 × 800 的 Chrome 触摸模拟。不同阶段保留了同一界面的变化，具体取舍见[决策记录](Decisions.md)。

## 下次如何补充

遇到一个值得保留的取舍，先存一张能看清操作上下文的图。需要观察动作顺序、焦点或恢复方式时，再附短录屏。记录产品、日期、用户在做什么、哪里值得学、在哪种条件下会失效。给这条记录加一条能从上表到达的链接。

收到明确的个人反馈时，更新[偏好](Preferences.md)。一次项目决定记入[决策记录](Decisions.md)。旧决定改变时追加一条，写清新证据和旧决定的适用边界。只收录可以保存的素材，避开账号、个人学习记录、密钥和私人对话。第三方材料授权不明时，只记出处和观察。
