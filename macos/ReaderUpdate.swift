import CryptoKit
import Foundation
import Security

struct ReaderUpdate {
    static let downloadURL = URL(string: "https://github.com/lilinmadoka/judu-reader/releases/latest/download/judu-windows-program.zip")!
    private static let limit = 12 * 1024 * 1024
    private static let slots = ["material", "dictionary-data", "library", "dictionary", "exam-vocabulary", "word-family", "storage"]
    private let root: URL
    let entry: URL
    private let publicKey: URL
    private var pending: URL { root.appendingPathComponent("program-update.zip") }
    private var lastCheck: URL { root.appendingPathComponent("last-update-check") }

    enum UpdateError: Error { case malformed, rejected }
    private struct Manifest: Decodable {
        let format: String
        let version: String
        let sha256: String
    }

    init(root: URL, publicKey: URL) {
        self.root = root
        self.publicKey = publicKey
        entry = root.appendingPathComponent("打开句读.html")
    }

    static func version(_ page: String) throws -> String {
        let regex = try NSRegularExpression(pattern: "<!--judu:windows-program:([0-9]+\\.[0-9]+\\.[0-9]+)-->")
        let matches = regex.matches(in: page, range: NSRange(page.startIndex..., in: page))
        guard matches.count == 1, let range = Range(matches[0].range(at: 1), in: page) else { throw UpdateError.malformed }
        return String(page[range])
    }

    func prepare(from bundledEntry: URL) throws {
        let files = FileManager.default
        try files.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        if !files.fileExists(atPath: entry.path) {
            try files.copyItem(at: bundledEntry, to: entry)
        }
        let resources = bundledEntry.deletingLastPathComponent()
        let archive = resources.appendingPathComponent("archive", isDirectory: true)
        if files.fileExists(atPath: archive.path) {
            let localArchive = root.appendingPathComponent("archive", isDirectory: true)
            try files.createDirectory(at: localArchive, withIntermediateDirectories: true)
            for pdf in try files.contentsOfDirectory(at: archive, includingPropertiesForKeys: nil)
                where pdf.pathExtension.lowercased() == "pdf" {
                let local = localArchive.appendingPathComponent(pdf.lastPathComponent)
                if !files.fileExists(atPath: local.path) { try files.copyItem(at: pdf, to: local) }
            }
        }
        for name in ["prototype-flite-0-1-1.js", "prototype-flite-license.txt"] {
            let bundled = resources.appendingPathComponent(name)
            let local = root.appendingPathComponent(name)
            if files.fileExists(atPath: bundled.path), !files.fileExists(atPath: local.path) {
                try files.copyItem(at: bundled, to: local)
            }
        }
    }

    func reconcileBundledProgram(_ templateURL: URL) throws -> Bool {
        let template = try String(contentsOf: templateURL, encoding: .utf8)
        return try replaceProgram(with: template, version: Self.version(template))
    }

    var currentVersion: String? {
        (try? String(contentsOf: entry, encoding: .utf8)).flatMap { try? Self.version($0) }
    }

    var pendingVersion: String? {
        guard FileManager.default.fileExists(atPath: pending.path) else { return nil }
        return (try? verify(package: pending))?.0.version
    }

    @discardableResult
    func applyPending() throws -> Bool {
        guard FileManager.default.fileExists(atPath: pending.path) else { return false }
        defer { try? FileManager.default.removeItem(at: pending) }
        let (manifest, template) = try verify(package: pending)
        return try replaceProgram(with: template, version: manifest.version)
    }

    private func replaceProgram(with template: String, version: String) throws -> Bool {
        let current = try String(contentsOf: entry, encoding: .utf8)
        guard try Self.version(current).compare(version, options: .numeric) == .orderedAscending else { return false }
        var page = template
        for name in Self.slots {
            let start = "<!--judu:local:\(name):start-->"
            let end = "<!--judu:local:\(name):end-->"
            guard let first = current.range(of: start), let last = current.range(of: end),
                  first.upperBound < last.lowerBound,
                  current.range(of: start, options: .backwards) == first,
                  current.range(of: end, options: .backwards) == last,
                  let empty = page.range(of: start + end),
                  page.range(of: start + end, options: .backwards) == empty else { throw UpdateError.malformed }
            page.replaceSubrange(empty, with: current[first.lowerBound..<last.upperBound])
        }
        try Data(current.utf8).write(to: root.appendingPathComponent("previous-version.html"), options: .atomic)
        try Data(page.utf8).write(to: entry, options: .atomic)
        return true
    }

