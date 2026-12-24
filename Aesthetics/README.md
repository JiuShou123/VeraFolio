# 知隅的审美笔记

记录一个界面为什么这样做、什么时候可以借用、换个场景会在哪里失效。复制整个 `Aesthetics/` 目录即可带走这些 Markdown、截图和录屏，页间链接仍能打开。

[个人偏好](Preferences.md) · [设计原则](Principles.md) · [参考界面](References/README.md) · [反例](Anti-patterns/README.md) · [录屏](Interactions/README.md) · [组件](Components/README.md) · [决策记录](Decisions.md)

## 侧栏挤满了，哪个入口该留下？

知隅早期把汇总、组卷、闪卡和计划都放在侧栏底部。打开复习播客时，顶部的搜索按钮只露出一部分。现在四项操作都在「学习工具」的二级页里。今天有题到期时，学习页仍能直接开始复习。

<p align="center">
  <picture>
    <source media="(max-width: 540px)" srcset="References/tools-zh-mobile.png" />
    <img src="References/tools-en-desktop.png" alt="资料栏只留一个学习工具入口，汇总、组卷、闪卡与复习计划在独立页面按卡片排列" />
  </picture>
  <br />
  <sub><a href="References/tools-en-desktop.png">桌面两列</a> · <a href="References/tools-zh-mobile.png">手机单列</a> · <a href="Anti-patterns/README.md#source-tools">原来的截断</a> · <a href="Components/README.md#due">保留到期入口</a></sub>
</p>

## 按设计问题查找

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

第一组素材来自 VeraFolio · 知隅 v0.3.0。桌面窗口为 1440 × 900，手机截图和录屏使用 360 × 800 的 Chrome 触摸模拟。不同阶段的画面保留了当时的选择，取舍见[决策记录](Decisions.md)。

## 下次如何补充

遇到一个值得保留的取舍，先存一张能看清操作上下文的图。需要观察动作顺序、焦点或恢复方式时，再附短录屏。记录产品、日期、用户在做什么、哪里值得学、在哪种条件下会失效。给这条记录加一条能从上表到达的链接。

收到明确的个人反馈时，更新[偏好](Preferences.md)。一次项目决定记入[决策记录](Decisions.md)。旧决定改变时追加一条，写清新证据和旧决定的适用边界。只收录可以保存的素材，避开账号、个人学习记录、密钥和私人对话。第三方材料授权不明时，只记出处和观察。
