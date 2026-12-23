// Copies de sécurité des sauvegardes de jeu : celles des émulateurs, des recomps et des jeux joués dans Rétro.
// Une copie = un dossier daté dans Documents\Rétro\Sauvegardes, qui reste sur le PC du joueur.
// Remettre une copie commence toujours par en faire une nouvelle : rien n'est perdu si on se trompe.
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

const FICHIERS_MAX = 20000;
const EDEN = { dans: ["user/nand/user/save"] };
// Où chaque émulateur range les sauvegardes, à partir de son dossier. filtre : garder seulement certains chemins.
const LIEUX = {
  switch: EDEN, "switch2-eglantine": EDEN, "switch2-eden": EDEN, "switch2-fritchii": EDEN, switch2: EDEN,
  psp: { dans: ["memstick/PSP/SAVEDATA", "memstick/PSP/PPSSPP_STATE"] },
  ps2: { dans: ["memcards", "sstates"] },
  ps3: { dans: ["dev_hdd0/home/00000001/savedata"] },
  ps4: { dans: ["user/savedata", "user/home"] },
  // Xenia range aussi les contenus téléchargés dans content : 00000001 = les sauvegardes.
  x360: { dans: ["content"], filtre: r => /\/00000001(\/|$)/.test(r) },
  // Azahar garde tout dans AppData : data et extdata = les sauvegardes, le reste = les jeux installés.
  "3ds": { appData: "Azahar", dans: ["sdmc/Nintendo 3DS", "states"], filtre: r => r.startsWith("states/") || /\/(data|extdata)\//.test(r) },
};
const NOMS = { switch: "Switch", "switch2-eglantine": "Switch 2 · Églantine", "switch2-eden": "Switch 2 · Eden NX2", "switch2-fritchii": "Switch 2 · Fritchii", switch2: "Switch 2 · Lichii", psp: "PSP", ps2: "PlayStation 2",
  ps3: "PlayStation 3", ps4: "PlayStation 4", x360: "Xbox 360", "3ds": "3DS" };

async function parcourir(base, dans, filtre) {
  const liste = [];
  async function voir(rel) {
    let dedans;
    try { dedans = await fsp.readdir(path.join(base, rel), { withFileTypes: true }); } catch (e) { return; }
    for (const e of dedans) {
      if (liste.length >= FICHIERS_MAX) return;
      const r = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) await voir(r);
      else if (e.isFile() && (!filtre || filtre(r))) {
        try { const st = await fsp.stat(path.join(base, r)); liste.push({ rel: r, taille: st.size, maj: st.mtimeMs }); } catch (x) {}
      }
    }
  }
  for (const d of dans) await voir(d);
  return liste;
}

