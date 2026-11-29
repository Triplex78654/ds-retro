// Pont minimal entre l'appli et ses pages : rien d'autre que ce qui est listé ici n'est exposé.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("retroApp", {
  version: () => ipcRenderer.invoke("version"),
  pleinEcran: () => ipcRenderer.invoke("plein-ecran"),
  ouvrirDossier: c => ipcRenderer.invoke("ouvrir-dossier", String(c)),
  cheminDossier: c => ipcRenderer.invoke("chemin-dossier", String(c)),
  emulateurEtat: c => ipcRenderer.invoke("emulateur-etat", String(c)),
  installerEmulateur: c => ipcRenderer.invoke("emulateur-installer", String(c)),
  derniereVersionEmulateur: c => ipcRenderer.invoke("emulateur-derniere-version", String(c)),
  importerSysteme: (c, quoi, enDossier) => ipcRenderer.invoke("systeme-importer", String(c), String(quoi), Boolean(enDossier)),
  chercherJeux: () => ipcRenderer.invoke("chercher-jeux"),
  rechercheEtat: () => ipcRenderer.invoke("recherche-etat"),
  relancerRecherche: () => ipcRenderer.invoke("recherche-relancer"),
  surRecherche: f => { const r = (_e, p) => f(p); ipcRenderer.on("recherche-progression", r); return () => ipcRenderer.removeListener("recherche-progression", r); },
  importerMod: (c, enDossier) => ipcRenderer.invoke("mod-importer", String(c), Boolean(enDossier)),
  retirerMod: (c, id, nom) => ipcRenderer.invoke("mod-retirer", String(c), String(id), String(nom)),
  lancerExterne: (c, nom, options) => ipcRenderer.invoke("lancer-externe", String(c), String(nom), {
    manette: Boolean(options && options.manette),
    emulateur: options && /^switch2-(eglantine|eden)$/.test(String(options.emulateur)) ? String(options.emulateur) : "",
    // Lettre de chaque touche du clavier (ex. KeyW → « z » en AZERTY), pour régler les touches des émulateurs par position.
    disposition: Object.fromEntries(Object.entries((options && options.disposition) || {}).filter(([k, v]) => /^Key[A-Z]$/.test(k) && /^[a-z]$/i.test(String(v))).map(([k, v]) => [k, String(v)])),
  }),
  majEtat: () => ipcRenderer.invoke("maj-etat"),
  majVerifier: () => ipcRenderer.invoke("maj-verifier"),
  majTelecharger: () => ipcRenderer.invoke("maj-telecharger"),
  majInstaller: () => ipcRenderer.invoke("maj-installer"),
  majPage: () => ipcRenderer.invoke("maj-page"),
  surMaj: f => { const r = (_e, p) => f(p); ipcRenderer.on("maj-etat", r); return () => ipcRenderer.removeListener("maj-etat", r); },
  surProgression: f => { const r = (_e, p) => f(p); ipcRenderer.on("emulateur-progression", r); return () => ipcRenderer.removeListener("emulateur-progression", r); },
});
