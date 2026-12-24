// Recomps : des jeux recompilés en vrais programmes PC par leurs auteurs, à partir de la copie du joueur.
// Rétro ne fournit aucun jeu. Il télécharge le projet depuis sa page officielle (GitHub, ou la forge du projet),
// vérifie l'empreinte publiée, le range à part, lui donne la copie du joueur quand c'est possible, puis le lance.
// La liste des projets est figée dans l'appli (recomps-catalogue.json) : rien d'autre ne peut être installé.
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");

const CATALOGUE = require("./recomps-catalogue.json").recomps;
const PAR_ID = new Map(CATALOGUE.map(r => [r.id, r]));
const ETAPES = ["telecharger", "verifier", "extraire", "ranger", "preparer"];

// Comment chaque recomp reçoit la copie du jeu :
// - auto : Rétro trouve la bonne copie et la pose au bon endroit (NES, Super Nintendo) ;
// - disque : Rétro donne le disque du joueur au lancement (GameCube) ;
// - demande : la recomp demande le fichier à son premier lancement, Rétro montre lequel (Nintendo 64) ;
// - assistant : le projet construit le jeu avec son propre assistant (Switch, Switch 2, Wii, Wii U).
function methode(r) {
  if (r.rom) return "auto";
  if (r.disque) return "disque";
  return ["switch", "switch2", "wii", "wiiu"].includes(r.console) ? "assistant" : "demande";
}

// ---------- Choix du fichier Windows dans une publication ----------
const mots = t => t.split(/[^a-z0-9]+/).filter(Boolean);
function noteFichier(nom) {
  const n = String(nom).toLowerCase();
  const archive = /\.(zip|7z)$/.test(n);
  if (!archive && !n.endsWith(".exe")) return null;
  if (/linux|macos|darwin|appimage|android/.test(n)) return null;
  const m = mots(n), a = (...l) => l.some(x => m.includes(x));
  if (a("src", "source", "sources", "symbols", "pdb", "dbgsym", "decky", "mac", "osx", "ios", "arm64", "aarch64")) return null;
  let note = archive ? 100 : 40;
  if (n.includes("win")) note += archive ? 50 : 20;
  if (/x86_64|x64|amd64|win64/.test(n)) note += 25;
  if (archive && a("setup")) note += 20;
  if (!archive && (n.includes("launcher") || a("setup"))) note += 30;
  // Morceaux de mise à jour, correctifs, versions de mise au point : il faut l'installation complète.
  if (a("update", "updater", "patch", "hotfix", "debug", "dbg")) note -= 60;
  // Version pour tous les PC plutôt que celle réservée aux processeurs récents.
  if (/avx512/.test(n)) note -= 40; else if (/avx2/.test(n)) note -= 5;
  return note;
}
function choisirFichier(assets) {
  let meilleur = null;
  for (const x of assets || []) {
    const nom = String(x.name || ""), note = noteFichier(nom);
    if (note === null || /[\\/:*?"<>|]/.test(nom) || !/^https?:\/\//.test(String(x.browser_download_url))) continue;
    if (!meilleur || note > meilleur.note || (note === meilleur.note && (x.size || 0) > (meilleur.x.size || 0))) meilleur = { note, x };
  }
  return meilleur && meilleur.x;
}

// ---------- Le programme à lancer dans le dossier installé ----------
const PAS_LE_JEU = /^(unins|vc_?redist|vcredist|dxsetup|dotnet|crash|ue4prereq|7za?|ffmpeg|ffprobe|python|node|git|cmake|ninja|clang|lld|update|updater|elevate|notification_helper|createdump|n64recomp|rspRecomp)/i;
function trouverExe(dossier, r) {
  const liste = [];
  (function voir(d, profondeur) {
    let dedans = [];
    try { dedans = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of dedans) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && profondeur < 3 && !/^(tools?|toolchain|redist|_commonredist|sdk|licenses?)$/i.test(e.name)) voir(p, profondeur + 1);
      else if (e.isFile() && /\.exe$/i.test(e.name) && !PAS_LE_JEU.test(e.name)) liste.push({ p, nom: e.name, profondeur, taille: fs.statSync(p).size });
    }
  })(dossier, 0);
  if (!liste.length) return null;
  if (r.exe) { const x = liste.find(l => l.nom.toLowerCase() === r.exe.toLowerCase()); if (x) return x.p; }
  const voulus = new Set(mots((r.projet + " " + r.depot.split("/")[1] + " " + r.jeu).toLowerCase()));
  const colle = (r.projet + r.depot.split("/")[1]).toLowerCase().replace(/[^a-z0-9]/g, "");
  const note = l => {
    const n = l.nom.toLowerCase().replace(/\.exe$/, ""), serre = n.replace(/[^a-z0-9]/g, "");
    let v = 0;
    if (serre.length > 2 && colle.includes(serre)) v += 40;
    v += mots(n).filter(m => voulus.has(m)).length * 15;
    if (/launcher/.test(n)) v += 12;
    if (/setup|install|convert|extract|tool|test|server|editor/.test(n)) v -= 25;
    // Un programme par région : l'américaine est celle que visent presque tous les projets.
    if (/(^|[^a-z])(jpn?|japan|pal|eu|eur)([^a-z]|$)/.test(n)) v -= 20;
    return v - l.profondeur * 12 + Math.min(10, Math.log2(1 + l.taille / 1e5));
  };
  return liste.sort((a, b) => note(b) - note(a))[0].p;
}

