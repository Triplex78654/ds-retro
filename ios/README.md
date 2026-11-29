# Rétro iOS — Fondation

Cette première étape ajoute le squelette natif iPhone de Rétro. Elle ne contient pas encore de moteur d'émulation : les écrans indiquent clairement les fonctions prévues et les systèmes à intégrer.

## Configuration

- SwiftUI, Swift 5.9
- iOS 17 minimum (iPhone 15 compatible)
- Bundle ID provisoire : `fr.retro.ios` — à vérifier et réserver avant publication
- XcodeGen décrit le projet dans `project.yml`
- Thèmes : Pixel Art japonais (par défaut) et Gaming Room

## Générer le projet Xcode

Sur un Mac avec Xcode et XcodeGen :

```sh
brew install xcodegen
cd ios
xcodegen generate
open Retro.xcodeproj
```

Puis choisir la destination iPhone Simulator et lancer le schéma `Retro`.

## Développement sans Mac personnel

Le code peut être écrit et versionné depuis GitHub. La compilation iOS doit néanmoins être exécutée sur macOS avec Xcode. Le workflow GitHub Actions `.github/workflows/ios.yml` utilise un runner macOS pour générer le projet et compiler une version simulateur sans signature. Cela valide le code, mais ne produit pas une application installable sur iPhone ni une archive App Store.

Pour TestFlight et l'App Store, il faudra ensuite :
1. un compte Apple Developer Program ;
2. un identifiant Bundle ID définitif et un enregistrement App Store Connect ;
3. la signature Apple Distribution et un profil de provisioning ;
4. une archive construite avec une version de Xcode/SDK acceptée par Apple ;
5. des essais sur un iPhone réel.

Apple exige actuellement Xcode 26 ou ultérieur pour les nouvelles soumissions iOS à App Store Connect. Vérifier les exigences au moment de chaque livraison.

## Architecture cible

- `App/` : démarrage et navigation.
- `Design/` : identité visuelle et thèmes.
- `Library/` : bibliothèque et catalogue de systèmes.
- `Settings/` : préférences.
- `Emulation/` (à venir) : contrat commun des moteurs, cycle de vie, rendu Metal et audio.
- `Saves/` (à venir) : sauvegardes locales et export/import.
- `Controllers/` (à venir) : manettes Bluetooth via GameController et commandes tactiles.

## Règles de conception

- Aucun jeu commercial, BIOS ou firmware propriétaire n'est fourni.
- Chaque moteur sera évalué selon sa licence, sa compatibilité iOS/ARM64, ses performances et les règles App Store.
- Ne pas télécharger ni exécuter du code arbitraire pour ajouter des moteurs : les composants exécutables doivent être intégrés et examinés dans l'application.
- Les consoles avancées restent expérimentales jusqu'à validation sur appareil réel.
