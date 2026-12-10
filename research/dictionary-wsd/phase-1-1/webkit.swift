import AppKit
import Foundation
import WebKit

@MainActor
final class Runner: NSObject, WKNavigationDelegate {
    private let window = NSWindow(contentRect: NSRect(x: 10, y: 10, width: 1100, height: 760),
                                  styleMask: [.titled], backing: .buffered, defer: false)
    private let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1100, height: 760))
    private let targets: [URL]
    private var index = 0
    private var results = [[String: Any]]()

    init(targets: [URL]) {
        self.targets = targets
        super.init()
        window.contentView = web
        web.navigationDelegate = self
    }

    func next() {
        if index == targets.count {
            let data = try! JSONSerialization.data(withJSONObject: results, options: [.prettyPrinted, .sortedKeys])
            print(String(decoding: data, as: UTF8.self))
            exit(results.allSatisfy { ($0["base"] as? Bool == true) && ($0["wink"] as? Bool == true) } ? 0 : 1)
        }
        let url = targets[index]
        if url.isFileURL {
            web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        } else {
            web.load(URLRequest(url: url))
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { @MainActor in
            let answer = try? await webView.callAsyncJavaScript("""
            const check = async f => {
              const end = performance.now() + 4000;
              while (performance.now() < end) {
                if (f()) return true;
                await new Promise(r=>setTimeout(r,20));
              }
              return false;
            };
            const ready = await check(()=>!!window.dictionaryStudy);
            if (!ready) return {base:false,wink:false,state:"missing-page"};
            document.querySelector(".case-target").click();
            const base = document.querySelector("#detail").textContent.includes("问题；议题");
            document.querySelector("#context-toggle").click();
            await check(()=>dictionaryStudy.runtime!=="cold");
            document.querySelector("#open-dictionary").click();
            const dialog = document.querySelector("dialog");
            const independent = dialog.open && !document.querySelector("#dictionary-detail").textContent.includes("Wink");
            dialog.close();
            return {base,wink:dictionaryStudy.runtime==="ready",state:dictionaryStudy.runtime,
                    independent,workerSample:dictionaryStudy.worker.at(-1),workerSent:dictionaryStudy.sent,ua:navigator.userAgent};
            """, arguments: [:], in: nil, contentWorld: .page)
            let value = answer as? [String: Any] ?? ["base":false,"wink":false,"state":"script-error"]
            results.append(value.merging(["transport":targets[index].isFileURL ? "file" : "loopback"]) { first,_ in first })
            index += 1
            next()
        }
    }
}

@main
struct Main {
    @MainActor
    static func main() {
        let application = NSApplication.shared
        application.setActivationPolicy(.prohibited)
        let targets = CommandLine.arguments.dropFirst().compactMap { URL(string: $0) }
        guard !targets.isEmpty else { exit(2) }
        let runner = Runner(targets: targets)
        DispatchQueue.main.asyncAfter(deadline: .now() + 26) {
            FileHandle.standardError.write(Data("Timed out waiting for WKWebView.\n".utf8))
            exit(1)
        }
        runner.next()
        application.run()
    }
}
