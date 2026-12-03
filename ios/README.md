# Rétro iOS — Fondation

App iPhone de Rétro. Elle ne propose que les consoles qui tournent sur téléphone ; les autres (3DS, Switch 2, PS2, PS3, PS4, Xbox, Xbox 360) restent sur l'appli PC.

- **Dans l'app** : DS, GBA, Game Boy / Color, NES, Super Nintendo, N64, PlayStation. Même émulateur web que l'appli PC (dossier `emulateur/`, EmulatorJS), intégré à l'app et servi sous `retro://app/` par `RetroSchemeHandler` ; lecteur : `Web/player.html`.
- **Dans une app à côté** : PSP (PPSSPP) et Switch (MeloNX, JIT obligatoire). Rétro range les jeux et les ouvre dedans.
- Jeux : onglet Consoles › Ajouter des jeux, ou l'app Fichiers › Sur mon iPhone › Rétro › Jeux › la console.
- Sauvegardes en jeu : Fichiers › Rétro › Sauvegardes.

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

## Tester sur un iPhone sans abonnement payant

Le workflow GitHub Actions compile l'application sur un runner macOS, crée une archive iOS et publie un fichier IPA **non signé** comme artefact téléchargeable. Ce fichier doit être signé avec un compte Apple avant installation.

Procédure d'installation depuis Windows :

1. Dans l'onglet Actions du dépôt, ouvrir le dernier run réussi du workflow **iOS — compilation et IPA de test**, puis télécharger l'artefact **Retro-unsigned-IPA** et extraire l'IPA.
2. Installer Sideloadly depuis https://sideloadly.io/. Sur Windows, installer aussi les versions web d'iTunes et d'iCloud proposées depuis les liens Apple de Sideloadly. Les versions Microsoft Store peuvent empêcher la détection de l'iPhone ; les désinstaller d'abord si elles sont présentes.
3. Connecter l'iPhone en USB, le déverrouiller, puis accepter **Faire confiance à cet ordinateur** sur l'iPhone.
4. Sur iOS 17, activer **Réglages > Confidentialité et sécurité > Mode développeur** si l'option est proposée, puis redémarrer et confirmer.
5. Dans Sideloadly, choisir l'IPA, sélectionner l'iPhone et lancer **Start**. Saisir l'identifiant Apple uniquement dans l'interface locale de Sideloadly pour signer avec le compte personnel gratuit. Ne jamais envoyer le mot de passe dans une conversation, le dépôt ou GitHub Actions.
6. Attendre la fin de la signature et de l'installation. Si iOS demande d'autoriser le développeur, ouvrir **Réglages > Général > VPN et gestion de l'appareil**, choisir le profil affiché et l'autoriser.
7. Ouvrir Rétro depuis l'écran d'accueil.

**Limites du compte gratuit :** le profil personnel expire au bout de 7 jours ; Apple limite aussi un compte personnel à 3 apps installées par appareil, 10 identifiants d'app par période de 7 jours et 3 appareils enregistrés par période de 7 jours. Après expiration, Rétro ne s'ouvrira plus jusqu'à sa nouvelle signature. Avant cette échéance, reconnecter l'iPhone et signer à nouveau l'IPA avec le même compte Apple et le même identifiant d'app ; garder une sauvegarde des données. Sideloadly peut proposer un renouvellement automatique, qui dépend de son logiciel en arrière-plan et de la connexion USB ou Wi-Fi de l'iPhone. Cette méthode est pour les essais personnels, pas pour distribuer l'app au public.


Le workflow ne signe pas l'application et ne demande aucun identifiant Apple. Il ne peut donc pas installer l'app automatiquement sur le téléphone. Les artefacts GitHub Actions sont temporaires (rétention configurée à 7 jours) : télécharger l'IPA après chaque compilation réussie.

## Développement sans Mac personnel

Le code peut être écrit et versionné depuis GitHub. La compilation iOS doit néanmoins être exécutée sur macOS avec Xcode. Le workflow GitHub Actions `.github/workflows/ios.yml` utilise un runner macOS pour générer le projet, compiler, lancer les tests, archiver l'app et fournir un IPA non signé.

Pour TestFlight et l'App Store, il faudra ensuite :
1. un compte Apple Developer Program payant ;
2. un identifiant Bundle ID définitif et un enregistrement App Store Connect ;
3. la signature Apple Distribution et un profil de provisioning ;
4. une archive construite avec une version de Xcode/SDK acceptée par Apple ;
5. des essais sur un iPhone réel.

Vérifier les exigences Xcode et SDK d'Apple au moment de chaque livraison.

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
