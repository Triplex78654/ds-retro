// Appli Rétro (Windows) : une fenêtre, un serveur local, et la console servie comme dans l'Activité.
const { app, BrowserWindow, shell, ipcMain, session, screen } = require("electron");
const path = require("node:path");
const { demarrer } = require("./serveur-local");

// Mode démonstration (captures d'écran, essais) : données et dossiers de jeux à part, aucune recherche sur le PC,
// et un autre port pour tourner à côté du Rétro installé.
const DEMO = process.env.RETRO_DEMO ? path.resolve(process.env.RETRO_DEMO) : null;
const PORT = DEMO ? 53135 : 53134;
const emulateurs = require("./emulateurs");
const maj = require("./maj");
const ORIGINE = `http://127.0.0.1:${PORT}`;
if (DEMO) { app.setPath("userData", path.join(DEMO, "donnees")); app.setPath("documents", path.join(DEMO, "documents")); }

if (!app.requestSingleInstanceLock()) app.quit();

let fenetre = null;
const fs = require("node:fs");
// Un dossier de jeux par console, dans Documents\\Rétro : ce qui est posé là apparaît dans le catalogue.
const NOMS_DOSSIERS = { ds: "DS", nes: "NES", snes: "Super Nintendo", n64: "Nintendo 64", psx: "PlayStation", "3ds": "3DS",
  switch: "Switch", switch2: "Switch 2", psp: "PSP", ps2: "PlayStation 2", ps3: "PlayStation 3", ps4: "PlayStation 4", ps5: "PlayStation 5", xbox: "Xbox", x360: "Xbox 360", gc: "GameCube" };
function dossiersDeJeux() {
  const fs = require("node:fs");
  const racine = path.join(app.getPath("documents"), "Rétro");
  const dossiers = {};
  for (const [c, nom] of Object.entries(NOMS_DOSSIERS)) {
    dossiers[c] = path.join(racine, nom);
    try { fs.mkdirSync(dossiers[c], { recursive: true }); } catch (e) {}
  }
  return dossiers;
}
let DOSSIERS = {};

// Bibliothèque : jeux trouvés sur le PC par « Chercher mes jeux » (chemins seulement, rien n'est copié).
const fichierBibliotheque = () => path.join(app.getPath("userData"), "bibliotheque.json");
let BIBLIOTHEQUE = null;
function bibliotheque() {
  if (!BIBLIOTHEQUE) {
    try { BIBLIOTHEQUE = JSON.parse(require("node:fs").readFileSync(fichierBibliotheque(), "utf8")); }
    catch (e) { BIBLIOTHEQUE = {}; }
    // Migration automatique des jeux Switch 2 mal classés par les anciennes versions.
    if (require("./recherche").reclasserBibliotheque(BIBLIOTHEQUE)) {
      require("node:fs").writeFileSync(fichierBibliotheque(), JSON.stringify(BIBLIOTHEQUE, null, 1));
    }
  }
  return BIBLIOTHEQUE;
}
function ajouterABibliotheque(trouves) {
  const b = bibliotheque(), ajoutes = {};
  for (const t of trouves) {
    const liste = b[t.console] || (b[t.console] = []);
    const deja = liste.find(x => x.chemin === t.chemin);
    if (deja) {
      deja.miseAJourChemin = t.miseAJourChemin || deja.miseAJourChemin || null;
      deja.miseAJourDossier = t.miseAJourDossier || deja.miseAJourDossier || null;
      deja.miseAJourVersionCode = t.miseAJourVersionCode || deja.miseAJourVersionCode || null;
      deja.miseAJourNom = t.miseAJourNom || deja.miseAJourNom || null;
      deja.identifiantProgramme = t.identifiantProgramme || deja.identifiantProgramme || null;
      continue;
    }
    // Jeu déplacé (ex. de Téléchargements vers Documents\Rétro) : l'ancienne entrée du même nom qui n'existe plus est remplacée.
    const fsx = require("node:fs");
    for (let k = liste.length - 1; k >= 0; k--) {
      const x = liste[k];
      if (x.nom === t.nom && !fsx.existsSync(x.chemin) && fsx.existsSync(path.parse(x.chemin).root)) liste.splice(k, 1);
    }
    // Deux jeux du même nom à deux endroits : le 2e prend « (2) ».
    let nom = t.nom, i = 2;
    const ext = t.dossier ? "" : path.extname(t.nom);
    while (liste.some(x => x.nom === nom)) nom = path.basename(t.nom, ext) + " (" + i++ + ")" + ext;
    liste.push({ nom, chemin: t.chemin, dossier: Boolean(t.dossier), miseAJourChemin: t.miseAJourChemin || null, miseAJourDossier: t.miseAJourDossier || null, miseAJourVersionCode: t.miseAJourVersionCode || null, miseAJourNom: t.miseAJourNom || null, identifiantProgramme: t.identifiantProgramme || null });
    ajoutes[t.console] = (ajoutes[t.console] || 0) + 1;
  }
  // Une Update associée à son jeu n'est plus un jeu à part (ex. l'ancienne entrée « 655360 »).
  if (Array.isArray(b.switch2)) {
    const sous = (x, d) => (path.resolve(x).toLowerCase() + path.sep).startsWith(path.resolve(d).toLowerCase() + path.sep);
    const updates = b.switch2.flatMap(x => [x.miseAJourDossier, x.miseAJourChemin]).filter(Boolean);
    b.switch2 = b.switch2.filter(x => !updates.some(d => sous(x.chemin, d)));
  }
  require("node:fs").writeFileSync(fichierBibliotheque(), JSON.stringify(b, null, 1));
  return ajoutes;
}

