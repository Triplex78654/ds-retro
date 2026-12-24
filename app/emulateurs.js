// Émulateurs externes : téléchargés depuis leur source officielle au premier lancement d'un jeu,
// rangés dans le dossier de l'appli en mode portable (leurs réglages, sauvegardes, clés et BIOS restent
// à côté d'eux), puis lancés avec le jeu choisi dans le catalogue.
const { app, net } = require("electron");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { spawn, execFile } = require("node:child_process");

// RETRO_GITHUB_API / RETRO_EDEN_API : seulement pour les tests (faux serveurs locaux).
const API_GITHUB = process.env.RETRO_GITHUB_API || "https://api.github.com";
const API_EDEN = process.env.RETRO_EDEN_API || "https://git.eden-emu.dev/api/v1";

// Chaque émulateur :
// - source() : { version, url, nom } du fichier Windows de la dernière version officielle ;
// - exe : le programme ; args(jeu) : comment lui donner le jeu (plein écran) ;
// - portable(dir) : ce qu'il faut à côté de l'exe pour qu'il garde tout dans son dossier ;
// - systeme : fichiers à fournir soi-même (clés, firmware, BIOS), venus de sa propre console.
const EMULATEURS = {
  "3ds": {
    nom: "Azahar", source: () => depuisGithub("azahar-emu/azahar", /^azahar-windows-msvc-[\d.]+\.zip$/i), exe: "azahar.exe",
    args: jeu => ["-f", jeu],
    // Pas de mode portable : Azahar garde ses données dans AppData, comme dans la version 0.5.
    portable: () => {},
  },
  switch: {
    nom: "Eden", source: sourceEden, exe: "eden.exe", fallbackCpu: true,
    args: jeu => ["-f", "-g", jeu],
    portable: dir => fs.mkdirSync(path.join(dir, "user"), { recursive: true }),
    systeme: {
      cles: { titre: "Clés (prod.keys)", obligatoire: true, aide: "prod.keys et, si tu l'as, title.keys, sortis de ta Switch.", filtres: [{ name: "Clés Switch", extensions: ["keys"] }], plusieurs: true },
      firmware: { titre: "Firmware", obligatoire: false, aide: "Le firmware de ta Switch : un .zip ou un dossier de fichiers .nca. La plupart des jeux en ont besoin.", filtres: [{ name: "Firmware (.zip)", extensions: ["zip"] }], dossierPossible: true },
    },
  },
  // Ancien profil Lichii : conservé pour récupérer les réglages, clés et sauvegardes des installations existantes.
  switch2: {
    nom: "Lichii", source: sourceLichii, exe: "lichii.exe", fallbackCpu: true,
    args: jeu => ["-f", "-g", jeu],
    portable: dir => fs.mkdirSync(path.join(dir, "user"), { recursive: true }),
    systeme: {
      cles: { titre: "Clés (prod.keys)", obligatoire: true, aide: "prod.keys et, si tu l'as, title.keys, sortis de ta Switch 2. Un jeu .nup déjà déchiffré n'en a pas besoin.", filtres: [{ name: "Clés Switch", extensions: ["keys"] }], plusieurs: true },
      firmware: { titre: "Firmware", obligatoire: false, aide: "Le firmware de ta Switch 2 : un .zip ou un dossier de fichiers .nca. La plupart des jeux en ont besoin.", filtres: [{ name: "Firmware (.zip)", extensions: ["zip"] }], dossierPossible: true },
    },
  },
  // Deux choix Switch 2 récents : Églantine et Eden NX2 (build communautaire, pas l'Eden officiel).
  "switch2-eglantine": {
    nom: "Églantine", source: sourceEglantine, exe: "eglantine.exe", fallbackCpu: true,
    args: jeu => ["-f", "-g", jeu],
    portable: dir => fs.mkdirSync(path.join(dir, "user"), { recursive: true }),
    systeme: {
      cles: { titre: "Clés (prod.keys)", obligatoire: true, aide: "prod.keys et, si tu l'as, title.keys, sortis de ta Switch 2. Un jeu .nup déjà déchiffré n'en a pas besoin.", filtres: [{ name: "Clés Switch", extensions: ["keys"] }], plusieurs: true },
      firmware: { titre: "Firmware", obligatoire: false, aide: "Le firmware de ta Switch 2 : un .zip ou un dossier de fichiers .nca. La plupart des jeux en ont besoin.", filtres: [{ name: "Firmware (.zip)", extensions: ["zip"] }], dossierPossible: true },
    },
  },
  "switch2-eden": {
    nom: "Eden NX2", source: sourceEdenNX2, exe: "eden.exe",
    args: jeu => ["-f", "-g", jeu],
    portable: dir => fs.mkdirSync(path.join(dir, "user"), { recursive: true }),
    systeme: {
      cles: { titre: "Clés (prod.keys)", obligatoire: true, aide: "prod.keys et, si tu l'as, title.keys, sortis de ta Switch 2.", filtres: [{ name: "Clés Switch", extensions: ["keys"] }], plusieurs: true },
      firmware: { titre: "Firmware", obligatoire: false, aide: "Le firmware de ta Switch 2 : un .zip ou un dossier de fichiers .nca. La plupart des jeux en ont besoin.", filtres: [{ name: "Firmware (.zip)", extensions: ["zip"] }], dossierPossible: true },
    },
  },
  "switch2-fritchii": {
    nom: "Fritchii", source: sourceFritchii, exe: "fritchii.exe",
    args: jeu => ["-f", "-g", jeu],
    portable: dir => fs.mkdirSync(path.join(dir, "user"), { recursive: true }),
    systeme: {
      cles: { titre: "Clés (prod.keys)", obligatoire: true, aide: "prod.keys et, si tu l'as, title.keys, sortis de ta Switch 2. Un jeu .nup déjà déchiffré n'en a pas besoin.", filtres: [{ name: "Clés Switch", extensions: ["keys"] }], plusieurs: true },
      firmware: { titre: "Firmware", obligatoire: false, aide: "Le firmware de ta Switch 2 : un .zip ou un dossier de fichiers .nca. La plupart des jeux en ont besoin.", filtres: [{ name: "Firmware (.zip)", extensions: ["zip"] }], dossierPossible: true },
    },
  },
  // Recompia construit une version PC native de Pokopia depuis un dump .nup/.nx.
  "switch2-recompia": {
    nom: "Recompia", source: sourceRecompia, exe: "Recompia.exe",
    args: () => ["--play"], portable: () => {},
  },
  psp: {
    nom: "PPSSPP", source: () => depuisGithub("hrydgard/ppsspp", /^PPSSPP-v[\d.]+-Windows-x64\.zip$/i), exe: "PPSSPPWindows64.exe",
    args: jeu => ["--fullscreen", "--escape-exit", jeu],
    portable: dir => fs.mkdirSync(path.join(dir, "memstick"), { recursive: true }),
  },
  ps2: {
    nom: "PCSX2", source: () => depuisGithub("PCSX2/pcsx2", /^pcsx2-v[\d.]+-windows-x64-Qt\.7z$/i), exe: "pcsx2-qt.exe",
    args: jeu => ["-batch", "-fullscreen", "--", jeu],
    portable: dir => { if (!fs.existsSync(path.join(dir, "portable.txt"))) fs.writeFileSync(path.join(dir, "portable.txt"), ""); },
    systeme: {
      bios: { titre: "BIOS PS2", obligatoire: true, aide: "Le BIOS de ta PlayStation 2 (fichier .bin, sorti de ta console).", filtres: [{ name: "BIOS PS2", extensions: ["bin", "rom", "rom0", "zip"] }], plusieurs: true },
    },
  },
  ps3: {
    nom: "RPCS3", source: () => depuisGithub("RPCS3/rpcs3-binaries-win", /^rpcs3-v[\d.]+-\d+-[0-9a-f]+_win64_msvc\.7z$/i), exe: "rpcs3.exe",
    args: jeu => ["--no-gui", "--fullscreen", jeu],
    portable: () => {},
    systeme: {
      firmware: { titre: "Firmware PS3", obligatoire: true, aide: "Le fichier PS3UPDAT.PUP (mise à jour système PS3, sur le site officiel PlayStation).", filtres: [{ name: "Firmware PS3", extensions: ["pup", "PUP"] }] },
    },
  },
  // PS4 : shadPS4 (en ligne de commande depuis la 0.12). Un jeu = un dossier (CUSA…) avec eboot.bin dedans.
  // Mode portable : un dossier « user » à côté de l'exe ; les modules système vont dans user/sys_modules.
  ps4: {
    nom: "shadPS4", source: () => depuisGithub("shadps4-emu/shadPS4", /^shadps4-win64-sdl-[\d.]+\.zip$/i), exe: "shadPS4.exe",
    args: jeu => ["--fullscreen", "true", ebootDe(jeu)],
    portable: dir => fs.mkdirSync(path.join(dir, "user", "sys_modules"), { recursive: true }),
    systeme: {
      modules: { titre: "Modules système PS4", obligatoire: false, aide: "Les fichiers .sprx du dossier /system/common/lib de ta PS4, copiés par FTP avec déchiffrement (GoldHEN par exemple). Choisis le dossier entier : Rétro garde les .sprx. Ils améliorent la compatibilité de beaucoup de jeux.", filtres: [{ name: "Modules PS4", extensions: ["sprx"] }], plusieurs: true, dossierPossible: true },
      polices: { titre: "Polices PS4", obligatoire: false, aide: "Les dossiers font (dans /preinst/common) et font2 (dans /system/common) de ta PS4. Choisis l'un, l'autre, ou un dossier qui contient les deux. Certains jeux en ont besoin pour afficher leur texte.", filtres: [], dossierPossible: true, dossierSeul: true },
    },
  },
  // PS5 : KytyPS5. Rétro lance directement le moteur avec --game (dossier eboot.bin ou archive ZArchive .zar).
  ps5: {
    nom: "KytyPS5", source: () => depuisGithub("KytyPS5/KytyPS5", /^KytyPS5-.*-Windows-x64\.zip$/i),
    exe: "kyty_emulator.exe",
    args: jeu => ["--game", jeu],
    portable: () => {},
  },
  // Xbox d'origine : xemu. Un xemu.toml à côté de l'exe = mode portable ; Rétro y écrit le chemin des fichiers système.
  xbox: {
    nom: "xemu", source: () => depuisGithub("xemu-project/xemu", /^xemu-[\d.]+-windows-x86_64\.zip$/i), exe: "xemu.exe",
    args: jeu => ["-full-screen", "-dvd_path", jeu],
    portable: dir => { if (!fs.existsSync(path.join(dir, "xemu.toml"))) fs.writeFileSync(path.join(dir, "xemu.toml"), ""); },
    systeme: {
      bootrom: { titre: "Boot ROM (MCPX)", obligatoire: true, aide: "mcpx_1.0.bin (512 octets), sorti de ta Xbox.", filtres: [{ name: "Boot ROM", extensions: ["bin"] }] },
      flash: { titre: "BIOS Xbox", obligatoire: true, aide: "Le BIOS (flash) de ta Xbox : un fichier .bin de 256 Ko ou 1 Mo.", filtres: [{ name: "BIOS Xbox", extensions: ["bin", "rom"] }] },
      disque: { titre: "Disque dur", obligatoire: true, aide: "L'image du disque dur (.qcow2 ou .img) : celle de ta Xbox, ou un disque vierge préparé comme l'explique le site de xemu.", filtres: [{ name: "Disque dur", extensions: ["qcow2", "img"] }] },
    },
  },
  // Xbox 360 : Xenia Canary. portable.txt à côté de l'exe = tout reste dans son dossier. Pas de BIOS.
  x360: {
    nom: "Xenia Canary", source: () => depuisGithub("xenia-canary/xenia-canary-releases", /^xenia_canary_windows\.zip$/i), exe: "xenia_canary.exe",
    args: jeu => ["--fullscreen=true", jeu],
    portable: dir => { if (!fs.existsSync(path.join(dir, "portable.txt"))) fs.writeFileSync(path.join(dir, "portable.txt"), ""); },
  },
};

