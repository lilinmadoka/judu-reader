# 句读 JuDu Reader

## 下载最新版

| 设备 | 下载 | 打开方式 |
| --- | --- | --- |
| Windows | [下载 Windows 安装版](https://github.com/lilinmadoka/judu-reader/releases/latest/download/JuDu-Windows.cmd) | 下载后双击。以后用桌面的「句读」，联网时会自动检查更新。 |
| macOS | [下载 Mac 桌面版](https://github.com/lilinmadoka/judu-reader/releases/latest/download/JuDu-macOS.dmg) | 打开 DMG，把「句读」拖进「应用程序」。支持 Apple 芯片与 Intel，系统需为 macOS 13.3 或更新。 |
| Mac / Windows 便携使用 | [下载通用离线版 ZIP](https://github.com/lilinmadoka/judu-reader/releases/latest/download/JuDu-Offline.zip) | 解压到固定文件夹，双击「打开句读.html」。 |
| 浏览器 | [打开在线试读](https://lilinmadoka.github.io/judu-reader/) | 点击即用，可先体验。 |

Mac 与 Windows 桌面版使用同一发布渠道，联网打开时检查程序更新。公开下载附原创练习和离线词典。可以在「试卷库」导入自己的资料，学习记录保存在当前设备。

[最新版发布说明](https://github.com/lilinmadoka/judu-reader/releases/latest) · [历次版本](https://github.com/lilinmadoka/judu-reader/releases)

句读用于英语精读、查词与计时复习。阅读页面的左栏是英文和练习，右栏是词典、句子详解或复习。

## 精读流程

1. 点单词查看常用义、词形和构词信息。双击贴上手撕胶带，再双击可以揭下。触屏上点单词后，用右栏的「贴上标记」。
2. 点段落旁的「选句」，再点目标句子。右栏先给意群与结构，接着解释读法，完整译文在最后。
3. 做完本篇可以查看段落译文和参考答案。读完后可标为「已精读」，试卷库会显示完成篇数。
4. 向下读时每篇会自动记住续读位置，也可点段旁的书签手动指定。点「阅读」从续读位置接着读，侧边回形针跳到最新一处胶带。
5. 右栏「复习」在原文旁练习本篇标记过的单词和表达。可按原文或乱序练习，作答和反馈分别计时。
6. 点 `Aa` 可调整正文字号、行宽和计时显示。连续五分钟无操作时，学习计时暂停。

## 导入和保存

试卷库中有一篇原创示例。点「复制导入提示词」，把提示词和照片、PDF 或讲义一起发给能处理附件的对话工具。下载 JSON 后从「导入 JSON」加入。可导入纯文章、四级题目或含多篇阅读的整库文件。格式见 [导入说明](导入说明.md) 和 [示例文件](示例导入.json)。

导入内容、生词、作答和进度由当前浏览器保存，各设备单独记录。通过「试卷库 → 备份和导入帮助」可以导入和导出学习记录。另存原始资料文件便于恢复。直接打开离线 HTML 时，保留同一文件路径，并使用同一浏览器读取原来的学习记录。

## 从仓库源码构建离线试读版

```sh
python3 tools/build_offline.py /tmp/judu-reader-offline.zip
python3 tools/build_offline.py --ipad /tmp/judu-reader-ipad.zip
```

发布网页版前执行 `python3 tools/stamp_web.py`，使离线缓存跟随本次发布的文件更新。

## 许可

项目原创代码和示例采用 [MIT 许可证](LICENSE)。内置词典节选来自 [ECDICT](https://github.com/skywind3000/ECDICT)，保留 [ECDICT 许可](ECDICT-LICENSE.txt)。构词所用的词族关系节选来自 [Princeton WordNet 3.0](https://wordnet.princeton.edu/)，遵守 [WordNet 许可](WORDNET-LICENSE.txt)。

公开版本使用原创阅读材料。导入第三方内容时，请遵守其授权条件。
