# 句读词典集成预览

这是独立分支 `integration/dictionary-preview` 上的正式阅读器源码。原来的资料库、纸页、连续阅读、复习、备份入口继续使用。试用从独立网址或 HTML 启动。使用旧资料时，先从旧版导出备份和资料，再导入预览；浏览器会按网址或文件位置隔离存储。

## 打开预览

从仓库根目录运行下面的命令。默认词典不用安装 npm 依赖。打开 [本地预览](http://127.0.0.1:18771/?view=read) 即可使用原有原创示例。在资料库导入两份原创样例，便于依次验证 `issue`、`run`、两个 `record`、多词头、词表外和日语词典。

```sh
python3 tools/serve_preview.py --port 18771
```

[英文样例](preview-reading.json) · [日语样例](preview-japanese.json) · [实测截图](screenshots) · [技术报告](../dictionary-phase-2.md)

离线使用下面的命令生成 `dist/dictionary-preview/JuDu-Dictionary-Preview.zip`。解压后打开「打开句读词典预览.html」，旁边附导入样例、许可和离线发音资源。预览包没有正式升级入口。已有数据通过句读的备份和导入入口复制，保持旧入口可用。

```sh
python3 tools/build_dictionary_preview.py
```

可选的词位辅助使用本地 Worker。安装锁定依赖并打包后，打开本地 [词位辅助预览](http://127.0.0.1:18771/?view=read&word-analysis=1)。用离线增强包时，在对应 HTML 的文件地址后加 `?word-analysis=1` 重载。普通使用默认关闭。该项只提示可能的词形和词性，释义及复习结果仍走原有规则。

```sh
npm ci --prefix tools/dictionary-preview --ignore-scripts
python3 tools/build_dictionary_preview.py --with-analysis
```

## 对照与测试

对照数据取自公开基线 `534b3ceacad2cede9d37298415e5a725337934c4` 和同样的原创资料，截图由 Chrome 实际捕获。真实签名分发、自动升级、Windows 和 iPad 均需另外验收。

```sh
baseline=$(mktemp -d)
audit=$(mktemp -d)
git archive 534b3ceacad2cede9d37298415e5a725337934c4 | tar -x -C "$baseline"

node --test tests/*.test.mjs
node tests/reader-smoke.mjs
python3 tools/build_dictionary_preview.py
npm ci --prefix tools/dictionary-preview --ignore-scripts
python3 tools/build_dictionary_preview.py --with-analysis
node tests/dictionary-browser.mjs "$audit" "$baseline" \
  'dist/dictionary-preview/打开句读词典预览.html' \
  'dist/dictionary-preview/打开句读词典预览（含辅助词形）.html'
```

Chrome 路径不同可设置 `CHROME_PATH`。macOS 的 WKWebView 测试命令如下，需先启动预览服务。该程序使用临时 WebKit 数据容器，并加载实际生产阅读页面。

```sh
swiftc -parse-as-library tools/dictionary-preview/webkit-smoke.swift -o "$audit/wk-smoke"
file_url=$(python3 -c 'import pathlib; print(pathlib.Path("dist/dictionary-preview/打开句读词典预览（含辅助词形）.html").resolve().as_uri())')
"$audit/wk-smoke" docs/research/dictionary-preview/preview-reading.json \
  'http://127.0.0.1:18771/?word-analysis=1' "$file_url?word-analysis=1"
```

## 词典质量盲审

[下载 97 条审核 CSV](https://raw.githubusercontent.com/lilinmadoka/judu-reader/3aae2766dee3717977e19450b5ca6e4374f255d0/research/dictionary-wsd/phase-1-1/results/human-review.csv) 或使用[含逐义来源的 JSON](https://github.com/lilinmadoka/judu-reader/blob/3aae2766dee3717977e19450b5ca6e4374f255d0/research/dictionary-wsd/phase-1-1/results/human-review.json)。可用 Numbers、Excel 或其他表格工具编辑。根据原句和目标词位，填写一项或多项可接受的英文 sense ID、中文学习义、依据、候选缺失或语境不足。审核人完成前保留 `pending`，所有候选仍须核查。两份既有报告、未审核知识包和 WSD 测量沿用其固定历史提交。
