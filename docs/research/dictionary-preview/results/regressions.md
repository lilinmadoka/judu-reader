# 词典集成预览实测

2026-12-10，Apple M4、16 GiB、macOS 27.0.1。Chrome 158.0.8127.108、Node 24.21.0。

| 命令或环境 | 结果 |
| --- | --- |
| `node --test tests/*.test.mjs` | 19 通过，0 失败，0 跳过。含先前 14 条及 5 条词典专项。 |
| `node tests/reader-smoke.mjs` | 现有 Web/PWA 浏览器冒烟通过。含离线重载、备份、复习、词库、快捷键和放松模式。 |
| 同一冒烟命令加正式离线构建 HTML 路径 | 现有单文件浏览器冒烟通过。 |
| `node tests/dictionary-browser.mjs` | 词典专项通过，含原版对照、旧版备份重复导入、真实点击操作、纸页缩放、连续阅读、冷态/热态、19 张真实截图、PWA 与两种单文件断网。 |
| WKWebView 非持久化环境 | 实际集成预览 HTTP 与 `file://` 均通过常用义、词位信号和独立词典检查。 |
| 独立 Safari、Windows、iPad、正式签名壳的升级链 | 本轮未验证。Chrome 390 px 检查为窄屏模拟。 |

性能、确切包体、测试覆盖和人工复核边界见 [技术报告](../../dictionary-phase-2.md)。所有截图使用公开、原创的测试材料。