// ---------- La copie du joueur : reconnue par son contenu, jamais par son nom ----------
const TABLE_CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; t[i] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE_CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0"); }
// Super Nintendo : sans l'en-tête de 512 octets des anciens copieurs. NES : ce qui suit l'en-tête iNES (et le « trainer »).
const estNes = rom => /\.nes$/i.test(rom.fichier);
function contenuRom(rom, b) {
  if (!estNes(rom)) return b.length % 1024 === 512 ? b.subarray(512) : b;
  if (b.length < 17 || b.toString("latin1", 0, 4) !== "NES\x1a") return null;
  return b.subarray(16 + (b[6] & 4 ? 512 : 0));
}
function bonneRom(rom, b) {
  const c = contenuRom(rom, b);
  if (!c || !c.length || crc32(c) !== rom.crc32) return false;
  const h = a => crypto.createHash(a).update(c).digest("hex");
  return (!rom.sha256 || h("sha256") === rom.sha256) && (!rom.sha1 || h("sha1") === rom.sha1);
}
// Telle qu'elle se pose à côté du programme : la NES garde son en-tête, sans « trainer ».
function romAPoser(rom, b) {
  if (!estNes(rom)) return contenuRom(rom, b);
  const entete = Buffer.from(b.subarray(0, 16)); entete[6] &= ~4;
  return Buffer.concat([entete, contenuRom(rom, b)]);
}
// Cartouche Nintendo 64 : deux lettres du code du jeu, quel que soit l'ordre des octets du fichier.
async function cartoucheN64(chemin) {
  const b = await debut(chemin, 0, 64);
  if (b.length < 64) return null;
  const m = b.readUInt32BE(0);
  if (m === 0x37804012) b.swap16(); else if (m === 0x40123780) b.swap32(); else if (m !== 0x80371240) return null;
  return b.toString("latin1", 0x3c, 0x3e);
}
// Disque GameCube : code du jeu (6 lettres) et révision, lus dans l'image ou dans l'en-tête RVZ / WIA.
async function disqueGc(chemin) {
  const ext = path.extname(chemin).toLowerCase();
  const b = await debut(chemin, [".rvz", ".wia"].includes(ext) ? 0x58 : ext === ".ciso" ? 0x8000 : 0, 32);
  if (b.length < 32) return null;
  const code = b.toString("latin1", 0, 6);
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  return { code, numero: b[6], revision: b[7] };
}
async function debut(chemin, position, taille) {
  const fh = await fsp.open(chemin, "r");
  try { const b = Buffer.alloc(taille); const { bytesRead } = await fh.read(b, 0, taille, position); return b.subarray(0, bytesRead); } finally { await fh.close(); }
}
const formatDisque = p => (/\.nkit\.iso$/i.test(p) ? "nkit" : path.extname(p).slice(1).toLowerCase());
function disqueConvient(d, info, chemin) {
  if (!info || info.numero !== 0) return "autre";
  const ok = d.codes.some(c => { const [code, rev] = c.split("@"); return code === info.code && (rev === undefined || Number(rev) === info.revision); });
  if (!ok) return "autre";
  return d.formats && !d.formats.includes(formatDisque(chemin)) ? "format" : "oui";
}

