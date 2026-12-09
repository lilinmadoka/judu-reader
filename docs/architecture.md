# 项目架构

`index.html` 是同一套 Web、离线和桌面程序的结构入口。生产脚本在根目录保留原有文件名，GitHub Pages 从 `main` 的根目录发布。离线和桌面打包工具会内联前端；程序更新进一步以资料槽位分离代码与资料。

| 层级 | 入口和职责 |
| --- | --- |
| 启动与导航 | `prototype-reader-start.js` 装配页面、计时与复习，`prototype-reader-navigation.js` 管理界面、阅读定位和学习提示。 |
| 阅读界面 | `prototype-reader.js` 绑定原题、双栏详解、词义浮层与标记。`prototype-folios.js` 与阅读样式处理纸面和分页。 |
| 词典与词库 | `prototype-dictionary.js` 管查词及释义渲染，`prototype-word-relations.js` 管词形和义项关系，`prototype-word-learning.js` 管关联词和辨析任务。 |
| 复习 | `prototype-review-catalog.js` 决定资格、范围及排序。`prototype-article-review.js` 管篇内与全局会话、暂停、续练和撤销。`prototype-review-memory.js` 用内置 FSRS 排程普通回想。辨析在 `prototype-word-discrimination.js` 作答并独立记分。 |
| 首页与存储 | `prototype-study-home.js` 展示学习记录、复习建议与图表。 `prototype-study-log.js` 保存每日进度，`prototype-learning-state.js` 处理记录合并。导入资料使用 IndexedDB，并保留旧存储的迁移入口。 |
| 设置与放松 | `prototype-reader-settings.js` 管快捷键、复习和提醒偏好。`prototype-study-clock.js` 驱动闲置与休息。`prototype-relax-{scene,view,rain}.js` 分开处理网格、镜头视差、材质和雨滴。 |
| 构建与更新 | `tools/` 处理缓存、词典与打包。 `windows/` 与 `macos/` 提供启动、验签与数据保留逻辑。 |
| 研究与回归 | `research/` 存放独立视觉原型，`docs/research/` 保存研究记录。`tests/` 检查学习数据、复习逻辑、词汇辨析、放松前景及完整交互。 |

## 数据边界

公开内置资料是项目原创示例。`prototype-library-data.js` 是公开索引及内容，`prototype-dictionary-data.js`、`prototype-cet4-data.js`、`prototype-word-family.js` 是可再构建的上游词典数据。用户导入资料、贴纸、笔记和进度写入设备本地存储。

桌面更新模板保留 material、dictionary-data、library、dictionary、exam-vocabulary、word-family、storage 七个槽位。升级器校验签名和 HTML 摘要，然后从原有应用取出各槽位内容并写入新程序。Pages 和公开离线 HTML 继续使用 `judu-reader.*` 的存储命名。