// Émulateurs de la famille Eden (Switch et Switch 2) : mêmes dossiers, mêmes commandes, mêmes mods.
const FAMILLE_EDEN = new Set(["switch", "switch2", "switch2-eglantine", "switch2-eden", "switch2-fritchii"]);
const edenLike = c => FAMILLE_EDEN.has(c);

// Modules PS4 que shadPS4 sait utiliser (liste de son guide de démarrage).
const MODULES_PS4 = ["libSceAudiodec", "libSceCesCs", "libSceFont", "libSceFontFt", "libSceFreeTypeOt", "libSceJpegDec", "libSceJpegEnc",
  "libSceJson", "libSceJson2", "libSceLibcInternal", "libSceNgs2", "libScePngEnc", "libSceRtc", "libSceSystemGesture", "libSceUlt"].map(n => n.toLowerCase() + ".sprx");

// Jeu PS4 : on accepte le dossier du jeu (avec eboot.bin) ou le fichier eboot.bin lui-même.
function ebootDe(jeu) {
  try { if (fs.statSync(jeu).isFile()) return jeu; } catch (e) { return jeu; }
  const nom = fs.readdirSync(jeu).find(n => n.toLowerCase() === "eboot.bin");
  return nom ? path.join(jeu, nom) : jeu;
}

