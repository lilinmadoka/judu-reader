# 句读词典集成预览｜Phase 2

2026-12-10。预览分支从公开生产源 `534b3ceacad2cede9d37298415e5a725337934c4` 建立。实现、测量与测试纳入实际阅读器。阶段一研究以固定提交供复核。[Phase 2 指导](https://github.com/lilinmadoka/judu-reader/issues/1#issuecomment-7575912893) · [Phase 1](https://github.com/lilinmadoka/judu-reader/blob/271de69809ccb8750bf200a02e60a7485314b3f8/docs/research/dictionary-wsd-phase-1.md) · [Phase 1.1](https://github.com/lilinmadoka/judu-reader/blob/3aae2766dee3717977e19450b5ca6e4374f255d0/docs/research/dictionary-wsd-phase-1-1.md)

## 真实阅读器中的交互

| 位置 | 预览行为 | 同尺寸对照 |
| --- | --- | --- |
| 原文查词 | 先尝试在所点词下方显示完整简明提示，必要时将词性并列展示在同一行。用原文字符矩形检测遮挡。原文空间不足时，把简义放进现有右栏顶部的临时提示槽，保持书页滚动位置。提示自动收起，右栏支持查看完整释义。短摘要只在中文义边界分隔，过长单义提示转到完整释义。 | [原 issue](dictionary-preview/screenshots/01-base-issue.png) · [词下浮层](dictionary-preview/screenshots/05-preview-issue-verb.png) · [页底时的右栏回退](dictionary-preview/screenshots/18-preview-bottom-fallback.png) |
| 右栏词汇详解 | 共用词头、音标、发音按钮和词性分组。已有整理义直接可读，较长 ECDICT 释义留在相应组或原始细义折叠中。多个词头、屈折标注、及物与不及物、原例句及来源可追溯。复杂条目带词性索引。 | [原 run](dictionary-preview/screenshots/02-base-run.png) · [新 run](dictionary-preview/screenshots/06-preview-run.png) · [纸页窄栏](dictionary-preview/screenshots/17-preview-paper-narrow.png) |
| 独立查词 | 复用词条，显式标明独立查询。搜索与关闭保留在头部，结果内部滚动。验证输入焦点、Esc 返回、移动端窗口宽度、发音控件和当前词条的加入学习。支持原有多语言资料词汇表及离线查词。 | [原独立词典](dictionary-preview/screenshots/03-base-dictionary.png) · [新独立词典](dictionary-preview/screenshots/07-preview-dictionary.png) · [390 px 视口](dictionary-preview/screenshots/19-preview-dictionary-mobile.png) |

当前摘要的优先次序是展示取舍，来源可回查。以 `run` 为例，原 ECDICT 的「奔跑、经营、运行」在同一个动词摘要并列；名词、形容词及其他动词义仍可见。没有导入 Phase 1.1 的 10 词 27 条未审义项。其他词汇使用既有来源，确切重复才合并，每条保留源标签与例句。由来源带来的不同例句、词性细分和独立义项分别保留。音标和播放沿用原 Flite／系统回退，本轮未加入按词性指定的 `record` 重音。[词条视图](../../prototype-lexicon-view.js) · [现有来源许可](../asset-licenses.md)

使用右栏和独立查词时，真实 `relatedWordsPanel` 和 `wordLearning`、`wordIgnores` 被保留。关系分为个人混淆、独立义项与用法、屈折、派生和词族、常见易混、形似候选，同一候选保留其原有关系标记。并未将形似候选记为一次个人混淆。原有逐词查义、查搭配、贴纸、词性颜色、合并和拆分路径沿用生产实现。 [独立查词](../../prototype-dictionary.js) · [关系展示及动作](../../prototype-word-discrimination.js) · [已标记的 record](dictionary-preview/screenshots/08-preview-record-marked.png) · [短语](dictionary-preview/screenshots/15-preview-phrase.png)

## 词位、权限和学习记录隔离

现有 `dictionaryEntry` 解析真实资料、单词和自定义短语。只读词条视图是其后续展示层。出现位置使用当前已加载资料对象作为运行期版本，核对材料 ID、句子 ID、精确原文和 UTF-16 范围。词面与 `cardKey` 继续由生产的 `makeTarget` 生成。`record` 的两处贴纸通过位置分开，原复习聚合仍保留共享 `cardKey`。词典辅助信号独立，不记入学习记录或缓存文件。 [查词接入](../../prototype-reader.js) · [只读词位校验](../../prototype-lexicon-view.js)

默认只显示常用义。试验地址参数启用未压缩 Wink Worker，将当前英文句子和词位只交给本机 Worker，全部字符按顺序对齐后使用可能的词形和词性。回包继续核对当前请求、词位、资料版本和权限。离开页面、切篇、切词、开独立词典、开设置、复习以及有空格保护的题面会取消或阻断相关请求。Worker 缺失、词位无匹配或非英语沿用原词典。合成的已确认语境案例没有接入产品，自动 WSD 在本轮没有开启。 [Worker 接口](../../prototype-lookup-signal.js)

专项浏览器测试使用公开旧版实际生成的备份，重复导入预览，并逐项检查贴纸位置、卡片 ID、FSRS 记忆、关联学习、少推荐和续读。备份须在目标入口能读取对应资料，试用指南区分资料和学习备份。词库、导入协议、FSRS 与七个桌面槽继续使用原实现。运行时测试使用临时 Chrome 配置及自建回环网页。 [浏览器数据](dictionary-preview/results/browser.json) · [试用和恢复说明](dictionary-preview/README.md)

## 性能与包体

Apple M4、16 GiB、macOS 27.0.1、Chrome 158.0.8127.108、Node 24.21.0。每次热态查词使用同一组词和同尺寸页面。原型多做了词义分层和正文避让，因而同步计算增加，到下一帧在此次样本仍接近原版。冷开指同一浏览器进程内重新导航并新建 Worker，浏览器 HTTP 缓存关闭，已安装的 PWA 缓存仍可用。计时不代表跨设备或首装网络性能。

| 测量 | 样本 | P50 | P95 |
| --- | ---: | ---: | ---: |
| 原版热查同步 | 126 | 0.9 ms | 1.3 ms |
| 预览热查同步 | 126 | 2.3 ms | 4.7 ms |
| 原版热查到下一帧 | 126 | 16.6 ms | 18.0 ms |
| 预览热查到下一帧 | 126 | 16.6 ms | 18.4 ms |
| 预览热查到 Wink 提示更新 | 90 | 3.9 ms | 7.7 ms |
| 预览重新导航到 DOM 可交互 | 10 | 130.0 ms | 201.1 ms |
| 预览新页面第一次同步查词 | 10 | 1.8 ms | 3.2 ms |
| 预览新页面首次 Wink 提示 | 10 | 82.4 ms | 132.4 ms |

用相同生产离线构建脚本对比，单文件增加 **17,928 B**，ZIP 中的压缩 HTML 增加 **5,397 B**。可选未压缩 Worker 是 **4,007,207 B**，本地估算 gzip **1,046,981 B**。实际公开安全的预览包包含原创样例和既有离线语音资源，普通 ZIP **18,785,844 B**，带可选词位信号的 ZIP **19,850,437 B**。 [实测包体和 SHA-256](dictionary-preview/results/build.json) · [浏览器测量](dictionary-preview/results/browser.json)

## 检查与边界

Chrome 专项覆盖同一词位快速切换、题面和回想保护、日语导入、真实学习动作、窄栏/缩放、长词与词表外、断网 PWA、正常单文件与可选 Worker 单文件。WKWebView 复跑生产 HTML 的浏览器载入路径，HTTP 与本地文件均验证常用义、独立查询焦点和可选信号。Windows、iPad、独立 Safari、已有签名桌面安装壳的更新链、独立的发音质量评审、屏幕阅读器全面验收尚未验证。 [现有回归](dictionary-preview/results/regressions.md) · [WKWebView](dictionary-preview/results/webkit.json)

97 条人工词义盲审尚未收回。审查表保留可接受多个义项、修订后的中文、候选缺失或语境不足的字段。未收回人工标签前沿用原生产词条与阶段一测量口径。本期技术评审建议先关注常用义的密度、短提示的停靠位置和右栏词性索引，再审查词义与来源。 [盲审表和复现](dictionary-preview/README.md)
