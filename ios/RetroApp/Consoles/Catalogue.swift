import Foundation

/// Comment une console est jouée sur iPhone.
enum Moteur: Equatable {
    /// Émulateur web intégré à l'app (cœur EmulatorJS, le même que sur l'appli PC).
    case web(coeur: String)
    /// App d'émulation à installer à côté de Rétro (Rétro range les jeux et les lui ouvre).
    case externe(app: String, aide: URL)
}

struct ConsoleSystem: Identifiable, Hashable {
    let id: String
    let nom: String
    let sigle: String
    let annee: Int
    let symbole: String
    let extensions: [String]
    let formats: String
    let moteur: Moteur

    var estExterne: Bool {
        if case .externe = moteur { return true }
        return false
    }

    var coeur: String? {
        if case let .web(coeur) = moteur { return coeur }
        return nil
    }

    var appExterne: String? {
        if case let .externe(app, _) = moteur { return app }
        return nil
    }

    func accepte(_ fichier: URL) -> Bool {
        extensions.contains("." + fichier.pathExtension.lowercased())
    }

    static func == (a: ConsoleSystem, b: ConsoleSystem) -> Bool { a.id == b.id }
    func hash(into h: inout Hasher) { h.combine(id) }
}

/// Sur iPhone, Rétro ne propose que les consoles qui tournent sur téléphone.
/// Les consoles trop lourdes pour un iPhone restent sur l'appli PC.
enum Catalogue {
    static let telephone: [ConsoleSystem] = [
        ConsoleSystem(id: "ds", nom: "Nintendo DS", sigle: "DS", annee: 2004, symbole: "rectangle.split.1x2",
                      extensions: [".nds", ".zip", ".7z"], formats: "Fichiers .nds (ou un .zip / .7z qui en contient un).",
                      moteur: .web(coeur: "desmume")),
        ConsoleSystem(id: "gba", nom: "Game Boy Advance", sigle: "GBA", annee: 2001, symbole: "gamecontroller",
                      extensions: [".gba", ".zip", ".7z"], formats: "Fichiers .gba (ou un .zip / .7z).",
                      moteur: .web(coeur: "mgba")),
        ConsoleSystem(id: "gb", nom: "Game Boy / Color", sigle: "GB", annee: 1989, symbole: "gamecontroller",
                      extensions: [".gb", ".gbc", ".zip", ".7z"], formats: "Fichiers .gb ou .gbc (ou un .zip / .7z).",
                      moteur: .web(coeur: "mgba")),
        ConsoleSystem(id: "nes", nom: "NES", sigle: "NES", annee: 1983, symbole: "tv",
                      extensions: [".nes", ".zip", ".7z"], formats: "Fichiers .nes (ou un .zip / .7z).",
                      moteur: .web(coeur: "fceumm")),
        ConsoleSystem(id: "snes", nom: "Super Nintendo", sigle: "SNES", annee: 1990, symbole: "tv.fill",
                      extensions: [".sfc", ".smc", ".zip", ".7z"], formats: "Fichiers .sfc ou .smc (ou un .zip / .7z).",
                      moteur: .web(coeur: "snes9x")),
        ConsoleSystem(id: "n64", nom: "Nintendo 64", sigle: "N64", annee: 1996, symbole: "gamecontroller.fill",
                      extensions: [".z64", ".n64", ".v64", ".zip", ".7z"], formats: "Fichiers .z64, .n64 ou .v64 (ou un .zip / .7z).",
                      moteur: .web(coeur: "mupen64plus_next")),
        ConsoleSystem(id: "psx", nom: "PlayStation", sigle: "PS1", annee: 1994, symbole: "opticaldisc",
                      extensions: [".chd", ".pbp", ".zip", ".7z", ".iso"], formats: "Un fichier .chd ou .pbp, ou un .zip avec le .cue et les .bin du jeu.",
                      moteur: .web(coeur: "pcsx_rearmed")),
        ConsoleSystem(id: "psp", nom: "PSP", sigle: "PSP", annee: 2004, symbole: "gamecontroller",
                      extensions: [".iso", ".cso", ".chd", ".pbp"], formats: "Fichiers .iso, .cso, .chd ou .pbp. Joués dans PPSSPP (App Store).",
                      moteur: .externe(app: "PPSSPP", aide: URL(string: "https://www.ppsspp.org/download/")!)),
        ConsoleSystem(id: "switch", nom: "Nintendo Switch", sigle: "NX", annee: 2017, symbole: "gamecontroller.fill",
                      extensions: [".nsp", ".xci"], formats: "Fichiers .nsp ou .xci. Joués dans MeloNX, avec les clés et le firmware de ta Switch.",
                      moteur: .externe(app: "MeloNX", aide: URL(string: "https://melonx.org")!)),
    ]

    /// Consoles de l'appli PC qui ne sont pas proposées sur téléphone.
    static let pcSeulement = ["3DS", "Switch 2", "PS2", "PS3", "PS4", "Xbox", "Xbox 360"]

    static func console(_ id: String) -> ConsoleSystem? {
        telephone.first { $0.id == id }
    }
}