// Dossier Switch 2 de Rétro : les jeux extraits sont souvent rangés dans un dossier englobant
// (ex. « Pokopia BASE GAME/ » contenant le Base Game et l'Update). On les cherche en profondeur et on les associe.
async function explorerDossierSwitch2() {
  try {
    const trouves = await require("./recherche").chercher([DOSSIERS.switch2], {});
    // Un jeu déjà présent ailleurs (même nom, chemin existant, ex. dans Téléchargements) n'est pas ajouté en double.
    const fs = require("node:fs");
    const connus = (bibliotheque().switch2 || []).filter(x => fs.existsSync(x.chemin)).map(x => x.nom);
    const jeux = trouves.filter(t => t.console === "switch2" && t.dossier && !connus.includes(t.nom));
    if (jeux.length) ajouterABibliotheque(jeux);
  } catch (e) { /* dossier illisible : la recherche complète prendra le relais */ }
}

async function lancer() {
  DOSSIERS = dossiersDeJeux();
  await explorerDossierSwitch2();
  try {
    await demarrer({ dossier: path.join(__dirname, "site"), port: PORT, dossiers: DOSSIERS, bibliotheque: c => bibliotheque()[c] || [] });
  } catch (e) {
    const { dialog } = require("electron");
    dialog.showErrorBox("Rétro", "Rétro est peut-être déjà ouvert (le port " + PORT + " est occupé).");
    return app.quit();
  }
  // Aucune autorisation sensible pour les pages (caméra, micro, position…), sauf le plein écran.
  session.defaultSession.setPermissionRequestHandler((_c, permission, ok) => ok(["fullscreen", "pointerLock", "clipboard-sanitized-write"].includes(permission)));

  // La borne respire mieux en grand : 1440 × 900 si l'écran le permet.
  const place = screen.getPrimaryDisplay().workAreaSize;
  fenetre = new BrowserWindow({
    width: Math.min(1440, place.width), height: Math.min(932, place.height), minWidth: 640, minHeight: 480,
    backgroundColor: "#ffc31f", title: "Rétro", autoHideMenuBar: true,
    icon: path.join(__dirname, "site", "images", "icone-180.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // Les liens externes s'ouvrent dans le navigateur, jamais dans l'appli.
  fenetre.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  fenetre.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGINE)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  fenetre.loadURL(ORIGINE + "/");
  // Regarde s'il y a une nouvelle version peu après le démarrage (le bouton de l'accueil l'affiche).
  setTimeout(() => maj.verifier(), 4000);
  // L'appli peut rester ouverte longtemps : on revérifie toutes les 30 minutes (sauf pendant un téléchargement).
  setInterval(() => { if (!["telechargement", "prete", "installation"].includes(maj.etat().phase)) maj.verifier(); }, 30 * 60 * 1000);
  // Recherche automatique des jeux : au démarrage, puis quand on revient sur l'appli (au plus toutes les 10 minutes).
  setTimeout(() => rechercheAuto(), 2500);
  fenetre.on("focus", () => { if (Date.now() - derniereRecherche > 10 * 60 * 1000) rechercheAuto(); });
}

ipcMain.handle("version", () => app.getVersion());
// Mises à jour : vérifier, télécharger, installer (redémarre l'appli).
maj.surChangement(e => { if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send("maj-etat", e); });
ipcMain.handle("maj-etat", () => maj.etat());
ipcMain.handle("maj-verifier", () => maj.verifier());
ipcMain.handle("maj-telecharger", () => maj.telecharger());
ipcMain.handle("maj-installer", () => maj.installer());
ipcMain.handle("maj-page", () => shell.openExternal(maj.page()));
ipcMain.handle("maj-essais", () => maj.essais());
ipcMain.handle("maj-regler-essais", (_e, oui) => { const v = maj.reglerEssais(Boolean(oui)); if (!["telechargement", "prete"].includes(maj.etat().phase)) maj.verifier(); return v; });
ipcMain.handle("ouvrir-dossier", (_e, c) => { if (DOSSIERS[c]) shell.openPath(DOSSIERS[c]); return DOSSIERS[c] || null; });
ipcMain.handle("chemin-dossier", (_e, c) => DOSSIERS[c] || null);

// Émulateurs externes (3DS…)
ipcMain.handle("emulateur-etat", (_e, c) => emulateurs.etat(String(c)));
ipcMain.handle("fritchii-choisir", async e => {
  const { dialog } = require("electron");
  const f = BrowserWindow.fromWebContents(e.sender);
  const choix = await dialog.showOpenDialog(f, { title: "Choisis fritchii.exe", properties: ["openFile"], filters: [{ name: "Fritchii", extensions: ["exe"] }] });
  if (choix.canceled || !choix.filePaths.length) return { ok: false, annule: true };
  try { return { ok: true, etat: emulateurs.choisirFritchii(choix.filePaths[0]) }; }
  catch (err) { return { ok: false, erreur: String(err.message || err) }; }
});
ipcMain.handle("emulateur-installer", async (e, c) => {
  const envoyer = p => { if (!e.sender.isDestroyed()) e.sender.send("emulateur-progression", p); };
  try { return { ok: true, etat: await emulateurs.installer(String(c), envoyer) }; }
  catch (err) { return { ok: false, erreur: String(err.message || err) }; }
});
ipcMain.handle("emulateur-derniere-version", (_e, c) => emulateurs.derniereVersion(String(c)));
// Clés, firmware, BIOS : le joueur choisit ses fichiers dans une fenêtre Windows, l'appli les range.
ipcMain.handle("systeme-importer", async (e, c, quoi, enDossier) => {
  c = String(c); quoi = String(quoi);
  const et = emulateurs.etat(c);
  const def = et && et.systeme && et.systeme[quoi];
  if (!def) return { ok: false, erreur: "Rien à importer ici" };
  const { dialog } = require("electron");
  const f = BrowserWindow.fromWebContents(e.sender);
  const choix = await dialog.showOpenDialog(f, {
    title: def.titre,
    properties: (enDossier || def.dossierSeul) && def.dossierPossible ? ["openDirectory"] : ["openFile"].concat(def.plusieurs ? ["multiSelections"] : []),
    filters: enDossier ? [] : def.filtres.concat([{ name: "Tous les fichiers", extensions: ["*"] }]),
  });
  if (choix.canceled || !choix.filePaths.length) return { ok: false, annule: true };
  const envoyer = p => { if (!e.sender.isDestroyed()) e.sender.send("emulateur-progression", p); };
  try { return { ok: true, etat: await emulateurs.importerSysteme(c, quoi, choix.filePaths, envoyer) }; }
  catch (err) { return { ok: false, erreur: String(err.message || err) }; }
});
// ---------- Recherche automatique des jeux ----------
// Au démarrage puis régulièrement, l'appli fouille les endroits habituels (Téléchargements, Bureau,
// Documents, les autres disques) et les dossiers ajoutés par le joueur ; chaque jeu trouvé est rangé
// dans sa console. Les jeux qui ont disparu du PC sont retirés.
const fichierRecherche = () => path.join(app.getPath("userData"), "recherche.json");
function reglagesRecherche() {
  try { return JSON.parse(require("node:fs").readFileSync(fichierRecherche(), "utf8")); } catch (e) { return { dossiers: [] }; }
}
function sauverRecherche(r) { require("node:fs").writeFileSync(fichierRecherche(), JSON.stringify(r, null, 1)); }
// Un chemin qui ne répond pas vite (lecteur réseau, disque en veille) est laissé de côté.
const dossierPret = d => Promise.race([
  require("node:fs/promises").stat(d).then(s => s.isDirectory(), () => false),
  new Promise(ok => setTimeout(() => ok(false), 2000)),
]);
// Les disques locaux (internes et externes), sans les lecteurs réseau ni CD, et sans C: (trop gros, plein de fichiers système).
function disquesLocaux() {
  if (process.platform !== "win32") return Promise.resolve([]);
  return new Promise(ok => {
    const ps = "[System.IO.DriveInfo]::GetDrives() | Where-Object { ($_.DriveType -eq 'Fixed' -or $_.DriveType -eq 'Removable') -and $_.IsReady } | ForEach-Object { $_.Name }";
    require("node:child_process").execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { timeout: 8000, windowsHide: true }, (err, sortie) => {
      if (err) return ok([]);
      ok(String(sortie).split(/\r?\n/).map(l => l.trim()).filter(l => /^[D-Z]:\\$/i.test(l)));
    });
  });
}
async function endroitsAFouiller() {
  const r = reglagesRecherche();
  const endroits = [];
  for (const nom of ["downloads", "desktop", "documents"]) { try { endroits.push(app.getPath(nom)); } catch (e) {} }
  // OneDrive range souvent le Bureau et les Documents ailleurs.
  if (process.env.OneDrive) for (const sous of ["Desktop", "Bureau", "Documents"]) endroits.push(path.join(process.env.OneDrive, sous));
  endroits.push(...(await disquesLocaux()));
  const uniques = [...new Set(endroits.concat(r.dossiers || []))];
  const prets = await Promise.all(uniques.map(dossierPret));
  return uniques.filter((_, i) => prets[i]);
}
let rechercheEnCours = null, derniereRecherche = 0;
const signaler = p => { if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send("recherche-progression", p); };
function rechercheAuto(choisis) {
  if (DEMO) return Promise.resolve({ ok: true, trouves: 0, ajoutes: {}, retires: 0 });
  if (rechercheEnCours) return rechercheEnCours;
  derniereRecherche = Date.now();
  rechercheEnCours = (async () => {
    const fs = require("node:fs");
    const endroits = choisis || await endroitsAFouiller();
    const sept = require("7zip-bin").path7za.replace("app.asar", "app.asar.unpacked");
    const trouves = await require("./recherche").chercher(endroits, {
      sept, progression: p => signaler({ ...p, auto: true }),
      // Pas les dossiers de jeux de l'appli (déjà au catalogue), ni ses émulateurs, ni l'appli elle-même.
      exclure: Object.values(DOSSIERS).filter(d => d !== DOSSIERS.switch2).concat([sauvegardes().racine, app.getPath("userData"), path.dirname(app.getPath("exe"))]),
    });
    // Ranger les nouveaux jeux, retirer ceux qui ont été supprimés.
    // Un disque débranché n'efface rien : ses jeux sont juste cachés jusqu'à son retour.
    const b = bibliotheque();
    let retires = 0;
    // Un jeu est retiré s'il a disparu, ou si la recherche a fouillé jusqu'au bout l'endroit où il est sans le garder
    // (doublon, projet de code, fichier parasite). Une recherche coupée (trop longue) ne retire rien d'autre.
    const nouveaux = new Set(trouves.map(t => t.chemin));
    const sous = (x, d) => (path.resolve(x).toLowerCase() + path.sep).startsWith(path.resolve(d).toLowerCase() + path.sep);
    const toutFouille = trouves.complet && !choisis;
    const garder = x => nouveaux.has(x.chemin)
      || ((fs.existsSync(x.chemin) || !fs.existsSync(path.parse(x.chemin).root))
        && !(toutFouille && endroits.some(d => sous(x.chemin, d))));
    const connus = new Set(Object.values(b).flat().map(x => x.chemin));
    for (const c of Object.keys(b)) {
      const avant = b[c];
      b[c] = avant.filter(garder);
      retires += avant.filter(x => !nouveaux.has(x.chemin) && !b[c].includes(x)).length;
    }
    ajouterABibliotheque(trouves);
    // « Nouveaux » : seulement les jeux qui n'étaient pas déjà dans la bibliothèque.
    const ajoutes = {};
    for (const t of trouves) if (!connus.has(t.chemin)) ajoutes[t.console] = (ajoutes[t.console] || 0) + 1;
    const r = { ok: true, trouves: trouves.length, ajoutes, retires };
    signaler({ etape: "fini", auto: true, resultat: r });
    return r;
  })().catch(err => ({ ok: false, erreur: String(err.message || err) })).finally(() => { rechercheEnCours = null; });
  return rechercheEnCours;
}
ipcMain.handle("recherche-etat", () => ({ enCours: Boolean(rechercheEnCours), dossiers: reglagesRecherche().dossiers || [], derniere: derniereRecherche }));
// Ajouter un endroit à fouiller (un dossier ou un disque) : il est retenu pour les prochaines fois.
ipcMain.handle("chercher-jeux", async e => {
  const { dialog } = require("electron");
  const f = BrowserWindow.fromWebContents(e.sender);
  const choix = await dialog.showOpenDialog(f, { title: "Ajoute un dossier ou un disque où chercher tes jeux", properties: ["openDirectory", "multiSelections"] });
  if (choix.canceled || !choix.filePaths.length) return { ok: false, annule: true };
  const r = reglagesRecherche();
  r.dossiers = [...new Set((r.dossiers || []).concat(choix.filePaths))];
  sauverRecherche(r);
  if (rechercheEnCours) await rechercheEnCours;
  return rechercheAuto(choix.filePaths);
});
ipcMain.handle("recherche-relancer", () => rechercheAuto());
// Mods Switch / Switch 2 : une archive (.zip / .7z) ou un dossier, rangé dans le profil de l'émulateur choisi.
ipcMain.handle("mod-importer", async (e, c, enDossier) => {
  c = String(c);
  const { dialog } = require("electron");
  const f = BrowserWindow.fromWebContents(e.sender);
  const choix = await dialog.showOpenDialog(f, {
    title: "Choisis le mod",
    properties: enDossier ? ["openDirectory"] : ["openFile"],
    filters: enDossier ? [] : [{ name: "Mod (.zip, .7z)", extensions: ["zip", "7z", "rar"] }, { name: "Tous les fichiers", extensions: ["*"] }],
  });
  if (choix.canceled || !choix.filePaths.length) return { ok: false, annule: true };
  const envoyer = p => { if (!e.sender.isDestroyed()) e.sender.send("emulateur-progression", p); };
  try { const mods = await emulateurs.importerMod(c, choix.filePaths[0], envoyer); return { ok: true, mods, etat: emulateurs.etat(c) }; }
  catch (err) { return { ok: false, erreur: String(err.message || err) }; }
});
ipcMain.handle("mod-retirer", (_e, c, id, nom) => {
  try { emulateurs.retirerMod(String(c), String(id), String(nom)); return { ok: true, etat: emulateurs.etat(String(c)) }; }
  catch (err) { return { ok: false, erreur: String(err.message || err) }; }
});
ipcMain.handle("lancer-externe", async (e, c, nom, options) => {
  c = String(c); nom = String(nom);
  const emu = c === "switch2" && ["switch2-eglantine", "switch2-eden", "switch2-fritchii", "switch2-recompia"].includes(options && options.emulateur) ? options.emulateur : c;
  const dossier = DOSSIERS[c];
  if (!dossier || !nom || /[\\/]/.test(nom) || nom.startsWith(".")) return { ok: false, erreur: "Jeu introuvable" };
  let chemin = path.join(dossier, nom), entreeBibliotheque = null;
  if (!require("node:fs").existsSync(chemin)) {
    entreeBibliotheque = (bibliotheque()[c] || []).find(x => x.nom === nom) || null;
    if (entreeBibliotheque) chemin = entreeBibliotheque.chemin;
  } else {
    entreeBibliotheque = (bibliotheque()[c] || []).find(x => x.nom === nom && path.resolve(x.chemin) === path.resolve(chemin)) || null;
  }
  if (!require("node:fs").existsSync(chemin)) return { ok: false, erreur: "Ce jeu n'est plus à sa place sur ton PC" };
  // Base Game + Update Switch 2 : Eden NX2 sait appliquer l'Update extraite (ou la lancer seule), on le prend d'office.
  let emuChoisi = emu;
  if (c === "switch2" && entreeBibliotheque && entreeBibliotheque.miseAJourChemin) {
    if (emuChoisi === "switch2-recompia") return { ok: false, erreur: "Recompia a besoin d’un fichier Pokopia .nup ou .nx complet, pas d’une mise à jour séparée." };
    emuChoisi = "switch2-eden";
  }
  const f = BrowserWindow.fromWebContents(e.sender);
  const envoyer = texte => { if (texte && !e.sender.isDestroyed()) e.sender.send("emulateur-progression", { etape: "lancement", texte }); };
  let reduite = false, info = null;
  try {
    await emulateurs.lancer(emuChoisi, chemin, {
      manette: Boolean(options && options.manette),
      disposition: Object.fromEntries(Object.entries((options && options.disposition) || {}).filter(([k, v]) => /^Key[A-Z]$/.test(k) && /^[a-z]$/i.test(String(v)))),
      info: t => { info = t; },
      // Juste avant de lancer le jeu : l'appli se met de côté, elle revient quand l'émulateur se ferme.
      miseAJourChemin: entreeBibliotheque && entreeBibliotheque.miseAJourChemin || null,
      miseAJourVersionCode: entreeBibliotheque && entreeBibliotheque.miseAJourVersionCode || null,
      etape: texte => { if (texte) envoyer(texte); else if (f && !reduite) { reduite = true; f.minimize(); } },
    });
    if (f) { f.restore(); f.focus(); }
    return { ok: true, info };
  } catch (err) {
    if (f) f.restore();
    return { ok: false, erreur: String(err.message || err) };
  }
});
// ---------- Recomps : jeux recompilés en programmes PC (recomps.js) ----------
// Les copies du joueur pour une console : son dossier de jeux et ce que la recherche a trouvé.
function copiesDuJoueur(c) {
  const vus = new Map();
  try { for (const f of fs.readdirSync(DOSSIERS[c], { withFileTypes: true })) if (f.isFile() && !f.name.startsWith(".")) vus.set(f.name, path.join(DOSSIERS[c], f.name)); } catch (e) {}
  for (const x of bibliotheque()[c] || []) if (!vus.has(x.nom) && fs.existsSync(x.chemin)) vus.set(x.nom, x.chemin);
  return [...vus].map(([nom, chemin]) => ({ nom, chemin }));
}
let moteurRecomps = null;
function recomps() {
  if (!moteurRecomps) {
    const R = require("./recomps");
    moteurRecomps = R.creer({
      racine: path.join(app.getPath("userData"), "recomps"), temp: app.getPath("temp"), api: emulateurs.API_GITHUB,
      json: emulateurs.json, texte: emulateurs.texte, telecharger: emulateurs.telecharger, extraire: emulateurs.extraire, executer: R.executer,
      copies: copiesDuJoueur, jeux: c => copiesDuJoueur(c).map(x => x.chemin),
    });
  }
  return moteurRecomps;
}
const essayer = async f => { try { return { ok: true, ...(await f()) }; } catch (err) { return { ok: false, erreur: String(err.message || err) }; } };
ipcMain.handle("recomps-tout", () => recomps().tout());
ipcMain.handle("recomps-correspondances", () => recomps().correspondances());
ipcMain.handle("recomps-copie", (_e, id) => essayer(async () => { const c = await recomps().chercherCopie(String(id)); return { etat: c.etat, nom: c.chemin && path.basename(c.chemin) }; }));
ipcMain.handle("recomps-derniere-version", (_e, id) => recomps().derniereVersion(String(id)));
ipcMain.handle("recomps-dossier", (_e, id) => { const d = recomps().dossierJeu(String(id)); if (fs.existsSync(d)) shell.openPath(d); return fs.existsSync(d); });
ipcMain.handle("recomps-annuler", (_e, id) => recomps().annuler(String(id)));
ipcMain.handle("recomps-installer", (e, id) => essayer(async () => ({ etat: await recomps().installer(String(id), p => { if (!e.sender.isDestroyed()) e.sender.send("recomps-progression", p); }) })));
ipcMain.handle("recomps-donner-copie", async (e, id) => {
  const { dialog } = require("electron");
  const choix = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { title: "Choisis ta copie du jeu", properties: ["openFile"], filters: [{ name: "Tous les fichiers", extensions: ["*"] }] });
  if (choix.canceled || !choix.filePaths.length) return { ok: false, annule: true };
  return essayer(async () => ({ etat: (await recomps().donnerCopie(String(id), choix.filePaths[0])).etat, nom: path.basename(choix.filePaths[0]) }));
});
ipcMain.handle("recomps-lancer", async (e, id, options) => {
  const f = BrowserWindow.fromWebContents(e.sender);
  let aide = null;
  const r = await essayer(() => recomps().lancer(String(id), {
    manette: Boolean(options && options.manette),
    avant: async c => {
      if (c.aide) {
        if (c.copie) require("electron").clipboard.writeText(c.copie);
        aide = c.aide;
        const { dialog } = require("electron");
        await dialog.showMessageBox(f, { type: "info", title: "Premier lancement", message: c.aide, buttons: ["C'est parti"], noLink: true });
      }
      f.minimize();
    },
  }));
  if (!f.isDestroyed()) { f.restore(); f.focus(); }
  return { ...r, aide };
});

