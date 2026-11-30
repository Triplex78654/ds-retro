// « Chercher mes jeux » : parcourt les dossiers choisis, reconnaît la console de chaque jeu
// (par l'extension, et en lisant le début du fichier quand l'extension ne suffit pas, comme pour un .iso),
// et range le chemin dans la bibliothèque. Rien n'est copié ni déplacé.
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");

const PAR_EXTENSION = {
  ".nes": "nes", ".fds": "nes", ".sfc": "snes", ".smc": "snes", ".z64": "n64", ".n64": "n64", ".v64": "n64",
  ".nds": "ds", ".gba": "ds", ".gb": "ds", ".gbc": "ds",
  ".cia": "3ds", ".cci": "3ds", ".cxi": "3ds", ".3dsx": "3ds", ".zcci": "3ds", ".zcxi": "3ds", ".z3dsx": "3ds",
  // NCA/NSO sont des composants internes ; NRO est une application homebrew.
  // Ils ne sont pas présentés comme des jeux dans la bibliothèque.
  ".nsp": "switch", ".xci": "switch", ".nup": "switch2", ".zar": "ps5",
  ".cso": "psp", ".zso": "ps2",
  ".gcm": "gc", ".rvz": "gc", ".wbfs": "gc", ".gcz": "gc", ".wia": "gc",
};
// À regarder de plus près : le même format sert à plusieurs consoles.
// (.cue/.bin à part : l'émulateur PlayStation de l'appli les lit dans un .zip.)
const A_LIRE = new Set([".iso", ".chd", ".pbp", ".3ds", ".zip", ".7z"]);
// Un .nsp / .xci ne dit pas s'il est Switch ou Switch 2 : rangé en Switch 2 quand son nom ou un de ses dossiers
// le dit (« Switch 2 », « Switch2 », « NS2 », « NX2 »).
const INDICE_SWITCH2 = /(^|[^a-z0-9])(switch[ _-]?2|ns2|nx2|pokopia)([^a-z0-9]|$)/i;
const versionSwitch = chemin => (INDICE_SWITCH2.test(chemin) ? "switch2" : "switch");
// Dossiers qu'on ne fouille pas (système, programmes, caches).
const IGNORES = /^(windows|program files( \(x86\))?|programdata|\$recycle\.bin|system volume information|appdata|node_modules|\.git|steamapps|retro-site|__macosx)$/i;

// Lectures asynchrones : l'appli reste fluide pendant la recherche.
async function lire(fh, position, taille) {
  const b = Buffer.alloc(taille);
  const { bytesRead } = await fh.read(b, 0, taille, position);
  return b.subarray(0, bytesRead);
}
async function avecFichier(chemin, f) {
  const fh = await fsp.open(chemin, "r");
  try { return await f(fh); } finally { await fh.close(); }
}

// ISO 9660 : liste des noms du dossier racine.
async function racineIso(fd) {
  const pvd = await lire(fd, 16 * 2048, 2048);
  if (pvd.length < 190 || pvd.toString("latin1", 1, 6) !== "CD001") return null;
  const secteur = pvd.readUInt32LE(156 + 2), taille = pvd.readUInt32LE(156 + 10);
  const dir = await lire(fd, secteur * 2048, Math.min(taille, 64 * 1024));
  const noms = [];
  for (let i = 0; i < dir.length;) {
    const l = dir[i];
    if (!l) { i = (Math.floor(i / 2048) + 1) * 2048; continue; }
    const n = dir[i + 32];
    noms.push(dir.toString("latin1", i + 33, i + 33 + n).replace(/;1$/, "").toUpperCase());
    i += l;
  }
  return noms;
}

