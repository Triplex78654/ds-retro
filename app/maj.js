// Mise à jour de l'appli sans réinstaller : l'appli regarde la dernière version publiée sur GitHub,
// la télécharge en arrière-plan, puis l'installe en redémarrant (version « installation » seulement).
// On saute toujours directement à la toute dernière version : jamais de versions intermédiaires une à une.
// Si une version plus récente sort entre le téléchargement et l'installation, c'est elle qui est prise.
const { app } = require("electron");

const PAGE_VERSIONS = "https://github.com/Triplex78654/ds-retro/releases/latest";
// La version portable ne peut pas se remplacer elle-même : elle propose juste la page de téléchargement.
const portable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);

let etat = { phase: "inconnue", version: app.getVersion(), portable };
let ecouteur = () => {};
let updater = null;

function changer(maj) { etat = { ...etat, ...maj }; ecouteur(etat); }

function preparer() {
  if (updater || portable || !app.isPackaged) return updater;
  ({ autoUpdater: updater } = require("electron-updater"));
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true;
  updater.allowDowngrade = false;
  updater.allowPrerelease = false;
  // Fichiers publiés avec chaque version (latest.yml + installateur), sur la dernière version GitHub.
  updater.setFeedURL({ provider: "generic", url: "https://github.com/Triplex78654/ds-retro/releases/latest/download" });
  updater.on("checking-for-update", () => changer({ phase: "recherche", erreur: null }));
  updater.on("update-not-available", () => changer({ phase: "a-jour" }));
  updater.on("update-available", i => changer({ phase: "disponible", nouvelle: i.version }));
  updater.on("download-progress", p => changer({ phase: "telechargement", pourcent: Math.round(p.percent || 0) }));
  updater.on("update-downloaded", i => changer({ phase: "prete", nouvelle: i.version }));
  updater.on("error", e => changer({ phase: "erreur", erreur: String((e && e.message) || e).split("\n")[0].slice(0, 160) }));
  return updater;
}

module.exports = {
  PAGE_VERSIONS,
  surChangement(f) { ecouteur = f; },
  etat: () => etat,
  async verifier() {
    if (portable) return changer({ phase: "portable" }), etat;
    if (!app.isPackaged) return changer({ phase: "developpement" }), etat;
    try { await preparer().checkForUpdates(); } catch (e) { changer({ phase: "erreur", erreur: String(e.message || e).slice(0, 160) }); }
    return etat;
  },
  async telecharger() {
    if (!preparer()) return etat;
    // Toujours la dernière version : on revérifie juste avant de télécharger.
    try { await updater.checkForUpdates(); } catch (e) {}
    if (etat.phase !== "disponible") return etat;
    try { await updater.downloadUpdate(); } catch (e) { changer({ phase: "erreur", erreur: String(e.message || e).slice(0, 160) }); }
    return etat;
  },
  async installer() {
    if (!updater || etat.phase !== "prete") return;
    // Une version plus récente est sortie depuis le téléchargement : on prend celle-là avant d'installer.
    const prete = etat.nouvelle;
    try {
      const r = await updater.checkForUpdates();
      const derniere = r && r.updateInfo && r.updateInfo.version;
      if (derniere && derniere !== prete) { await updater.downloadUpdate(); if (etat.phase !== "prete") return; }
    } catch (e) { /* hors ligne : on installe celle déjà téléchargée */ changer({ phase: "prete", nouvelle: prete }); }
    setImmediate(() => updater.quitAndInstall(false, true));
  },
};