    func checkInBackground(force: Bool = false, progress: ((Int?) -> Void)? = nil, completion: ((Result<Bool, Error>) -> Void)? = nil) {
        let recent = try? lastCheck.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
        if !force, let recent, Date().timeIntervalSince(recent) < 15 * 60 {
            completion?(.success(false))
            return
        }
        let delegate = UpdateDownload(
            limit: Self.limit, progress: progress,
            receive: { file in
                let (manifest, _) = try verify(package: file)
                let current = try Self.version(String(contentsOf: entry, encoding: .utf8))
                let newer = current.compare(manifest.version, options: .numeric) == .orderedAscending
                if newer { try Data(contentsOf: file).write(to: pending, options: .atomic) }
                return newer
            },
            completion: { result in
                if case .success = result { try? Data().write(to: lastCheck, options: .atomic) }
                completion?(result)
            })
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 65
        config.httpAdditionalHeaders = ["User-Agent": "JuDu-macOS-Updater"]
        let session = URLSession(configuration: config, delegate: delegate, delegateQueue: nil)
        var request = URLRequest(url: Self.downloadURL)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        session.downloadTask(with: request).resume()
    }

    private func verify(package: URL) throws -> (Manifest, String) {
        guard let size = try package.resourceValues(forKeys: [.fileSizeKey]).fileSize, size > 0, size <= Self.limit else {
            throw UpdateError.malformed
        }
        let manifestBytes = try readEntry("manifest.json", package: package, limit: 4096)
        let signature = try readEntry("manifest.sig", package: package, limit: 512)
        let keyData = try Data(contentsOf: publicKey)
        let attributes: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeRSA,
                                          kSecAttrKeyClass as String: kSecAttrKeyClassPublic]
        guard let key = SecKeyCreateWithData(keyData as CFData, attributes as CFDictionary, nil),
              SecKeyVerifySignature(key, .rsaSignatureMessagePKCS1v15SHA256, manifestBytes as CFData, signature as CFData, nil)
        else { throw UpdateError.rejected }
        let manifest = try JSONDecoder().decode(Manifest.self, from: manifestBytes)
        let templateBytes = try readEntry("program.html", package: package, limit: Self.limit)
        let digest = SHA256.hash(data: templateBytes).map { String(format: "%02x", $0) }.joined()
        guard manifest.format == "judu-windows-program-v1", digest == manifest.sha256,
              let template = String(data: templateBytes, encoding: .utf8),
              try Self.version(template) == manifest.version else { throw UpdateError.rejected }
        return (manifest, template)
    }

    private func readEntry(_ name: String, package: URL, limit: Int) throws -> Data {
        let stream = Pipe()
        let task = Process()
        task.executableURL = URL(fileURLWithPath: "/usr/bin/unzip")
        task.arguments = ["-p", package.path, name]
        task.standardOutput = stream
        task.standardError = FileHandle.nullDevice
        try task.run()
        let handle = stream.fileHandleForReading
        defer {
            try? handle.close()
            if task.isRunning { task.terminate() }
            task.waitUntilExit()
        }
        var result = Data()
        while let bytes = try handle.read(upToCount: 16 * 1024), !bytes.isEmpty {
            guard result.count + bytes.count <= limit else { throw UpdateError.malformed }
            result.append(bytes)
        }
        task.waitUntilExit()
        guard task.terminationStatus == 0, !result.isEmpty else { throw UpdateError.malformed }
        return result
    }
}

private final class UpdateDownload: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    let limit: Int
    let progress: ((Int?) -> Void)?
    let receive: (URL) throws -> Bool
    let completion: (Result<Bool, Error>) -> Void
    private var result: Result<Bool, Error>?
    private var percent = -10

    init(limit: Int, progress: ((Int?) -> Void)?, receive: @escaping (URL) throws -> Bool,
         completion: @escaping (Result<Bool, Error>) -> Void) {
        self.limit = limit
        self.progress = progress
        self.receive = receive
        self.completion = completion
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64,
                    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        if totalBytesWritten > limit || totalBytesExpectedToWrite > limit { downloadTask.cancel(); return }
        if totalBytesExpectedToWrite > 0 {
            let value = min(100, Int(100 * totalBytesWritten / totalBytesExpectedToWrite))
            if value - percent >= 5 { percent = value; progress?(value) }
        } else if percent == -10 { percent = -1; progress?(nil) }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        guard (downloadTask.response as? HTTPURLResponse)?.statusCode == 200 else { return }
        result = Result { try receive(location) }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        completion(result ?? .failure(error ?? ReaderUpdate.UpdateError.rejected))
        session.finishTasksAndInvalidate()
    }
}
