# Phase 1.1 实测记录

2026-12-10 · Apple M4、16 GiB · macOS 27.0.1 · Node 24.21.0 · Chrome 158.0.8127.108。

| 命令 | 实际结果 |
| --- | --- |
| `node --test tests/*.test.mjs` | 14 通过，0 失败，0 跳过 |
| `node tests/reader-smoke.mjs` | 通过。阅读、全局和篇章复习、辨析记录、键盘、会话恢复、词库与放松模式 |
| `node phase-1-1/evaluate.mjs <scratch> <out>` | 完成 217 条旧样本探查、36 条边界挑战、24 条短语和 8 条公版摘录；四类非法对齐用例均拒绝 |
| `node phase-1-1/browser.mjs <out>` | 八组场景通过，含 126 次原版＋128 次原型热查、30 连点、断网、无 Worker、基本键盘焦点、小屏、单文件。15 张实际截图 |
| `webkit.swift` | 本地 WKWebView 的 HTTP 及 `file://` 均通过。Safari 17 目标的压缩 Worker 对照在同 WKWebView 内触发栈溢出，词典回退仍可用 |

生产冒烟在研究检出中运行。Chrome 研究脚本使用回环源、临时配置及无私人数据的原创测试句。上述路径简写见[完整命令](../README.md)。
