import AppKit
import WebKit

final class PublicReader: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    private var window: NSWindow!
    private var web: WKWebView!
    private var update: ReaderUpdate!
    private var updateState: [String: Any] = [:]
    private var checking = false
    private var fullCompanion: URL?
    private var support: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    }
    private var folderName: String {
        Bundle.main.object(forInfoDictionaryKey: "JuDuDataFolder") as? String ?? "JuDuReader"
    }
    private func hasLocalEntry(_ directory: String) -> Bool {
        FileManager.default.fileExists(atPath: support.appendingPathComponent(directory + "/打开句读.html").path)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        if folderName == "JuDuReader", hasLocalEntry("JuDuReaderFull") {
            let companion = Bundle.main.bundleURL.appendingPathComponent("Contents/Applications/句读完整版.app")
            if FileManager.default.fileExists(atPath: companion.path) {
                fullCompanion = companion
                var preference = UserDefaults.standard.string(forKey: "JuDuPreferredEdition")
                if hasLocalEntry("JuDuReader"), preference == nil {
                    let alert = NSAlert()
                    alert.messageText = "打开哪套本机资料？"
                    alert.informativeText = "这台 Mac 保存着公开版和完整版的资料。选之前学习时用的那一套，之后会记住。"
                    alert.addButton(withTitle: "打开完整版")
                    alert.addButton(withTitle: "打开公开版")
                    preference = alert.runModal() == .alertFirstButtonReturn ? "full" : "public"
                    UserDefaults.standard.set(preference, forKey: "JuDuPreferredEdition")
                }
                if !hasLocalEntry("JuDuReader") || preference == "full" {
                    openFull()
                    return
                }
            }
        }
        let menu = NSMenu()
        let application = NSMenu()
        application.addItem(withTitle: "关于句读", action: #selector(showAbout), keyEquivalent: "").target = self
        application.addItem(withTitle: "检查更新", action: #selector(checkForUpdates), keyEquivalent: "").target = self
        if fullCompanion != nil {
            application.addItem(withTitle: "打开本机完整版", action: #selector(openFull), keyEquivalent: "").target = self
        }
        application.addItem(.separator())
        application.addItem(withTitle: "退出句读", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenu(title: "编辑")
        for (title, action, key) in [("撤销", "undo:", "z"), ("重做", "redo:", "Z"), ("剪切", "cut:", "x"),
                                     ("复制", "copy:", "c"), ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        let view = NSMenu(title: "显示")
        view.addItem(withTitle: "重新载入", action: #selector(reloadPage), keyEquivalent: "r").target = self
        for submenu in [application, edit, view] {
            let item = NSMenuItem()
            menu.addItem(item)
            item.submenu = submenu
        }
        NSApp.mainMenu = menu

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.add(self, name: "juduUpdate")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1200, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "句读"
        window.minSize = NSSize(width: 560, height: 450)
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("JuDuPublicReaderWindow")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        do {
            guard let key = Bundle.main.url(forResource: "program-update-public", withExtension: "der"),
                  let template = Bundle.main.url(forResource: "program-template", withExtension: "html")
            else { throw CocoaError(.fileNoSuchFile) }
            update = ReaderUpdate(root: support.appendingPathComponent(folderName, isDirectory: true), publicKey: key)
            if let page = Bundle.main.url(forResource: "打开句读", withExtension: "html") {
                try update.prepare(from: page)
            } else if !hasLocalEntry(folderName) { throw CocoaError(.fileNoSuchFile) }
            var installed = false
            do { installed = try update.reconcileBundledProgram(template) }
            catch { setUpdateState("error"); NSLog("JuDu skipped a bundled update: %@", error.localizedDescription) }
            if installed {
                setUpdateState("installed")
                showEntry()
            } else { reloadPage() }
        } catch {
            NSLog("Unable to open local reader: %@", error.localizedDescription)
            web.loadHTMLString("<meta charset=utf-8><h1>句读暂时无法启动</h1><p>请确认本机的应用数据目录可写，然后重新打开。</p>", baseURL: nil)
        }
    }

    @objc private func openFull() {
        guard let companion = fullCompanion else { return }
        if !NSRunningApplication.runningApplications(withBundleIdentifier: "com.lilinmadoka.judu.reader.full").isEmpty {
            let alert = NSAlert()
            alert.messageText = "先退出正在运行的句读完整版"
            alert.informativeText = "用 ⌘Q 退出旧窗口，再打开新版「句读」。程序会沿用完整版的原资料和进度。"
            alert.runModal()
            if window == nil { NSApp.terminate(nil) }
            return
        }
        let configuration = NSWorkspace.OpenConfiguration()
        NSWorkspace.shared.openApplication(at: companion, configuration: configuration) { _, error in
            DispatchQueue.main.async {
                if let error {
                    NSAlert(error: error).runModal()
                    if self.window == nil { NSApp.terminate(nil) }
                } else {
                    UserDefaults.standard.set("full", forKey: "JuDuPreferredEdition")
                    NSApp.terminate(nil)
                }
            }
        }
    }

    @objc private func reloadPage() {
        guard let update else { return }
        var applied = false
        do {
            applied = try update.applyPending()
            if applied { setUpdateState("installed") }
        } catch { setUpdateState("error"); NSLog("JuDu skipped a pending update: %@", error.localizedDescription) }
        showEntry()
        if !applied, updateState["phase"] as? String != "error" { requestUpdate(force: false) }
    }

    private func showEntry() {
        web.loadFileURL(update.entry, allowingReadAccessTo: update.entry.deletingLastPathComponent())
    }

    @objc private func checkForUpdates() { requestUpdate(force: true) }

    private func requestUpdate(force: Bool) {
        guard let update, !checking else { return }
        if let target = update.pendingVersion { setUpdateState("ready", next: target); return }
        checking = true
        setUpdateState("checking")
        update.checkInBackground(force: force, progress: { [weak self] percent in
            DispatchQueue.main.async { self?.setUpdateState("downloading", percent: percent) }
        }, completion: { [weak self] result in
            DispatchQueue.main.async {
                guard let self else { return }
                self.checking = false
                switch result {
                case .success(let newer):
                    self.setUpdateState(newer ? "ready" : "current", next: newer ? update.pendingVersion : nil)
                case .failure: self.setUpdateState("error")
                }
            }
        })
    }

    private func setUpdateState(_ phase: String, next: String? = nil, percent: Int? = nil) {
        updateState = ["phase": phase, "at": Date().timeIntervalSince1970 * 1_000]
        updateState["current"] = update.currentVersion
        updateState["next"] = next
        updateState["percent"] = percent
        renderUpdateState()
    }

    private func renderUpdateState() {
        guard !updateState.isEmpty,
              let data = try? JSONSerialization.data(withJSONObject: updateState),
              let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.renderJuDuDesktopUpdate?.(\(json))")
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { renderUpdateState() }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.webView?.url?.path == update?.entry.path else { return }
        switch message.body as? String {
        case "check": checkForUpdates()
        case "apply": reloadPage()
        default: break
        }
    }

    @objc private func showAbout() {
        if let update, let page = try? String(contentsOf: update.entry, encoding: .utf8),
           let version = try? ReaderUpdate.version(page) {
            NSApp.orderFrontStandardAboutPanel(options: [.applicationVersion: version])
        } else { NSApp.orderFrontStandardAboutPanel(nil) }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func openReaderLink(_ url: URL) {
        if ["https", "http"].contains(url.scheme) {
            NSWorkspace.shared.open(url)
        } else if let update, url.isFileURL, url.pathExtension.lowercased() == "pdf" {
            let archive = update.entry.deletingLastPathComponent().appendingPathComponent("archive", isDirectory: true)
            let parent = url.deletingLastPathComponent()
            if parent.resolvingSymlinksInPath().standardizedFileURL.path == archive.resolvingSymlinksInPath().standardizedFileURL.path,
               FileManager.default.fileExists(atPath: url.path) {
                NSWorkspace.shared.open(url)
            }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload || url.scheme == "blob" {
            decisionHandler(.download)
        } else if url.scheme == "about" || (url.isFileURL && url.path == update?.entry.path) {
            decisionHandler(.allow)
        } else {
            if action.navigationType == .linkActivated { openReaderLink(url) }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if url.scheme == "blob" { webView.load(action.request) }
            else { openReaderLink(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.url : nil) }
    }
}

@main
enum JuDuDesktop {
    static func main() {
        let app = NSApplication.shared
        let delegate = PublicReader()
        app.delegate = delegate
        app.run()
    }
}
