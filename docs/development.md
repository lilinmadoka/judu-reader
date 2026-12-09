# 开发与构建

## Web、离线与测试

需要 Python 3.9 或以上。运行交互回归还需 Node.js 22 或以上及 Chrome / Chromium。可用 `CHROME_PATH` 指定 Chrome 路径。测试使用临时浏览器配置。

```sh
python3 tools/serve_preview.py
python3 tools/stamp_web.py
python3 -m tools.build_release dist
python3 tools/build_offline.py --ipad dist/JuDu-iPad.zip
node --test tests/*.test.mjs
node tests/reader-smoke.mjs
```

`dist/program.html` 是供审查的数据槽位模板。`dist/JuDu-Offline.zip` 有可直接打开的示例页面，含离线发音资源。可将解压的 `打开句读.html` 传给浏览器回归脚本，验证打包形态。Pages 保留根目录发布及原 Service Worker 更新流程。发音回退的大型资源在首次请求后单独缓存。

## 桌面构建和签名

```sh
python3 -m tools.build_release dist --platform windows --update-signing-key /path/to/private-key.pem
python3 -m tools.build_release dist --platform all --update-signing-key /path/to/private-key.pem
```

Windows 打包使用 Python 和 OpenSSL，原生运行验收使用 Windows。macOS 额外需要 Swift 工具链、`iconutil`、`codesign` 和 `hdiutil`。桌面构建验证签名密钥与已安装启动器中固定的公钥是否匹配。密钥由发布者从仓库外提供。无签名的构建可用于程序源码审查和离线回归。

保持现有资源名 `JuDu-macOS.dmg`、`JuDu-Windows.cmd`、`JuDu-Offline.zip` 和 `judu-windows-program.zip`。自动更新始终通过签名数据包传递程序模板。

## 词表和材质

```sh
python3 tools/build_prototype_dictionary.py /path/to/ecdict.csv
python3 tools/build_prototype_word_family.py /path/to/WNdb-3.0.tar.gz
python3 -m pip install Pillow numpy scipy
python3 tools/build_frosted_glass.py
python3 tools/build_public_textures.py
python3 tools/stamp_web.py
```

词典重建从现有公开样例计算覆盖，所需输入与许可证见[资源来源](asset-licenses.md)。重建会写回词典索引和词表，提交前应重跑查词及阅读回归。
