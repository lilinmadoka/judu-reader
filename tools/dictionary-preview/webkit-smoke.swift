import AppKit
import Foundation
import WebKit

@MainActor
final class PreviewTest: NSObject, WKNavigationDelegate {
    let window = NSWindow(contentRect: NSRect(x: 0,y: 0,width: 1100,height: 770),
                          styleMask: [.titled], backing: .buffered, defer: false)
    let view: WKWebView
    let fixture: String
    let entries: [URL]
    var records = [[String: Any]]()

    init(entries: [URL], fixture: String) {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        view = WKWebView(frame: .zero, configuration: configuration)
        self.fixture = fixture
        self.entries = entries
        super.init()
        view.navigationDelegate = self
        window.contentView = view
        window.orderBack(nil)
    }

    func openNext() {
        if records.count == entries.count {
            let bytes = try! JSONSerialization.data(withJSONObject: records, options: [.prettyPrinted, .sortedKeys])
            print(String(decoding: bytes, as: UTF8.self))
            exit(records.allSatisfy { ($0["popupRun"] as? Bool == true) &&
                ($0["nominalSense"] as? Bool == true) && ($0["dictionaryFocus"] as? Bool == true) } ? 0 : 1)
        }
        let url = entries[records.count]
        if url.isFileURL {
            view.loadFileURL(url, allowingReadAccessTo:url.deletingLastPathComponent())
        } else {
            view.load(URLRequest(url:url))
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { @MainActor in
            let eval = try? await webView.callAsyncJavaScript("""
                const raw=JSON.parse(fixture);
                const paper=decodePaperPack(raw);
                storedPapers.set(paper.id,paper);
                catalogue=paperCatalogue();
                openMaterial(paper.id+":reading");
                readerSettings.autoPronounce=false;
                const sentence=bySentence.get("s3"), position=sentence.words.findIndex(word=>word.text==="run");
                showLookup(wordTarget(sentence,position),bySentencePosition.get("s3:"+position));
                const popupRun=(get("peek").textContent+get("peek-dock").textContent).includes("奔跑；经营；运行");
                const nominalSense=!!get("inspect-content").querySelector('[data-lex-pos="名词"]');
                const deadline=performance.now()+2500;
                while(lookupSignalEnabled&&!get("lookup-signal")&&performance.now()<deadline) await new Promise(r=>setTimeout(r,30));
                const wink=!!get("lookup-signal"), hidden=document.hidden;
                get("inspect-dictionary-search").click();
                const dictionaryFocus=get("dictionary-search").open&&document.activeElement.id==="dictionary-search-input";
                const noContext=!get("dictionary-search-result").textContent.includes("词形参考");
                get("dictionary-search").close();
                return {popupRun,nominalSense,dictionaryFocus,noContext,wink,hidden,ua:navigator.userAgent};
                """, arguments: ["fixture":fixture], in:nil, contentWorld:.page)
            let page = entries[records.count]
            let value = eval as? [String:Any] ?? ["popupRun":false, "state":"script-error"]
            records.append(value.merging(["path":page.isFileURL ? "file":"http"]) { first,_ in first })
            openNext()
        }
    }
}

@main
struct Main {
    @MainActor static func main() {
        let args = Array(CommandLine.arguments.dropFirst())
        guard args.count>=2, let fixture=try? String(contentsOfFile:args[0],encoding:.utf8) else { exit(2) }
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        let test=PreviewTest(entries:args.dropFirst().compactMap(URL.init(string:)),fixture:fixture)
        DispatchQueue.main.asyncAfter(deadline:.now()+25) {
            FileHandle.standardError.write(Data("WKWebView preview timed out\n".utf8))
            exit(1)
        }
        test.openNext()
        app.run()
    }
}