function consoleIso(chemin) {
  return avecFichier(chemin, async fd => {
    const debut = await lire(fd, 0, 0x40);
    if (debut.length >= 0x20 && debut.readUInt32BE(0x1c) === 0xc2339f3d) return "gc"; // GameCube
    if (debut.length >= 0x20 && debut.readUInt32BE(0x18) === 0x5d1c9ea3) return "gc"; // Wii
    const xbox = await consoleXdvdfs(fd);
    if (xbox) return xbox;
    const noms = (await racineIso(fd)) || [];
    if (noms.includes("PS3_GAME") || noms.includes("PS3_DISC.SFB")) return "ps3";
    if (noms.includes("UMD_DATA.BIN") || noms.includes("PSP_GAME")) return "psp";
    if (noms.includes("SYSTEM.CNF")) {
      // BOOT2 = PlayStation 2, BOOT = PlayStation
      return /BOOT2\s*=/i.test((await lireFichierIso(fd, "SYSTEM.CNF")) || "") ? "ps2" : "psx";
    }
    // Image « bin » brute de CD (2352 octets par secteur) : PlayStation
    const brut = await lire(fd, 16 * 2352 + 16, 8);
    if (brut.toString("latin1", 1, 6) === "CD001") return "psx";
    return null;
  });
}
async function lireFichierIso(fd, nom) {
  const pvd = await lire(fd, 16 * 2048, 2048);
  const secteur = pvd.readUInt32LE(156 + 2), taille = pvd.readUInt32LE(156 + 10);
  const dir = await lire(fd, secteur * 2048, Math.min(taille, 64 * 1024));
  for (let i = 0; i < dir.length;) {
    const l = dir[i];
    if (!l) { i = (Math.floor(i / 2048) + 1) * 2048; continue; }
    const n = dir[i + 32];
    if (dir.toString("latin1", i + 33, i + 33 + n).replace(/;1$/, "").toUpperCase() === nom)
      return (await lire(fd, dir.readUInt32LE(i + 2) * 2048, Math.min(dir.readUInt32LE(i + 10), 4096))).toString("latin1");
    i += l;
  }
  return null;
}

// Disque Xbox (XDVDFS) : image « xiso » (système de fichiers au début) ou copie complète du disque
// (système de fichiers plus loin, selon le type de disque). default.xbe = Xbox, default.xex = Xbox 360.
const DEBUTS_XDVDFS = [0, 0x18300000, 0xfd90000, 0x2080000];
async function consoleXdvdfs(fd) {
  for (const base of DEBUTS_XDVDFS) {
    const entete = await lire(fd, base + 0x10000, 28);
    if (entete.length < 28 || entete.toString("latin1", 0, 20) !== "MICROSOFT*XBOX*MEDIA") continue;
    const secteur = entete.readUInt32LE(20), taille = entete.readUInt32LE(24);
    const dir = await lire(fd, base + secteur * 2048, Math.min(taille, 64 * 1024));
    // Entrées : gauche (2) droite (2) secteur (4) taille (4) attributs (1) longueur du nom (1) nom ; alignées sur 4 octets.
    for (let i = 0; i + 14 <= dir.length;) {
      if (dir[i] === 0xff && dir[i + 1] === 0xff) { i = (Math.floor(i / 2048) + 1) * 2048; continue; }
      const n = dir[i + 13];
      if (!n) break;
      const nom = dir.toString("latin1", i + 14, i + 14 + n).toLowerCase();
      if (nom === "default.xex") return "x360";
      if (nom === "default.xbe") return "xbox";
      i += (14 + n + 3) & ~3;
    }
    return "x360"; // Disque Xbox sans default.xbe à la racine : en pratique un jeu 360 (Xenia dira s'il ne le lit pas).
  }
  return null;
}

// CHD : un disque DVD (PS2) ou un CD (PlayStation).
function consoleChd(chemin) {
  return avecFichier(chemin, async fd => {
    const debut = (await lire(fd, 0, 1 << 16)).toString("latin1");
    if (!debut.startsWith("MComprHD")) return null;
    if (debut.includes("DVD ")) return "ps2";
    return "psx";
  });
}

// PBP : un jeu PlayStation (PSone Classics, lu par l'émulateur PlayStation) ou un jeu PSP.
function consolePbp(chemin) {
  return avecFichier(chemin, async fd => {
    const h = await lire(fd, 0, 0x28);
    if (h.length < 0x28 || h.toString("latin1", 1, 4) !== "PBP") return null;
    const m = (await lire(fd, h.readUInt32LE(0x24), 12)).toString("latin1");
    return m.startsWith("PSISOIMG") || m.startsWith("PSTITLEIMG") ? "psx" : "psp";
  });
}

