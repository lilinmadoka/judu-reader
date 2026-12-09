# 句读离线词义消歧实验

本目录实现 [Issue #1](https://github.com/lilinmadoka/judu-reader/issues/1) 的第一阶段研究。实验基于 v0.14.8 公开源码 `534b3ceacad2cede9d37298415e5a725337934c4`，在独立目录运行。请先看[研究报告](../../docs/research/dictionary-wsd-phase-1.md)和[上游版本及许可](../../docs/research/dictionary-wsd-upstream.md)。

## 复现

从仓库根目录运行。报告使用 macOS arm64、Node 24.21.0、Python 3.12.15、Chrome 158 和 `uv`。其他平台可以复用词库脚本。量化图、浏览器和原生运行库需要在各平台重新核验。模型下载约 374 MB，另需安装 PyTorch 等依赖。样例和输出默认放在仓库外。

```sh
scratch=$(mktemp -d)
study=research/dictionary-wsd

npm ci --prefix "$study" --ignore-scripts
python3 "$study/fetch.py" "$scratch" --models
python3 "$study/prepare.py" "$scratch" --seed-only
node "$study/evaluate.mjs" "$scratch" --forms
python3 "$study/prepare.py" "$scratch" --allow-unmapped
node "$study/evaluate.mjs" "$scratch"

uv venv --python 3.12.15 "$scratch/python-env"
uv pip install --python "$scratch/python-env/bin/python" -r "$study/requirements.txt"
py="$scratch/python-env/bin/python"

for variant in reranker-fp32 reranker-int8 specialized; do
  HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 "$py" "$study/models.py" "$scratch" "$variant"
done

"$py" "$study/browser_assets.py" "$scratch"
"$study/node_modules/.bin/esbuild" "$study/worker.mjs" --bundle --format=esm \
  --platform=browser --outfile="$scratch/browser-assets/worker.bundle.js"
node "$study/browser.mjs" "$scratch"
node "$study/token-parity.mjs" "$scratch" | "$py" "$study/token_parity.py" "$scratch"
"$py" "$study/summarize.py" "$scratch" "$scratch/results"

node --test tests/*.test.mjs
node tests/reader-smoke.mjs
```

- 默认从锁定的上游地址取资源。若 Hugging Face 直连失败，给 `fetch.py` 增加 `--mirror`。镜像按字节长度和 SHA-256 校验，内容变化时停止，已有匹配文件会被复用。[下载锁文件](assets.lock.json)
- `--allow-unmapped` 仅允许已报告的词义映射缺口进入实验。四条相关测试项仍保留在端到端分母中。原始标签在 [seed.txt](seed.txt)，各条均为原创 AI 起草样例，暂无独立人工复核。
- 浏览器脚本通过 Chrome DevTools Protocol 启动临时配置和自动分配端口。Chrome 路径不同时设置 `CHROME_PATH`。输出统计与截图写到临时目录。原有冒烟测试所需配置见 [tests/README.md](../../tests/README.md)。

需要手动试用时，在模型及索引准备完成后运行下列命令，再打开 [本地对照页](http://127.0.0.1:18769/research/dictionary-wsd/compare.html)。切换示例看即时常用义与词位预处理，再点击「运行本地模型」看 WASM 输出。加上 `?missing-model=1` 可模拟模型缺失后的回退。

```sh
python3 "$study/serve.py" "$scratch" --port 18769
```

## 已提交的输出

| 文件 | 内容 |
| --- | --- |
| [summary.json](results/summary.json) | 样本量、准确率、区间、拒答、延迟、浏览器诊断 |
| [cases.json](results/cases.json) | 逐例词形、词位、人工待核标签、候选数量和各方法前三名 |
| [accuracy-coverage.csv](results/accuracy-coverage.csv) · [图](results/accuracy-coverage.png) | 校准集与最终测试集的原始阈值曲线。出图命令为 `python research/dictionary-wsd/plot.py INPUT.csv OUTPUT.png`，额外依赖 `matplotlib==3.10.8` |
| [bilingual-sample.json](results/bilingual-sample.json) | 16 个双语审查案例，含来源词义 ID、ILI、中文词条或空映射 |
| [regressions.md](results/regressions.md) | 现有测试和独立浏览器实验检查 |
| [screenshots](screenshots) | 自真实 Chrome 捕获的 v0.14.8 浮层、右栏、独立词典和研究对照 |

逐例 ID 与原始种子按词族内次序对应。各原生模型每例完整候选分数、映射尝试、浏览器原始采样在复现时会保存在 `scratch`，逐例成果只提交前三名。OEWN、COW 和模型权重未随目录打包。归属见[上游声明](../../docs/research/dictionary-wsd-upstream.md)及所附的 [OEWN 许可](notices/OEWN-LICENSE.md)、[Princeton WordNet 许可](notices/WNDB_License.txt)、[COW 许可](notices/COW-LICENSE.txt)。
