import SwiftUI

struct RootView: View {
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    private var theme: RetroTheme { RetroTheme(rawValue: themeRawValue) ?? .japan }

    var body: some View {
        TabView {
            LibraryView()
                .tabItem { Label("Bibliothèque", systemImage: "square.grid.2x2.fill") }

            SystemsView()
                .tabItem { Label("Consoles", systemImage: "gamecontroller.fill") }

            SettingsView()
                .tabItem { Label("Réglages", systemImage: "slider.horizontal.3") }
        }
        .background(theme.background)
        .toolbarBackground(.visible, for: .tabBar)
        .toolbarBackground(Color.black.opacity(0.35), for: .tabBar)
    }
}
