# 交互图示

在讲义或辅导回答中用以下代码块嵌入图示。粘贴为资料时，空行表示分页，请保持同一个代码块内没有空行。每段最多显示 8 个图示，每个图示的内容最多 16,384 个字符。原文与外发预览仍保留源码。

## 面积变化

```verafolio-html
<label>边长<input type="range" id="a" min="1" max="12" value="3"></label>
<label>两个正方形<input type="checkbox" id="b"></label>
<output data-formula="a^2*(1+b)"></output>
<button type="reset">重置</button>
<button data-prompt="边长加倍后，面积为什么变为四倍？">追问</button>
```

支持有标签的滑块、复选框和下拉框。公式按控件 ID 取值，勾选为 1，未勾选为 0。每个模拟需要一个重置按钮。追问只填写草稿，发送前仍需核对外发预览。组件无法执行资料中的脚本或访问网络。

## 坐标与切线

```verafolio-geogebra
{"x_min":-4,"x_max":4,"y_min":-4,"y_max":4,"commands":["A=(1,0)","B=(0,1)","Circle(A,B)","f(x)=x^2","Tangent(1,f)"]}
```

本地绘图器接受最多 32 条 GeoGebra 坐标命令，支持点、两点确定的 Segment、Line、Circle、单变量函数和 Tangent。先定义点或函数，再引用名称。切线斜率为数值估计。公式支持括号、加减乘除、幂和 sin、cos、sqrt、exp、ln。乘法请写出 `*`。

## 主题图形、关系和数据

```verafolio-svg
<svg viewBox="0 0 120 50"><title>正方形</title><desc>边长 40</desc><rect class="accent" x="40" y="5" width="40" height="40"/></svg>
```

使用 ink、muted、accent 或 shade 类名指定颜色。图形必须包含 viewBox、title 和 desc。

```verafolio-mermaid
flowchart LR
  A[边长] --> B[面积]
```

也可使用 graph 或 mindmap。禁止链接、脚本和自定义样式。

```verafolio-chart
{"type":"bar","data":{"labels":["a=1","a=2","a=3"],"datasets":[{"label":"面积","data":[1,4,9]}]}}
```

Chart.js 支持 bar、line、doughnut 和 pie。每组数值的数量必须与横轴标签数相同。请使用纯 JSON。