// Arguments et variables d'un projet GameCube : {disc}, {fullscreen}… remplacés, conditions (« GLMP01?--pal-disc ») suivies.
function argumentsDisque(d, disque, code) {
  const mettre = t => t.replaceAll("{disc}", () => disque).replaceAll("{fullscreen01}", "1").replaceAll("{fullscreen}", "true");
  const args = [];
  for (const a of d.arguments || []) {
    const m = a.match(/^([A-Z0-9]{6}|fullscreen)\?(.+)$/);
    if (m && m[1] !== "fullscreen" && m[1] !== code) continue;
    const v = m ? m[2] : a;
    if (v.includes("{disc2}")) continue;
    args.push(mettre(v));
  }
  return { args, env: Object.fromEntries(Object.entries(d.env || {}).map(([k, v]) => [k, mettre(v)])) };
}

// ---------- Même jeu ? « Legend of Zelda, The - Majora's Mask (USA) (Rev 1).z64 » et « The Legend of Zelda: Majora's Mask » ----------
const VIDES = new Set(["the", "of", "a", "an", "and", "le", "la", "les", "de", "du", "des", "et", "legend", "legende", "pokemon"]);
// Ce qu'on trouve en trop dans un nom de fichier sans que ce soit un autre jeu.
const BRUIT = /^(usa|us|europe|eur|eu|france|fr|en|es|it|japan|japon|jp|jpn|pal|ntsc|world|rev|v?\d+|base|game|update|upd|nsp|xci|nsw|dlc|switch|nx|nx2|ns2|n64|goty|eshop|multi\d*|cracked|decrypted|dump|rom|english|french|francais|version|jeu|copie|copy)$/;
function motsDuJeu(t) {
  const n = String(t).replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[([{][^)\]}]*[)\]}]/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/['’`]/g, "").replace(/&|\+/g, " and ");
  return n.split(/[^a-z0-9]+/).filter(m => m && !VIDES.has(m));
}
function memeJeu(titre, fichier) {
  const a = new Set(motsDuJeu(titre)), b = new Set(motsDuJeu(fichier));
  if (!a.size || !b.size) return false;
  for (const m of a) if (!b.has(m)) return false;
  // Un chiffre seul en trop peut être une suite (« Mario Party » / « Mario Party 2 ») : seuls les grands nombres sont du bruit.
  for (const m of b) if (!a.has(m) && (!BRUIT.test(m) || /^\d{1,2}$/.test(m))) return false;
  return true;
}

