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

## Tester sur un iPhone sans abonnement payant

Le workflow GitHub Actions compile l'application sur un runner macOS, crée une archive iOS et publie un fichier IPA **non signé** comme artefact téléchargeable. Ce fichier doit être signé avec un compte Apple avant installation.

Procédure de test prévue depuis Windows :

1. Lancer le workflow **iOS — compilation et IPA de test** depuis l'onglet Actions du dépôt, ou pousser une modification dans `ios/`.
2. Attendre que le workflow se termine avec le statut vert.
3. Ouvrir le run réussi, télécharger l'artefact `Retro-unsigned-IPA` et extraire le fichier IPA.
4. Installer Sideloadly depuis son site officiel : https://sideloadly.io/
5. Connecter l'iPhone au PC avec un câble, déverrouiller l'iPhone et faire confiance à l'ordinateur.
6. Dans Sideloadly, sélectionner l'IPA, connecter l'appareil et utiliser son propre identifiant Apple pour la signature gratuite. Ne jamais transmettre son mot de passe Apple à un tiers ni le mettre dans GitHub.
7. Suivre les instructions affichées par Sideloadly et iOS. Si iOS le demande, autoriser le profil développeur dans Réglages > Général > VPN et gestion de l'appareil.

**Limites du compte gratuit :** la signature personnelle expire généralement au bout de 7 jours. Il faut alors signer et réinstaller/actualiser l'application. Des limites Apple s'appliquent aux apps et identifiants installés avec un compte gratuit. Cette méthode sert aux essais personnels, pas à distribuer l'application au public.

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
