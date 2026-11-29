import SwiftUI

private struct ConsoleSystem: Identifiable {
    let id: String
    let name: String
    let generation: String
    let symbol: String
    let status: String
}

struct SystemsView: View {
    private let systems = [
        ConsoleSystem(id: "gb", name: "Game Boy", generation: "Portable 8-bit", symbol: "gamecontroller", status: "Prévu — phase 1"),
        ConsoleSystem(id: "gba", name: "Game Boy Advance", generation: "Portable 32-bit", symbol: "gamecontroller.fill", status: "Prévu — phase 1"),
        ConsoleSystem(id: "nes", name: "Nintendo Entertainment System", generation: "Console 8-bit", symbol: "tv", status: "À planifier"),
        ConsoleSystem(id: "snes", name: "Super Nintendo", generation: "Console 16-bit", symbol: "tv.fill", status: "À planifier"),
        ConsoleSystem(id: "megadrive", name: "Mega Drive", generation: "Console 16-bit", symbol: "arcade.stick", status: "À planifier"),
        ConsoleSystem(id: "ps1", name: "PlayStation", generation: "Console 32-bit", symbol: "playstation.logo", status: "Étude de compatibilité")
    ]

    var body: some View {
        NavigationStack {
            List(systems) { system in
                HStack(spacing: 14) {
                    Image(systemName: system.symbol)
                        .font(.title2)
                        .foregroundStyle(.purple)
                        .frame(width: 42, height: 42)
                        .background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                    VStack(alignment: .leading, spacing: 4) {
                        Text(system.name).font(.headline)
                        Text(system.generation).font(.caption).foregroundStyle(.secondary)
                        Text(system.status).font(.caption2).foregroundStyle(.purple)
                    }
                }
                .padding(.vertical, 5)
                .listRowBackground(Color.white.opacity(0.045))
            }
            .scrollContentBackground(.hidden)
            .background(Color(red: 0.07, green: 0.07, blue: 0.11))
            .navigationTitle("Consoles")
        }
    }
}