// ---------- Petits fichiers de réglages des projets (.ini, .cfg) : une valeur changée, le reste gardé ----------
function reglerIni(fichier, section, cle, valeur) {
  let t = ""; try { t = fs.readFileSync(fichier, "utf8"); } catch (e) { if (e.code !== "ENOENT") return; }
  const fin = t.includes("\r\n") ? "\r\n" : "\n", lignes = t ? t.replace(/\r?\n$/, "").split(/\r?\n/) : [];
  const nette = x => x.trim().toLowerCase();
  let debutS = section ? lignes.findIndex(l => nette(l) === "[" + section.toLowerCase() + "]") : -1;
  if (section && debutS < 0) { lignes.push("[" + section + "]"); debutS = lignes.length - 1; }
  let i = debutS + 1;
  for (; i < lignes.length && !(section && /^\s*\[/.test(lignes[i])); i++) if (nette(lignes[i].split("=")[0]) === cle.toLowerCase() && lignes[i].includes("=")) break;
  const ecrite = section ? cle + " = " + valeur : cle + "=" + valeur;
  if (i < lignes.length && !/^\s*\[/.test(lignes[i])) lignes[i] = ecrite; else lignes.splice(i, 0, ecrite);
  fs.writeFileSync(fichier, lignes.join(fin) + fin);
}

// ---------- Le moteur ----------
// outils : { racine, temp, json, telecharger, extraire, sept, api, jeux(console) → chemins des copies du joueur }
function creer(outils) {
  const { racine, temp } = outils;
  const dossierDe = id => path.join(racine, id);
  const fiche = id => path.join(dossierDe(id), "retro.json");
  const lire = id => { try { return JSON.parse(fs.readFileSync(fiche(id), "utf8")); } catch (e) { return null; } };
  const ecrire = (id, v) => { fs.mkdirSync(dossierDe(id), { recursive: true }); fs.writeFileSync(fiche(id), JSON.stringify(v, null, 1)); };
  const recomp = id => { const r = PAR_ID.get(String(id)); if (!r) throw new Error("Recomp inconnue"); return r; };
  const dossierJeu = id => path.join(dossierDe(id), "jeu");
  const exeDe = id => { const f = lire(id); if (!f || !f.exe) return null; const p = path.join(dossierJeu(id), f.exe); return fs.existsSync(p) ? p : null; };

  // Empreintes déjà calculées (chemin, taille, date) : la collection n'est lue qu'une fois.
  const fichierIndex = path.join(racine, "copies.json");
  let index = null;
  const lireIndex = () => index || (index = (() => { try { return JSON.parse(fs.readFileSync(fichierIndex, "utf8")); } catch (e) { return {}; } })());
  async function identite(chemin, console_) {
    const st = await fsp.stat(chemin), cle = console_ + "|" + chemin + "|" + st.size + "|" + Math.round(st.mtimeMs), i = lireIndex();
    if (cle in i) return i[cle];
    let v = null;
    try {
      if (console_ === "n64") v = await cartoucheN64(chemin);
      else if (console_ === "gc") v = await disqueGc(chemin);
      else if (st.size <= 16 << 20) {
        const b = await lireRom(chemin, console_);
        const c = b && contenuRom({ fichier: "x." + (console_ === "nes" ? "nes" : "sfc") }, b);
        v = c ? crc32(c) : null;
      }
    } catch (e) { return null; }
    i[cle] = v;
    return v;
  }
  const garderIndex = () => { if (!index) return; try { fs.mkdirSync(racine, { recursive: true }); fs.writeFileSync(fichierIndex, JSON.stringify(index)); } catch (e) {} };
  // Une ROM seule, ou la seule ROM d'une archive .zip / .7z.
  async function lireRom(chemin, console_) {
    const bonne = console_ === "nes" ? /\.nes$/i : /\.(sfc|smc)$/i;
    if (bonne.test(chemin)) return fsp.readFile(chemin);
    if (!/\.(zip|7z)$/i.test(chemin)) return null;
    const tmp = await fsp.mkdtemp(path.join(temp, "retro-rom-"));
    try {
      await outils.extraire(chemin, tmp);
      const roms = (await fsp.readdir(tmp, { recursive: true })).filter(n => bonne.test(n));
      return roms.length === 1 ? await fsp.readFile(path.join(tmp, roms[0])) : null;
    } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
  }

  // Cherche la copie qu'il faut parmi les jeux du joueur. { chemin, etat: "trouvee" | "autre" | "format" | "absente" }
  async function chercherCopie(id) {
    const r = recomp(id), m = methode(r), f = lire(id);
    if (f && f.copie && fs.existsSync(f.copie)) return { etat: "trouvee", chemin: f.copie };
    if (m === "auto" && exeDe(id) && fs.existsSync(path.join(path.dirname(exeDe(id)), r.rom.fichier))) return { etat: "trouvee", chemin: path.join(path.dirname(exeDe(id)), r.rom.fichier) };
    let proche = null;
    for (const chemin of outils.jeux(r.console)) {
      let v; try { v = await identite(chemin, r.console); } catch (e) { continue; }
      if (!v) continue;
      if (m === "auto" && v === r.rom.crc32) { garderIndex(); return { etat: "trouvee", chemin }; }
      if (m === "demande" && (r.cartouches || []).includes(v)) { garderIndex(); return { etat: "trouvee", chemin }; }
      if (m === "disque") {
        const c = disqueConvient(r.disque, v, chemin);
        if (c === "oui") { garderIndex(); return { etat: "trouvee", chemin, code: v.code }; }
        if (c === "format" || (v && r.disque.codes.some(x => x.slice(0, 3) === v.code.slice(0, 3)))) proche = { etat: c, chemin };
      }
    }
    garderIndex();
    return proche || { etat: "absente", chemin: null };
  }
  // Le joueur montre lui-même son fichier : on vérifie que c'est bien le bon.
  async function donnerCopie(id, chemin) {
    const r = recomp(id), m = methode(r);
    if (m === "auto") {
      const b = await lireRom(chemin, r.console).catch(() => null);
      if (!b || !bonneRom(r.rom, b)) throw new Error("Ce n'est pas la version attendue. Il faut : " + r.rom.nom);
    } else if (m === "disque") {
      const c = disqueConvient(r.disque, await disqueGc(chemin).catch(() => null), chemin);
      if (c === "autre") throw new Error("Ce disque n'est pas le bon. Il faut : " + r.disque.nom);
      if (c === "format") throw new Error("Bon disque, mais ce projet lit seulement : " + r.disque.formats.map(f => "." + f).join(", "));
    } else if (m === "demande" && r.cartouches && r.cartouches.length) {
      const v = await cartoucheN64(chemin).catch(() => null);
      if (!v) throw new Error("Ce fichier n'est pas un jeu Nintendo 64 lisible (.z64, .n64 ou .v64)");
      if (!r.cartouches.includes(v)) throw new Error("Ce n'est pas " + r.jeu);
    } else throw new Error("Cette recomp prend ta copie dans son propre assistant");
    ecrire(id, { ...(lire(id) || {}), copie: chemin });
    return { etat: "trouvee", chemin };
  }

  // ---------- Publications GitHub ----------
  // Projet qui a sa propre forge (Forgejo) : l'empreinte vient du fichier SHA256SUMS de la publication, et elle est obligatoire.
  // Si la forge ne donne pas sa liste, la version connue de Rétro (« secours », empreinte figée) est prise à la place.
  async function publicationForge(r) {
    try {
      const v = await outils.json(`${r.forge}/api/v1/repos/${r.depot}/releases/latest`), base = `${r.forge}/${r.depot}/releases/download/`;
      const assets = (v.assets || []).filter(x => String(x.browser_download_url).startsWith(base)), motif = new RegExp(r.fichier);
      const a = assets.find(x => motif.test(x.name)), sommes = assets.find(x => x.name === "SHA256SUMS");
      const ligne = a && sommes && (await outils.texte(sommes.browser_download_url)).split(/\r?\n/).map(l => l.match(/^([0-9a-f]{64})\s+\*?(.+)$/i)).find(m => m && m[2].trim().replace(/^\.\//, "") === a.name);
      if (ligne) return { version: String(v.tag_name || ""), nom: a.name, url: a.browser_download_url, taille: a.size || 0, sha256: ligne[1].toLowerCase() };
    } catch (e) { /* forge muette : version connue */ }
    return { taille: 0, ...r.secours };
  }
  async function publication(r) {
    if (r.forge) return publicationForge(r);
    let v = null;
    try { v = await outils.json(`${outils.api}/repos/${r.depot}/releases/latest`); } catch (e) { /* que des préversions */ }
    let a = v && choisirFichier(v.assets);
    if (!a) {
      const liste = await outils.json(`${outils.api}/repos/${r.depot}/releases?per_page=15`);
      for (const x of Array.isArray(liste) ? liste : []) { if (x.draft) continue; const y = choisirFichier(x.assets); if (y) { v = x; a = y; break; } }
    }
    if (!a) throw new Error("Ce projet n'a pas encore de version Windows à télécharger");
    return { version: String(v.tag_name || ""), nom: a.name, url: a.browser_download_url, taille: a.size || 0, sha256: /^sha256:[0-9a-f]{64}$/i.test(a.digest || "") ? a.digest.slice(7).toLowerCase() : null };
  }

  // Une seule installation à la fois ; les autres attendent leur tour.
  let file = Promise.resolve();
  const enCours = new Map();
  function installer(id, signaler) {
    const r = recomp(id);
    if (enCours.has(id)) return enCours.get(id).promesse;
    const arret = new AbortController();
    const dire = (etape, texte, plus = {}) => { const p = { id, titre: r.jeu, projet: r.projet, etape, numero: ETAPES.indexOf(etape) + 1, texte, ...plus }; const x = enCours.get(id); if (x) x.etat = p; signaler(p); };
    const promesse = file.catch(() => {}).then(() => poser(r, dire, arret.signal)).finally(() => enCours.delete(id));
    enCours.set(id, { arret, promesse, etat: { id, titre: r.jeu, projet: r.projet, etape: "attente", numero: 0, texte: "En file d'attente" } });
    file = promesse;
    return promesse;
  }
  async function poser(r, dire, signal) {
    const id = r.id, avant = lire(id);
    if (signal.aborted) throw new Error("Téléchargement arrêté");
    dire("telecharger", "Recherche de la dernière version…");
    const s = await publication(r);
    fs.mkdirSync(temp, { recursive: true });
    const tmp = await fsp.mkdtemp(path.join(temp, "retro-recomp-"));
    try {
      // Il faut la place du fichier, puis celle de son contenu.
      try { const d = await fsp.statfs(fs.existsSync(racine) ? racine : path.dirname(racine)); if (s.taille && d.bavail * d.bsize < s.taille * 4) throw new Error("PLACE"); }
      catch (e) { if (e.message === "PLACE") throw new Error("Pas assez de place sur le disque : il faut environ " + Math.ceil(s.taille * 4 / 1e9) + " Go libres"); }
      const fichier = path.join(tmp, s.nom.replace(/[^\w.-]/g, "_"));
      await outils.telecharger(s.url, fichier, p => dire("telecharger", "Téléchargement de " + r.projet + " " + s.version, { recus: p.recus, total: p.total || s.taille }), r.projet, s.sha256, signal);
      dire("verifier", s.sha256 ? "Empreinte du fichier vérifiée" : "Projet sans empreinte publiée");
      const extrait = path.join(tmp, "extrait");
      fs.mkdirSync(extrait);
      dire("extraire", "Ouverture du projet…");
      if (/\.exe$/i.test(fichier)) fs.copyFileSync(fichier, path.join(extrait, r.forge ? r.exe : path.basename(fichier))); // nom fixe : une mise à jour remplace l'ancien
      else {
        await outils.extraire(fichier, extrait);
        // Certaines publications emballent une archive dans une autre.
        const seul = fs.readdirSync(extrait);
        if (seul.length === 1 && /\.(zip|7z)$/i.test(seul[0])) { await outils.extraire(path.join(extrait, seul[0]), extrait); fs.rmSync(path.join(extrait, seul[0])); }
      }
      if (signal.aborted) throw new Error("Téléchargement arrêté");
      const dedans = fs.readdirSync(extrait, { withFileTypes: true });
      const source = dedans.length === 1 && dedans[0].isDirectory() ? path.join(extrait, dedans[0].name) : extrait;
      const exe = trouverExe(source, r);
      if (!exe) throw new Error("Programme introuvable dans le fichier du projet");
      // Mise à jour : les fichiers du projet sont remplacés, ce que le joueur a ajouté (sauvegardes, réglages, copie) reste.
      dire("ranger", "Rangement avec tes jeux…");
      const cible = dossierJeu(id);
      fs.mkdirSync(cible, { recursive: true });
      const relatif = path.relative(source, exe);
      const reglages = new Set();
      if (avant && avant.exe) for (const n of fs.readdirSync(source, { recursive: true })) if (/\.(ini|cfg|toml)$/i.test(n) && fs.existsSync(path.join(cible, n))) reglages.add(path.join(source, n));
      await fsp.cp(source, cible, { recursive: true, force: true, filter: x => !reglages.has(x) });
      // Liste des fichiers du projet : tout ce qui apparaît ensuite à côté appartient au joueur (sauvegardes, réglages).
      fs.writeFileSync(path.join(dossierDe(id), "fichiers.json"), JSON.stringify(fs.readdirSync(source, { recursive: true }).map(n => n.replaceAll("\\", "/"))));
      ecrire(id, { ...(lire(id) || {}), version: s.version, exe: relatif, installe: Date.now(), verifie: Boolean(s.sha256), fichier: s.nom });
      dire("preparer", "Recherche de ta copie du jeu…");
      const copie = await chercherCopie(id).catch(() => ({ etat: "absente" }));
      if (copie.etat === "trouvee") await preparer(id, copie.chemin);
      dire("fini", r.projet + " " + s.version + " est installé", { copie: copie.etat });
      return etat(id);
    } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
  }
  function annuler(id) { const x = enCours.get(id); if (x) x.arret.abort(); return Boolean(x); }

  // Pose la ROM au nom attendu et règle le premier lancement (NES et Super Nintendo).
  async function preparer(id, chemin) {
    const r = recomp(id), exe = exeDe(id);
    if (methode(r) !== "auto" || !exe) return;
    const dir = path.dirname(exe), cible = path.join(dir, r.rom.fichier);
    if (path.resolve(chemin) !== path.resolve(cible)) {
      const b = await lireRom(chemin, r.console);
      if (!b || !bonneRom(r.rom, b)) throw new Error("Ta copie n'est pas la version attendue. Il faut : " + r.rom.nom);
      await fsp.writeFile(cible, romAPoser(r.rom, b));
    }
    if (["dkc", "fzerorecomp"].includes(r.reglage)) fs.writeFileSync(path.join(dir, "rom.cfg"), (/^[\x20-\x7e]*$/.test(cible) ? cible : r.rom.fichier) + "\n");
    if (r.reglage === "nesrecomp" && !fs.existsSync(path.join(dir, "config.ini"))) fs.writeFileSync(path.join(dir, "config.ini"), "[Display]\nFullscreen = 1\n");
  }

  // Ce qu'il faut pour lancer : programme, arguments, variables. aide = phrase à montrer au joueur.
  async function commande(id, { manette = false } = {}) {
    const r = recomp(id), m = methode(r), f = lire(id) || {};
    let exe = exeDe(id);
    if (!exe) throw new Error("Cette recomp n'est pas installée");
    const dir = path.dirname(exe);
    let args = [], env = {}, aide = null, copie = null;
    if (m === "auto") {
      const rom = path.join(dir, r.rom.fichier);
      const c = await chercherCopie(id);
      if (c.etat !== "trouvee") throw new Error("Il manque ta copie du jeu : " + r.rom.nom);
      await preparer(id, c.chemin);
      if (["dkc", "sdl2", "nesrecomp"].includes(r.reglage)) env.SDL_GAMECONTROLLER_USE_BUTTON_LABELS = "0";
      if (r.reglage === "nesrecomp") { env.NESRECOMP_NO_LAUNCHER = "1"; args = [/^[\x20-\x7e]*$/.test(rom) ? rom : r.rom.fichier]; }
      else args = [...(r.arguments || [])];
      if (["dkc", "fzerorecomp"].includes(r.reglage)) env.SNESRECOMP_NO_LAUNCHER = "1";
      // Manette branchée : elle va au joueur 1, dans le fichier que lit chaque projet.
      if (manette && r.reglage === "snesrecomp") { reglerIni(path.join(dir, "config.ini"), "Controller", "SourceP1", "2"); reglerIni(path.join(dir, "config.ini"), "Controller", "GuidP1", ""); }
      if (manette && r.reglage === "dkc") reglerIni(path.join(dir, "launcher.cfg"), "", "Player1Source", "2");
      if (manette && r.reglage === "fzerorecomp") reglerIni(path.join(dir, "config.ini"), "Settings", "Player1Source", "2");
      if (r.reglage === "phasedistorter" && !f.importe) { await outils.executer(exe, ["--import-rom", rom, "--import-only"], { cwd: dir }); ecrire(id, { ...f, importe: true }); }
    } else if (m === "disque") {
      const c = await chercherCopie(id);
      if (c.etat === "format") throw new Error("Ton disque est au mauvais format. Ce projet lit : " + r.disque.formats.map(x => "." + x).join(", "));
      if (c.etat !== "trouvee") throw new Error("Il manque ton disque : " + r.disque.nom);
      const info = await disqueGc(c.chemin), d = argumentsDisque(r.disque, c.chemin, info && info.code);
      args = d.args; env = d.env; copie = c.chemin;
      const autre = r.disque.programmes && info && r.disque.programmes[info.code];
      if (autre && fs.existsSync(path.join(dir, autre))) exe = path.join(dir, autre);
    } else if (!f.lance) {
      const c = m === "demande" ? await chercherCopie(id) : { etat: "assistant" };
      copie = c.etat === "trouvee" ? c.chemin : null;
      aide = r.aide ? r.aide : m === "assistant" ? "L'assistant de " + r.projet + " s'ouvre : il construit le jeu avec ta copie. Suis ses étapes."
        : copie ? r.projet + " va te demander ta copie du jeu. Son chemin est déjà copié : colle-le avec Ctrl + V." : r.projet + " va te demander ta copie du jeu : choisis ton fichier Nintendo 64.";
    }
    return { exe, args, env, dir, aide, copie };
  }
  async function lancer(id, options = {}) {
    const c = await commande(id, options);
    if (options.avant) await options.avant(c);
    const debutPartie = Date.now();
    await outils.executer(c.exe, c.args, { cwd: c.dir, env: c.env });
    const f = lire(id) || {}, duree = Date.now() - debutPartie;
    // Fermé tout de suite : ce n'est pas une partie, l'aide du premier lancement restera la prochaine fois.
    if (duree > 20000) ecrire(id, { ...f, lance: true, temps: (f.temps || 0) + duree, derniere: Date.now() });
    return { duree, court: duree <= 4000 };
  }

  function etat(id) {
    const r = recomp(id), f = lire(id), x = enCours.get(id);
    return { id, installe: Boolean(f && exeDe(id)), version: f && f.version || null, verifie: Boolean(f && f.verifie), temps: f && f.temps || 0, derniere: f && f.derniere || 0, copie: f && f.copie || null, methode: methode(r), enCours: x ? x.etat : null };
  }
  // Tout ce que l'interface montre : les projets et ce qui est installé.
  function tout() {
    const etats = {};
    let noms = []; try { noms = fs.readdirSync(racine); } catch (e) {}
    for (const n of noms) if (PAR_ID.has(n)) etats[n] = etat(n);
    for (const id of enCours.keys()) etats[id] = etat(id);
    return { recomps: CATALOGUE.map(r => ({ id: r.id, console: r.console, jeu: r.jeu, projet: r.projet, depot: r.depot, page: r.page || "https://github.com/" + r.depot, description: r.description || "", conseille: Boolean(r.conseille), etoiles: r.etoiles || 0, methode: methode(r), attendu: r.rom ? r.rom.nom : r.disque ? r.disque.nom : "" })), etats };
  }
  // Ce que le joueur (ou le jeu) a ajouté à côté d'une recomp : sauvegardes et réglages, sans la copie du jeu ni les gros fichiers extraits.
  function ajoutes() {
    const liste = [];
    for (const [id, e] of Object.entries(tout().etats)) {
      if (!e.installe) continue;
      const r = PAR_ID.get(id), base = dossierJeu(id), fichiers = [];
      let connus; try { connus = new Set(JSON.parse(fs.readFileSync(path.join(dossierDe(id), "fichiers.json"), "utf8"))); } catch (x) { continue; }
      for (const n of fs.readdirSync(base, { recursive: true })) {
        const rel = n.replaceAll("\\", "/");
        if (connus.has(rel) || (r.rom && path.basename(rel) === r.rom.fichier) || /\.(z64|n64|v64|sfc|smc|nes|iso|gcm|rvz|wbfs|ciso|nsp|xci|o2r|otr|log|exe|dll)$/i.test(rel)) continue;
        try { const st = fs.statSync(path.join(base, n)); if (st.isFile() && st.size <= 32 << 20) fichiers.push({ rel, taille: st.size, maj: st.mtimeMs }); } catch (x) {}
      }
      liste.push({ id, nom: r.jeu + " · " + r.projet, base, fichiers });
    }
    return liste;
  }

  // Quelles recomps vont avec quels jeux du joueur ? Par l'identité du fichier quand on peut la lire, sinon par le nom.
  async function correspondances() {
    const r = {};
    const ajouter = (j, id) => { const k = j.console + ":" + j.nom; (r[k] || (r[k] = [])).push(id); };
    for (const c of new Set(CATALOGUE.map(x => x.console))) {
      const projets = CATALOGUE.filter(x => x.console === c);
      for (const j of outils.copies ? outils.copies(c) : []) {
        let v = null;
        if (["nes", "snes", "n64", "gc"].includes(c)) v = await identite(j.chemin, c).catch(() => null);
        for (const p of projets) {
          const parFichier = v && (p.rom ? p.rom.crc32 === v : p.cartouches && p.cartouches.length ? p.cartouches.includes(v) : p.disque ? disqueConvient(p.disque, v, j.chemin) === "oui" : false);
          if (parFichier || memeJeu(p.jeu, j.nom)) ajouter({ console: c, nom: j.nom }, p.id);
        }
      }
    }
    garderIndex();
    return r;
  }
  async function derniereVersion(id) { try { return (await publication(recomp(id))).version; } catch (e) { return null; } }

  return { tout, etat, ajoutes, correspondances, installer, annuler, chercherCopie, donnerCopie, commande, lancer, derniereVersion, preparer, publication: id => publication(recomp(id)), dossier: id => { recomp(id); return dossierDe(id); }, dossierJeu, racine };
}

// Lance un programme et attend sa fermeture.
const executer = (exe, args, { cwd, env } = {}) => new Promise((ok, ko) => {
  const p = spawn(exe, args, { cwd, env: { ...process.env, ...env }, windowsHide: false, stdio: "ignore" });
  p.once("error", ko); p.once("exit", code => ok(code));
});

module.exports = { creer, executer, CATALOGUE, PAR_ID, ETAPES, methode, noteFichier, choisirFichier, trouverExe, crc32, bonneRom, romAPoser, cartoucheN64, disqueGc, disqueConvient, argumentsDisque, reglerIni, memeJeu, motsDuJeu };
