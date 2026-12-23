// Mise à jour de l'appli sans réinstaller : l'appli regarde la dernière version publiée sur GitHub,
// la télécharge en arrière-plan, puis l'installe en redémarrant (version « installation » seulement).
// On saute toujours directement à la toute dernière version : jamais de versions intermédiaires une à une.
// Si une version plus récente sort entre le téléchargement et l'installation, c'est elle qui est prise.
// Deux listes : celle de tout le monde, et celle des versions de test, lue seulement par ceux qui l'ont choisi
// (Réglages › Mises à jour, ou une version de test déjà installée). Un testeur reçoit la plus récente des deux :
// quand la version normale sort, elle remplace sa version de test par le même bouton.
const { app, net } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const V = require("./versions");

const BASE = "https://github.com/Triplex78654/ds-retro/releases";
const PAGE_VERSIONS = BASE + "/latest";
const LISTES = { publique: BASE + "/latest/download", essai: BASE + "/download/versions-de-test" };
// La version portable ne peut pas se remplacer elle-même : elle propose juste la page de téléchargement.
const portable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);

let etat = { phase: "inconnue", version: app.getVersion(), portable };
let ecouteur = () => {};
let updater = null;

// Choix du joueur, à côté de ses données. Une version de test installée vaut un oui, retenu pour la suite.
const fichierChoix = () => path.join(app.getPath("userData"), "mises-a-jour.json");
function essais() {
  try { const c = JSON.parse(fs.readFileSync(fichierChoix(), "utf8")); if (typeof c.essais === "boolean") return c.essais; } catch (e) {}
  if (!V.estEssai(app.getVersion())) return false;
  reglerEssais(true);
  return true;
}
function reglerEssais(oui) { try { fs.writeFileSync(fichierChoix(), JSON.stringify({ essais: Boolean(oui) })); } catch (e) {} return Boolean(oui); }

// La liste qui porte la version la plus récente pour ce joueur.
async function choisirListe() {
  const lire = async url => { const r = await net.fetch(url + "/latest.yml", { cache: "no-store" }); if (!r.ok) throw new Error("La page des versions ne répond pas (" + r.status + ")"); return { url, version: V.versionDuYml(await r.text()) }; };
  const rep = await Promise.allSettled([LISTES.publique, ...(essais() ? [LISTES.essai] : [])].map(lire));
  const choix = V.plusRecente(rep.filter(r => r.status === "fulfilled").map(r => r.value));
  if (!choix) throw (rep.find(r => r.status === "rejected") || {}).reason || new Error("Aucune version trouvée");
  return choix;
}
// Cherche une mise à jour sur la bonne liste (version « installation »).
async function chercher() { const l = await choisirListe(); updater.setFeedURL({ provider: "generic", url: l.url }); return updater.checkForUpdates(); }

function changer(maj) { etat = { ...etat, ...maj }; ecouteur(etat); }

function preparer() {
  if (updater || portable || !app.isPackaged) return updater;
  ({ autoUpdater: updater } = require("electron-updater"));
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true;
  updater.allowDowngrade = false;
  updater.allowPrerelease = false;
  updater.on("checking-for-update", () => changer({ phase: "recherche", erreur: null }));
  updater.on("update-not-available", () => changer({ phase: "a-jour" }));
  updater.on("update-available", i => changer({ phase: "disponible", nouvelle: i.version }));
  updater.on("download-progress", p => changer({ phase: "telechargement", pourcent: Math.round(p.percent || 0) }));
  updater.on("update-downloaded", i => changer({ phase: "prete", nouvelle: i.version }));
  updater.on("error", e => changer({ phase: "erreur", erreur: String((e && e.message) || e).split("\n")[0].slice(0, 160) }));
  return updater;
}

module.exports = {
  page: () => etat.page || PAGE_VERSIONS,
  essais, reglerEssais,
  surChangement(f) { ecouteur = f; },
  etat: () => etat,
  async verifier() {
    if (!app.isPackaged) return changer({ phase: "developpement" }), etat;
    if (portable) {
      changer({ phase: "recherche", erreur: null });
      try { const l = await choisirListe(); changer(V.comparer(l.version, app.getVersion()) > 0 ? { phase: "portable", nouvelle: l.version, page: l.url === LISTES.essai ? BASE + "/tag/versions-de-test" : PAGE_VERSIONS } : { phase: "a-jour" }); }
      catch (e) { changer({ phase: "erreur", erreur: String(e.message || e).slice(0, 160) }); }
      return etat;
    }
    try { preparer(); await chercher(); } catch (e) { changer({ phase: "erreur", erreur: String(e.message || e).slice(0, 160) }); }
    return etat;
  },
  async telecharger() {
    if (!preparer()) return etat;
    // Toujours la dernière version : on revérifie juste avant de télécharger.
    try { await chercher(); } catch (e) {}
    if (etat.phase !== "disponible") return etat;
    try { await updater.downloadUpdate(); } catch (e) { changer({ phase: "erreur", erreur: String(e.message || e).slice(0, 160) }); }
    return etat;
  },
  async installer() {
    if (!updater || etat.phase !== "prete") return;
    // Une version plus récente est sortie depuis le téléchargement : on prend celle-là avant d'installer.
    const prete = etat.nouvelle;
    try {
      const r = await chercher();
      const derniere = r && r.updateInfo && r.updateInfo.version;
      if (derniere && derniere !== prete) { await updater.downloadUpdate(); if (etat.phase !== "prete") return; }
    } catch (e) { /* hors ligne : on installe celle déjà téléchargée */ changer({ phase: "prete", nouvelle: prete }); }
    // Sans aucune question : Rétro se ferme, la nouvelle version s'installe au même endroit, puis Rétro se rouvre.
    changer({ phase: "installation" });
    setTimeout(() => updater.quitAndInstall(true, true), 1200);
  },
};
