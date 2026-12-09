"""Build standalone macOS images for Apple silicon and Intel Macs."""

from pathlib import Path
import plistlib
import shutil
import subprocess
from tempfile import TemporaryDirectory


ROOT = Path(__file__).resolve().parent


def build_mac_app(output, assets, key, version, *, full=False):
    name = "句读完整版" if full else "句读"
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="judu-mac-") as work:
        folder = Path(work)
        disk = folder / "image"
        bundle = disk / (name + ".app")
        contents = bundle / "Contents"
        resources = contents / "Resources"
        binaries = contents / "MacOS"
        resources.mkdir(parents=True)
        binaries.mkdir()
        targets = ("arm64-apple-macos13.3", "x86_64-apple-macos13.3")
        sdk = subprocess.check_output(["xcrun", "--sdk", "macosx", "--show-sdk-path"], text=True).strip()
        for target in targets:
            subprocess.run(["xcrun", "--sdk", "macosx", "swiftc", "-O", "-sdk", sdk, "-target", target,
                            str(ROOT / "PublicReader.swift"), str(ROOT / "ReaderUpdate.swift"),
                            "-o", str(folder / target)], check=True)
        binary = binaries / "JuDu"
        subprocess.run(["xcrun", "lipo", "-create", *(str(folder / target) for target in targets),
                        "-output", str(binary)], check=True)
        binary.chmod(0o755)
        for filename, value in assets.items():
            resource = resources / filename
            resource.parent.mkdir(parents=True, exist_ok=True)
            resource.write_bytes(value.encode("utf-8") if isinstance(value, str) else value)
        subprocess.run(["openssl", "rsa", "-in", str(key), "-RSAPublicKey_out", "-outform", "DER",
                        "-out", str(resources / "program-update-public.der")], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(["/usr/bin/iconutil", "-c", "icns", str(ROOT / "Icon.iconset"),
                        "-o", str(resources / "JuDu.icns")], check=True)
        info = {
            "CFBundleName": name, "CFBundleDisplayName": name, "CFBundleExecutable": "JuDu",
            "CFBundleIdentifier": "com.lilinmadoka.judu.reader" + (".full" if full else ""), "CFBundlePackageType": "APPL",
            "JuDuDataFolder": "JuDuReaderFull" if full else "JuDuReader",
            "CFBundleVersion": version, "CFBundleShortVersionString": version,
            "CFBundleIconFile": "JuDu", "LSMinimumSystemVersion": "13.3",
            "NSHighResolutionCapable": True,
        }
        (contents / "Info.plist").write_bytes(plistlib.dumps(info))
        if not full:
            companion = contents / "Applications" / "句读完整版.app" / "Contents"
            (companion / "Resources").mkdir(parents=True)
            (companion / "MacOS").mkdir()
            shutil.copy2(binary, companion / "MacOS" / "JuDu")
            for filename in ("program-update-public.der", "program-template.html", "JuDu.icns"):
                shutil.copy2(resources / filename, companion / "Resources" / filename)
            companion_info = {**info, "CFBundleName": "句读完整版", "CFBundleDisplayName": "句读完整版",
                              "CFBundleIdentifier": "com.lilinmadoka.judu.reader.full", "JuDuDataFolder": "JuDuReaderFull"}
            (companion / "Info.plist").write_bytes(plistlib.dumps(companion_info))
            subprocess.run(["/usr/bin/codesign", "--force", "--sign", "-", str(companion.parent)], check=True)
        subprocess.run(["/usr/bin/codesign", "--force", "--sign", "-", str(bundle)], check=True)
        subprocess.run(["/usr/bin/codesign", "--verify", "--strict", str(bundle)], check=True)
        (disk / "Applications").symlink_to("/Applications")
        edition_help = (
            "内含本机版四级原卷、逐句精读、词典和离线英语发音。\n"
            "从安卓迁移时，先在旧设备保留原版。把自己的资料 JSON 导入「资料库 → 导入资料」，再用「备份和导入帮助 → 导入备份」恢复学习记录。\n"
            "如果需要用浏览器打开，可在 Finder 右键应用并选择「显示包内容」，打开 Contents/Resources/打开句读.html。使用同一个入口保存学习记录。\n"
            if full else
            "程序内附原创示例和词典，可以在资料库导入自己的文章。\n"
        )
        (disk / "打开说明.txt").write_text(
            f"把「{name}」拖进「Applications」，然后从应用程序打开。\n"
            + edition_help +
            "联网打开会检查新版，下载完成后重新打开句读或按 ⌘R 即可应用。\n"
            "此安装包使用临时签名，首次启动可能显示系统提示。\n",
            encoding="utf-8")
        subprocess.run(["/usr/bin/hdiutil", "create", "-quiet", "-volname", name, "-srcfolder", str(disk),
                        "-format", "UDZO", "-ov", str(output)], check=True)
        print(output, output.stat().st_size)