// .3ds : la plupart sont chiffrés ; on les range en 3DS (Azahar dira s'il ne peut pas les lire).
function consoleTroisDs(chemin) {
  return avecFichier(chemin, async fd => ((await lire(fd, 0x100, 4)).toString("latin1") === "NCSD" ? "3ds" : null));
}

// Archive : le nom du fichier qu'elle contient.
function contenuArchive(chemin, sept) {
  return new Promise(ok => {
    execFile(sept, ["l", "-ba", "-slt", chemin], { maxBuffer: 1 << 22, timeout: 20000 }, (err, sortie) => {
      if (err) return ok(null);
      const noms = String(sortie).split(/\r?\n/).filter(l => l.startsWith("Path = ")).map(l => l.slice(7));
      for (const n of noms) {
        const c = PAR_EXTENSION[path.extname(n).toLowerCase()];
        if (c && c !== "gc") return ok(c);
      }
      if (noms.some(n => /\.cue$/i.test(n)) && noms.some(n => /\.bin$/i.test(n))) return ok("psx");
      ok(null);
    });
  });
}

async function consoleDe(chemin, sept) {
  const ext = path.extname(chemin).toLowerCase();
  try {
    if (ext === ".iso") return await consoleIso(chemin);
    if (ext === ".chd") return await consoleChd(chemin);
    if (ext === ".pbp") return await consolePbp(chemin);
    if (ext === ".3ds") return await consoleTroisDs(chemin);
    if (ext === ".zip" || ext === ".7z") return sept ? await contenuArchive(chemin, sept) : null;
  } catch (e) { return null; }
  return PAR_EXTENSION[ext] || null;
}

// Un dossier de jeu PS3 (PS3_GAME/USRDIR/EBOOT.BIN).
const existe = p => fsp.access(p).then(() => true, () => false);
async function estJeuPs3(d, noms) {
  if (noms.has("PS3_GAME") && await existe(path.join(d, "PS3_GAME", "USRDIR", "EBOOT.BIN"))) return true;
  return noms.has("USRDIR") && noms.has("PARAM.SFO") && existe(path.join(d, "USRDIR", "EBOOT.BIN"));
}

// Un dossier de jeu PS4 (CUSA… : eboot.bin et sce_sys/param.sfo).
async function estJeuPs4(d, noms) {
  const bas = new Map([...noms].map(n => [n.toLowerCase(), n]));
  if (!bas.has("eboot.bin") || !bas.has("sce_sys")) return false;
  return existe(path.join(d, bas.get("sce_sys"), "param.sfo"));
}

// Un dossier de jeu PS5 extrait : eboot.bin à la racine + sce_sys/param.json.
async function estJeuPs5(d, noms) {
  const bas = new Map([...noms].map(n => [n.toLowerCase(), n]));
  if (!bas.has("eboot.bin") || !bas.has("sce_sys")) return false;
  return existe(path.join(d, bas.get("sce_sys"), "param.json"));
}

// Un jeu Switch 2 extrait : ExeFS/main + ExeFS/main.npdm.
// Certains dumps d'Update placent ExeFS et RomFS sous un dossier numérique
// (par ex. 655360/) au lieu de les mettre à la racine de l'archive extraite.
// On catalogue alors le dossier Update parent, pas le sous-dossier numérique.
// On conserve les composants séparés : cette détection ne fusionne jamais
// l'Update avec le Base Game et ne prétend pas vérifier leur compatibilité.
async function contientExeFsSwitch2(d) {
  let fichiers;
  try { fichiers = await fsp.readdir(path.join(d, "exefs"), { withFileTypes: true }); }
  catch (_) { return false; }
  const dedans = new Map(fichiers.map(n => [n.name.toLowerCase(), n]));
  return Boolean(
    dedans.has("main") && dedans.get("main").isFile() &&
    dedans.has("main.npdm") && dedans.get("main.npdm").isFile()
  );
}
async function estJeuSwitch2(d, noms) {
  const bas = new Map([...noms].map(n => [n.name.toLowerCase(), n]));
  if (bas.has("exefs") && await contientExeFsSwitch2(d)) return true;

  // Structure d'Update extraite : <dossier Update>/<ID numérique>/{exefs,romfs}.
  // Le nom numérique seul (655360, etc.) n'est pas un nom de jeu exploitable.
  const sousDossiersNumeriques = [...noms].filter(n =>
    n.isDirectory() && /^\\d+$/.test(n.name)
  );
  if (sousDossiersNumeriques.length !== 1) return false;
  const contenu = sousDossiersNumeriques[0];
  const racineVersion = path.join(d, contenu.name);
  let elements;
  try { elements = await fsp.readdir(racineVersion, { withFileTypes: true }); }
  catch (_) { return false; }
  const nomsVersion = new Map(elements.map(n => [n.name.toLowerCase(), n]));
  return Boolean(
    nomsVersion.has("romfs") && nomsVersion.get("romfs").isDirectory() &&
    nomsVersion.has("exefs") && nomsVersion.get("exefs").isDirectory() &&
    await contientExeFsSwitch2(racineVersion)
  );
}

