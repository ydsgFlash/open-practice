# Open Practice 刷题室

一个无需账号的中文刷题网站。可以按整套试卷练习，也可以按专题、题型、年份筛题。选择后即时显示详解，输出题与程序填空支持参考答案核对，综合编程支持对照实现自评。错题、收藏和作答进度分别保存在各题库的浏览器本地存储中。「管理进度」支持跨设备导入导出。

## 直接下载

| 想怎么用 | 下载 | 内置题库 |
|---|---|---|
| 在电脑或手机浏览器离线刷题 | [下载 OpenPractice-Offline.html](https://github.com/ydsgFlash/open-practice/raw/refs/heads/main/OpenPractice-Offline.html) | 面向对象程序设计共 6 套、154 题，另附 3 道数据结构示例 |
| 在 Android 8 或更新版本上安装应用 | [下载 OpenPractice.apk](https://github.com/ydsgFlash/open-practice/raw/refs/heads/main/OpenPractice.apk) | 5 道原创数据结构示例，覆盖全部五种题型 |

下载 HTML 后用浏览器打开文件，进入「整套练习」或「专题练习」即可开始。使用 APK 时，下载后点开安装，再从手机桌面打开。两个文件都自带题库，首次使用也可以离线。

## 本地运行

在项目根目录运行以下命令，用浏览器访问 http://localhost:8000 。

```sh
python -m http.server 8000 --directory docs
```

## 新增科目

1. 复制 `docs/banks/ds.json` 为 `docs/banks/my-bank.json`，修改标题、试卷、专题和题目。
2. 在 `docs/banks/catalog.json` 数组中添加 `{"id":"my-bank","title":"我的题库"}`。ID 和 JSON 文件名对应，使用字母、数字、下划线或短横线。
3. 在项目根目录执行 `node scripts/check.mjs`（Node 18 或更新）。校验通过后刷新网页即可切换新题库，也可用 `?bank=my-bank` 直接打开。

题库文件的 `papers`、`topics`、`questions` 均为数组。每道题的 `paper` 对应试卷 ID，`topics` 可对应多个专题。每个题目 ID 在本题库内唯一，发布后保持稳定可沿用用户进度。试卷内的题序与 questions 数组一致。每道题用 `explanation` 数组编写解析，每段含 `title` 和 `text`，可附 `code`。

| type | 答题方式及所需字段 |
|---|---|
| choice | 单选。options 是选项数组，answer 从 0 开始编号 |
| judgment | 判断。options 按正确、错误排列，answer 为 0 或 1 |
| output | 输入输出文本。answer 保留换行，accepted 可列出其他认可答案 |
| blanks | 在 code 中用 [[1]]、[[2]] 标记空。answer 按序给出答案，每空可用数组列出等价写法 |
| design | 输入实现或思路，展开 reference 参考代码后自评 |

## 把现有试卷转成题库：复制给 AI 的提示词

复制下面整段文字，将试卷和已有答案一起附上。可以一次提供多套试卷。若有配套课件，也可一并提供，用于控制解析深度。

```text
请把我提供的试卷或练习转换成 Open Practice 可读取的一份完整题库 JSON。我会用它按整套试卷或按知识点刷题。

1. 先按原卷归组，保留题号、题序、题干、代码缩进和选项顺序。沿用我提供的答案并核对；没有答案但能唯一推导时请推导。若漏页、图片或代码辨认不清、答案冲突、题型不支持（例如多选），先列出具体卷名、题号和需要我补充的内容，等我确认后再输出。不要猜题、漏题或把多选改成单选。
2. 顶层字段为 version（数字 1）、title（科目名）、可选的 codeLabel（如 C++），以及 papers、topics、questions 三个非空数组。papers 中每项含 id、title、year、kind，年份用字符串，原资料未注明可写“未注明”。topics 中每项含 id、title、description、icon，icon 用一个简短字符。按知识点设置专题，同一知识点在不同试卷中复用同一个专题 ID。
3. 每题都要有 id、paper、no、type、title、topics、stem、explanation。paper 引用一套试卷的 id，no 用原题号字符串，topics 是至少含一个专题 id 的数组。title 是简短题名，stem 写完整题干。各类 id 在各自数组内唯一，以英文字母或数字开头，其余字符只用英文字母、数字、下划线或短横线。题目 id 建议含卷号和题号，以免不同年份的同题号冲突。每套试卷至少有一道题。
4. 对每题按 type 补齐对应字段：
   - choice（单选）：options 是按原顺序排列的选项文本数组，至少两项；answer 是从 0 开始的整数，如第三项写 2。
   - judgment（判断）：options 固定为 ["正确","错误"]；正确时 answer 写 0，错误时写 1。
   - output（输出）：题目代码放在 code；answer 是预期输出字符串，保留空格和换行。确有多种等价输出时可用 accepted 字符串数组。
   - blanks（程序填空）：完整程序放在 code，留空处按顺序写 [[1]]、[[2]] 等。answer 是按空号顺序排列的数组；每空写一个字符串，有多个等价写法时该项写字符串数组，如 ["int",["i++","++i"]]。只接受在该处确实等价的写法。
   - design（综合设计或编程）：reference 写完整参考实现或可供自评的参考解法；解析里写出核对结果的要点。
5. explanation 是非空数组，每段形如 {"title":"解题思路","text":"具体推导"}，需要时可附 code。先说明本题用到的知识，再结合题目走到答案。例如输出题跟踪变量或调用顺序，单选题指出最易混淆的选项错在哪里。详略以试卷和所附课件为准。
6. 输出前按卷核对题数、题号、索引、引用和空号。最终只输出一个可解析的 UTF-8 JSON 对象，不加 Markdown 围栏、注释或尾逗号。字符串内的换行写成 \n，双引号和反斜杠按 JSON 规则转义。

下面是一道题的完整格式示例，仅供参照。请用我的材料替换示例内容。
{"version":1,"title":"数据结构","papers":[{"id":"paper1","title":"队列练习","year":"未注明","kind":"练习"}],"topics":[{"id":"queue","title":"队列","description":"入队与出队","icon":"Q"}],"questions":[{"id":"paper1-q1","paper":"paper1","no":"1","type":"choice","title":"出队顺序","topics":["queue"],"stem":"空队列依次入队 A、B，随后出队一次。此时队首是谁？","options":["A","B"],"answer":1,"explanation":[{"title":"跟踪队首","text":"队列先进先出。先入队的 A 先离开，队中只剩 B，所以第二项正确。"}]}]}
```

将 AI 的输出保存为 `docs/banks/<科目ID>.json`，按上方「新增科目」登记并运行校验。网页中的「管理进度」用于迁移作答记录。要把新题库带到手机或分享给同学，登记后按下方说明重新打包。

## 部署

将仓库设为公开，在 GitHub 的 Settings → Pages 选择 Deploy from a branch，分支选择 main，目录选择 /docs。也可直接将 docs 目录内容部署到任意静态文件服务器。网页使用相对路径，兼容仓库子路径，无需 API 密钥、数据库或构建服务。

## 授权和题目来源

网站代码与原创数据结构示例采用 MIT 许可证。单文件离线版内的课程试题沿用原资料的权利归属。贡献新题库时，请注明来源和可用范围。

## 手机和离线使用

通过 HTTPS 打开网站，点击页面底部「安装到桌面」。出现「本机已缓存题库」后可以断网启动、切换题库和刷题。发布新版本时请更新 docs/sw.js 中的缓存版本。浏览器可能清理设备存储，重要进度可定期导出。

Android 8 或更新版本可使用独立 APK。Android 工作流会构建并验证签名，产物 OpenPractice-Android 中的 OpenPractice.apk 可直接安装。预览包使用每次构建生成的测试签名，正式分发时应使用自己的固定密钥签署 open-practice-unsigned.apk。安装包自带构建时的题库，本地进度独立于浏览器。

也可以执行 `python3 scripts/standalone.py docs practice.html` 打包为单个离线网页。Android 原生包由 `bash android/build.sh` 构建，要求已安装 JDK、Android SDK 平台和 build-tools，并设置 ANDROID_HOME。
