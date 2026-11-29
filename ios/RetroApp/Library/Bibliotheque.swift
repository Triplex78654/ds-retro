import Foundation
import SwiftUI

struct Jeu: Identifiable, Hashable {
    let url: URL
    let console: String
    var id: String { console + "/" + url.lastPathComponent }
    var nom: String { url.deletingPathExtension().lastPathComponent }
}

/// Dossiers de l'app, visibles dans l'app Fichiers (Sur mon iPhone > Rétro).
enum Dossiers {
    static var documents: URL { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0] }
    static var jeux: URL { documents.appendingPathComponent("Jeux", isDirectory: true) }
    static var sauvegardes: URL { documents.appendingPathComponent("Sauvegardes", isDirectory: true) }
}

/// Les jeux sont rangés dans Jeux/<console>/ : ajoutés depuis l'app ou déposés dans l'app Fichiers.
@MainActor
final class Bibliotheque: ObservableObject {
    @Published private(set) var jeux: [Jeu] = []
    @Published var message: String?
    let racine: URL

    init(racine: URL = Dossiers.jeux) {
        self.racine = racine
        for c in Catalogue.telephone {
            try? FileManager.default.createDirectory(at: dossier(c.id), withIntermediateDirectories: true)
        }
        recharger()
    }

    func dossier(_ console: String) -> URL {
        racine.appendingPathComponent(console, isDirectory: true)
    }

    func recharger() {
        let fm = FileManager.default
        var liste: [Jeu] = []
        for c in Catalogue.telephone {
            let fichiers = (try? fm.contentsOfDirectory(at: dossier(c.id), includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])) ?? []
            for f in fichiers where c.accepte(f) {
                liste.append(Jeu(url: f, console: c.id))
            }
        }
        jeux = liste.sorted { $0.nom.localizedCaseInsensitiveCompare($1.nom) == .orderedAscending }
    }

    func jeux(de console: String) -> [Jeu] {
        jeux.filter { $0.console == console }
    }

    /// Copie les fichiers choisis dans le dossier de la console. Renvoie le nombre de jeux ajoutés.
    @discardableResult
    func importer(_ urls: [URL], dans console: ConsoleSystem) -> Int {
        let fm = FileManager.default
        var ajoutes = 0, refuses = 0
        try? fm.createDirectory(at: dossier(console.id), withIntermediateDirectories: true)
        for u in urls {
            guard console.accepte(u) else { refuses += 1; continue }
            let acces = u.startAccessingSecurityScopedResource()
            defer { if acces { u.stopAccessingSecurityScopedResource() } }
            let cible = dossier(console.id).appendingPathComponent(u.lastPathComponent)
            do {
                if fm.fileExists(atPath: cible.path) { try fm.removeItem(at: cible) }
                try fm.copyItem(at: u, to: cible)
                ajoutes += 1
            } catch {
                refuses += 1
            }
        }
        recharger()
        if refuses > 0 {
            message = "\(refuses) fichier(s) non ajouté(s) : formats acceptés pour \(console.nom) : \(console.extensions.joined(separator: ", "))."
        } else {
            message = ajoutes == 1 ? "1 jeu ajouté." : "\(ajoutes) jeux ajoutés."
        }
        return ajoutes
    }

    func supprimer(_ jeu: Jeu) {
        try? FileManager.default.removeItem(at: jeu.url)
        recharger()
    }
}