// outils : { racine (dossier des copies), dossierEmulateur(c) → dossier du programme ou null, appData, recomps() → [{ id, nom, base, fichiers }] }
function creer({ racine, dossierEmulateur, appData, recomps = () => [] }) {
  const DATE = /^\d{4}-\d{2}-\d{2} \d{2}h\d{2}(m\d{2})?( .{1,40})?$/;
  async function sources() {
    const liste = [];
    for (const [id, l] of Object.entries(LIEUX)) {
      const base = l.appData ? appData && path.join(appData, l.appData) : dossierEmulateur(id);
      if (!base || !fs.existsSync(base)) continue;
      const fichiers = await parcourir(base, l.dans, l.filtre);
      if (fichiers.length) liste.push({ id, nom: NOMS[id], sorte: "emulateur", base, fichiers });
    }
    for (const r of await recomps()) if (r.fichiers.length) liste.push({ id: "recomp-" + r.id, nom: r.nom, sorte: "recomp", base: r.base, fichiers: r.fichiers });
    return liste;
  }
  const resume = s => ({ id: s.id, nom: s.nom, sorte: s.sorte, nombre: s.fichiers.length, taille: s.fichiers.reduce((n, f) => n + f.taille, 0), maj: Math.max(0, ...s.fichiers.map(f => f.maj)) });

  async function copies() {
    let noms = []; try { noms = await fsp.readdir(racine); } catch (e) { return []; }
    const liste = [];
    for (const nom of noms.filter(n => DATE.test(n))) {
      try { liste.push({ nom, ...JSON.parse(await fsp.readFile(path.join(racine, nom, "copie.json"), "utf8")) }); } catch (e) { /* copie commencée mais pas finie */ }
    }
    return liste.sort((a, b) => b.date - a.date);
  }
  async function etat() { return { racine, sources: (await sources()).map(resume), copies: await copies() }; }

  // internes : sauvegardes des jeux joués dans Rétro, envoyées par la page : [{ base, magasin, id, nom, donnees }].
  async function copier(internes = [], motif = "") {
    const s = await sources();
    if (!s.length && !internes.length) throw new Error("Aucune sauvegarde de jeu trouvée pour l'instant");
    const d = new Date(), p = n => String(n).padStart(2, "0");
    const jour = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}h${p(d.getMinutes())}`;
    let nom = jour + (motif ? " " + motif : "");
    if (fs.existsSync(path.join(racine, nom))) nom = jour + "m" + p(d.getSeconds()) + (motif ? " " + motif : "");
    const vers = path.join(racine, nom);
    if (fs.existsSync(vers)) throw new Error("Une copie vient déjà d'être faite");
    const fait = [];
    for (const x of s) {
      let nombre = 0;
      for (const f of x.fichiers) {
        const cible = path.join(vers, x.id, f.rel);
        await fsp.mkdir(path.dirname(cible), { recursive: true });
        // Un fichier ouvert par un émulateur encore lancé n'arrête pas la copie des autres.
        try { await fsp.copyFile(path.join(x.base, f.rel), cible); nombre++; } catch (e) {}
      }
      fait.push({ ...resume(x), nombre });
    }
    if (internes.length) {
      const dossier = path.join(vers, "dans-retro");
      await fsp.mkdir(dossier, { recursive: true });
      const index = [];
      let taille = 0;
      for (const [i, x] of internes.entries()) {
        const fichier = String(i + 1).padStart(3, "0") + " " + String(x.nom).replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 80).trim() + ".sav";
        await fsp.writeFile(path.join(dossier, fichier), Buffer.from(x.donnees));
        taille += x.donnees.length;
        index.push({ base: x.base, magasin: x.magasin, id: x.id, nom: x.nom, fichier });
      }
      await fsp.writeFile(path.join(dossier, "index.json"), JSON.stringify(index, null, 1));
      fait.push({ id: "dans-retro", nom: "Jeux joués dans Rétro", sorte: "retro", nombre: internes.length, taille, maj: Date.now() });
    }
    const infos = { date: Date.now(), motif, sources: fait };
    await fsp.writeFile(path.join(vers, "copie.json"), JSON.stringify(infos, null, 1));
    return { nom, ...infos };
  }

  // Remet une copie en place. Rend les sauvegardes « dans Rétro » à la page, qui les range elle-même.
  async function remettre(nom, internesActuelles = []) {
    if (!DATE.test(String(nom)) || /[\\/]/.test(nom)) throw new Error("Copie inconnue");
    const de = path.join(racine, nom);
    let infos; try { infos = JSON.parse(await fsp.readFile(path.join(de, "copie.json"), "utf8")); } catch (e) { throw new Error("Cette copie est illisible"); }
    let avant = null;
    try { avant = await copier(internesActuelles, "avant remise"); } catch (e) { if (!/Aucune sauvegarde/.test(e.message)) throw e; }
    const connues = new Map((await recomps()).map(r => ["recomp-" + r.id, r.base]));
    let nombre = 0, ignorees = [];
    for (const s of infos.sources) {
      if (s.id === "dans-retro") continue;
      const l = LIEUX[s.id];
      const base = l ? (l.appData ? appData && path.join(appData, l.appData) : dossierEmulateur(s.id)) : connues.get(s.id);
      if (!base) { ignorees.push(s.nom); continue; }
      const racineSource = path.join(de, s.id);
      for (const f of await parcourir(racineSource, [""], null)) {
        const cible = path.join(base, f.rel);
        await fsp.mkdir(path.dirname(cible), { recursive: true });
        await fsp.copyFile(path.join(racineSource, f.rel), cible); nombre++;
      }
    }
    const internes = [];
    try {
      for (const x of JSON.parse(await fsp.readFile(path.join(de, "dans-retro", "index.json"), "utf8"))) {
        if (path.basename(x.fichier) !== x.fichier) continue;
        internes.push({ base: x.base, magasin: x.magasin, id: x.id, donnees: new Uint8Array(await fsp.readFile(path.join(de, "dans-retro", x.fichier))) });
      }
    } catch (e) { /* pas de sauvegarde « dans Rétro » dans cette copie */ }
    return { nombre, ignorees, internes, avant: avant && avant.nom };
  }
  return { etat, copier, remettre, racine };
}
module.exports = { creer, LIEUX, parcourir };
