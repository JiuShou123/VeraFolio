<h1 align="center"><img src="docs/assets/readme/study.svg" width="100%" alt="VeraFolio · 知隅。答对了，也能打个问号。用讲义出题，回原文查错，换道新题再练。" /></h1>

**VeraFolio · 知隅** 是一款离线学习工作台。导入讲义，把拿不准的 B 记成 `B?`。交卷后回原文查错，明天再练。

<p align="center">
  <strong><a href="https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_x64-setup.exe">下载 Windows 版</a></strong> ·
  <a href="#downloads">其他平台</a> · <a href="#lesson">试做两题</a>
</p>

<p align="center">
  <picture>
    <source media="(max-width: 540px)" srcset="docs/assets/v03/result-360.png" />
    <img src="docs/assets/v03/graded-1440.png" alt="正方形面积题选对了 B，知隅保留「答对（不确定）」和「待独立验证」两项记录" />
  </picture>
  <br />
  <sub>面积题答对了，知隅仍保留「不确定」的标记。查看原图　<a href="docs/assets/v03/graded-1440.png">桌面</a> · <a href="docs/assets/v03/result-360.png">手机</a></sub>
</p>

<p align="center"><a href="#materials">教材与笔记</a> · <a href="#privacy">资料外发</a> · <a href="#sync">备份与同步</a> · <a href="#bank">11408 题库</a></p>

<a id="downloads"></a>
## 选一个设备开始

**v0.3.0 支持 Windows、Linux、Android 和 Web。** 资料和进度默认留在本机。下面的练习可以离线完成，无需账号、模型或自建服务。已有学习记录请先[备份再升级](docs/migration.md)。

