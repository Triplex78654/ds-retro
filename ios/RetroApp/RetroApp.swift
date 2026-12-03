import SwiftUI

@main
struct RetroApp: App {
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    @StateObject private var bibliotheque = Bibliotheque()
    @Environment(\.scenePhase) private var phase

    private var theme: RetroTheme {
        RetroTheme(rawValue: themeRawValue) ?? .japan
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(bibliotheque)
                .preferredColorScheme(.dark)
                .tint(theme.accent)
                // Jeux déposés dans l'app Fichiers pendant que Rétro était en arrière-plan.
                .onChange(of: phase) { _, nouvelle in
                    if nouvelle == .active { bibliotheque.recharger() }
                }
        }
    }
}
