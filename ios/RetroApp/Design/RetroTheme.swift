import SwiftUI

enum RetroTheme: String, CaseIterable, Identifiable {
    case japan
    case gaming

    var id: String { rawValue }

    var title: String {
        switch self {
        case .japan: "Pixel Art japonais"
        case .gaming: "Gaming Room"
        }
    }

    var subtitle: String {
        switch self {
        case .japan: "Une ambiance rétro inspirée du Japon"
        case .gaming: "Une ambiance gaming violette"
        }
    }

    var accent: Color {
        switch self {
        case .japan: Color(red: 0.91, green: 0.55, blue: 0.65)
        case .gaming: Color(red: 0.64, green: 0.48, blue: 1.0)
        }
    }

    var background: LinearGradient {
        switch self {
        case .japan:
            LinearGradient(colors: [
                Color(red: 0.10, green: 0.09, blue: 0.17),
                Color(red: 0.20, green: 0.11, blue: 0.19),
                Color(red: 0.07, green: 0.08, blue: 0.14)
            ], startPoint: .topLeading, endPoint: .bottomTrailing)
        case .gaming:
            LinearGradient(colors: [
                Color(red: 0.08, green: 0.07, blue: 0.17),
                Color(red: 0.19, green: 0.10, blue: 0.32),
                Color(red: 0.06, green: 0.07, blue: 0.15)
            ], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
}

/// Fond du thème choisi, appliqué à tous les écrans (listes et formulaires compris).
struct FondRetro: ViewModifier {
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    private var theme: RetroTheme { RetroTheme(rawValue: themeRawValue) ?? .japan }

    func body(content: Content) -> some View {
        content
            .scrollContentBackground(.hidden)
            .background(theme.background.ignoresSafeArea())
            .tint(theme.accent)
    }
}

extension View {
    func fondRetro() -> some View { modifier(FondRetro()) }
}