// xemu : réécrit la section [sys.files] de xemu.toml avec les fichiers rangés dans systeme/ (le reste est gardé).
const XEMU = { bootrom: ["bootrom_path", "mcpx.bin"], flash: ["flashrom_path", "flash.bin"], disque: ["hdd_path", null] };
function disqueXemu(dir) {
  for (const n of ["hdd.qcow2", "hdd.img"]) if (fs.existsSync(path.join(dir, "systeme", n))) return n;
  return null;
}
function reglerXemu(dir) {
  const fichier = path.join(dir, "xemu.toml");
  let texte = "";
  try { texte = fs.readFileSync(fichier, "utf8"); } catch (e) {}
  const lignes = texte.split(/\r?\n/);
  const sortie = [];
  let dansFiles = false;
  for (const l of lignes) {
    const section = l.match(/^\s*\[([^\]]+)\]\s*$/);
    if (section) dansFiles = section[1].trim() === "sys.files";
    if (dansFiles) continue;
    sortie.push(l);
  }
  while (sortie.length && !sortie[sortie.length - 1].trim()) sortie.pop();
  const valeurs = [];
  for (const [cle, [option, nom]] of Object.entries(XEMU)) {
    const n = cle === "disque" ? disqueXemu(dir) : nom;
    const p = n && path.join(dir, "systeme", n);
    // Chaîne TOML entre guillemets : \ et " des chemins Windows sont protégés.
    if (p && fs.existsSync(p)) valeurs.push(`${option} = "${p.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
  }
  if (valeurs.length) sortie.push((sortie.length ? "\n" : "") + "[sys.files]", ...valeurs);
  fs.writeFileSync(fichier, sortie.join("\n") + "\n");
}

async function json(url) {
  const r = await net.fetch(url, { headers: { Accept: "application/json", "User-Agent": "Retro-app" } });
  if (!r.ok) throw new Error("Le site de l'émulateur ne répond pas (" + r.status + ")");
  return r.json();
}
async function texte(url) {
  const r = await net.fetch(url, { headers: { "User-Agent": "Retro-app" } });
  if (!r.ok) throw new Error("Le site du projet ne répond pas (" + r.status + ")");
  return r.text();
}
// avant : true pour un projet qui ne publie que des préversions (on prend la plus récente qui a un fichier Windows).
async function depuisGithub(depot, motif, { avant = false } = {}) {
  let v, a;
  if (avant) {
    const liste = await json(`${API_GITHUB}/repos/${depot}/releases?per_page=15`);
    v = (Array.isArray(liste) ? liste : []).find(r => !r.draft && (r.assets || []).some(x => motif.test(x.name)));
    if (!v) throw new Error("Pas de version Windows dans les dernières publications");
  } else v = await json(`${API_GITHUB}/repos/${depot}/releases/latest`);
  a = (v.assets || []).find(x => motif.test(x.name));
  if (!a) throw new Error("Pas de version Windows dans la dernière publication");
  // Empreinte publiée par GitHub (« digest ») ou par le projet (fichier .sha256) : le fichier reçu est vérifié.
  let sha256 = /^sha256:[0-9a-f]{64}$/i.test(a.digest || "") ? a.digest.slice(7).toLowerCase() : null;
  const fichierSha = (v.assets || []).find(x => x.name === a.name + ".sha256");
  if (!sha256 && fichierSha) {
    try { const t = await (await net.fetch(fichierSha.browser_download_url)).text(); sha256 = (t.match(/\b[0-9a-f]{64}\b/i) || [])[0]?.toLowerCase() || null; } catch (e) {}
  }
  return { version: v.tag_name, url: a.browser_download_url, nom: a.name, taille: a.size, sha256 };
}
// Eden publie sur son propre serveur (git.eden-emu.dev) ; les fichiers sont sur stable.eden-emu.dev.
// Version « PGO » amd64 : la plus rapide (processeur avec AVX2, soit à peu près tout PC depuis 2013).
const fichierCompat = (c = "switch") => path.join(dossierDe(c), "processeur-ancien.txt");
async function sourceEden() {
  const v = await json(`${API_EDEN}/repos/eden-emu/eden/releases/latest`);
  const tag = String(v.tag_name || "");
  if (!/^v[\w.-]+$/.test(tag)) throw new Error("Version d'Eden illisible");
  const variante = fs.existsSync(fichierCompat()) ? "amd64-msvc-standard" : "amd64-clang-pgo";
  const nom = `Eden-Windows-${tag}-${variante}.zip`;
  const a = (v.assets || []).find(x => x.name === nom);
  const url = a && (/^https:\/\//.test(a.browser_download_url) || process.env.RETRO_EDEN_API) ? a.browser_download_url : `https://stable.eden-emu.dev/${tag}/${nom}`;
  return { version: tag, url, nom, taille: a ? a.size : 0 };
}
// Lichii (Switch 2) : publié sur GitHub (zortos293/Lichii), en préversions numérotées (build-…).
// Version « pgo » la plus rapide ; l'autre pour les processeurs plus anciens, comme pour Eden.
function sourceLichii() {
  const motif = fs.existsSync(fichierCompat("switch2")) ? /^lichii-windows-x86_64\.zip$/i : /^lichii-windows-x86_64-pgo\.zip$/i;
  return depuisGithub("zortos293/Lichii", motif, { avant: true });
}
// Églantine publie ses builds quotidiens sur GitHub ; le build standard est gardé pour les vieux processeurs.
function sourceEglantine() {
  const motif = fs.existsSync(fichierCompat("switch2-eglantine")) ? /^eglantine-windows-x86_64\.zip$/i : /^eglantine-windows-x86_64-pgo\.zip$/i;
  return depuisGithub("Eglantine-Community/Eglantine", motif, { avant: true });
}
// Eden NX2 est une build communautaire expérimentale de Switch 2, distincte de la version Eden Switch.
function sourceEdenNX2() {
  return depuisGithub("eden-nx2/eden-nx2", /^eden-windows-x86_64\.zip$/i);
}
// Fritchii : version Windows stable publiée par son dépôt officiel.
function sourceFritchii() {
  return depuisGithub("Frizti/Fritchii", /^Fritchii-v[\d.]+-Windows-x64\.zip$/i);
}
function sourceRecompia() {
  return depuisGithub("Dittobyte/Recompia", /^Recompia-[\d.]+-windows-x64\.zip$/i);
}

const fichierFritchiiChoisi = () => path.join(app.getPath("userData"), "fritchii-exe.txt");
function cheminFritchiiChoisi() {
  try {
    const exe = path.resolve(fs.readFileSync(fichierFritchiiChoisi(), "utf8").trim());
    return path.basename(exe).toLowerCase() === "fritchii.exe" && fs.statSync(exe).isFile() ? exe : null;
  } catch (e) { return null; }
}
function choisirFritchii(exe) {
  const cible = path.resolve(String(exe || ""));
  if (path.basename(cible).toLowerCase() !== "fritchii.exe" || !fs.existsSync(cible) || !fs.statSync(cible).isFile())
    throw new Error("Choisis le fichier fritchii.exe de ton installation Fritchii");
  fs.mkdirSync(path.dirname(fichierFritchiiChoisi()), { recursive: true });
  fs.writeFileSync(fichierFritchiiChoisi(), cible, "utf8");
  return etat("switch2-fritchii");
}
const dossierDe = c => {
  const choisi = c === "switch2-fritchii" && cheminFritchiiChoisi();
  return choisi ? path.dirname(choisi) : path.join(app.getPath("userData"), "emulateurs", c);
};
function trouver(dossier, nom, profondeur = 0) {
  if (!fs.existsSync(dossier) || profondeur > 3) return null;
  const liste = fs.readdirSync(dossier, { withFileTypes: true });
  for (const e of liste) if (e.isFile() && e.name.toLowerCase() === nom.toLowerCase()) return path.join(dossier, e.name);
  for (const e of liste) if (e.isDirectory()) { const r = trouver(path.join(dossier, e.name), nom, profondeur + 1); if (r) return r; }
  return null;
}
const exeDe = c => c === "switch2-fritchii" && cheminFritchiiChoisi() || (EMULATEURS[c] && trouver(dossierDe(c), EMULATEURS[c].exe));

function etat(c) {
  const e = EMULATEURS[c];
  if (!e) return null;
  let version = null;
  try { version = fs.readFileSync(path.join(dossierDe(c), "version.txt"), "utf8").trim(); } catch (x) {}
  const exe = exeDe(c);
  const externe = c === "switch2-fritchii" && Boolean(cheminFritchiiChoisi());
  if (externe && !version) version = "installation existante";
  return { nom: e.nom, installe: Boolean(exe && (version || externe)), version, externe, systeme: etatSysteme(c, exe), mods: edenLike(c) ? modsInstalles(c) : null };
}

const sept = () => require("7zip-bin").path7za.replace("app.asar", "app.asar.unpacked");
const extraire = (archive, vers) => new Promise((ok, ko) => execFile(sept(), ["x", "-y", "-o" + vers, archive], { maxBuffer: 1 << 24 }, err => (err ? ko(err) : ok())));

// Si plus rien n'arrive pendant 45 s (connexion coupée), le téléchargement s'arrête avec un message clair.
const SILENCE_MAX = 45000;
async function telecharger(url, vers, progression, texte, sha256, annulation) {
  const arret = new AbortController();
  if (annulation) annulation.addEventListener("abort", () => arret.abort(), { once: true });
  let minuteur = setTimeout(() => arret.abort(), SILENCE_MAX);
  const relancer = () => { clearTimeout(minuteur); minuteur = setTimeout(() => arret.abort(), SILENCE_MAX); };
  const empreinte = require("node:crypto").createHash("sha256");
  const sortie = fs.createWriteStream(vers);
  try {
    const reponse = await net.fetch(url, { signal: arret.signal });
    if (!reponse.ok || !reponse.body) throw new Error("Téléchargement refusé (" + reponse.status + ")");
    const total = Number(reponse.headers.get("content-length")) || 0;
    let recus = 0, dernier = 0;
    const lecteur = reponse.body.getReader();
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      relancer();
      recus += value.length;
      const morceau = Buffer.from(value);
      empreinte.update(morceau);
      if (!sortie.write(morceau)) await new Promise(ok => sortie.once("drain", ok));
      if (Date.now() - dernier > 200) { dernier = Date.now(); progression({ etape: "telechargement", recus, total, texte }); }
    }
  } catch (e) {
    sortie.destroy();
    if (annulation && annulation.aborted) throw new Error("Téléchargement arrêté");
    if (arret.signal.aborted) throw new Error("La connexion s'est arrêtée pendant le téléchargement. Réessaie");
    throw e;
  } finally { clearTimeout(minuteur); }
  await new Promise((ok, ko) => sortie.end(err => (err ? ko(err) : ok())));
  if (sha256 && empreinte.digest("hex") !== sha256) throw new Error("Le fichier téléchargé est abîmé ou modifié (empreinte différente) : rien n'a été installé");
}

