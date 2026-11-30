# Open Practice 刷题室

Open Practice 是一个离线学习工具。在网页或 Android 应用内导入自己的题库、词汇表，就能按库练题、背单词或测试拼写。无需账号，文件保存在当前设备。

## 直接下载

| 想怎么用 | 下载 |
|---|---|
| 在电脑或手机浏览器离线刷题 | [下载 OpenPractice-Offline.html](https://github.com/ydsgFlash/open-practice/raw/refs/heads/main/OpenPractice-Offline.html) |
| 在 Android 8 或更新版本上安装应用 | [下载 OpenPractice.apk](https://github.com/ydsgFlash/open-practice/raw/refs/heads/main/OpenPractice.apk) |

下载 HTML 后用浏览器打开；Android 下载 APK 后安装。首页的 **＋ 导入文件** 可直接选择原始试题文档，也可以粘贴题目原文。两种版本都可在断网时首次打开、导入和学习。

## 导入并开始学习

上传 Word（`.docx`）、TXT 或 Markdown 后，应用会识别编号题目、选项、答案和解析。核对预览后点「保存题库」即可练习。题库名称可以在预览里修改，题目原文也可以重新编辑识别。

```text
1. 哪种结构遵循先进先出？
A. 队列
B. 栈
答案：A
解析：队列从队尾加入、从队首移除元素。

2. 地球是平的。
答案：错
```

也支持把 `参考答案` 放在文末，随后按题号列出答案，例如 `1. A  2. 错`。资料里没有答案或答案对应不明确的题会标记「待核对」，保存后可以作答并自评。扫描 PDF、图片、旧版 `.doc` 和复杂版式需要先提取文字或另存为 Word；当前直接识别的范围是纯文字题目，不会从图表中恢复题干。

| 文件 | 导入后在哪里 | 用法 |
|---|---|---|
| 原始试题 Word、TXT、Markdown 或题库 JSON | 我的题库 | 每个文件是一套可单独练习的题库。点「进入练习」按文件中的顺序作答，查看解析。再次进入可接着做，错题和收藏按库保存。 |
| 词表 CSV、TSV、TXT 或 JSON | 我的词汇表 | 选词表后点「背单词」，先回忆，再翻卡看释义和例句，标记掌握情况。「拼写测试」按乱序给出释义，输入单词后核对，结束时可只重测错词。 |

用 UTF-8 保存文件，每份最大 16 MB。相同文件再次导入会提示已存在；要同时保留两个同名的不同版本，请先修改 JSON 的 title 或表格文件名。换设备时，在新设备导入原资料；「管理进度」可另外迁移当前题库的作答记录。词汇掌握情况与测试进度保存在当前设备。

**词汇表示例**（另存为 `我的词表.csv`）。表头可用中文或英文；没有表头时按「单词、释义、可选例句」排列。TSV 用 Tab 分列，TXT 也支持每行 `take notes - 记笔记`。含英文逗号的字段请用双引号包起来。

```csv
word,meaning,example
recall,回忆起,Try to recall the word.
take notes,记笔记,I take notes when I read.
```

JSON 词表可写成 `{"title":"我的词表","words":[{"word":"recall","meaning":"回忆起","example":"Try to recall the word."}]}`。导入后可从「我的词汇表」切换不同的词表。

在「我的题库」里，自己导入的题库可点「删除题库」。确认后会清除当前设备上该题库的作答、错题和收藏。

## 题型与自动判分

| 题型 | 判分方式 |
|---|---|
| 单选、判断 | 选完即时判分并显示解析 |
| 普通填空 | 逐空核对，认可题库列出的等价写法。纯数字兼容等值小数。描述型填空还可配置采分点 |
| 主观题 | 对照参考答案或按采分点匹配表述。支持多组等价短语，可用自己的话作答 |
| 程序填空、输出、综合设计 | 核对代码填空或程序输出，综合设计对照参考实现自评 |

文字判分在设备上离线完成，依赖题库提供的等价答案和采分点。遇到未覆盖的表述，页面会标记「待核对」，并显示参考答案，可自行标记掌握或加入错题本。与语文阅读、论述等开放题相关的内容，建议在题库中列出主要采分点和几组完整的等价表达。

## 让 AI 帮你整理题库或词表

复制下方提示词，把原始试题和答案一起附上。将 AI 输出保存成 UTF-8 的 `.json` 文件，然后在应用中点击「导入文件」。已有的含 papers、topics 和 questions 的旧题库也可以直接导入。

```text
请把我附上的题目整理为 Open Practice 的一个题库。按原顺序保留所有题干、选项、代码缩进和题号，每题写具体解析，说明考点、推导过程或易错之处。已有答案要核对；缺图、答案冲突、无法唯一推断或遇到多选等不支持的题型时，先指出卷名、题号和待确认信息，等我确认再输出。

顶层写 {"version":1,"title":"题库名称","questions":[...]}。每题含 id（唯一，以英文字母或数字开头，其余只用英文字母、数字、下划线或短横线）、no（原题号字符串）、title、type、stem 和 explanation（解析字符串，或含 title、text 和可选 code 的分段数组）。如有代码，另用 code 字符串。不需要试卷分组或专题标签。

各题型的补充字段：
choice 单选：options 是按原顺序的选项字符串数组，answer 是从 0 开始的整数。
judgment 判断：options 固定为 ["正确","错误"]，answer 为 0 或 1。
output 输出：answer 写完整输出字符串，保留换行，可用 accepted 字符串数组列等价输出。
fill 普通填空：题干用 [[1]]、[[2]] 依次标空，answer 按空号列出答案。每空可写字符串、等价答案的字符串数组，或者 {"accepted":["参考答案","等价答案"],"rubric":[...]}。单位和正负号要准确，需认可的其他写法请明确列出。
subjective 主观题：answer 写完整参考答案，accepted 可列不同表述的完整答案。rubric 是采分点数组，每项形如 {"point":"新任务加入队尾","alternatives":[["加入队尾"],["排到队列末尾"],["新任务","追加到队尾"]]}。同一小组里的短语要同时出现在同一句中，命中任意一组即可匹配该采分点。为每个必要采分点提供多组体现完整含义的短语，不要只用宽泛词；对需要否定或转折的正确表述，另列为完整等价答案。
blanks 程序填空：code 用 [[1]]、[[2]] 依次标空，answer 按空号列答案字符串，每空也可用字符串数组列出等价写法。
design 综合设计：reference 写可供自评的完整参考解法。

示例：{"version":1,"title":"我的练习","questions":[{"id":"q1","no":"1","type":"choice","title":"队首元素","stem":"空队列依次入队 A、B，再出队一次，此时谁在队首？","options":["A","B"],"answer":1,"explanation":"队列先进先出，先入队的 A 已出队，队首为 B。"}]}
核对题数、答案索引与空号，最终只输出合法 JSON，不加 Markdown 围栏、注释或尾逗号。
```

**整理词表时可复制这段：**

```text
请把材料中的词和短语整理为 Open Practice 词表，保留原意。只输出 UTF-8 JSON 对象，格式为 {"title":"词表名称","words":[{"word":"英文单词或短语","meaning":"对应的中文释义","example":"例句"}]}。每条必须有 word 和 meaning；没有例句可省略 example。合并完全重复项，保留不同词义，遇到无法辨认的词先向我确认。
```

## 本地开发

从项目根目录运行 `python3 -m http.server 8000 --directory docs`，然后在浏览器打开 http://localhost:8000 。维护者如需新增出厂题库，可参考 `docs/banks/ds.json`，并在 `docs/banks/catalog.json` 登记；运行 `node scripts/check.mjs` 校验。日常导入不需要修改仓库或重新打包。

## 部署

将仓库设为公开，在 GitHub 的 Settings → Pages 选择 Deploy from a branch，分支选择 main，目录选择 /docs。也可直接将 docs 目录内容部署到任意静态文件服务器。网页使用相对路径，兼容仓库子路径，无需 API 密钥、数据库或构建服务。

## 授权和题目来源

网站代码与原创数据结构示例采用 MIT 许可证。单文件离线版内的课程试题沿用原资料的权利归属。贡献新题库时，请注明来源和可用范围。

## 手机和离线使用

通过 HTTPS 打开网站，点击页面底部「安装到桌面」。出现「本机已缓存题库」后可以断网启动、切换题库和刷题。发布新版本时请更新 docs/sw.js 中的缓存版本。浏览器可能清理设备存储，重要进度可定期导出。

Android 8 或更新版本可使用独立 APK。Android 工作流会构建并验证签名，产物 OpenPractice-Android 中的 OpenPractice.apk 可直接安装。预览包使用每次构建生成的测试签名，正式分发时应使用自己的固定密钥签署 open-practice-unsigned.apk。安装包自带构建时的题库，本地进度独立于浏览器。

也可以执行 `python3 scripts/standalone.py docs practice.html` 打包为单个离线网页。Android 原生包由 `bash android/build.sh` 构建，要求已安装 JDK、Android SDK 平台和 build-tools，并设置 ANDROID_HOME。
