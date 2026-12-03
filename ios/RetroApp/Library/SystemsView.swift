import SwiftUI

struct SystemsView: View {
    @EnvironmentObject private var bibliotheque: Bibliotheque
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue
    private var theme: RetroTheme { RetroTheme(rawValue: themeRawValue) ?? .japan }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(Catalogue.telephone) { c in
                        NavigationLink(value: c) {
                            HStack(spacing: 14) {
                                Image(systemName: c.symbole)
                                    .font(.title2)
                                    .foregroundStyle(theme.accent)
                                    .frame(width: 42, height: 42)
                                    .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(c.nom).font(.headline)
                                    Text(sousTitre(c)).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            .padding(.vertical, 5)
                        }
                        .listRowBackground(Color.white.opacity(0.05))
                    }
                } footer: {
                    Text("Sur iPhone, Rétro ne propose que les consoles qui tournent sur téléphone. \(Catalogue.pcSeulement.joined(separator: ", ")) sont sur l'appli PC.")
                }
            }
            .fondRetro()
            .navigationTitle("Consoles")
            .navigationDestination(for: ConsoleSystem.self) { ConsoleView(console: $0) }
        }
    }

    private func sousTitre(_ c: ConsoleSystem) -> String {
        let n = bibliotheque.jeux(de: c.id).count
        let jeux = n == 0 ? "Aucun jeu" : (n == 1 ? "1 jeu" : "\(n) jeux")
        if let app = c.appExterne { return "\(c.annee) · \(jeux) · avec \(app)" }
        return "\(c.annee) · \(jeux)"
    }
}

struct ConsoleView: View {
    let console: ConsoleSystem
    @EnvironmentObject private var bibliotheque: Bibliotheque
    @State private var choisir = false
    @State private var enJeu: Jeu?
    @State private var externe: Jeu?

    var body: some View {
        List {
            Section {
                Text(console.formats).font(.subheadline).foregroundStyle(.secondary)
                Button {
                    choisir = true
                } label: {
                    Label("Ajouter des jeux", systemImage: "plus.circle.fill")
                }
                if let m = bibliotheque.message {
                    Text(m).font(.footnote).foregroundStyle(.secondary)
                }
            }
            .listRowBackground(Color.white.opacity(0.05))

            if case let .externe(app, aide) = console.moteur {
                Section("\(app)") {
                    Text("\(console.nom) se joue dans \(app), à installer à côté de Rétro. Rétro range tes jeux et te les ouvre dedans.")
                        .font(.footnote)
                    Link("Installer \(app)", destination: aide)
                }
                .listRowBackground(Color.white.opacity(0.05))
            }

            let liste = bibliotheque.jeux(de: console.id)
            if liste.isEmpty {
                Section {
                    Text("Aucun jeu pour l'instant.").foregroundStyle(.secondary)
                }
                .listRowBackground(Color.white.opacity(0.05))
            } else {
                JeuxSection(titre: "Jeux", jeux: liste, enJeu: $enJeu, externe: $externe)
            }
        }
        .fondRetro()
        .navigationTitle(console.nom)
        .fileImporter(isPresented: $choisir, allowedContentTypes: [.item], allowsMultipleSelection: true) { resultat in
            if case let .success(urls) = resultat { bibliotheque.importer(urls, dans: console) }
        }
        .onAppear { bibliotheque.message = nil }
        .lanceurJeu(enJeu: $enJeu, externe: $externe)
    }
}