// Installe ou met à jour : le programme est remplacé, mais ce qui est à côté (clés, firmware, BIOS,
// sauvegardes, réglages) est gardé.
async function installer(c, progression) {
  const e = EMULATEURS[c];
  if (!e) throw new Error("Console inconnue");
  progression({ etape: "recherche", texte: "Recherche de la dernière version de " + e.nom + "…" });
  const s = await e.source();
  const tmp = path.join(app.getPath("temp"), "retro-" + c + "-" + Date.now());
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const archive = path.join(tmp, path.basename(s.nom).replace(/[^\w.-]/g, "_"));
    await telecharger(s.url, archive, progression, "Téléchargement de " + e.nom + " " + s.version, s.sha256);
    progression({ etape: "extraction", texte: "Installation de " + e.nom + "…" });
    const extrait = path.join(tmp, "extrait");
    await extraire(archive, extrait);
    const exe = trouver(extrait, e.exe);
    if (!exe) throw new Error(e.exe + " introuvable dans le fichier téléchargé");
    const dossier = dossierDe(c);
    // Ancienne installation rangée dans un sous-dossier : on garde le dossier du programme tel quel.
    const ancien = exeDe(c);
    const cible = ancien ? path.dirname(ancien) : dossier;
    fs.mkdirSync(cible, { recursive: true });
    fs.cpSync(path.dirname(exe), cible, { recursive: true, force: true });
    e.portable(cible);
    // Reprend l'ancien profil Lichii sans le déplacer ni copier ses caches volumineux.
    if (c === "switch2-eglantine" || c === "switch2-eden" || c === "switch2-fritchii") {
      const ancien = path.join(dossierDe("switch2"), "user"), nouveau = path.join(cible, "user");
      for (const nom of ["keys", "nand", "config", "load", "sdmc"]) {
        const source = path.join(ancien, nom), destination = path.join(nouveau, nom);
        if (fs.existsSync(source) && !fs.existsSync(destination)) fs.cpSync(source, destination, { recursive: true });
      }
    }
    if (c === "xbox") reglerXemu(cible);
    fs.writeFileSync(path.join(dossier, "version.txt"), s.version || "inconnue");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  progression({ etape: "fini", texte: e.nom + " " + s.version + " est installé." });
  return etat(c);
}

