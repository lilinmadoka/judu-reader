# 词典优化 Phase 1.1 研究原型

基线为 Phase 1 的 [`271de69`](https://github.com/lilinmadoka/judu-reader/commit/271de69809ccb8750bf200a02e60a7485314b3f8)，原界面截图用实际 v0.14.8 程序及同一批原创测试句生成。试用及评审在独立研究分支进行。[技术评审](https://github.com/lilinmadoka/judu-reader/issues/1#issuecomment-7574936432) · [实测报告](../../../docs/research/dictionary-wsd-phase-1-1.md)

## 试用

从仓库根目录运行 Node 24、Python 3。

```sh
npm ci --prefix research/dictionary-wsd --ignore-scripts
python3 research/dictionary-wsd/phase-1-1/preview.py
```

打开 [本地词典原型](http://127.0.0.1:18770/research/dictionary-wsd/phase-1-1/dist/)；也可直接打开生成的 `research/dictionary-wsd/phase-1-1/dist/offline.html`。两种形态使用已有项目词典，按需启动 Wink。单文件版把 Worker 一同内嵌。初次构建依赖 npm 下载，生成后查词与词位分析均本地运行。

1. 从右上选择案例，点击原文中有下划线的目标。词下浮层最多放两个常用候选，如果下方空间不足或会挡住文字，它会移到纸页底栏。右栏保留更多义项、词形、词性分组、例句与原始词典。
2. 点击「词位信号」可查看 Wink 的非确定性输出。分别点原句的两个 `record`，试试双击各自的贴纸。切换「题面」「回想」「非英语」可看各自的回退。只有明确标出的合成资料案例会展示「已核对状态」样式，它用于检验交互和权限。
3. 按 `/` 或点击「独立词典」查词，按 `Esc` 关闭。独立词典没有源句和词位信号。试用底部「学习义优先」与「词性索引」，可用左右键切换结构。加入学习、少推荐和贴纸使用当前页面的临时状态。

[原浮层](screenshots/01-baseline-peek.png) · [新浮层](screenshots/04-candidate-peek.png) · [原右栏](screenshots/02-baseline-inspector.png) · [新右栏](screenshots/05-candidate-inspector.png) · [原独立词典](screenshots/03-baseline-dictionary.png) · [新独立词典](screenshots/12-standalone-run.png) · [小屏](screenshots/15-mobile-dictionary.png)

## 复现数据评估

先按上一阶段 README 复现至 `evaluate.mjs`，将生成了 `inventory.json`、`predictions.json`、`gold.json` 的目录设为 `scratch`。下列实验不需要模型权重。审核清单抽样使用仓库已提交的 Phase 1 前三名记录定位争议样本，导出内容隐藏排名和模型预测。

```sh
study=research/dictionary-wsd/phase-1-1
scratch=/absolute/path/to/phase-1-scratch
out=$(mktemp -d)
python3 "$study/extra_inventory.py" "$scratch" "$scratch"
node "$study/evaluate.mjs" "$scratch" "$out"
node "$study/review.mjs" "$scratch" "$out"

curl -fsSL https://www.gutenberg.org/cache/epub/11/pg11.txt -o "$out/alice.txt"
curl -fsSL https://www.gutenberg.org/cache/epub/174/pg174.txt -o "$out/dorian.txt"
node "$study/verify-reading.mjs" "$out"

node "$study/build.mjs"
node "$study/browser.mjs" "$out/browser"
node --test tests/*.test.mjs
node tests/reader-smoke.mjs
```

评估口径已在运行新挑战集前写下，见 [evaluation-plan.md](evaluation-plan.md)。截图、Chrome 样本、WebKit 对照、体积与构建时间均实测，固定结果位于 [results](results)。Windows、独立 Safari、iPad 和屏幕阅读器待验证。macOS 另执行了 Swift WKWebView 测试，先启动预览服务器，再按下列命令运行。

```sh
swiftc -parse-as-library "$study/webkit.swift" -o "$out/wk-probe"
offline_file_url=$(python3 -c 'import pathlib,sys; print(pathlib.Path(sys.argv[1]).resolve().as_uri())' "$study/dist/offline.html")
"$out/wk-probe" http://127.0.0.1:18770/research/dictionary-wsd/phase-1-1/dist/ "$offline_file_url"
```

## 人工审核

[审核表 CSV](results/human-review.csv) · [含来源及可填字段的 JSON](results/human-review.json)。用词位与中文学习义检查英文候选，填写审核人、可接受的一个或多个义项 ID、修订后的中文、依据、候选不足与语境不足。提交人工核对前应保持 `pending`。未审记录与原阶段 gold 字段有意分离。

授权沿用第一阶段锁文件和词典声明。公版阅读仅引用 Carroll 和 Wilde 的作品原文，提交八处摘录及核验哈希。[公版来源记录](results/natural-provenance.json) · [上游版本及许可](../../../docs/research/dictionary-wsd-upstream.md)
