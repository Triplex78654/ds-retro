import SwiftUI

@main
struct RetroApp: App {
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue

    private var theme: RetroTheme {
        RetroTheme(rawValue: themeRawValue) ?? .japan
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .preferredColorScheme(.dark)
                .tint(theme.accent)
        }
    }
}
