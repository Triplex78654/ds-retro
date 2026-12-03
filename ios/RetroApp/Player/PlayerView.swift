import SwiftUI
import WebKit

/// Tient la WebView du jeu en cours pour pouvoir sauvegarder avant de fermer.
final class Partie: ObservableObject {
    weak var webView: WKWebView?

    /// Demande au lecteur d'envoyer la sauvegarde en jeu, puis appelle `fin`.
    func sauverPuis(_ fin: @escaping () -> Void) {
        guard let w = webView else { return fin() }
        w.evaluateJavaScript("window.retroSauver && window.retroSauver()") { _, _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: fin)
        }
    }
}

struct PlayerView: View {
    let jeu: Jeu
    let console: ConsoleSystem
    @Environment(\.dismiss) private var dismiss
    @StateObject private var partie = Partie()

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            EmulateurWeb(jeu: jeu, coeur: console.coeur ?? "", partie: partie)
                .ignoresSafeArea(edges: [.bottom, .horizontal])
            Button {
                partie.sauverPuis { dismiss() }
            } label: {
                Image(systemName: "xmark.circle.fill")
                    .font(.system(size: 30))
                    .symbolRenderingMode(.palette)
                    .foregroundStyle(.white, .black.opacity(0.55))
            }
            .accessibilityLabel("Quitter le jeu")
            .padding(.trailing, 14)
            .padding(.top, 4)
        }
        .statusBarHidden()
        .persistentSystemOverlays(.hidden)
    }
}

/// WebView qui charge retro://app/player.html avec le jeu et le cœur à utiliser.
struct EmulateurWeb: UIViewRepresentable {
    let jeu: Jeu
    let coeur: String
    let partie: Partie

    func makeCoordinator() -> Coordinateur { Coordinateur() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(RetroSchemeHandler(), forURLScheme: RetroSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(context.coordinator, name: "retro")

        let w = WKWebView(frame: .zero, configuration: config)
        w.isOpaque = false
        w.backgroundColor = .black
        w.scrollView.isScrollEnabled = false
        w.scrollView.contentInsetAdjustmentBehavior = .never
        if #available(iOS 16.4, *) { w.isInspectable = true }
        partie.webView = w

        var c = URLComponents()
        c.scheme = RetroSchemeHandler.scheme
        c.host = "app"
        c.path = "/player.html"
        c.queryItems = [
            URLQueryItem(name: "console", value: jeu.console),
            URLQueryItem(name: "fichier", value: jeu.url.lastPathComponent),
            URLQueryItem(name: "coeur", value: coeur),
            URLQueryItem(name: "nom", value: jeu.nom),
        ]
        if let url = c.url { w.load(URLRequest(url: url)) }
        return w
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinateur) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "retro")
    }

    /// Reçoit les sauvegardes en jeu envoyées par le lecteur et les écrit dans Documents/Sauvegardes.
    final class Coordinateur: NSObject, WKScriptMessageHandler {
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let m = message.body as? [String: Any], m["type"] as? String == "sauvegarde",
                  let console = m["console"] as? String, Catalogue.console(console) != nil,
                  let fichier = m["fichier"] as? String, !fichier.contains("/"), !fichier.hasPrefix("."),
                  let b64 = m["donnees"] as? String, let donnees = Data(base64Encoded: b64), !donnees.isEmpty else { return }
            let dossier = Dossiers.sauvegardes.appendingPathComponent(console, isDirectory: true)
            try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
            try? donnees.write(to: dossier.appendingPathComponent(fichier + ".srm"), options: .atomic)
        }
    }
}

/// Switch, PSP : le jeu s'ouvre dans l'app d'émulation installée à côté (MeloNX, PPSSPP).
struct OuvrirExterneView: View {
    let jeu: Jeu
    let console: ConsoleSystem
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    private var theme: RetroTheme { RetroTheme(rawValue: themeRawValue) ?? .japan }

    var body: some View {
        let app = console.appExterne ?? "l'émulateur"
        VStack(alignment: .leading, spacing: 18) {
            Text(jeu.nom).font(.title2.bold())
            Text("\(console.nom) se joue dans \(app), une app d'émulation à installer à côté de Rétro. Touche « Ouvrir dans \(app) » puis choisis \(app) dans la liste.")
                .foregroundStyle(.secondary)
            ShareLink(item: jeu.url) {
                Label("Ouvrir dans \(app)", systemImage: "arrow.up.forward.app")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            if case let .externe(_, aide) = console.moteur {
                Link(destination: aide) {
                    Label("Installer \(app)", systemImage: "arrow.down.circle")
                }
            }
            if console.id == "switch" {
                Text("MeloNX a besoin des clés (prod.keys) et du firmware de ta Switch, et du JIT activé (StikDebug). Un iPhone 15 Pro ou plus récent est conseillé.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Spacer()
        }
        .padding(24)
        .tint(theme.accent)
        .presentationDetents([.medium])
    }
}
