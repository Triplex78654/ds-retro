// Catalogue en ligne : liens affichés en bas de la page de chaque console (« Catalogue en ligne »).
// Pour ajouter un lien, mets-le dans la liste de sa console, par exemple :
//   n64: [
//     { nom: "Nom du site", url: "https://exemple.org/jeux-n64", description: "Une phrase sur ce qu'on y trouve." },
//   ],
// Seuls les liens https:// sont affichés ; ils s'ouvrent dans ton navigateur.
// Comme la page ROM du site : uniquement des jeux homebrew ou libres que leurs auteurs autorisent à partager.
(function () {
  "use strict";
  window.RetroCatalogueEnLigne = {
    ds: [],
    nes: [],
    snes: [],
    n64: [],
    psx: [],
    "3ds": [],
    switch: [],
    switch2: [],
    psp: [],
    ps2: [],
    ps3: [],
    ps4: [],
    xbox: [],
    x360: [],
  };
})();