// limites : au plus `dureeMax` ms et `dossiersMax` dossiers par recherche (gros disques, lecteurs lents).
async function chercher(racines, { sept, progression = () => {}, exclure = [], dureeMax = 4 * 60 * 1000, dossiersMax = 200000 } = {}) {
  const trouves = [];
  const exclus = exclure.map(d => path.resolve(d).toLowerCase());
  let dernier = 0, dossiersVus = 0;
  const debut = Date.now();
  const stop = () => Date.now() - debut > dureeMax || dossiersVus > dossiersMax;
  async function fouiller(dossier, profondeur) {
    if (profondeur > 8 || stop() || exclus.some(x => (path.resolve(dossier).toLowerCase() + path.sep).startsWith(x + path.sep))) return;
    dossiersVus++;
    let liste;
    try { liste = await fsp.readdir(dossier, { withFileTypes: true }); } catch (e) { return; }
    // Projet de code (dépôt git) : ses fichiers de test ou copies de jeux ne sont pas ta ludothèque.
    if (profondeur > 0 && liste.some(e => e.name === ".git")) return;
    // Ce dossier est lui-même un jeu PS3, PS4 ou PS5 : on le range tel quel, sans fouiller dedans.
    if (profondeur > 0 && await estJeuPs3(dossier, new Set(liste.map(e => e.name)))) {
      trouves.push({ console: "ps3", chemin: dossier, nom: path.basename(dossier), dossier: true });
      return;
    }
    if (profondeur > 0 && await estJeuPs4(dossier, new Set(liste.map(e => e.name)))) {
      // CUSA…-patch = mise à jour d'un jeu (shadPS4 la prend à côté du jeu), pas un jeu à part. « -app » vient de ftpdump.
      if (!/-patch$/i.test(path.basename(dossier))) trouves.push({ console: "ps4", chemin: dossier, nom: path.basename(dossier).replace(/-app$/i, ""), dossier: true });
      return;
    }
    if (profondeur > 0 && await estJeuPs5(dossier, new Set(liste.map(e => e.name)))) {
      trouves.push({ console: "ps5", chemin: dossier, nom: path.basename(dossier), dossier: true });
      return;
    }
    // Un dossier ExeFS complet est catalogué comme un seul jeu Switch 2.
    if (profondeur > 0 && await estJeuSwitch2(dossier, liste)) {
      trouves.push({ console: "switch2", chemin: dossier, nom: path.basename(dossier), dossier: true });
      return;
    }
    for (const e of liste) {
      if (stop()) return;
      const p = path.join(dossier, e.name);
      if (e.isDirectory()) {
        if (IGNORES.test(e.name) || e.name.startsWith(".")) continue;
        await fouiller(p, profondeur + 1);
        continue;
      }
      if (!e.isFile() || e.name.startsWith("._")) continue; // ._fichier : reste d'une archive faite sur Mac
      const ext = path.extname(e.name).toLowerCase();
      if (!PAR_EXTENSION[ext] && !A_LIRE.has(ext)) continue;
      if (Date.now() - dernier > 250) { dernier = Date.now(); progression({ etape: "recherche", texte: "Recherche… " + trouves.length + " jeux trouvés", dossier }); }
      // Les .bin d'un .cue sont comptés avec le .cue ; un petit .zip n'est sûrement pas un jeu de salon récent : on regarde quand même.
      let c = await consoleDe(p, sept);
      if (c === "switch") c = versionSwitch(p);
      if (c) trouves.push({ console: c, chemin: p, nom: e.name });
    }
  }
  for (const r of racines) await fouiller(r, 0);
  const uniques = sansDoublons(trouves);
  uniques.complet = !stop(); // false : recherche coupée (durée ou nombre de dossiers), tout n'a pas été vu
  progression({ etape: "fini", texte: uniques.length + " jeux trouvés" });
  return uniques;
}

