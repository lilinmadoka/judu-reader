# 回归与浏览器验证

2026-12-10，Apple M4 / 16 GiB / macOS arm64，Node 24.21.0，Chrome 158.0.8127.108。生产测试在研究分支对应的 v0.14.8 源码上执行。

| 命令 | 实际结果 |
| --- | --- |
| `node --test tests/*.test.mjs` | 14 通过，0 失败，0 跳过 |
| `node tests/reader-smoke.mjs` | 通过。覆盖阅读、全局复习、文章队列、回想与辨析分别记分、快捷键、会话恢复、词库练习、放松模式 |
| `node research/dictionary-wsd/browser.mjs <scratch>` | 通过。原浮层、右栏、独立词典和对照页各捕获一张实图。8 次断网热态推理成功，冷态模型请求返回 404 后仍显示常用义，2 个过期响应被丢弃 |
| `node token-parity.mjs <scratch> \| python token_parity.py <scratch>`（路径见 README） | 85 对无填充输入的 token ID 序列一致 |

断网由 CDP 网络仿真触发。测试页显式拒绝非回环加载，监测记录中的回环以外 HTTP 请求为 0。原网页使用临时 Chrome 配置和只注入内存的原创样例。运行这些命令不会读写日常使用的浏览器存储。详细定量结果见 [summary.json](summary.json)。