// ---------- Copies de sécurité des sauvegardes (sauvegardes.js) ----------
let moteurSauvegardes = null;
function sauvegardes() {
  if (!moteurSauvegardes) {
    moteurSauvegardes = require("./sauvegardes").creer({
      racine: path.join(app.getPath("documents"), "Rétro", "Sauvegardes"),
      dossierEmulateur: c => { const exe = emulateurs.exeDe(c); return exe ? path.dirname(exe) : null; },
      appData: DEMO ? path.join(DEMO, "appdata") : process.env.APPDATA || null,
      recomps: () => recomps().ajoutes(),
    });
  }
  return moteurSauvegardes;
}
// Sauvegardes des jeux joués dans Rétro : elles vivent dans la page (IndexedDB), qui les envoie ici.
const internesPropres = l => (Array.isArray(l) ? l : []).slice(0, 2000).filter(x => x && x.donnees instanceof Uint8Array && x.donnees.length <= 64 << 20)
  .map(x => ({ base: String(x.base), magasin: String(x.magasin), id: String(x.id), nom: String(x.nom), donnees: x.donnees }));
ipcMain.handle("sauvegardes-etat", () => sauvegardes().etat());
ipcMain.handle("sauvegardes-copier", (_e, internes) => essayer(async () => ({ copie: await sauvegardes().copier(internesPropres(internes)) })));
ipcMain.handle("sauvegardes-remettre", (_e, nom, internes) => essayer(() => sauvegardes().remettre(String(nom), internesPropres(internes))));
ipcMain.handle("sauvegardes-dossier", () => { fs.mkdirSync(sauvegardes().racine, { recursive: true }); return shell.openPath(sauvegardes().racine); });

ipcMain.handle("plein-ecran", e => { const f = BrowserWindow.fromWebContents(e.sender); f.setFullScreen(!f.isFullScreen()); return f.isFullScreen(); });
app.on("second-instance", () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
app.whenReady().then(lancer);
app.on("window-all-closed", () => app.quit());
