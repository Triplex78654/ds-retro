import SwiftUI

/// Ligne d'un jeu ; un appui lance le jeu (émulateur intégré) ou propose de l'ouvrir dans l'app externe.
struct JeuxSection: View {
    let titre: String?
    let jeux: [Jeu]
    @Binding var enJeu: Jeu?
    @Binding var externe: Jeu?
    @EnvironmentObject private var bibliotheque: Bibliotheque
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    private var theme: RetroTheme { RetroTheme(rawValue: themeRawValue) ?? .japan }

    var body: some View {
        Section {
            ForEach(jeux) { jeu in
                let console = Catalogue.console(jeu.console)
                Button {
                    if console?.estExterne == true { externe = jeu } else { enJeu = jeu }
                } label: {
                    HStack(spacing: 12) {
                        Text(console?.sigle ?? "?")
                            .font(.system(size: 11, weight: .heavy, design: .rounded))
                            .foregroundStyle(theme.accent)
                            .frame(width: 44, height: 44)
                            .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
                        VStack(alignment: .leading, spacing: 3) {
                            Text(jeu.nom).font(.headline).foregroundStyle(.primary).lineLimit(2)
                            if let app = console?.appExterne {
                                Text("S'ouvre dans \(app)").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        Image(systemName: console?.estExterne == true ? "arrow.up.forward.app" : "play.fill")
                            .foregroundStyle(theme.accent)
                    }
                    .padding(.vertical, 2)
                }
                .listRowBackground(Color.white.opacity(0.05))
                .swipeActions {
                    Button(role: .destructive) { bibliotheque.supprimer(jeu) } label: { Label("Retirer", systemImage: "trash") }
                }
            }
        } header: {
            if let titre { Text(titre) }
        }
    }
}

/// Présente le lecteur ou la feuille « ouvrir dans … » pour le jeu choisi.
struct LanceurJeu: ViewModifier {
    @Binding var enJeu: Jeu?
    @Binding var externe: Jeu?

    func body(content: Content) -> some View {
        content
            .fullScreenCover(item: $enJeu) { jeu in
                if let c = Catalogue.console(jeu.console) { PlayerView(jeu: jeu, console: c) }
            }
            .sheet(item: $externe) { jeu in
                if let c = Catalogue.console(jeu.console) { OuvrirExterneView(jeu: jeu, console: c) }
            }
    }
}

extension View {
    func lanceurJeu(enJeu: Binding<Jeu?>, externe: Binding<Jeu?>) -> some View {
        modifier(LanceurJeu(enJeu: enJeu, externe: externe))
    }
}
