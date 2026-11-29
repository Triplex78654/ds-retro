import SwiftUI

struct LibraryView: View {
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    private var theme: RetroTheme { RetroTheme(rawValue: themeRawValue) ?? .japan }

    var body: some View {
        NavigationStack {
            ZStack {
                theme.background.ignoresSafeArea()
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("RÉTRO").font(.system(size: 13, weight: .black, design: .rounded)).tracking(4).foregroundStyle(theme.accent)
                        Text("Ta bibliothèque").font(.system(size: 32, weight: .bold, design: .rounded))
                        Text("Retrouve tes jeux au même endroit.").foregroundStyle(.white.opacity(0.65))
                    }

                    ContentUnavailableView {
                        Label("Ta collection t'attend", systemImage: "gamecontroller")
                    } description: {
                        Text("L'import de jeux et le premier moteur Game Boy / GBA arriveront dans les prochaines étapes.")
                    }

                    Spacer()
                    Label("Aucun jeu n'est fourni avec Rétro.", systemImage: "info.circle")
                        .font(.footnote)
                        .foregroundStyle(.white.opacity(0.55))
                }
                .padding(22)
            }
            .toolbar(.hidden, for: .navigationBar)
        }
    }
}
