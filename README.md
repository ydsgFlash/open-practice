# Open Practice 刷题室


一个无需账号的中文刷题网站。可以按整套试卷练习，也可以按专题、题型、年份筛题。选择后即时显示详解，输出题与程序填空支持参考答案核对，综合编程支持对照实现自评。错题、收藏和作答进度分别保存在各题库的浏览器本地存储中。「管理进度」支持跨设备导入导出。

内置 5 道原创数据结构示例，分别演示五种题型。添加其他科目后，使用右上角的菜单即可切换。题目内容随静态文件发送给浏览器，适合自主练习。

## 本地运行

在项目根目录运行以下命令，用浏览器访问 http://localhost:8000 。

```sh
python -m http.server 8000 --directory docs
```

## 新增科目

1. 复制 `docs/banks/ds.json` 为 `docs/banks/physics.json`，修改标题、试卷、专题和题目。
2. 在 `docs/banks/catalog.json` 数组中添加 `{"id":"physics","title":"大学物理"}`。ID 和 JSON 文件名对应，使用字母、数字、下划线或短横线。
3. 在项目根目录执行 `node scripts/check.mjs`（Node 18 或更新）。校验通过后刷新网页即可切换新题库，也可用 `?bank=physics` 直接打开。

题库文件的 `papers`、`topics`、`questions` 均为数组。每道题的 `paper` 对应试卷 ID，`topics` 可对应多个专题。每个题目 ID 在本题库内唯一，发布后保持稳定可沿用用户进度。试卷内的题序与 questions 数组一致。每道题用 `explanation` 数组编写解析，每段含 `title` 和 `text`，可附 `code`。

| type | 答题方式及所需字段 |
|---|---|
| choice | 单选。options 是选项数组，answer 从 0 开始编号 |
| judgment | 判断。options 按正确、错误排列，answer 为 0 或 1 |
| output | 输入输出文本。answer 保留换行，accepted 可列出其他认可答案 |
| blanks | 在 code 中用 [[1]]、[[2]] 标记空。answer 按序给出答案，每空可用数组列出等价写法 |
| design | 输入实现或思路，展开 reference 参考代码后自评 |

## 部署

将仓库设为公开，在 GitHub 的 Settings → Pages 选择 Deploy from a branch，分支选择 main，目录选择 /docs。也可直接将 docs 目录内容部署到任意静态文件服务器。网页使用相对路径，兼容仓库子路径，无需 API 密钥、数据库或构建服务。

## 授权和题目来源

网站代码与原创数据结构示例采用 MIT 许可证。贡献新题库时，请注明来源和可用范围。
