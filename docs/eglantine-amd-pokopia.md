# Diagnostic Eglantine / Pokémon Pokopia sur AMD

Ce document prépare le chantier moteur séparément des changements de l'application Rétro.

## État des dépôts

- L'intégration Rétro est modifiable dans ce dépôt.
- Le moteur Eglantine est développé séparément dans [Eglantine-Community/Eglantine](https://github.com/Eglantine-Community/Eglantine), sous licence GPL-3.0.
- La connexion GitHub utilisée pour cette préparation a un accès en lecture seule au dépôt Eglantine. Aucun fichier du moteur amont n'a donc été modifié ni présenté comme corrigé.

## Configuration matérielle de référence

- GPU : AMD Radeon RX 6750 XT (RDNA 2)
- CPU : AMD Ryzen 7 5800X
- Système : Windows 11
- Pilote AMD indiqué : 26.11.2
- Mémoire : fréquence indiquée 3200 MHz ; capacité à confirmer

## Éléments connus à vérifier

Le projet Eglantine signale des problèmes connus avec les GPU AMD. Sa page de compatibilité comporte également un rapport Pokopia « Ingame » (build 188, version 2.1.0) avec audio qui se dégrade dans le temps et crash lors de l'action Cut. Ces rapports sont des points de départ, pas une preuve que le même défaut se produira sur chaque machine.

## Plan de diagnostic moteur

1. Relever la version exacte d'Eglantine et le type de build Windows utilisé.
2. Comparer, sur la même sauvegarde et les mêmes réglages, la build Windows MSVC standard et la build MinGW PGO lorsqu'elles sont disponibles.
3. Relever le backend graphique Vulkan, la version du pilote et les options GPU réellement utilisées.
4. Reproduire un seul symptôme à la fois : démarrage, rendu, audio, action Cut, puis stabilité prolongée.
5. Conserver le journal complet et, si disponible, le crash dump. Retirer les chemins locaux ou données personnelles avant publication.
6. Identifier le sous-système fautif dans le code C++ (GPU/Vulkan, shaders, audio, mémoire ou ordonnanceur) avant de préparer un patch amont.

## Informations nécessaires pour une correction C++ ciblée

- Version/build exact d'Eglantine
- Version du jeu Pokopia issue de son propre dump
- Symptôme précis et étapes pour le reproduire
- Fichier de log Eglantine (eden_log.txt ou journal équivalent)
- Backend graphique et réglages utilisés

## Règles de sécurité et de reproductibilité

Ne pas inclure de jeu, firmware, clé de chiffrement, sauvegarde personnelle ou contenu propriétaire dans le dépôt. Les tests doivent utiliser des fixtures synthétiques ou des copies de sauvegarde privées.