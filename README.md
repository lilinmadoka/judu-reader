# 句读

句读是一个支持桌面浏览器和电脑应用的英语精读工具。在原文上查词、看句子结构、贴下需要记忆的词，然后回到同一篇文章复习。公开版附原创阅读示例和离线词典，资料库支持导入自己的文章、讲义和分篇练习。

- [网页版](https://lilinmadoka.github.io/judu-reader/)支持浏览器安装和离线缓存。
- [下载 macOS](https://github.com/lilinmadoka/judu-reader/releases/latest/download/JuDu-macOS.dmg) · [下载 Windows](https://github.com/lilinmadoka/judu-reader/releases/latest/download/JuDu-Windows.cmd) · [下载离线 ZIP](https://github.com/lilinmadoka/judu-reader/releases/latest/download/JuDu-Offline.zip)

## 阅读与复习

- 单击原文查常用义、词形和构词。双击贴标记，触屏可用右栏标记按钮。
- 用段边按钮选句。右栏先展示意群与结构，再展示直译。
- 在右栏点「开始复习」，系统按优先级安排本篇任务。首页支持跨篇复习，词库有专项辨析和连线。
- 进度和学习记录保存在当前设备上。用资料库的备份和导入功能迁移。离线 HTML 建议保留同一文件路径和浏览器。

[导入说明](导入说明.md) · [原创样例文件](示例导入.json)

## 开发

从仓库根目录运行以下命令。

```sh
python3 tools/serve_preview.py
node --test tests/*.test.mjs
node tests/reader-smoke.mjs
```

本地地址是 `http://127.0.0.1:8768/`。阶梯式阅读、词库、复习和放松模式共用这套前端。修改运行资源后执行 `python3 tools/stamp_web.py`，更新 Pages 的缓存指纹。

```sh
python3 -m tools.build_release dist
python3 tools/build_offline.py --ipad dist/JuDu-iPad.zip
```

默认编出离线包和供审查的更新模板。带签名的 Windows/macOS 构建见 [开发与构建](docs/development.md)。现有 Release 下载链接与桌面更新入口沿用原协议。

[项目架构](docs/architecture.md) · [版本记录](CHANGELOG.md) · [设计基线](docs/design-baseline.md) · [v0.14.8 源码审查](docs/source-audit-v0.14.8.md) · [资源来源与许可](docs/asset-licenses.md)

## 许可

项目原创代码及原创阅读示例使用 [MIT 许可证](LICENSE)。上游词库、字体、算法库、发音引擎和研究原型中的第三方运行库附各自的许可说明。私人学习档案和试卷资料由用户保存在设备上。