// Un même jeu trouvé plusieurs fois (copies dans plusieurs dossiers, ou archive + jeu extrait) n'est gardé qu'une fois :
// même console et même nom (sans extension, accents, ponctuation ni « (2) »), en préférant le jeu extrait à l'archive.
// Une archive X.zip dont le dossier X\ (créé par « Extraire tout ») contient un jeu de la même console est aussi écartée,
// même si le nom extrait est abîmé (accents mal convertis par une archive faite sur Mac).
const ARCHIVE = /\.(zip|7z)$/i;
const tige = t => (t.dossier ? t.nom : path.basename(t.nom, path.extname(t.nom)));
const cleJeu = t => t.console + "|" + tige(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s*\(\d+\)$/, "").replace(/[^a-z0-9]+/g, "");
function sansDoublons(trouves) {
  const dedans = (fichier, dossier) => (path.dirname(fichier).toLowerCase() + path.sep).startsWith(dossier.toLowerCase() + path.sep);
  const extraits = trouves.filter(t => !ARCHIVE.test(t.nom));
  const garde = new Map();
  for (const t of trouves) {
    if (ARCHIVE.test(t.nom)) {
      const dossierExtrait = path.join(path.dirname(t.chemin), tige(t));
      if (extraits.some(u => u.console === t.console && dedans(u.chemin, dossierExtrait))) continue;
    }
    const k = cleJeu(t), deja = garde.get(k);
    if (!deja || (ARCHIVE.test(deja.nom) && !ARCHIVE.test(t.nom))) garde.set(k, t);
  }
  return [...garde.values()];
}

// Nettoie les anciennes bibliothèques Switch sans toucher aux fichiers sur le disque.
// NCA/NSO sont des composants de contenu, NRO est du homebrew : aucun n'est un jeu autonome
// à afficher dans la catégorie des jeux commerciaux. Les NSP/XCI restent conservés.
function reclasserBibliotheque(bibliotheque) {
  const fichiersInternes = new Set([".nca", ".nro", ".nso"]);
  const switch1 = Array.isArray(bibliotheque.switch) ? bibliotheque.switch : [];
  const switch2 = Array.isArray(bibliotheque.switch2) ? bibliotheque.switch2 : [];
  const garderSwitch1 = [];
  const garderSwitch2 = [];
  let changements = 0;

  for (const jeu of switch1) {
    const chemin = jeu.chemin || jeu.nom || "";
    const ext = path.extname(chemin).toLowerCase();
    if (fichiersInternes.has(ext)) { changements++; continue; }
    if ([".nsp", ".xci"].includes(ext) && versionSwitch(chemin) === "switch2") {
      if (!switch2.some(x => x.chemin === jeu.chemin)) {
        garderSwitch2.push(jeu);
      }
      changements++;
    } else garderSwitch1.push(jeu);
  }

  for (const jeu of switch2) {
    const ext = path.extname(jeu.chemin || jeu.nom || "").toLowerCase();
    if (fichiersInternes.has(ext)) { changements++; continue; }
    if (!garderSwitch2.some(x => x.chemin === jeu.chemin)) garderSwitch2.push(jeu);
  }

  bibliotheque.switch = garderSwitch1;
  bibliotheque.switch2 = garderSwitch2;
  return changements;
}

module.exports = { chercher, consoleDe, sansDoublons, versionSwitch, estJeuSwitch2, reclasserBibliotheque };
