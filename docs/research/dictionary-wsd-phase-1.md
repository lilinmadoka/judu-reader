# 句读离线词义消歧与双语义项对齐｜第一阶段

2026-12-10 · 基线 `534b3ceacad2cede9d37298415e5a725337934c4`（v0.14.8 公开源码） · [Issue #1](https://github.com/lilinmadoka/judu-reader/issues/1)

**建议继续验证 Wink 词位、词元与词性，保留原有常用义路径。** 对齐结果可以帮助检索候选。专用 WSD 的排名明显更好，但本轮还没有达到自动推荐的准确率条件。COW 可以提供带来源的中文候选，是否适合作为学习释义仍需逐义人工核查。[复现命令与实验源码](../../research/dictionary-wsd) · [完整数据](../../research/dictionary-wsd/results/summary.json)

## 现有代码与隔离范围

| 位置 | 已核对的行为和接口 |
| --- | --- |
| [prototype-reader.js](../../prototype-reader.js#L291) · [查词与详解](../../prototype-reader.js#L717) | `wordTarget` 的普通路径默认没有 contextual entry，已有词位覆盖、词条覆盖、单词和导入短语。字典面板与浮层共用目标，浮层通过 `peekDefinitions` 取常用义。直接改成 contextual 会改变部分目标的 `cardKey`。 |
| [prototype-dictionary.js](../../prototype-dictionary.js#L45) · [prototype-word-relations.js](../../prototype-word-relations.js#L71) | 已有词形与 POS 候选、首候选逻辑和 `given`、`considering`、`issue` 等针对特定词位的规则。实验经 Node VM 加载实际实现，取常用首义与词形作为基线。 |
| [prototype-library.js](../../prototype-library.js#L190) · [prototype-transfer.js](../../prototype-transfer.js#L239) · [analysisVisible](../../prototype-reader.js#L843) | 导入释义、题面保护和标记序列化都有现成边界。详解按当前完成状态决定是否可见，词位标记有旧备份字段。 |
| [词库汇总](../../prototype-word-learning.js) · [复习分组](../../prototype-review-catalog.js) · [记忆调度](../../prototype-review-memory.js) · [学习数据](../../prototype-learning-state.js) | 词形、义项与已有复习记录用途不同。读到或推荐某个词义无法推断用户已经建立独立记忆卡。 |
| [桌面更新](../../prototype-desktop-update.js) · [macOS 更新](../../macos/ReaderUpdate.swift) · [离线构建](../../tools/build_offline.py) · [PWA](../../service-worker.js) | 下一阶段可另行承载可选模型包。当前安装包、签名更新、存储键、旧备份、题面保护、FSRS 和生产依赖维持基线。 |

## 固定资源与授权

| 资源 | 实验实际使用 |
| --- | --- |
| ECDICT | JuDu 基线中 39,278 条离线词条，使用已有词形与中文常用义，与上游快照分开记录。[项目归属](../../docs/asset-licenses.md) · [ECDICT 许可](../../ECDICT-LICENSE.txt) |
| WinkNLP | `wink-nlp@2.4.0`、`wink-eng-lite-web-model@1.8.1`，MIT。用 token 的词面、lemma、POS 按原文向前对齐，检查每一个被标记区间的首尾。没有用 Wink 做语义消歧或依存句法。 |
| Open English WordNet 2025 | 2025-edition `dc343f2`，WN-LMF XML 压缩包 11,363,503 B，107,519 个 synset。OEWN 更新按 CC BY 4.0 归属，Princeton 来源适用 WordNet License。实验输出有 sense 与 synset 标识和少量词义摘录。[OEWN 与 Princeton 许可声明](https://github.com/globalwordnet/english-wordnet/blob/2025-edition/LICENSE.md) |
| Chinese Open Wordnet 1.1 | `75d76e5`，WN-LMF 压缩包 2,902,528 B。采用 COW 归属与 WordNet 式许可声明，实验不使用拼音字段。[COW 许可](../../research/dictionary-wsd/notices/COW-LICENSE.txt) |
| Ettin reranker 17M | Apache-2.0，`9e4aa35`。原生 FP32 权重 67,193,928 B，arm64 量化 ONNX 17,127,704 B。两者使用同版 tokenizer 和单独提供的 CLS／Dense／GELU／LayerNorm／Dense 打分头。 |
| sign/Ettin-150m-WSD | 权重 Apache-2.0，`8751b57`，主文件 299,420,880 B。按模型输入选项接口构造目标标记，使用 128 类 decoder、拒答选项及固定遮罩位置。训练语料还需另行清查许可和重叠。 |
| 浏览器运行库 | ORT Web `1.31.0-dev.20260914-8d85527a0`（MIT），Hugging Face Tokenizers JS `0.2.0`。浏览器候选排序由研究 Worker 实例运行。 |

全部实下载文件的路径、版本、字节数和实物 SHA-256 见下载锁。Hugging Face 部分资源实际经镜像获得，权重对比固定 revision 的 LFS SHA-256，其余文件对比固定 revision 的 Git blob 后固定 SHA-256。原生推理开启本地和离线设置。资源许可、未跑候选的版本及原始链接见附录。[下载锁文件](../../research/dictionary-wsd/assets.lock.json) · [上游核验](dictionary-wsd-upstream.md)

## 数据集与计分

217 条原创语境，40 条校准，177 条最终测试。同一词族只出现在一个分区。类别计数为同词性多义 90、同形 70、词形变化 20、固定短语 6、不连续搭配 5、重复目标 2、长句 2、否定 4、歧义 6、专名 4、词表外 4、非英语 4。每例有标注词位（UTF-16）、目标词族、预期 POS 与 lemma、中文学习义、词义提示、证据和审核状态。**所有语句及初标均由 AI 起草，尚未经独立人工复核**，短语端点由标注提供。短语识别召回、自定义资料分布与训练语料重叠没有独立验证。区间为逐项 Wilson 95%，同词族内样本相关，区间应作描述性使用。[种子数据](../../research/dictionary-wsd/seed.txt)

177 条最终测试含 159 条可判定、18 条预期拒答。有 155 条能把预期义映射到 OEWN；其中存在接受多个 WordNet 细义项的标注。两类共 4 条暂未对齐的 `jam.traffic` 与 `given.specified` 保留在端到端分母。现有词形与 Wink 词形产生共用候选集，所有排序均用这个英文义项集。候选召回为 **155/155（已对齐词义）**，含未对齐项为 **155/159（97.5%）**。这是小型已覆盖词族上的召回。词层覆盖来自词库实测，仍需更广泛样本才能估计一般阅读资料的召回。[逐例结果](../../research/dictionary-wsd/results/cases.json)

| 可判定 159 条 | 现有词典／规则 | Wink |
| --- | ---: | ---: |
| lemma | 138/159（86.8%） | 154/159（96.9%） |
| POS | 107/159（67.3%） | 139/159（87.4%） |

Wink 对齐 173/173 条英语词位（含部分预期拒答项，95% 区间 97.8–100%）。已有专项词位规则在最终集触发 8 次。词元或词性匹配不能替代同词性多义的判断。

## 排序与拒答

| 方法 | Top-1（155 条） | Top-1 95% 区间 | Top-3（155 条） | 含未对齐的端到端 Top-1 |
| --- | ---: | ---: | ---: | ---: |
| 现有词典首选 lemma/POS 投影到 OEWN 顺序 | 57（36.8%） | 29.6–44.6% | 97（62.6%） | 57/159 |
| Wink lemma/POS 重排 | 76（49.0%） | 41.3–56.8% | 124（80.0%） | 76/159 |
| 英文定义与句子词汇重叠 | 71（45.8%） | 38.2–53.7% | 122（78.7%） | 71/159 |
| Ettin 17M 通用 FP32 | 39（25.2%） | 19.0–32.5% | 78（50.3%） | 39/159 |
| Ettin 17M 通用 int8 | 40（25.8%） | 19.6–33.2% | 78（50.3%） | 40/159 |
| sign 150M 专用 WSD | 122（78.7%） | 71.6–84.4% | 143（92.3%） | 122/159 |

现有软件没有直接输出 OEWN 义项。表中首选义是将原来的 lemma/POS 和 OEWN 发布序投影后比较。原实际浮层的中文首义另按关键词代理评分。FP32 和量化版的排序头相同，量化后的微小准确率差没有证据可归因于量化本身。专用模型在 68 条已映射同词性多义中答对 58 条，在 50 条同形中答对 39 条，类别比例与错误索引可查机读结果。[分项数据](../../research/dictionary-wsd/results/summary.json)

固定策略在 40 条校准集上要求至少答 10 条且观察准确率 ≥95%。只有专用模型在校准时满足（38/40，分差门槛 0），在最终集上却只能做到 **122/164（74.4%，95% 区间 67.2–80.5%）**，覆盖 164/177（92.7%，95% 区间 87.8–95.7%），拒答 12/18 条预期不确定项。最终集回看，专用模型分差 4 时在已对齐集答对 70/74（94.6%，95% 区间 86.9–97.9%），覆盖 74/155（47.7%，95% 区间 40.0–55.6%）。这个回看点仅描述曲线，不能作为上线阈值。模型分数和分差均未校准为概率。[CSV](../../research/dictionary-wsd/results/accuracy-coverage.csv) · [准确率—覆盖率图](../../research/dictionary-wsd/results/accuracy-coverage.png)

### 错误案例

- **词性正确仍选错义。** `draft-1` 语境要求初稿，专用模型将气流义排首位，预期义排第二。这一误判的首二名原始分差约 4.90，说明即使高分差也可能误判。
- **通用相似度容易贴错词义。** `run-4` 的预期是经营管理，17M 两版均未排入前三。专用模型排首位。相对地，同词性 `crane-1` 的起重机义三者都答对，不能由容易区分的例子推到更抽象的多义词。
- **预期义可能尚未和候选库存对上。** `jam-4` 为交通堵塞，本次尚未给该学习义绑定经过核查的 sense。专用模型首选拒答，最终统计仍计入端到端缺口。
- **同一个词面仍需词位。** 重复词实验给定每次出现的实际 span。 `issue-1` 的议题与 `issue-4` 的发布应显示各自候选，后者的原浮层仍可以先显示常见名词义。复现样例和逐条分数包含同形与不连续目标。[逐例预测](../../research/dictionary-wsd/results/cases.json)

## 中文义项对齐与缺口

只认双方都唯一、格式合法的 ILI。COW 的 46,189 个 synset 中 **40,487（87.7%）** 唯一对到 OEWN 2025，其中 40,462 有中文词条。3,669 个合法 ILI 在这版 OEWN 未匹配，2,033 个没有合法 ILI。本次两侧均未发现重复有效 ILI。以实际样本为分母，155 条已映射用例中 131 条的至少一个预期义有 COW 中文词条，即 **84.5%（95% 区间 78.0–89.4%）**。候选库存缩小后生成的实验索引是 346,605 B，只覆盖种子词族，完整词库大小尚未测。

中文首义的临时检查为关键词匹配。ECDICT 原首义是 **104/159**，英文 gloss 基线第一候选的 COW 首条中文词为 **32/155**，该方法的第一候选具有 COW 中文词的为 **116/155**。这是不同分母、不同来源的字符串代理。中文是否准确、自然、适合学习、是否漏掉可接受同义词，仍需人工双盲评估。不能据此给出真实中文学习义正确率。[双语案例与来源 ID](../../research/dictionary-wsd/results/bilingual-sample.json)

| 原创案例 | 对齐观察 |
| --- | --- |
| bank-1 / bank-4 | ILI 能区分银行和河岸，COW 首词「河边」与样例「河岸」可接近，但关键词计分会随用词改变。 |
| crane-1 / crane-4 | 吊车与鹤可各有来源，旧词典的常用义面板可继续显示两类。 |
| issue-4 | 接受的「发布」有两个临时英文候选，其中一个有「发表、出版、发布、发行」，另一个缺少 COW 映射。 |
| draft-1 / draft-4 | 「草图」不能直接用作文章「初稿」的释义，另一个义项有「气流、穿堂风」。 |
| port-1 | 港口义在 OEWN 里有已标记的 sense，COW 未对齐。仍可显示原有 ECDICT 常用义。 |

## 性能、离线与界面实测

Apple M4、16 GiB、macOS arm64、Chrome 158.0.8127.108、Node 24.21.0、Python 3.12.15。Mac 上原生模型使用同一候选输入，4 个 CPU 推理线程。专用模型从 BF16 权重加载后以 FP32 eager 在 CPU 上跑。热态模型计时使用 165 条有候选的最终用例，取每条候选批次总推理时间。峰值 RSS 为整进程含运行库，按 Darwin 字节转为 MiB。未用这些数字推算浏览器内存或在其他设备上的延迟。

| 原生方法 | 初始化 | 首次 | 热态 P50 / P95 | 峰值 RSS |
| --- | ---: | ---: | ---: | ---: |
| Ettin 17M FP32 | 75.4 ms | 62.5 ms | 7.3 / 36.6 ms | 401 MiB |
| Ettin 17M int8（ORT CPU） | 751.5 ms | 24.1 ms | 7.7 / 37.7 ms | 434 MiB |
| sign 150M 专用 | 497.8 ms | 112.0 ms | 47.2 / 215.4 ms | 1,025 MiB |

- **原查词。** Node VM 词典载入约 90 ms，首次查询约 0.63 ms，热查询 P95 约 0.039 ms（177 条）。Chrome 冷导航 `domInteractive` 227.3 ms（一次），应用就绪后的 50 次查词逻辑 P95 为 4.6 ms，到下一动画帧 P95 为 21.4 ms。后者是交互代理，不能替代跨设备冷首屏 P95。
- **本地 Wink。** Node 初始化约 35.9 ms，173 条热查 P95 约 0.043 ms。浏览器 Worker 第一次查到结果 58.2 ms，测得内部初始化 19.3 ms。词义模型无须为常用义阻塞主线程。
- **浏览器 17M int8。** Chrome 专用 Worker 中单线程 WASM 冷调用约 407.0 ms（含模型初始化 288.8 ms），9 次热态端到端 P50 / P95 为 86.3 / 123.9 ms。热态通过带宽断开仿真的 8 次查询。模型冷下载 404 仍显示常用义，快速切换丢弃 2 个过期响应。抓取的回环外请求计数为 0。报告的 27,644,380 B 仅是研究页主 renderer JS heap，不含 Worker 及 WASM 常驻内存。两页本轮 Long Task 采样未观测到条目。研究页预备资源合计 40,585,998 B，含开发 Worker bundle、WASM、模型、头部和词表。
- **浏览器结果一致性。** 10 次请求（含重复）中，WASM 与原生 int8 的 Top-1 一致 7 次，最大单义项原始分数差 3.55。候选的固定排序一致，另行抽查 85 对无填充 token 序列，JS 与 Python 均一致。批次填充、算子和打分头的逐张量一致性仍待核查。当前浏览器演示没有继承原生的整套准确率结果。
- **回归。** 原有 14 案例通过，原 Chrome 冒烟通过。四张截图为同一批原创句在原 v0.14.8 和对照页的真实操作结果。原查词浮层与右栏展示常用义，独立词典展示字典词条，研究页明确提示模型排序仍属研究。缺失或不确定时保留常用义。[回归记录](../../research/dictionary-wsd/results/regressions.md) · [浮层](../../research/dictionary-wsd/screenshots/01-current-peek.png) · [右栏](../../research/dictionary-wsd/screenshots/02-current-inspector.png) · [独立词典](../../research/dictionary-wsd/screenshots/03-current-standalone.png) · [搭载 WASM 的对照页](../../research/dictionary-wsd/screenshots/04-research-comparison.png)

## 下一阶段集成设计

1. **查询结果只读。** 建立 `LookupResult`，包含 `surface`、带置信证据的 `lemmaCandidates` 与 `pos`、`occurrence:{materialRevision,sentenceId,sentenceHash,spans}`、权限内的源句、`dictionaryCandidates`、`recommendedSenses`、`uncertainty` 和版本。每个候选包含词典命名空间义项 ID、synset 与 ILI、中文学习释义（可空）、来源版本、映射类型（精确／学习义归并／未对齐）和证据。词形找 lemma，义项按词典版本寻址，短语可有多个 span，出现实例与既有 `cardKey` 分开。细粒度 sense 可以由审核人员映射到同一学习义，保留双向来源记录。
2. **展示按权限渐进。** 首帧继续用同步常用词典。只有题面和回想状态允许时，才对当前词位检查用户确认、可靠的已导入释义、窄规则、通过验收的本地模型，最后保留常用候选。冲突时标明不确定。模型提供「本文可能义」，用户确认才显示为已确认。把同一结果供浮层、右栏和词库读取，同时让题面、回想和详解按规则取可展示字段。
3. **Worker 与版本缓存。** 后续请求带 generation、来源版本和词位指纹。结果回到 UI 时重新确认页面、词位和保护状态，词位变化丢弃旧请求。缓存键包括词库版、模型版、源句 hash、span、资料版和权限。短会话内存缓存可主动失效，持久化只放可重建、可单独清理的索引及模型资源。
4. **学习记录隔离。** 自动候选和用户确认的本句释义用独立来源键表达。默认沿用标记、`cardKey`、现有存储键与备份读取逻辑。用户确认本句释义不隐式改分或另建记忆卡。若以后需要调整卡片义项，另设计用户主动、可撤销的迁移并测试旧备份。
5. **模型包独立。** 在无模型、断网、加载失败时完整保留基础词典。可选包清单包含资源版本、体积、哈希、来源与签名校验状态，安装后同源加载，可单独卸载和回退。Web/PWA、桌面更新和离线构建分别测预装、下载、冷离线、重复升级、卸载和现有数据。浏览器端推理不向外部发送当前文句或词位。首轮可做只读词位预处理验证，在精读右栏用人工复核后的义项样本做接受度测试。

## 未执行与待决定

| 项目 | 状态及原因 |
| --- | --- |
| Ettin 32M／68M | 核验版本、体积及许可。17M 低于简单基线，本轮停在预定试验顺序的第一档。 |
| BEM／Glite LENS 双编码器 | 核验架构与发布入口。BEM 标示 NC 许可，Glite canonical 权重 1.192 GB 且为 NC，均无本轮可直接使用的量化 Web 包。没有运行推理或测 gloss 向量索引。 |
| Transformers.js 模型包装／专用 ONNX／WebGPU | 17M 公共 ONNX 只提供 backbone，研究 Worker 实测用 ORT WASM 与 JS 分词、单独处理打分头。未运行 Transformers.js 模型包装。专用模型无已核验的完整导出，本期只测原生 CPU。只检测到 WebGPU API，未实跑 GPU。 |
| 外部基准与训练 | 未跑 Raganato ALL，尚无训练／测试重叠审查和 PWN 到 OEWN 对齐。没启动蒸馏或其他训练。 |
| 多设备、能耗与安装包 | 只执行了 macOS 宿主 Chrome 与原生 CPU。Windows、Safari、WKWebView、iPad、PWA 安装冷离线、单文件 `file://`、低端设备、电量和发热未验证。 |
| 人工标注和中文质量 | 暂未做独立人工复核。希望先确认人工抽样方案、哪些学习义可归并，以及体积较大的可选模型优先覆盖哪些设备。至少用独立留出复评校准与拒答，再决定是否显示语境推荐。 |

本次可以作为下一轮开发审查基线。优先试验的顺序为词位和词形只读输出 → 双语学习义复核与独立校准 → 专用模型轻量化及跨端验证。当前通用 17M 不建议进入候选推荐。
