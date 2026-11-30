# Émulateurs modifiés pour Rétro

Rétro peut proposer sa propre version d'un émulateur : le code officiel, plus nos corrections.
Pas besoin de fork : chaque dossier contient

- `SOURCE` : le dépôt officiel (ligne 1) et le commit exact sur lequel nos patchs s'appliquent (ligne 2) ;
- des fichiers `.patch` numérotés, appliqués dans l'ordre.

La compilation se lance depuis l'onglet **Actions** du dépôt (« Églantine Rétro » → *Run workflow*),
ou toute seule quand un patch change. Le résultat est publié dans une version GitHub `eglantine-retro-…`.

## Églantine

| Patch | Ce qu'il corrige |
|---|---|
| 0001-nso-refuser-un-segment-illisible | Un jeu dont le programme ne se décompresse pas (dump abîmé) s'arrêtait sur « Starting game… » à l'infini. Il s'arrête maintenant avec l'erreur « Failed to load ROM » et une ligne claire dans le journal, comme Lichii et Eden NX2. |

Pour suivre une version plus récente d’Églantine : mets dans `SOURCE` le commit d’une de leurs versions quotidiennes (tags `daily-…`, qui compilent à coup sûr), puis relance la compilation.
Si un patch ne s'applique plus, la compilation s'arrête tout de suite en le disant.
