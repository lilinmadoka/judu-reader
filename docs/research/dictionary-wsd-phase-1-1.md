# 句读词典优化 Phase 1.1｜数据复核、词位和展示原型

2026-12-10。上一阶段的固定研究提交为 `271de69809ccb8750bf200a02e60a7485314b3f8`，生产对照使用 `534b3ceacad2cede9d37298415e5a725337934c4`。本轮以新增研究目录交付。 [评审原文](https://github.com/lilinmadoka/judu-reader/issues/1#issuecomment-7574936432) · [原型与复现](../../research/dictionary-wsd/phase-1-1)

**本轮建议用只读词位和分层词条继续评审查词。** 词位本身可以精确定位，Wink 在实际样本中仍会猜错词性和词元。原型让浮层优先显示少量常用义，右栏和独立词典共享一套完整词条结构，另设可关闭的 Wink 信号。

## 词位、词形、词性与短语

对每一个 Wink token，从上一个文字符号的结束位置顺序匹配。原文的空格、制表、换行等间隙保留，标点和非空白字符不能跳过。通过原文重建和 UTF-16 区间双重校验后，才可能向 UI 返回词形、词性。破碎的代理对、截断 token、遗失的标点和丢失的尾部文本作为四类拒答测试。文种依据资料元数据，未经验证的自动语言识别不在本次实验中。[实现](../../research/dictionary-wsd/phase-1-1/alignment.mjs) · [样本](../../research/dictionary-wsd/phase-1-1/fixtures.mjs) · [全量输出和区间](../../research/dictionary-wsd/phase-1-1/results/alignment.json)

| 样本 | 原文逐字符重建 | 给定目标对齐 | lemma 正确 | POS 正确 |
| --- | ---: | ---: | ---: | ---: |
| 旧 Phase 1 英语探查，校准与测试合计 | 213/213 | 213/213 | 194/199 | 174/199 |
| 新英语边界挑战 | 33/33 | 33/33 | 24/29 | 24/29 |
| Carroll 公版摘录，用于校准流程 | 4/4 | 4/4 | 2/4 | 4/4 |
| Wilde 公版摘录，独立留出流程 | 4/4 | 4/4 | 4/4 | 4/4 |

旧英语样本的词位 95% Wilson 区间为 98.2–100%，新边界样本为 89.6–100%。新边界的 lemma、POS 计数都是 24/29，95% 区间为 65.5–92.4%。其中四个英语样本只检查词位（缩写、标点式缩写及 emoji），非英语元数据组 7/7 均跳过英语分析。自然阅读的留出仅 4 条，不能外推其准确率。所有本轮 POS 或词元期望均为研究标注，人工审核流程尚未启动。旧数据表使用研究原始分区，并保留原有结果；本轮只重新探查词位与语言预处理。

具体误差为：`maple’s leaves` 的 `leaves` 被判为 `leave/VERB`，`found a school` 被还原为 `find`，`re-entered` 未还原。同句「To record ... paper record」的两个目标都能定位，但第一个动词被 Wink 判为名词。NFC/NFD 拼写重建分别成功，`résumé` 在挑战语境被误判为专名。Carroll 的两个错误都是连字符词被拆成带内部空格的输出。研究原型保留 `leaf/leave`、`find/found` 的多个词头和原词典候选。

短语另外测盲识别。只有完整句子输入窄规则，给定词位只用于评估。16 个正例和 8 个干扰句中，给定词位精确对齐 **16/16**，从整句主动发现的召回为 **13/16（81.3%）**，精度 **13/17（76.5%）**，95% Wilson 区间分别为 57.0–93.4% 和 52.7–90.4%。规则漏过较长间隔及未收录搭配，也把 `look up at the stars` 的字面方位、一条沿街转弯的 `turn down` 误当成预期短语。这个结果支持保留用户框选和词位对齐；自动搭配提示仍需额外验证。短语规则没有接管 UI。

## 词典来源与盲审

新增可审核包有 **10 个词头、27 条学习核心义样例**，其中 25 条记录了 OEWN 源 ID，2 条明确标记未对齐。覆盖 `issue`、`bank`、`record`、`leaves`、`draft`、`run`、`found` 和 `crane`。词性统一为可用分组，词形仍指向多个词头。精炼层允许将相近词典源义放入同一个学习义；保留每个 OEWN sense、synset、ILI、更细的 ECDICT 原义和例句。仅按词头、统一词性及归一化文字去重；跨来源的义项归并采用逐条映射。COW 同义词以带来源候选显示，缺口留空。原始词典数据来自项目现有 ECDICT，每次预览仍加载整份词表。发音调用明确标为本机的英语语音，由系统安装情况决定。[增量包](../../research/dictionary-wsd/phase-1-1/results/knowledge-preview.json) · [上游授权](dictionary-wsd-upstream.md)

**纠正上一轮 `draft-1` 的错误。** Phase 1 的正则将「文章初稿」匹配给 `oewn-draft__1.06.01..`（设计或画作的初步草图），报告还把模型第一名写成了「气流」。回查已提交的预测与源释义，模型实际第一名是 `oewn-draft__1.10.00..`（创作过程中的书面作品版本，COW「草稿」）；气流另是 `oewn-draft__1.19.00..`。所以 **这例目前属于标签争议，原报告中对它的模型误判解释撤回**。在所有类似标签人工核对之前，固定 Phase 1 产物和准确率保持其原始、暂定口径。 [旧逐例输出](../../research/dictionary-wsd/results/cases.json) · [新审核清单](../../research/dictionary-wsd/phase-1-1/results/human-review.json)

人工清单 97 条全部为待核。88 条来自 Phase 1 分层抽样，覆盖全部四条未映射项、15 条高分分歧、同词性多义、否定、歧义和短语等，另有同一句中前一个 `record`、8 条经实际文本核对的公版摘录。两部作品和两个词族集合分别互斥，旧集合仅用于复核，不重新用来选阈值。清单带原句、UTF-16 词位、草拟中文、无模型排序的英文候选及来源，可填写多个可接受项、缺失或信息不足、审核人和证据。自然阅读样本目前只验证了来源和机械对齐，对阅读文本的外推还需要更多作者与体裁。**未取得独立人工标签，新增候选召回、WSD 排名、准确率—覆盖率曲线和中文质量均暂不计分。** [评估规则](../../research/dictionary-wsd/phase-1-1/evaluation-plan.md) · [审核 CSV](../../research/dictionary-wsd/phase-1-1/results/human-review.csv) · [公版来源与样本哈希](../../research/dictionary-wsd/phase-1-1/results/natural-provenance.json)

## 三处查词界面

| 场景 | 原型决策与实际对照 |
| --- | --- |
| 原文浮层 | 词头或词形提示加一至两行常用候选；文字下方可用时浮现，碰到下一行或边界则进入独立纸页底栏，避免压住原文或滚动。点击后即可显示，无需等待 Wink。 [原来](../../research/dictionary-wsd/phase-1-1/screenshots/01-baseline-peek.png) · [候选](../../research/dictionary-wsd/phase-1-1/screenshots/04-candidate-peek.png) · [页底回退](../../research/dictionary-wsd/phase-1-1/screenshots/14-bottom-dock.png) |
| 右栏 | 以词头、音标、词性和核心义为主，原始中英文释义按需展开；易混、派生与词族、独立用法各有位置。操作保留为低干扰文字控制。可切换词性索引，先选词性再浏览。 [现有右栏](../../research/dictionary-wsd/phase-1-1/screenshots/02-baseline-inspector.png) · [学习义优先](../../research/dictionary-wsd/phase-1-1/screenshots/05-candidate-inspector.png) · [词性索引](../../research/dictionary-wsd/phase-1-1/screenshots/13-pos-index.png) |
| 独立词典 | 共用同一个词条组件，明确「无原文语境」。查询及关闭固定在面板上方，长结果在内部滚动，Esc 后回到触发入口。 [原独立词典](../../research/dictionary-wsd/phase-1-1/screenshots/03-baseline-dictionary.png) · [紧凑候选](../../research/dictionary-wsd/phase-1-1/screenshots/12-standalone-run.png) · [390 px](../../research/dictionary-wsd/phase-1-1/screenshots/15-mobile-dictionary.png) |

常用义同步显示。可选 Worker 信号以候选形式显示，过期结果在 UI 丢弃，词形与词性提示不移除其他候选。原型独立表示 source、occurrence 和只读的现有词面 cardKey 投影；模拟「加入学习」「少推荐」「贴纸」只在当前页面内存生效。相同词面可共用投影键，但贴纸按出现位置独立。本轮对题面与回想统一关闭查义和独立搜索，不发送 Worker 请求，已确认来源展示是独立且带明确标识的合成测试场景。正式题面权限和卡片映射需要在后续评审时接入生产的状态判断。[词位 (record)](../../research/dictionary-wsd/phase-1-1/screenshots/07-same-sentence-record.png) · [动词 issue](../../research/dictionary-wsd/phase-1-1/screenshots/06-issue-verb.png) · [leaves](../../research/dictionary-wsd/phase-1-1/screenshots/08-leaves.png) · [crane](../../research/dictionary-wsd/phase-1-1/screenshots/09-crane.png) · [draft](../../research/dictionary-wsd/phase-1-1/screenshots/10-draft.png) · [found](../../research/dictionary-wsd/phase-1-1/screenshots/11-found.png)

## 性能与兼容性

Apple M4、16 GiB、macOS 27.0.1、Chrome 158.0.8127.108、Node 24.21.0。Chrome 原版和原型使用同一批原创句，生产整页和独立原型的加载范围不同。词位测试依次查询八种场景，同一案例的第二次 Worker 查询使用上一句本地缓存。热查以最近秩 P50／P95 计，浏览器开始计算到响应及更新前采样。单次冷导航只作观察，不能视为冷启动分位数。

| 测项 | P50 | P95 | 观察数 |
| --- | ---: | ---: | ---: |
| 原版同步查词并更新 DOM | 1.8 ms | 2.5 ms | 126 |
| 原版从触发到下一帧 | 16.7 ms | 17.6 ms | 126 |
| 原型同步常用义并更新 DOM | 1.1 ms | 1.6 ms | 128 |
| 原型从触发到下一帧 | 16.2 ms | 17.4 ms | 128 |
| 原型 Wink Worker 往返 | 0.7 ms | 1.1 ms | 128 |

冷导航 `domInteractive` 原版 230 ms、原型 85.2 ms；首个同步查词原版 9.4 ms、原型 1.8 ms；首次启动 Worker 后返回 56.7 ms。30 次快速点词丢弃 29 个过期结果。Chrome 通过预热后模拟断网查询、冷态无 Worker 回退和断网冷开的 `file://` 单文件。检测到的外部 HTTP 请求为 0，测试窗口未观察到主进程 Long Task。这不是低端设备或长正文的性能数据。1420 px 桌面布局、小屏 390 px、模态关闭键与焦点返回均在实际浏览器执行。[Chrome 数据](../../research/dictionary-wsd/phase-1-1/results/browser.json)

WKWebView 实测回环 HTTP 和本地文件均通过常用义、独立词典与 Wink 启动。对照发现，esbuild 在相同 Safari 17 目标压缩 Worker 后会在 WKWebView 抛出最大调用栈错误；关闭该 Worker 的压缩后两条路径恢复。保留未经压缩的 Worker，并以 gzip 尺寸比较网络传输成本。[WKWebView](../../research/dictionary-wsd/phase-1-1/results/webkit.json) · [压缩对照](../../research/dictionary-wsd/phase-1-1/results/webkit-minified-control.json)

| 构建资源 | 原字节 | gzip 字节 |
| --- | ---: | ---: |
| 原型页＋前端逻辑，含小型知识包 | 44,512 | 16,452 |
| 复用的 v0.14.8 本地词典 | 5,894,788 | 1,824,350 |
| 按需 Wink Worker | 4,009,080 | 1,053,038 |
| 单文件原型合计 | 10,257,824 | 2,903,675 |

小型知识包 **11,927 B**，增量打包阶段合并约 0.4 ms，额外自然阅读词义从已锁定 OEWN 提取 43 条，约 1.67 s；整页打包约 0.44 s。文件实际 gzip 为本地测算，开发用 HTTP 服务未启用压缩。无神经 WSD 权重随包分发。原有 14 项单测和 Chrome 现有冒烟均通过。 [构建实测](../../research/dictionary-wsd/phase-1-1/results/build-stats.json) · [回归与边界](../../research/dictionary-wsd/phase-1-1/results/regressions.md)

## 阶段结论和后续门槛

建议用「学习义优先」评审默认右栏，把「词性索引」作为对照。词位标记和普通查词保持即时，同词性多义或词形冲突时保留多个候选。Wink 适合用作辅助证据；`record`、`leaves` 和 `found` 表明它还不能承担硬过滤或语境义展示。先让两位审核者独立检查 97 条清单，集中复核基本释义、四条未对齐、来源合并以及高分分歧。审核通过后再按词族和作品扩充自然阅读及独立留出，分别度量候选召回、中文义和选择性推荐。

本轮未运行额外 150M、17M 扩展、BEM、Glite、训练和 Raganato ALL，研究资源用于词典数据与 UI；外部基准的版本对齐及训练重叠尚待评估。未验证独立 Safari、Windows、真实 iPad、正式安装壳/升级链、屏幕阅读器、系统发音质量、能耗及长期记忆数据。实验 WKWebView 结果限此测试宿主，Chrome 小屏为视口模拟。Phase 1 文件、生产代码、学习数据迁移与发布版本均保持原基线，正式接入等待用户评审。