// Dernière version disponible (pour proposer une mise à jour de l'émulateur).
async function derniereVersion(c) {
  const e = EMULATEURS[c];
  if (!e) return null;
  try { return (await e.source()).version; } catch (x) { return null; }
}

// ---------- Fichiers système (clés, firmware, BIOS) ----------
function etatSysteme(c, exe) {
  const e = EMULATEURS[c];
  if (!e || !e.systeme) return null;
  const dir = exe ? path.dirname(exe) : null;
  const a = p => Boolean(dir) && fs.existsSync(path.join(dir, ...p));
  const compter = (p, filtre) => { try { return fs.readdirSync(path.join(dir, ...p)).filter(filtre).length; } catch (x) { return 0; } };
  const r = {};
  for (const [cle, def] of Object.entries(e.systeme)) {
    let present = false, detail = "";
    if (edenLike(c) && cle === "cles") { present = a(["user", "keys", "prod.keys"]); detail = present ? (a(["user", "keys", "title.keys"]) ? "prod.keys + title.keys" : "prod.keys") : ""; }
    if (edenLike(c) && cle === "firmware") { const n = compter(["user", "nand", "system", "Contents", "registered"], f => /\.nca$/i.test(f)); present = n > 0; detail = n ? n + " fichiers" : ""; }
    if (c === "ps2" && cle === "bios") { const n = compter(["bios"], f => !f.startsWith(".")); present = n > 0; detail = n ? n + (n > 1 ? " fichiers" : " fichier") : ""; }
    if (c === "ps3" && cle === "firmware") { present = a(["dev_flash", "vsh", "module", "vsh.self"]); detail = present ? "installé" : ""; }
    if (c === "ps4" && cle === "modules") {
      const n = compter(["user", "sys_modules"], f => /\.sprx$/i.test(f));
      const utiles = compter(["user", "sys_modules"], f => MODULES_PS4.includes(f.toLowerCase()));
      present = n > 0; detail = n ? `${utiles}/${MODULES_PS4.length} modules utiles` : "";
    }
    if (c === "ps4" && cle === "polices") {
      const ok = ["font", "font2"].filter(n => compter(["user", "fonts", n], () => true) > 0);
      present = ok.length > 0; detail = ok.join(" + ");
    }
    if (c === "xbox" && cle === "bootrom") { present = a(["systeme", "mcpx.bin"]); detail = present ? "mcpx.bin" : ""; }
    if (c === "xbox" && cle === "flash") { present = a(["systeme", "flash.bin"]); detail = present ? "flash.bin" : ""; }
    if (c === "xbox" && cle === "disque") { const n = dir && disqueXemu(dir); present = Boolean(n); detail = n || ""; }
    r[cle] = { titre: def.titre, aide: def.aide, obligatoire: def.obligatoire, present, detail, filtres: def.filtres, plusieurs: Boolean(def.plusieurs), dossierPossible: Boolean(def.dossierPossible), dossierSeul: Boolean(def.dossierSeul) };
  }
  return r;
}

function ncaDans(dossier, liste = [], profondeur = 0) {
  if (profondeur > 6) return liste;
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) ncaDans(p, liste, profondeur + 1);
    else if (e.isFile() && /\.nca$/i.test(e.name)) liste.push(p);
  }
  return liste;
}

