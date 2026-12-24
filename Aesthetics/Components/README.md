# 组件参考

[返回目录](../README.md) · 先看控件承担的任务，再决定是否采用同样的样式。

<a id="reader"></a>
## 阅读设置

![同一行排列字号、行宽、正文字体、纸张颜色和重置阅读设置](controls.png)

字号和行宽可以单独拖动，字体和纸张从有限选项中选，重置放在这一组的末尾。按钮靠近文章标题，面板展开时仍能看到正文。[看实际变化](../Interactions/README.md#reading)

- **移到其他产品时**　连续变量适合即时预览。选项少且含义明确时，保留名称。对难以撤销的操作，别把预览直接当作提交。
- **核对**　侧栏展开时，设置项能按可用宽度重新排列。重置同时恢复字号、行宽、字体和纸张，刷新后依然成立。
- **实现位置**　`web/src/ReaderDisplay.tsx` 与 `web/src/reader.css`。

<a id="tools"></a>
## 打开工具的卡片

[桌面两列](../References/tools-en-desktop.png) · [手机单列](../References/tools-zh-mobile.png)

一张卡片对应一个去处。名称先说是什么，下一行说明能做什么。把“制作复习播客”写进“资料信息汇总”的说明，用户在进入之前就知道去哪里找。图标和右箭头帮助扫读，整张卡片共用一个按钮和一个键盘焦点。

- **移到其他产品时**　先给工具组起一个能预测内容的名字。说明里写出使用者熟悉的动作和结果，避开泛泛的“更多”。
- **核对**　用 Tab 逐项走一遍，用 Enter 打开。返回后核对草稿、阅读位置和入口焦点。面板收起或手机只显示学习区时，焦点落在学习区。
- **实现位置**　`web/src/main.tsx` 的 `study-tools` 和 `web/src/StudyTasks.css`。

<a id="task"></a>
## 可用键盘移动的任务卡

![深色卡片将任务名、日期与移列、编辑、归档分成三行](task.png)

第一行用来辨认对象，第二行回答什么时候做，第三行提供动作。首列与末列只显示可用的移动方向。卡片本身可以获得焦点。[查看完整看板](../References/board-zh-desktop.png) · [查看焦点变化](../Interactions/README.md#board)

- **移到其他产品时**　移动一张卡片之后，下一步通常还是对同一张卡片操作。把键盘焦点一同移过去，避免用户重新寻找。
- **核对**　连续按键按顺序执行。归档任务可以恢复到原列。移列按钮的可访问名称告诉用户目标列。
- **实现位置**　`web/src/Planner.tsx` 中的 `Board` 和 `web/src/planning.ts`。

<a id="due"></a>
## 数量和行动放在一起

<a href="../References/review-zh-mobile.png"><img src="../References/review-zh-mobile.png" width="228" alt="一条到期复习和开始按钮"></a>
<a href="../References/calendar-en-mobile.png"><img src="../References/calendar-en-mobile.png" width="228" alt="切换到日历后相同的到期提示仍然可用"></a>

到期数量和按钮共用一行，左侧用细色条标出范围。列表或日历变化时，开始入口的位置保持稳定。宽度不够时可以换行。

- **移到其他产品时**　一个集合共用一个明确的下一步，才适合把数量与动作成对放置。任务需要不同权限时，先让用户选对象。
- **核对**　到期为零时按钮消失，学习者仍能浏览历史。用文字表达状态。桌面键盘和触摸屏都能完成操作。
- **实现位置**　`web/src/Planner.tsx` 中的 `Planner` 与 `Retry`。
