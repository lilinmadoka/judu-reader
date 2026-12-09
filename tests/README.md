# 句读的维护检查

- `node --test tests/learning-architecture.test.mjs` 检查资料分类与精读筛选、复习筛选、数据冲突合并、导入回滚、每日统计去重和闲置计时。
- `node tests/reader-smoke.mjs` 在独立浏览器配置和临时端口验证 PWA 缓存、离线重开、首页、续读、到期复习、撤销、备份恢复、刷新后的数据、拖入混合文件后的逐份反馈，以及更新提示可见时的设置入口。需要 Node 22+、Python 3 和 Chrome 或 Chromium。可以用 `CHROME_PATH` 指定浏览器路径。传入打包后的「打开句读.html」路径可验证单文件版本。
- 发布验证使用旧版应用自己的更新入口，核对签名和本地资料槽位，再用同一个浏览器入口查看保存的学习数据。

复习资格与到期状态在 `prototype-review-catalog.js`，记忆排程在 `prototype-review-memory.js`。学习数据的快照和合并在 `prototype-learning-state.js`，每日活动及统计口径在 `prototype-study-log.js`。页面切换和启动顺序分别在 `prototype-reader-navigation.js` 和 `prototype-reader-start.js`。