// Copie les fichiers choisis par le joueur (venus de sa propre console) là où l'émulateur les attend.
async function importerSysteme(c, quoi, chemins, progression) {
  const e = EMULATEURS[c];
  if (!e || !e.systeme || !e.systeme[quoi]) throw new Error("Rien à importer ici");
  if (!chemins || !chemins.length) throw new Error("Aucun fichier choisi");
  if (!exeDe(c)) await installer(c, progression);
  const dir = path.dirname(exeDe(c));

  if (edenLike(c) && quoi === "cles") {
    const cles = path.join(dir, "user", "keys");
    fs.mkdirSync(cles, { recursive: true });
    let prod = false;
    for (const p of chemins) {
      const nom = path.basename(p).toLowerCase();
      if (nom !== "prod.keys" && nom !== "title.keys") throw new Error("Choisis prod.keys (et title.keys) : « " + path.basename(p) + " » n'est pas un fichier de clés");
      if (fs.statSync(p).size > 1 << 20) throw new Error(nom + " est trop gros pour un fichier de clés");
      fs.copyFileSync(p, path.join(cles, nom));
      if (nom === "prod.keys") prod = true;
    }
    if (!prod && !fs.existsSync(path.join(cles, "prod.keys"))) throw new Error("Il manque prod.keys");
  }

  if (edenLike(c) && quoi === "firmware") {
    progression({ etape: "extraction", texte: "Lecture du firmware…" });
    const tmp = path.join(app.getPath("temp"), "retro-firmware-" + Date.now());
    try {
      let source = chemins[0];
      if (fs.statSync(source).isFile()) { await extraire(source, tmp); source = tmp; }
      const ncas = ncaDans(source);
      if (ncas.length < 10) throw new Error("Pas de firmware ici : il faut un .zip ou un dossier rempli de fichiers .nca");
      // Comme Eden (« Installer le firmware ») : on vide nand/system/Contents/registered puis on copie les .nca.
      const registered = path.join(dir, "user", "nand", "system", "Contents", "registered");
      fs.rmSync(registered, { recursive: true, force: true });
      fs.mkdirSync(registered, { recursive: true });
      ncas.forEach((p, i) => {
        fs.copyFileSync(p, path.join(registered, path.basename(p)));
        if (i % 20 === 0) progression({ etape: "extraction", texte: "Installation du firmware : " + Math.round(i / ncas.length * 100) + " %" });
      });
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }

  if (c === "ps2" && quoi === "bios") {
    const bios = path.join(dir, "bios");
    fs.mkdirSync(bios, { recursive: true });
    for (const p of chemins) {
      if (/\.zip$/i.test(p)) await extraire(p, bios);
      else fs.copyFileSync(p, path.join(bios, path.basename(p)));
    }
  }

  if (c === "ps3" && quoi === "firmware") {
    if (!/\.pup$/i.test(chemins[0])) throw new Error("Choisis le fichier PS3UPDAT.PUP");
    progression({ etape: "extraction", texte: "RPCS3 installe le firmware : suis sa fenêtre, puis ferme-la." });
    await new Promise((ok, ko) => {
      const p = spawn(exeDe(c), ["--installfw", chemins[0]], { cwd: dir });
      p.once("error", ko); p.once("exit", ok);
    });
  }

  if (c === "ps4" && quoi === "modules") {
    const cible = path.join(dir, "user", "sys_modules");
    fs.mkdirSync(cible, { recursive: true });
    // Un dossier (sys_modules) ou des fichiers .sprx choisis un par un.
    const sprx = [];
    const fouiller = (d, profondeur) => {
      if (profondeur > 3) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) fouiller(p, profondeur + 1);
        else if (e.isFile() && /\.sprx$/i.test(e.name)) sprx.push(p);
      }
    };
    for (const p of chemins) { if (fs.statSync(p).isDirectory()) fouiller(p, 0); else if (/\.sprx$/i.test(p)) sprx.push(p); }
    if (!sprx.length) throw new Error("Pas de modules PS4 ici : il faut des fichiers .sprx (dossier sys_modules de ta PS4)");
    for (const p of sprx) fs.copyFileSync(p, path.join(cible, path.basename(p)));
  }

  if (c === "ps4" && quoi === "polices") {
    // Le joueur choisit font, font2, ou un dossier qui les contient (même un peu plus profond, comme une copie de la PS4).
    const trouves = new Map();
    const fouiller = (d, profondeur) => {
      const nom = path.basename(d).toLowerCase();
      if (nom === "font" || nom === "font2") { trouves.set(nom, d); return; }
      if (profondeur >= 3) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) fouiller(path.join(d, e.name), profondeur + 1);
    };
    for (const p of chemins) if (fs.statSync(p).isDirectory()) fouiller(p, 0);
    if (!trouves.size) throw new Error("Pas de polices PS4 ici : choisis le dossier font ou font2 de ta PS4");
    for (const [nom, source] of trouves) {
      const cible = path.join(dir, "user", "fonts", nom);
      progression({ etape: "extraction", texte: "Copie des polices (" + nom + ")…" });
      fs.rmSync(cible, { recursive: true, force: true });
      await fsp.cp(source, cible, { recursive: true });
    }
  }

  if (c === "xbox") {
    const p = chemins[0], taille = fs.statSync(p).size;
    const sys = path.join(dir, "systeme");
    fs.mkdirSync(sys, { recursive: true });
    if (quoi === "bootrom") {
      if (taille !== 512) throw new Error("La boot ROM MCPX fait 512 octets : ce fichier n'en est pas une");
      fs.copyFileSync(p, path.join(sys, "mcpx.bin"));
    }
    if (quoi === "flash") {
      if (![256, 512, 1024].includes(taille / 1024)) throw new Error("Un BIOS Xbox fait 256 Ko ou 1 Mo : ce fichier n'en est pas un");
      fs.copyFileSync(p, path.join(sys, "flash.bin"));
    }
    if (quoi === "disque") {
      const ext = /\.img$/i.test(p) ? "img" : "qcow2";
      progression({ etape: "extraction", texte: "Copie du disque dur…" });
      for (const n of ["hdd.qcow2", "hdd.img"]) fs.rmSync(path.join(sys, n), { force: true });
      await fsp.copyFile(p, path.join(sys, "hdd." + ext));
    }
    reglerXemu(dir);
  }

  progression({ etape: "fini", texte: "C'est fait." });
  return etat(c);
}

