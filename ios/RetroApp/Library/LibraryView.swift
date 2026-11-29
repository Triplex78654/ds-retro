import SwiftUI

struct LibraryView: View {
    @EnvironmentObject private var bibliotheque: Bibliotheque
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    private var theme: RetroTheme { RetroTheme(rawValue: themeRawValue) ?? .japan }
    @State private var enJeu: Jeu?
    @State private var externe: Jeu?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("RÉTRO").font(.system(size: 13, weight: .black, design: .rounded)).tracking(4).foregroundStyle(theme.accent)
                        Text("Ta bibliothèque").font(.system(size: 32, weight: .bold, design: .rounded))
                        Text(bibliotheque.jeux.isEmpty ? "Retrouve tes jeux au même endroit." : "\(bibliotheque.jeux.count) jeu(x) sur ce téléphone.")
                            .foregroundStyle(.white.opacity(0.65))
                    }
                    .listRowBackground(Color.clear)
                }

                if bibliotheque.jeux.isEmpty {
                    Section {
                        ContentUnavailableView {
                            Label("Ta collection t'attend", systemImage: "gamecontroller")
                        } description: {
                            Text("Ajoute tes jeux depuis l'onglet Consoles, ou dépose-les dans l'app Fichiers : Sur mon iPhone › Rétro › Jeux › la console.")
                        }
                        .listRowBackground(Color.clear)
                    }
                } else {
                    ForEach(Catalogue.telephone) { c in
                        let liste = bibliotheque.jeux(de: c.id)
                        if !liste.isEmpty {
                            JeuxSection(titre: c.nom, jeux: liste, enJeu: $enJeu, externe: $externe)
                        }
                    }
                }

                Section {
                    Label("Aucun jeu n'est fourni avec Rétro.", systemImage: "info.circle")
                        .font(.footnote)
                        .foregroundStyle(.white.opacity(0.55))
                        .listRowBackground(Color.clear)
                }
            }
            .refreshable { bibliotheque.recharger() }
            .fondRetro()
            .toolbar(.hidden, for: .navigationBar)
            .lanceurJeu(enJeu: $enJeu, externe: $externe)
        }
    }
}
