import SwiftUI

struct SettingsView: View {
    @AppStorage("retro.theme") private var themeRawValue = RetroTheme.japan.rawValue

    var body: some View {
        NavigationStack {
            Form {
                Section("Apparence") {
                    Picker("Thème", selection: $themeRawValue) {
                        ForEach(RetroTheme.allCases) { theme in
                            Text(theme.title).tag(theme.rawValue)
                        }
                    }
                    ForEach(RetroTheme.allCases) { theme in
                        HStack(spacing: 12) {
                            RoundedRectangle(cornerRadius: 10)
                                .fill(theme.background)
                                .frame(width: 58, height: 42)
                                .overlay(alignment: .bottomTrailing) {
                                    Circle().fill(theme.accent).frame(width: 12, height: 12).padding(6)
                                }
                            VStack(alignment: .leading, spacing: 3) {
                                Text(theme.title).font(.subheadline.weight(.semibold))
                                Text(theme.subtitle).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            if themeRawValue == theme.rawValue {
                                Image(systemName: "checkmark.circle.fill").foregroundStyle(theme.accent)
                            }
                        }
                        .contentShape(Rectangle())
                        .onTapGesture { themeRawValue = theme.rawValue }
                    }
                }

                Section("À propos") {
                    LabeledContent("Version", value: "0.1.0 — Fondation iOS")
                    LabeledContent("Compatibilité minimale", value: "iOS 17")
                    Text("Rétro ne fournit aucun jeu ni BIOS propriétaire. Importe uniquement des fichiers que tu es autorisé à utiliser.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color(red: 0.07, green: 0.07, blue: 0.11))
            .navigationTitle("Réglages")
        }
    }
}
