# ds-retro et Rétro

Deux produits dans un dépôt **public** : la console en Activité Discord et l'appli Windows Rétro (Electron). Réponds en français, code et textes en français. L'organisation des dossiers est dans `README.md`.

## Commandes
- Après un changement dans `console/js/` : `node outils-depot/assembler.mjs` (ne modifie jamais `console.js` à la main)
- Console et serveur : `cd tests && npm install && npx playwright install chromium && node lancer.mjs`
- Appli : `cd app && npm ci && node --test tests/appli.test.mjs`
- Site : `node outils-depot/verifier-vitrine.mjs`

## Publication
- Une nouvelle `version` dans `app/package.json` sur `main` publie l'appli toute seule, et les utilisateurs la reçoivent.
- Un push sur une branche `essai/…` qui touche `app/` publie une version de test (`0.9.0-borne.N`, à augmenter à chaque fois) dans la préversion `versions-de-test`. Le bouton de mise à jour la propose seulement à ceux qui reçoivent les versions de test ; les autres n'ont que les versions de `main`.
- Un push sur `main` qui touche `serveur/` ou `tests/` met le serveur en ligne.

## Recomps
- Refaire le catalogue : `node outils-depot/recomps-catalogue.mjs <catalog.json de Mango>`, puis relire le diff. Le workflow « Recomps » vérifie que chaque projet s'installe et range son rapport dans `outils-depot/recomps-verifiees.json`.
- Le catalogue reste figé dans l'appli : jamais de liste distante qui déciderait des programmes à installer.

## Règles
- **Jamais de BIOS, de clés de console, de firmware ni de jeu commercial** dans le dépôt, les releases ou le site. `catalogue/` : seulement des jeux libres avec leur licence.
- Les sauvegardes et jeux des joueurs sont privés : pas d'accès sans vérification du jeton Discord.
- Sur PC, ne propose que les émulateurs PC ; sur téléphone, que ceux du téléphone.
- `emulateur/` est une version figée d'EmulatorJS : pas de mise à jour au passage d'une autre tâche.
