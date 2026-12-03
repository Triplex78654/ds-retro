import Foundation
import WebKit

/// Sert le lecteur web sous retro://app/ : tout vient de l'app ou de ses dossiers, rien d'un autre site.
///   /player.html, …   → dossier Web de l'app
///   /emulateur/…      → émulateur web (EmulatorJS) intégré à l'app
///   /jeux/<c>/<f>     → Documents/Jeux
///   /sauvegardes/<c>/<f> → Documents/Sauvegardes
final class RetroSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "retro"

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        guard let fichier = Self.resoudre(url.path),
              let donnees = try? Data(contentsOf: fichier, options: .mappedIfSafe) else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1",
                                    headerFields: ["Access-Control-Allow-Origin": "*", "Content-Length": "0"])!
            urlSchemeTask.didReceive(r)
            urlSchemeTask.didReceive(Data())
            urlSchemeTask.didFinish()
            return
        }
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": Self.typeMime(fichier),
            "Content-Length": String(donnees.count),
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-store",
        ])!
        urlSchemeTask.didReceive(r)
        urlSchemeTask.didReceive(donnees)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    static func resoudre(_ chemin: String) -> URL? {
        let parties = chemin.split(separator: "/").map(String.init)
        guard let premier = parties.first, !parties.contains(".."), !parties.contains(".") else { return nil }
        let base: URL?
        let reste: [String]
        switch premier {
        case "emulateur":
            base = Bundle.main.url(forResource: "emulateur", withExtension: nil)
            reste = Array(parties.dropFirst())
        case "jeux":
            base = Dossiers.jeux
            reste = Array(parties.dropFirst())
        case "sauvegardes":
            base = Dossiers.sauvegardes
            reste = Array(parties.dropFirst())
        default:
            base = Bundle.main.url(forResource: "Web", withExtension: nil)
            reste = parties
        }
        guard var url = base, !reste.isEmpty else { return nil }
        for p in reste { url.appendPathComponent(p) }
        var dossier: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &dossier), !dossier.boolValue else { return nil }
        return url
    }

    static func typeMime(_ url: URL) -> String {
        switch url.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "wasm": return "application/wasm"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        default: return "application/octet-stream"
        }
    }
}
