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

                Section("Mes fichiers") {
                    Text("Tes jeux et tes sauvegardes sont dans l'app Fichiers : Sur mon iPhone › Rétro. Tu peux y déposer des jeux directement dans Jeux › la console.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                Section("À propos") {
                    LabeledContent("Version", value: (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "—")
                    LabeledContent("Compatibilité minimale", value: "iOS 17")
                    Text("Rétro ne fournit aucun jeu ni BIOS propriétaire. Importe uniquement des fichiers que tu es autorisé à utiliser.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .fondRetro()
            .navigationTitle("Réglages")
        }
    }
}