- **Windows x64**　推荐 [安装版](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_x64-setup.exe)，也可选 [MSI](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_x64_en-US.msi) 或 [免安装版](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/verafolio.exe)。
- **Linux amd64**　[下载 `.deb` 安装包](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_amd64.deb)
- **Android**　下载 [arm64-v8a 签名 APK](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/VeraFolio_0.3.0_android-arm64.apk)。
- **Web**　下载 [v0.3.0 源码](https://github.com/Koala-No/VeraFolio/archive/refs/tags/v0.3.0.zip)，用[两条命令](#web)在本机打开。

**Windows 文件未签名。** 请核对 [SHA256SUMS.txt](https://github.com/Koala-No/VeraFolio/releases/download/v0.3.0/SHA256SUMS.txt) 里的同名文件。[本版更新](docs/releases/v0.3.0.md) · [历史版本与题库](docs/releases/README.md)

<details>
<summary>在 PowerShell 核对安装包</summary>

在下载目录执行下面的命令。校验其他文件时，替换文件名，逐位比对 SHA-256。

```powershell
Get-FileHash .\VeraFolio_0.3.0_x64-setup.exe -Algorithm SHA256
```

</details>

<details>
<summary>在 Ubuntu 26.04 上安装 Linux amd64 版</summary>

本版在 Ubuntu 26.04 的 WSL 图形环境中验证了启动。核对文件后，在下载目录执行以下命令。

```sh
sudo apt install \
  ./VeraFolio_0.3.0_amd64.deb
```

从应用菜单打开 VeraFolio，或运行 `verafolio`。在 WSL 中打开图形界面需要 WSLg。

</details>

<a id="lesson"></a>
## 跟做两道题，看看明天该复习什么

**正方形的边长变成两倍，面积也会变成两倍吗？** 先用两句话试一遍。首次打开时，资料库是空的。手机上可以用「资料」「学习」「解析」切换页面，在右上角「更多学习操作」里切换模式。

### 1　把讲义放进来

点「新建空间」，学科填“数学”，当前章节填“正方形的面积”，点「创建并进入」。在「导入资料」→「粘贴文字」中把资料命名为“面积与边长”，粘贴下面两句话。

> 正方形的面积等于边长的平方。边长由 3 厘米变成 6 厘米，面积由 9 平方厘米变成 36 平方厘米。

点「导入文字」，核对学习范围。展开「查看原文出处」，确认数字和资料名。

### 2　录入一道会犹豫的题

在「学习」展开「从本页录入试题」，保留默认考点和「单选题」。题干填“正方形的边长变为原来的 2 倍，面积变为原来的几倍？”把四个选项逐行粘进去。

```text
2 倍
4 倍
6 倍
8 倍
```

36 ÷ 9 = 4，标准答案选 **B**。勾选「我已核对题目、答案和出处」，点「确认录入」。

### 3　拿不准，就写 `B?`

选「直接测」。第 1 题让你判断一段引文是否在原文结尾。相符选 `√`，不符选 `×`。第 2 题选 B 后点「不确定」，答题卡会记成 `B?`。也可以在「批量作答」里用逗号分隔两个答案，核对后「确认交卷」。

[![桌面批量答题卡输入 √,B?，左侧按题号列出判断题和不确定的单选题](docs/assets/v03/batch-1440.png)](docs/assets/v03/batch-1440.png)
<p align="center"><sub>这里故意填了 √,B?。第 1 题的引文在开头，选 √ 就错了。你的题干可能不同，请按实际引文判断。</sub></p>

### 4　回到原文，再独立试一次

点「先回顾第 1 题」→「回到原文」，对照首尾两句。再点「补弱」。这次换成了判断原文的**开头**。先不看提示和答案，独立作答，再点「提交本题」。

[![第 1 题改问原文开头，复测通过，显示新题独立通过 1 次](docs/assets/v03/first-pass-1440.png)](docs/assets/v03/first-pass-1440.png)
<p align="center"><sub>还需独立答对另一道已核验的新题。反复做对原题不会增加次数。</sub></p>

**第 2 题答对了，为什么还显示「待独立验证」？** `B?` 记下了当时的犹豫。录题时你已经看过答案，所以这次作答不计入独立通过。

<details>
<summary>在手机上只练这道单选题</summary>

做完第 2 步后，点「资料」→「学习工具」→「按需组卷」。保留本章和考点，题数填 1，点「生成测验」。选 B 并标记「不确定」，再点「核对并交卷」→「确认交卷」。

<p align="center">
  <a href="docs/assets/v03/chosen-360.png"><img src="docs/assets/v03/chosen-360.png" width="320" alt="手机作答页选中 B 的 4 倍，并点亮不确定" /></a>
  <a href="docs/assets/v03/result-360.png"><img src="docs/assets/v03/result-360.png" width="320" alt="手机交卷摘要显示答对 1 题，考点仍待独立验证" /></a>
  <br />
  <sub>从「已选 B 不确定」到「答对（不确定）」，两张图记录了同一次作答。</sub>
</p>

</details>

### 5　看看明天的复习计划

点「返回逐题回顾」。在资料栏底部打开「学习工具」→「错题本与计划」。刚才答错的判断题安排在答题设备当地的次日零点。到期点「开始复习」，提前练就点「重做」。

[![错题本保留了关于原文结尾的判断题，列出下次复习日期和时间](docs/assets/v03/book-1440.png)](docs/assets/v03/book-1440.png)
<p align="center"><sub>新题已经独立答对一次，原来的错题仍在计划里。点「标为已攻克」可暂停复习，掌握记录不变。</sub></p>

想把计划放进手机日历，点「日历」→「导出日历」。[复习间隔、看板与日历](docs/v0.3-study-guide.md#review)

<a id="materials"></a>
## 换成你自己的教材

在「导入资料」里点「选择文件」。支持 PDF、DOCX、PPTX、XLSX、Markdown、EPUB、XMind、MM、OPML、PNG、JPEG 和 WebP。先核对章节、插图和扫描页，再决定哪些页用来出题。

- **读到一半有疑问**　用「搜索资料」定位原句，进入精读，放大 PDF 插图或用触控笔批注。选中一段追问，逐条决定是否接受笔记修改。[阅读与笔记](docs/v0.3-study-guide.md#reading)
- **想看清解题过程**　在「演算草稿纸」写步骤，对照原图和表格。带[交互图示](docs/interactive-widgets.md)的讲义可以逐步操作，也能在「AI 解析与图解」查看代码执行轨迹。
- **准备考前复习**　在「学习工具」里看「资料信息汇总」、按需组卷或生成闪卡。问答卡、填空卡可编辑后导出为 Anki `.apkg` 或 TSV。
- **回听一段课**　按字幕跳到对应时间，记下疑问，核对出处后导出双人复习播客脚本。[音视频、公开资料和论文](docs/v0.3-study-guide.md#sources)

**排除页面前请留意**，独立模式会隐藏相关试题，恢复页面后可再看已交卷的记录。服务端空间会清除相关题目内容，已交卷的题会显示「题源已删除」。

<a id="privacy"></a>
## 哪些内容会离开设备

**外部模型默认关闭。** 阅读、批注、做题、复习和中英文扫描页识别可以在本机完成。选段朗读需要设备安装对应语言的语音。

要接入模型，先到「设置」→「模型与检索」配置服务，在「就绪度」检查。授权前核对接收方和内容。图像识别会发送完整图片和元数据，外部嵌入服务会收到检索内容。交卷前确认发送草稿，本题会记为借助提示。只预览或取消没有影响。[模型、重试与用量](docs/v0.3-study-guide.md#models)

外部播放器、公开资料更新和论文查询会连接相应站点。播客脚本可在本机导出，下载 MP3 另需自托管服务、本地语音合成引擎和支持 MP3 编码的 FFmpeg。

<a id="sync"></a>
## 备份与换设备

在「设置」→「同步」中选择。**首次在线同步前，分别备份两端。** 在线同步会双向合并全部空间的原文件、学习记录和删除操作。

- **只转移几个空间**　用「离线归档」→「导出所选空间」。在另一端点「导入归档」，核对后再合并。`.verafolio.zip` 含原文件和学习历史，不含设置和密钥。归档未加密，解压后上限为 256 MB。
- **用坚果云**　在「WebDAV / S3」点「坚果云」，填账号和[应用密码](https://help.jianguoyun.com/?p=2064)。点「检查读写并保存」，再点「立即同步」。请勿填写登录密码。
- **用其他服务**　可接入 WebDAV、S3 兼容存储或自己的 FastAPI 同步中心。存储服务的历史版本和旧备份可能保留已删除的原文。

[坚果云目录限制与其他同步设置](docs/v0.3-study-guide.md#transfer) · [旧版恢复与数据保留](docs/migration.md)

<a id="bank"></a>
## 国考与 11408 专项练习

在「设置」→「记忆与技能」切换「学科包」。国考包可做行测限时训练和申论材料批注。11408 考研包可打开本机 Markdown 题卡。

1. 下载 [VeraFolio-11408-MD-v2.zip](https://github.com/Koala-No/VeraFolio/releases/download/bank-11408-v2.0/VeraFolio-11408-MD-v2.zip)，解压并保留目录结构。应用不会自动下载。
2. 在本地独立模式选「11408 考研」，从「先学后测」进入「专项练习」→「打开本机题库」。
3. 点「Obsidian-v2 / DeepTutor-v2」，选解压后**直接含有 `_assets` 的 `DeepTutor-v2` 文件夹**。下次重选原目录可恢复作答和批注。

**5,206 张题卡均未核验，不计入掌握记录。** 其中 2,909 张可练习，2,297 张暂停。参考答案可能不完整，请对照原卷。[分科数量、来源、许可与校验值](docs/releases/bank-11408-v2.0.md)

<a id="web"></a>
## 从源码运行 Web 版

准备 Node.js 24 和 [pnpm 12.15.0](web/package.json)。解压 [v0.3.0 源码](https://github.com/Koala-No/VeraFolio/archive/refs/tags/v0.3.0.zip)，在仓库根目录执行。首次安装需要联网，依赖由[锁文件](web/pnpm-lock.yaml)固定。

```sh
pnpm --dir web install --frozen-lockfile
pnpm --dir web dev
```

打开[本地工作台](http://127.0.0.1:5173/)，保持 Vite 运行。下次只需执行第二条命令，使用同一浏览器配置和地址。清除站点数据前请[导出学习空间](#sync)。

<a id="development"></a>
## 继续探索

- [使用指南](docs/v0.3-study-guide.md) · [版本与下载](docs/releases/README.md) · [升级指南](docs/migration.md)
- [开发与部署](docs/development.md) · [自托管同步中心](docs/development.md#hub) · [添加学科包](docs/development.md#packs) · [命令行检索](docs/v0.3-study-guide.md#cli)
- [设计档案](Aesthetics/README.md) · [字体版权说明](web/public/fonts/NOTICE.txt) · [Noto 字体许可](web/public/fonts/OFL.txt)

<a id="contributors"></a>
## 贡献者

| 贡献者 | 工作 |
| --- | --- |
| **Koa** | 发起项目，定义需求，决定架构并完成最终验收 |
| **ChatGPT** | 实现核心模块，编写自动化测试，协作打包三端应用 |
| **Gemini** | 规划系统、拆解规格、探索界面设计并协调多智能体 |
| **Claude** | 参与界面重构决策和工程规范、需求两方面的代码审查 |