// ---------- Mods des émulateurs Switch (famille Eden) ----------
// Un mod = des dossiers exefs / romfs pour un jeu (identifiant à 16 chiffres hexadécimaux).
// Eden les lit dans user/load/<IDENTIFIANT>/<nom du mod>/.
const ID_JEU = /^(?:0100|0400)[0-9a-f]{12}$/i;
function dossiersDeMod(racine, profondeur = 0, trouves = [], idParDefaut = null) {
  if (profondeur > 7) return trouves;
  for (const e of fs.readdirSync(racine, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const p = path.join(racine, e.name);
    const contenu = fs.readdirSync(p);
    const aFichiersMod = contenu.some(n => /^(exefs|romfs|cheats)$/i.test(n));
    if (ID_JEU.test(e.name) && aFichiersMod) trouves.push({ id: e.name.toUpperCase(), dossier: p });
    else if (idParDefaut && aFichiersMod) trouves.push({ id: idParDefaut, dossier: p });
    else dossiersDeMod(p, profondeur + 1, trouves, idParDefaut);
  }
  return trouves;
}
function archivesDans(racine, profondeur = 0, liste = []) {
  if (profondeur > 3) return liste;
  for (const e of fs.readdirSync(racine, { withFileTypes: true })) {
    const p = path.join(racine, e.name);
    if (e.isDirectory()) archivesDans(p, profondeur + 1, liste);
    else if (/\.(zip|7z)$/i.test(e.name)) liste.push(p);
  }
  return liste;
}
const nomDeMod = chemin => path.basename(chemin).replace(/\.(zip|7z|rar)$/i, "").replace(/[-_ ]?v?\d+(\.\d+)*([-.]?(alpha|beta|rc)[-.]?\d*)?$/i, "").replace(/[<>:"/\\|?*]/g, "").trim() || "Mod";
async function importerMod(c, chemin, progression) {
  if (!edenLike(c)) throw new Error("Les mods sont pour la Switch et la Switch 2");
  if (!exeDe(c)) await installer(c, progression);
  const dir = path.dirname(exeDe(c));
  const tmp = path.join(app.getPath("temp"), "retro-mod-" + Date.now());
  try {
    progression({ etape: "extraction", texte: "Lecture du mod…" });
    let source = chemin;
    if (fs.statSync(chemin).isFile()) { await extraire(chemin, tmp); source = tmp; }
    const idParDefaut = /^Pokopia-Button-Icons-Xbox\.zip$/i.test(path.basename(chemin)) ? "0400A3A01EE4C000" : null;
    let mods = dossiersDeMod(source, 0, [], idParDefaut);
    // Archive dans l'archive (ex. un .7z qui contient le .zip du mod) : on ouvre aussi celles-là.
    if (!mods.length) {
      for (const a of archivesDans(source)) {
        const vers = path.join(tmp, "interne-" + path.basename(a));
        await extraire(a, vers);
        mods = mods.concat(dossiersDeMod(vers, 0, [], idParDefaut).map(m => ({ ...m, archive: a })));
      }
    }
    if (!mods.length) throw new Error("Pas de mod ici : il faut des dossiers exefs ou romfs rangés sous l'identifiant du jeu (0100…)");
    const installes = [];
    for (const m of mods) {
      const nom = nomDeMod(m.archive || chemin);
      const cible = path.join(dir, "user", "load", m.id, nom);
      fs.rmSync(cible, { recursive: true, force: true });
      fs.mkdirSync(cible, { recursive: true });
      fs.cpSync(m.dossier, cible, { recursive: true });
      installes.push({ id: m.id, nom });
    }
    progression({ etape: "fini", texte: "Mod installé." });
    return installes;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
function modsInstalles(c) {
  if (!edenLike(c) || !exeDe(c)) return [];
  const load = path.join(path.dirname(exeDe(c)), "user", "load");
  const liste = [];
  try {
    for (const id of fs.readdirSync(load)) if (ID_JEU.test(id))
      for (const nom of fs.readdirSync(path.join(load, id))) if (fs.statSync(path.join(load, id, nom)).isDirectory()) liste.push({ id, nom });
  } catch (e) {}
  return liste;
}
function retirerMod(c, id, nom) {
  if (!edenLike(c) || !ID_JEU.test(id) || !nom || /[\\/]|^\.\.?$/.test(nom) || !exeDe(c)) throw new Error("Mod inconnu");
  fs.rmSync(path.join(path.dirname(exeDe(c)), "user", "load", id, nom), { recursive: true, force: true });
}

// Un dump Switch 2 extrait se lance via ExeFS/main, pas en passant le dossier entier à l'émulateur.
// Accepte aussi le dossier ExeFS lui-même ; ne modifie jamais les fichiers du jeu.
function fichierPrincipalSwitch2(chemin) {
  try {
    if (!fs.statSync(chemin).isDirectory()) return chemin;
    const noms = new Map(fs.readdirSync(chemin, { withFileTypes: true }).map(e => [e.name.toLowerCase(), e.name]));
    // Vue de lancement composée : <racine>/base/exefs/main + <racine>/updates/<version>/...
    const baseNom = noms.get("base");
    const paquet = baseNom ? path.join(chemin, baseNom) : chemin;
    const nomsPaquet = new Map(fs.readdirSync(paquet, { withFileTypes: true }).map(e => [e.name.toLowerCase(), e.name]));
    const exefsNom = nomsPaquet.get("exefs");
    const exefs = exefsNom ? path.join(paquet, exefsNom) : paquet;
    const fichiers = new Map(fs.readdirSync(exefs, { withFileTypes: true }).map(e => [e.name.toLowerCase(), e]));
    const main = fichiers.get("main"), npdm = fichiers.get("main.npdm");
    if (main && main.isFile() && npdm && npdm.isFile()) return path.join(exefs, main.name);
  } catch (e) { /* L'émulateur donnera son erreur habituelle si le dossier est incomplet. */ }
  return chemin;
}

// Construit une vue temporaire sans copier ni modifier les dumps originaux.
// Eden NX2 sait résoudre les layouts loose <root>/base et <root>/updates/<version>.
// Ce qu'on donne à l'émulateur pour un jeu Switch / Switch 2 (et la vue temporaire éventuelle à retirer ensuite).
function cibleSwitch2(c, cheminJeu, options = {}) {
  const switch2 = c === "switch2" || c === "switch2-eglantine" || c === "switch2-eden" || c === "switch2-fritchii";
  // Base Game sans RomFS (seulement exefs) : l'Update extraite est un jeu complet (exefs + romfs) d'une autre build ;
  // Eden NX2 demande alors de lancer l'exefs de l'Update directement (vérifié sur Pokopia).
  if (switch2 && options.miseAJourChemin && !aUnRomfs(cheminJeu)) return { jeu: fichierPrincipalSwitch2(options.miseAJourChemin), vue: null };
  if (c === "switch2-eden" && options.miseAJourChemin) {
    const vue = preparerVueSwitch2(cheminJeu, options.miseAJourChemin, options.miseAJourVersionCode);
    return { jeu: fichierPrincipalSwitch2(vue.racine), vue };
  }
  return { jeu: switch2 ? fichierPrincipalSwitch2(cheminJeu) : cheminJeu, vue: null };
}

function aUnRomfs(dossier) {
  try { return fs.statSync(dossier).isDirectory() && fs.readdirSync(dossier).some(n => n.toLowerCase() === "romfs"); }
  catch (_) { return false; }
}

function preparerVueSwitch2(basePath, updatePath, versionCode) {
  if (!basePath || !updatePath || !fs.statSync(basePath).isDirectory() || !fs.statSync(updatePath).isDirectory())
    throw new Error("Base Game ou Update Switch 2 introuvable");
  const baseMain = path.join(basePath, "exefs", "main");
  const updateMain = path.join(updatePath, "exefs", "main");
  if (!fs.existsSync(baseMain) || !fs.existsSync(path.join(basePath, "exefs", "main.npdm")) ||
      !fs.existsSync(updateMain) || !fs.existsSync(path.join(updatePath, "exefs", "main.npdm")) ||
      !fs.existsSync(path.join(updatePath, "romfs")))
    throw new Error("La structure Base Game / Update Switch 2 est incomplète");
  const racine = fs.mkdtempSync(path.join(app.getPath("temp"), "retro-switch2-"));
  const liens = [];
  // Nettoyage sans suppression récursive : on retire seulement les liens (jamais ce qu'ils pointent),
  // puis les dossiers vides de la vue. Les dumps du joueur ne peuvent pas être effacés.
  const nettoyer = () => {
    for (const l of liens.reverse()) {
      try { fs.unlinkSync(l); } catch (_) { try { fs.rmdirSync(l); } catch (_) { /* déjà retiré */ } }
    }
    for (const d of [path.join(racine, "updates"), racine]) { try { fs.rmdirSync(d); } catch (_) {} }
  };
  try {
    fs.mkdirSync(path.join(racine, "updates"), { recursive: true });
    const type = process.platform === "win32" ? "junction" : "dir";
    const base = path.join(racine, "base");
    fs.symlinkSync(path.resolve(basePath), base, type); liens.push(base);
    const version = /^\d+$/.test(String(versionCode || "")) ? String(versionCode) : path.basename(updatePath);
    const update = path.join(racine, "updates", version);
    fs.symlinkSync(path.resolve(updatePath), update, type); liens.push(update);
    return { racine, nettoyer };
  } catch (e) {
    nettoyer();
    throw e;
  }
}

// Lance le jeu ; renvoie une promesse résolue quand l'émulateur se ferme.
// options.manette : une manette est branchée (les commandes de l'émulateur suivent).
const executer = (exe, args, ligne) => new Promise((ok, ko) => {
  const p = spawn(exe, args, { cwd: path.dirname(exe), windowsHide: false });
  for (const flux of [p.stdout, p.stderr]) {
    if (!flux) continue;
    if (!ligne) { flux.resume(); continue; }
    let reste = "";
    flux.setEncoding("utf8");
    flux.on("data", morceau => {
      const morceaux = (reste + morceau).split(/\r?\n/);
      reste = morceaux.pop();
      for (const texte of morceaux) if (texte) ligne(texte);
    });
    flux.on("end", () => { if (reste) ligne(reste); });
  }
  p.once("error", ko);
  p.once("exit", code => ok(code));
});

async function lancerRecompia(exe, dump, options = {}) {
  if (!/pokopia/i.test(path.basename(dump)) || !/\.(nup|nx)$/i.test(dump))
    throw new Error("Recompia demande le fichier .nup ou .nx de Pokémon Pokopia.");
  const dossier = path.dirname(exe), jeu = path.resolve(dump);
  const stat = fs.statSync(jeu);
  const signature = { chemin: jeu, taille: stat.size, modifie: stat.mtimeMs };
  const marqueur = path.join(dossier, "retro-recompia-jeu.json");
  const programme = path.join(dossier, "pkp.exe");
  let dejaPrepare = false;
  try {
    const ancien = JSON.parse(fs.readFileSync(marqueur, "utf8"));
    dejaPrepare = fs.existsSync(programme) && ancien.chemin === signature.chemin && ancien.taille === signature.taille && ancien.modifie === signature.modifie;
  } catch (x) {}
  if (!dejaPrepare) {
    if (options.etape) options.etape("Première préparation de Pokopia dans Recompia : compilation du jeu et des shaders…");
    const code = await executer(exe, ["--set-up", "--dump=" + jeu], texte => {
      const avancement = texte.match(/^progress\s+[\d.]+\s+(.+)$/i);
      if (avancement && options.etape) options.etape("Recompia : " + avancement[1]);
    });
    if (code !== 0 || !fs.existsSync(programme)) throw new Error("Recompia n’a pas terminé la préparation de Pokopia (code " + code + ").");
    fs.writeFileSync(marqueur, JSON.stringify(signature, null, 2));
  }
  if (options.etape) options.etape(null);
  return executer(exe, ["--play"]);
}

async function lancer(c, cheminJeu, options = {}) {
  const e = EMULATEURS[c];
  const exe = exeDe(c);
  if (!exe) throw new Error(e ? e.nom + " n'est pas installé" : "Console inconnue");
  if (c === "switch2-recompia") return lancerRecompia(exe, cheminJeu, options);
  const { jeu, vue: vueSwitch2 } = cibleSwitch2(c, cheminJeu, options);
  try {
    return await lancerPrepare(c, e, exe, jeu, cheminJeu, options);
  } finally {
    if (vueSwitch2) vueSwitch2.nettoyer();
  }
}
async function lancerPrepare(c, e, exe, jeu, cheminJeu, options) {
  if (c === "3ds") {
    const azahar = require("./azahar");
    try { azahar.reglerCommandes(Boolean(options.manette)); } catch (x) { /* réglages impossibles : Azahar garde les siens */ }
    if (/\.cia$/i.test(cheminJeu)) {
      const info = azahar.lireCia(cheminJeu);
      jeu = azahar.trouverInstalle(info);
      if (!jeu) {
        if (options.etape) options.etape("Installation du jeu dans Azahar (une seule fois)…");
        const code = await executer(exe, ["-i", cheminJeu]);
        if (code) throw new Error(azahar.ERREURS_CIA[code] || "Installation du .cia impossible (code " + code + ")");
        jeu = azahar.trouverInstalle(info);
        if (!jeu) throw new Error("Le jeu est installé mais introuvable dans Azahar");
      }
    }
  }
  let info = null;
  if (c === "xbox") { try { reglerXemu(path.dirname(exe)); } catch (x) { /* xemu garde ses réglages */ } }
  if (c === "ps2") {
    try { require("./pcsx2").reglerCommandes(path.dirname(exe), options.disposition); } catch (x) { /* réglages impossibles : PCSX2 garde les siens */ }
  }
  if (edenLike(c)) {
    try {
      const r = require("./eden").reglerCommandes(path.dirname(exe), Boolean(options.manette));
      if (r.manetteAReglee) info = "Manette : règle-la une seule fois dans " + e.nom + " (Émulation › Configurer › Contrôles, choisis ta manette dans « Périphérique d'entrée », puis OK). L'appli s'en souviendra.";
    } catch (x) { /* réglages impossibles : l'émulateur garde les siens */ }
  }
  if (options.etape) options.etape(null);
  const debut = Date.now();
  const code = await executer(exe, e.args(jeu));
  if (edenLike(c)) { try { if (require("./eden").retenirManette(path.dirname(exe)) && info) info = "Ta manette est retenue : elle marchera directement aux prochaines parties."; } catch (x) {} }
  if (options.info && info) options.info(info);
  // Version rapide (PGO) sur un processeur trop ancien (instruction inconnue) : on passe à la version pour tous les PC.
  if (e.fallbackCpu && (code === 0xc000001d || code === -1073741795) && Date.now() - debut < 20000 && !fs.existsSync(fichierCompat(c))) {
    fs.writeFileSync(fichierCompat(c), e.nom + " PGO ne démarre pas sur ce processeur : version standard.");
    if (options.etape) options.etape("Ton processeur n'accepte pas la version rapide de " + e.nom + " : installation de la version pour tous les PC…");
    await installer(c, p => options.etape && options.etape(p.texte));
    throw new Error(e.nom + " a été remplacé par une version compatible avec ton processeur. Relance le jeu");
  }
  return code;
}

module.exports = { json, texte, telecharger, extraire, API_GITHUB, dossierDe, exeDe, edenLike, depuisGithub, reglerXemu, ebootDe, fichierPrincipalSwitch2, preparerVueSwitch2, cibleSwitch2, etatSysteme, EMULATEURS, etat, installer, derniereVersion, importerSysteme, importerMod, retirerMod, choisirFritchii, lancer };
