// Tests de l'appli Windows (sans Electron) : serveur local, recherche des jeux, réglages Azahar et Eden.
// Lancés par GitHub avant chaque construction : node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const { demarrer } = require(path.join(racine, "serveur-local.js"));
const recherche = require(path.join(racine, "recherche.js"));
const azahar = require(path.join(racine, "azahar.js"));
const eden = require(path.join(racine, "eden.js"));
const pcsx2 = require(path.join(racine, "pcsx2.js"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "retro-tests-"));

// NPDM minimal de test : META + ACI0 + program_id à ACI0 + 0x10.
function npdm(programId = "0100A3A01EE4C000") {
  const b = Buffer.alloc(0xa0);
  b.write("META", 0, "ascii");
  b.writeUInt32LE(0x80, 0x70);
  b.writeUInt32LE(0x20, 0x74);
  b.write("ACI0", 0x80, "ascii");
  b.writeBigUInt64LE(BigInt("0x" + programId), 0x90);
  return b;
}

// ---------- Faux fichiers de jeux ----------
// Image ISO 9660 minimale : descripteur au secteur 16, dossier racine au secteur 18, fichiers ensuite.
function iso(fichiers) {
  const S = 2048, noms = Object.keys(fichiers);
  const b = Buffer.alloc(S * (20 + noms.length));
  b.write("\x01CD001\x01", 16 * S, "latin1");
  const entree = (pos, secteur, taille, nom, dossier) => {
    const n = Buffer.from(nom, "latin1"), l = 33 + n.length + (n.length % 2 ? 0 : 1);
    b[pos] = l; b.writeUInt32LE(secteur, pos + 2); b.writeUInt32LE(taille, pos + 10);
    b[pos + 25] = dossier ? 2 : 0; b[pos + 32] = n.length; n.copy(b, pos + 33);
    return l;
  };
  entree(16 * S + 156, 18, S, "\0", true);
  let pos = 18 * S;
  pos += entree(pos, 18, S, "\0", true); pos += entree(pos, 18, S, "\x01", true);
  noms.forEach((nom, i) => {
    const data = Buffer.from(fichiers[nom]);
    data.copy(b, (20 + i) * S);
    pos += entree(pos, 20 + i, data.length, nom + ";1", false);
  });
  return b;
}
// Image xiso minimale (Xbox / Xbox 360) : en-tête XDVDFS au secteur 32, dossier racine au secteur 33.
function xiso(nomExe) {
  const b = Buffer.alloc(34 * 2048, 0xff);
  b.fill(0, 0, 33 * 2048);
  b.write("MICROSOFT*XBOX*MEDIA", 0x10000, "latin1"); b.writeUInt32LE(33, 0x10014); b.writeUInt32LE(2048, 0x10018);
  let i = 33 * 2048;
  for (const nom of ["media", nomExe]) {
    b.writeUInt16LE(0, i); b.writeUInt16LE(0, i + 2); b.writeUInt32LE(0, i + 4); b.writeUInt32LE(0, i + 8); b[i + 12] = 0x20; b[i + 13] = nom.length;
    b.write(nom, i + 14, "latin1");
    i += (14 + nom.length + 3) & ~3;
  }
  return b;
}
function preparerJeux() {
  const d = path.join(tmp, "jeux"); fs.mkdirSync(path.join(d, "sous", "Mon Jeu PS3", "PS3_GAME", "USRDIR"), { recursive: true });
  fs.writeFileSync(path.join(d, "Okami.iso"), iso({ "SYSTEM.CNF": "BOOT2 = cdrom0:\\SLES_123.45;1\n" }));
  fs.writeFileSync(path.join(d, "Crash.iso"), iso({ "SYSTEM.CNF": "BOOT = cdrom:\\SCUS_949.00;1\n" }));
  fs.writeFileSync(path.join(d, "Monster Hunter.iso"), iso({ "UMD_DATA.BIN": "ULES-00000|" }));
  const gc = Buffer.alloc(0x100); gc.writeUInt32BE(0xc2339f3d, 0x1c); fs.writeFileSync(path.join(d, "Zelda WW.iso"), gc);
  fs.writeFileSync(path.join(d, "Kingdom.chd"), Buffer.concat([Buffer.from("MComprHD"), Buffer.alloc(100), Buffer.from("DVD ")]));
  const pbp = Buffer.alloc(0x200); pbp.write("\0PBP", 0, "latin1"); pbp.writeUInt32LE(0x100, 0x24); pbp.write("PSISOIMG0000", 0x100, "latin1");
  fs.writeFileSync(path.join(d, "sous", "FF7.pbp"), pbp);
  fs.writeFileSync(path.join(d, "Mario.nes"), "NES\x1a");
  fs.writeFileSync(path.join(d, "Zelda.nsp"), "PFS0");
  fs.writeFileSync(path.join(d, "sous", "Mon Jeu PS3", "PS3_GAME", "USRDIR", "EBOOT.BIN"), "e");
  fs.writeFileSync(path.join(d, "Halo.iso"), xiso("default.xbe"));
  fs.writeFileSync(path.join(d, "Gears.iso"), xiso("default.xex"));
  fs.mkdirSync(path.join(d, "sous", "CUSA00001", "sce_sys"), { recursive: true });
  fs.writeFileSync(path.join(d, "sous", "CUSA00001", "eboot.bin"), "e");
  fs.writeFileSync(path.join(d, "sous", "CUSA00001", "sce_sys", "param.sfo"), "p");
  fs.mkdirSync(path.join(d, "sous", "CUSA00001-patch", "sce_sys"), { recursive: true });
  fs.writeFileSync(path.join(d, "sous", "CUSA00001-patch", "eboot.bin"), "e");
  fs.writeFileSync(path.join(d, "sous", "CUSA00001-patch", "sce_sys", "param.sfo"), "p");
  fs.writeFileSync(path.join(d, "notes.txt"), "pas un jeu");
  return d;
}

test("la recherche range chaque jeu dans la bonne console", async () => {
  const d = preparerJeux();
  const trouves = await recherche.chercher([d], {});
  const par = Object.fromEntries(trouves.map(t => [t.nom, t.console]));
  assert.deepEqual(par, {
    "Okami.iso": "ps2", "Crash.iso": "psx", "Monster Hunter.iso": "psp", "Zelda WW.iso": "gc", "Kingdom.chd": "ps2",
    "FF7.pbp": "psx", "Mario.nes": "nes", "Zelda.nsp": "switch", "Mon Jeu PS3": "ps3",
    "Halo.iso": "xbox", "Gears.iso": "x360", "CUSA00001": "ps4",
  });
});

test("Switch 2 : un jeu .nsp / .xci rangé en Switch 2 quand son nom ou son dossier le dit", () => {
  assert.equal(recherche.versionSwitch(path.join("D:", "Jeux", "Switch 2", "Zelda OoT.xci")), "switch2");
  assert.equal(recherche.versionSwitch(path.join("D:", "Jeux", "switch2", "Zelda.nsp")), "switch2");
  assert.equal(recherche.versionSwitch(path.join("D:", "Jeux", "Zelda Ocarina of Time [NX2].xci")), "switch2");
  assert.equal(recherche.versionSwitch(path.join("D:", "Jeux", "Switch", "Mario.nsp")), "switch");
  assert.equal(recherche.versionSwitch(path.join("D:", "Jeux", "Switch", "Mario Kart 8 Deluxe.nsp")), "switch");
  assert.equal(recherche.versionSwitch(path.join("D:", "Switch 20 jeux", "Mario.nsp")), "switch");
});

test("Switch 2 : Pokopia est reconnu même sans dossier nommé Switch 2", () => {
  assert.equal(recherche.versionSwitch(path.join("D:", "Téléchargements", "Pokopia.xci")), "switch2");
  assert.equal(recherche.versionSwitch(path.join("D:", "Jeux", "Pokemon Pokopia.nsp")), "switch2");
});

test("les fichiers internes NCA/NRO/NSO ne sont pas catalogués comme des jeux", async () => {
  const racine = path.join(tmp, "composants-switch");
  fs.mkdirSync(racine, { recursive: true });
  for (const nom of ["Pokopia.nca", "Homebrew.nro", "module.nso"]) fs.writeFileSync(path.join(racine, nom), "composant");
  const trouves = await recherche.chercher([racine], {});
  assert.equal(trouves.length, 0);
  assert.equal(trouves.complet, true);
});

test("Migration : reclasse Pokopia et retire les composants Switch isolés sans supprimer les fichiers", () => {
  const b = {
    switch: [
      { nom: "Pokopia.xci", chemin: path.join("D:", "Téléchargements", "Pokopia.xci"), dossier: false },
      { nom: "Mario.nsp", chemin: path.join("D:", "Jeux", "Mario.nsp"), dossier: false },
      { nom: "firmware.nca", chemin: path.join("D:", "Firmware", "firmware.nca"), dossier: false },
    ],
    switch2: [
      { nom: "module.nso", chemin: path.join("D:", "Firmware", "module.nso"), dossier: false },
      { nom: "homebrew.nro", chemin: path.join("D:", "Apps", "homebrew.nro"), dossier: false },
    ],
  };
  assert.equal(recherche.reclasserBibliotheque(b), 4);
  assert.deepEqual(b.switch.map(x => x.nom), ["Mario.nsp"]);
  assert.deepEqual(b.switch2.map(x => x.nom), ["Pokopia.xci"]);
});

test("Switch 2 : un dossier extrait avec ExeFS/main et main.npdm est catalogué comme un jeu", async () => {
  const racine = path.join(tmp, "switch2-extrait");
  const jeu = path.join(racine, "Jeu extrait");
  const exefs = path.join(jeu, "exefs");
  fs.mkdirSync(exefs, { recursive: true });
  fs.writeFileSync(path.join(exefs, "main"), "executable");
  fs.writeFileSync(path.join(exefs, "main.npdm"), npdm());

  const trouves = await recherche.chercher([racine], {});
  assert.equal(trouves.length, 1);
  assert.deepEqual(
    { console: trouves[0].console, nom: trouves[0].nom, dossier: trouves[0].dossier },
    { console: "switch2", nom: "Jeu extrait", dossier: true }
  );
  assert.equal(trouves[0].chemin, jeu);
});

test("Switch 2 : Base Game et Update extraits sont associés par identifiant NPDM", async () => {
  const racine = path.join(tmp, "pokopia-base-update");
  const base = path.join(racine, "Pokopia BASE GAME");
  const update = path.join(racine, "Pokopia Update 1.0.1");
  const exefsBase = path.join(base, "exefs");
  const version = path.join(update, "655360");
  const exefsUpdate = path.join(version, "exefs");
  fs.mkdirSync(exefsBase, { recursive: true });
  fs.mkdirSync(path.join(exefsUpdate), { recursive: true });
  fs.mkdirSync(path.join(version, "romfs"), { recursive: true });
  fs.writeFileSync(path.join(exefsBase, "main"), "base executable");
  fs.writeFileSync(path.join(exefsBase, "main.npdm"), npdm("0100A3A01EE4C000"));
  fs.writeFileSync(path.join(exefsUpdate, "main"), "update executable");
  fs.writeFileSync(path.join(exefsUpdate, "main.npdm"), npdm("0100A3A01EE4C000"));

  const trouves = await recherche.chercher([racine], {});
  assert.equal(trouves.length, 1, "l'Update ne doit pas apparaître comme un second jeu");
  assert.equal(trouves[0].chemin, base);
  assert.equal(trouves[0].miseAJourChemin, version);
  assert.equal(trouves[0].miseAJourDossier, update);
  assert.equal(trouves[0].miseAJourVersionCode, 655360);
  assert.equal(trouves[0].miseAJourNom, "Pokopia Update 1.0.1");
  assert.equal(trouves[0].identifiantProgramme, "0100a3a01ee4c000");
});

test("Switch 2 : un dossier sans signature ExeFS complète n'est pas catalogué", async () => {
  const racine = path.join(tmp, "switch2-incomplet");
  const jeu = path.join(racine, "Faux jeu");
  const exefs = path.join(jeu, "exefs");
  fs.mkdirSync(exefs, { recursive: true });
  fs.writeFileSync(path.join(exefs, "main"), "executable");

  const trouves = await recherche.chercher([racine], {});
  assert.equal(trouves.length, 0);
});

test("Lichii (Switch 2) : préversion GitHub la plus récente, version rapide ou standard", async () => {
  const Module = require("node:module");
  const charger = Module._load;
  const donnees = path.join(tmp, "donnees-lichii");
  const ici = require.resolve(path.join(racine, "emulateurs.js"));
  delete require.cache[ici];
  const asset = (name, digest) => ({ name, size: 10, digest, browser_download_url: "https://github.com/zortos293/Lichii/releases/download/x/" + name });
  const sha = "sha256:" + "a".repeat(64);
  const reponses = {
    "https://api.github.com/repos/zortos293/Lichii/releases?per_page=15": [
      { tag_name: "brouillon", draft: true, assets: [asset("lichii-windows-x86_64-pgo.zip")] },
      { tag_name: "build-400", prerelease: true, assets: [asset("lichii-linux.AppImage")] },
      { tag_name: "build-341", prerelease: true, assets: [asset("lichii-windows-x86_64.zip", sha), asset("lichii-windows-x86_64-pgo.zip", sha)] },
    ],
  };
  const net = { fetch: async url => ({ ok: url in reponses, status: 404, json: async () => reponses[url] }) };
  Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => donnees }, net } : charger.call(this, r, ...a); };
  let emulateurs;
  try { emulateurs = require(ici); } finally { Module._load = charger; delete require.cache[ici]; }
  const e = emulateurs.EMULATEURS.switch2;
  assert.equal(e.exe, "lichii.exe");
  assert.deepEqual(e.args("C:\\Jeux\\Zelda.xci"), ["-f", "-g", "C:\\Jeux\\Zelda.xci"]);
  let s = await e.source();
  assert.equal(s.version, "build-341");
  assert.equal(s.nom, "lichii-windows-x86_64-pgo.zip");
  assert.equal(s.sha256, "a".repeat(64));
  // Processeur trop ancien pour la version rapide : version standard.
  fs.mkdirSync(path.join(donnees, "emulateurs", "switch2"), { recursive: true });
  fs.writeFileSync(path.join(donnees, "emulateurs", "switch2", "processeur-ancien.txt"), "");
  s = await e.source();
  assert.equal(s.nom, "lichii-windows-x86_64.zip");
  // Mêmes dossiers qu'Eden : clés et firmware reconnus, mods pris en charge.
  const emu = path.join(donnees, "emulateurs", "switch2");
  fs.writeFileSync(path.join(emu, "lichii.exe"), "");
  fs.mkdirSync(path.join(emu, "user", "keys"), { recursive: true });
  fs.writeFileSync(path.join(emu, "user", "keys", "prod.keys"), "k");
  const sys = emulateurs.etatSysteme("switch2", path.join(emu, "lichii.exe"));
  assert.equal(sys.cles.present, true);
  assert.equal(sys.firmware.present, false);
  assert.equal(emulateurs.edenLike("switch2"), true);
  assert.equal(emulateurs.edenLike("ps4"), false);
});

test("Switch 2 : le lancement d'un dossier extrait transmet ExeFS/main à l'émulateur", () => {
  const Module = require("node:module");
  const charger = Module._load;
  const ici = require.resolve(path.join(racine, "emulateurs.js"));
  delete require.cache[ici];
  Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => tmp }, net: {} } : charger.call(this, r, ...a); };
  let emulateurs;
  try { emulateurs = require(ici); } finally { Module._load = charger; delete require.cache[ici]; }
  const racineJeu = path.join(tmp, "switch2-lancement");
  const exefs = path.join(racineJeu, "ExeFS");
  fs.mkdirSync(exefs, { recursive: true });
  fs.writeFileSync(path.join(exefs, "main"), "executable");
  fs.writeFileSync(path.join(exefs, "main.npdm"), "metadata");
  assert.equal(emulateurs.fichierPrincipalSwitch2(racineJeu), path.join(exefs, "main"));
  assert.equal(emulateurs.fichierPrincipalSwitch2(exefs), path.join(exefs, "main"));
  const fichier = path.join(tmp, "Pokopia.nup");
  fs.writeFileSync(fichier, "package");
  assert.equal(emulateurs.fichierPrincipalSwitch2(fichier), fichier, "un NUP reste transmis tel quel");

  const base = path.join(tmp, "vue-switch2-base");
  const update = path.join(tmp, "vue-switch2-update", "655360");
  fs.mkdirSync(path.join(base, "exefs"), { recursive: true });
  fs.mkdirSync(path.join(update, "exefs"), { recursive: true });
  fs.mkdirSync(path.join(update, "romfs"), { recursive: true });
  fs.writeFileSync(path.join(base, "exefs", "main"), "base");
  fs.writeFileSync(path.join(base, "exefs", "main.npdm"), npdm());
  fs.writeFileSync(path.join(update, "exefs", "main"), "update");
  fs.writeFileSync(path.join(update, "exefs", "main.npdm"), npdm());
  const vue = emulateurs.preparerVueSwitch2(base, update, 655360);
  try {
    assert.equal(emulateurs.fichierPrincipalSwitch2(vue.racine), path.join(vue.racine, "base", "exefs", "main"));
    assert.equal(fs.statSync(path.join(vue.racine, "updates", "655360", "romfs")).isDirectory(), true);
  } finally { vue.nettoyer(); }
});

test("la recherche ignore les projets de code, les restes de Mac et les doublons", async () => {
  const d = path.join(tmp, "doublons");
  for (const sous of ["Telechargements", "Projet/.git", "Projet/tests", "Copie", "Jeu/__MACOSX"]) fs.mkdirSync(path.join(d, sous), { recursive: true });
  fs.writeFileSync(path.join(d, "Telechargements", "Pong.nds"), "nds");
  fs.writeFileSync(path.join(d, "Copie", "Pong.nds"), "nds");              // même jeu à un autre endroit
  fs.writeFileSync(path.join(d, "Projet", "tests", "test.gba"), "gba");     // ROM de test d'un dépôt git
  fs.writeFileSync(path.join(d, "Jeu", "__MACOSX", "._Pong.nds"), "mac");   // reste d'archive Mac
  fs.writeFileSync(path.join(d, "Jeu", "._Autre.nds"), "mac");
  const trouves = await recherche.chercher([d], {});
  assert.deepEqual(trouves.map(t => t.nom), ["Pong.nds"]);
  assert.equal(trouves.complet, true);
  // Archive + jeu extrait (noms en NFD / NFC, « (2) ») : on garde le jeu extrait.
  const un = recherche.sansDoublons([
    { console: "ds", nom: "Pokémon Renegade Platinum.zip", chemin: "a.zip" },
    { console: "ds", nom: "Pokémon Renegade Platinum.nds", chemin: "b.nds" },
    { console: "ds", nom: "Pokémon Renegade Platinum (2).nds", chemin: "c.nds" },
    { console: "nes", nom: "Pokémon Renegade Platinum.nes", chemin: "d.nes" },
  ]);
  assert.deepEqual(un.map(t => t.chemin), ["b.nds", "d.nes"]);
  // « Extraire tout » : X.zip à côté du dossier X\ qui contient le jeu, au nom abîmé par une archive Mac.
  const zip = path.join("C:", "DL", "Pokémon Renegade Platinum.zip");
  const nds = path.join("C:", "DL", "Pokémon Renegade Platinum", "Poke╠ümon Renegade Platinum.nds");
  const deux = recherche.sansDoublons([{ console: "ds", nom: path.basename(zip), chemin: zip }, { console: "ds", nom: path.basename(nds), chemin: nds }]);
  assert.deepEqual(deux.map(t => t.chemin), [nds]);
});

test("la recherche s'arrête quand le temps est écoulé", async () => {
  const trouves = await recherche.chercher([path.join(tmp, "jeux")], { dureeMax: -1 });
  assert.equal(trouves.length, 0);
});

// ---------- Serveur local ----------
function requete(port, chemin, entetes = {}) {
  return new Promise((ok, ko) => {
    const r = http.request({ host: "127.0.0.1", port, path: chemin, headers: { Host: "127.0.0.1:" + port, ...entetes } }, res => { res.resume(); ok(res.statusCode); });
    r.on("error", ko); r.end();
  });
}
test("le serveur local refuse les autres sites et survit aux adresses invalides", async () => {
  const site = path.join(tmp, "site"); fs.mkdirSync(site, { recursive: true }); fs.writeFileSync(path.join(site, "accueil.html"), "ok");
  fs.mkdirSync(path.join(tmp, "site-voisin"), { recursive: true }); fs.writeFileSync(path.join(tmp, "site-voisin", "secret.txt"), "non");
  const nes = path.join(tmp, "nes"); fs.mkdirSync(nes, { recursive: true }); fs.writeFileSync(path.join(nes, "Jeu.nes"), "NES");
  const port = 53000 + Math.floor(Math.random() * 900);
  const serveur = await demarrer({ dossier: site, port, dossiers: { nes } });
  try {
    assert.equal(await requete(port, "/accueil.html"), 200);
    assert.equal(await requete(port, "/%E0"), 400);
    assert.equal(await requete(port, "/jeux-pc/nes/%E0"), 400);
    assert.equal(await requete(port, "/accueil.html"), 200, "le serveur répond encore");
    assert.equal(await requete(port, "/jeux-pc/nes/", { "Sec-Fetch-Site": "cross-site" }), 403);
    assert.equal(await requete(port, "/jeux-pc/nes/", { Origin: "https://exemple.com" }), 403);
    assert.equal(await requete(port, "/jeux-pc/nes/", { Host: "exemple.com:" + port }), 403);
    assert.equal(await requete(port, "/jeux-pc/nes/", { Origin: "http://127.0.0.1:" + port, "Sec-Fetch-Site": "same-origin" }), 200);
    assert.equal(await requete(port, "/../site-voisin/secret.txt"), 403);
    assert.equal(await requete(port, "/jeux-pc/nes/..%2F..%2Fsite%2Faccueil.html"), 403);
    assert.equal(await requete(port, "/jeux-pc/nes/Jeu.nes"), 200);
  } finally { serveur.close(); }
});

// ---------- Azahar (3DS) ----------
test("Azahar : profils clavier / manette, sans toucher au reste", () => {
  process.env.APPDATA = path.join(tmp, "appdata");
  const f = path.join(tmp, "appdata", "Azahar", "config", "qt-config.ini");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, "[UI]\nfullscreen=false\n\n[Controls]\nprofile=0\nprofiles\\1\\name=Default\nprofiles\\size=1\n");
  azahar.reglerCommandes(false);
  let t = fs.readFileSync(f, "utf8");
  assert.match(t, /profiles\\size=3/);
  assert.match(t, /profile=1\n/);
  assert.match(t, /fullscreen=false/);
  azahar.reglerCommandes(true);
  t = fs.readFileSync(f, "utf8");
  assert.match(t, /profile=2\n/);
  assert.match(t, /profiles\\size=3/, "pas de profil en double");
});

test("Azahar : lecture d'un .cia et message clair s'il est abîmé", () => {
  const al = x => Math.ceil(x / 64) * 64, o = al(0x2020) + al(0xa00) + al(0x350);
  const b = Buffer.alloc(o + 0x2000);
  b.writeUInt32LE(0x2020, 0); b.writeUInt32LE(0xa00, 8); b.writeUInt32LE(0x350, 0xc); b.writeUInt32LE(0xb64, 0x10);
  b.writeUInt32BE(0x10004, o); const e = o + 4 + 0x13c;
  b.writeBigUInt64BE(0x0004000000055d00n, e + 0x4c); b.writeUInt16BE(1, e + 0x9e); b.writeUInt32BE(0x2a, e + 0x9c4);
  const cia = path.join(tmp, "jeu.cia"); fs.writeFileSync(cia, b);
  assert.deepEqual(azahar.lireCia(cia), { haut: "00040000", bas: "00055d00", contenu: "0000002a.app" });
  b.writeUInt16BE(60000, e + 0x9e); fs.writeFileSync(cia, b);
  assert.throws(() => azahar.lireCia(cia), /abîmé|illisible/);
});

// ---------- Eden (Switch) ----------
test("Eden : clavier/souris, puis la manette réglée dans Eden est retenue", () => {
  const dir = path.join(tmp, "eden"), f = path.join(dir, "user", "config", "qt-config.ini");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, "[Renderer]\nbackend=1\n");
  assert.equal(eden.reglerCommandes(dir, true).manetteAReglee, true);
  let t = fs.readFileSync(f, "utf8");
  assert.match(t, /player_0_lstick=.*code\$090/, "ZQSD");
  assert.match(t, /mouse_panning=true/);
  assert.match(t, /backend=1/);
  fs.writeFileSync(f, t.replace(/player_0_button_a=.*/, 'player_0_button_a="engine:sdl,port:0,guid:0300,button:1"'));
  assert.equal(eden.reglerCommandes(dir, true).manette, true);
  // Une manette retenue reste en place même si elle n'est pas encore détectée : elle peut arriver après le lancement.
  eden.reglerCommandes(dir, false);
  assert.match(fs.readFileSync(f, "utf8"), /player_0_button_a="engine:sdl/);
});

test("PCSX2 : clavier par position (AZERTY) et toute manette, sans toucher au reste", () => {
  const dir = path.join(tmp, "pcsx2"); fs.mkdirSync(path.join(dir, "inis"), { recursive: true });
  const f = path.join(dir, "inis", "PCSX2.ini");
  fs.writeFileSync(f, ["[UI]", "SettingsVersion = 1", "", "[InputSources]", "Keyboard = true", "SDL = false", "",
    "[Pad1]", "Type = DualShock2", "Deadzone = 0.2", "Cross = Keyboard/K", "LUp = Keyboard/W", "", "[Pad2]", "Type = None", ""].join("\n"));
  pcsx2.reglerCommandes(dir, { KeyW: "z", KeyA: "q", KeyQ: "a" });
  const t = fs.readFileSync(f, "utf8");
  const pad1 = t.split("[Pad1]")[1].split("[Pad2]")[0];
  assert.match(pad1, /^Deadzone = 0\.2$/m, "réglage gardé");
  assert.match(pad1, /^LUp = Keyboard\/Z$/m, "Z en AZERTY");
  assert.match(pad1, /^LLeft = Keyboard\/Q$/m);
  assert.match(pad1, /^L1 = Keyboard\/A$/m);
  assert.match(pad1, /^Cross = SDL-0\/FaceSouth$/m, "manette");
  assert.doesNotMatch(pad1, /Keyboard\/W/, "ancienne touche retirée");
  assert.match(t, /\[InputSources\][^[]*SDL = true/);
  assert.match(t, /\[Pad2\]\nType = None/, "joueur 2 intact");
  assert.match(t, /^SettingsVersion = 1$/m);
  // Sans fichier : fichier minimal avec SettingsVersion ; sans disposition : lettres QWERTY.
  fs.rmSync(f); pcsx2.reglerCommandes(dir);
  assert.match(fs.readFileSync(f, "utf8"), /SettingsVersion = 1[\s\S]*\[Pad1\][\s\S]*LUp = Keyboard\/W/);
});

test("xemu : chemins des fichiers système écrits dans xemu.toml, sans toucher au reste", () => {
  const Module = require("node:module");
  const charger = Module._load;
  Module._load = function (r, ...a) { return r === "electron" ? { app: {}, net: {} } : charger.call(this, r, ...a); };
  let emulateurs;
  try { emulateurs = require(path.join(racine, "emulateurs.js")); } finally { Module._load = charger; }
  const d = path.join(tmp, "xemu"); fs.mkdirSync(path.join(d, "systeme"), { recursive: true });
  fs.writeFileSync(path.join(d, "xemu.toml"), "[general]\nshow_welcome = false\n\n[sys.files]\nbootrom_path = 'ancien'\n\n[display]\nfullscreen = true\n");
  fs.writeFileSync(path.join(d, "systeme", "mcpx.bin"), Buffer.alloc(512));
  fs.writeFileSync(path.join(d, "systeme", "hdd.qcow2"), "q");
  emulateurs.reglerXemu(d);
  const toml = fs.readFileSync(path.join(d, "xemu.toml"), "utf8");
  assert.match(toml, /show_welcome = false/);
  assert.match(toml, /\[display\]\nfullscreen = true/);
  assert.doesNotMatch(toml, /ancien/);
  assert.ok(toml.includes("bootrom_path = " + JSON.stringify(path.join(d, "systeme", "mcpx.bin"))));
  assert.ok(toml.includes("hdd_path = " + JSON.stringify(path.join(d, "systeme", "hdd.qcow2"))));
  assert.doesNotMatch(toml, /flashrom_path/);
  // PS4 : le dossier du jeu donne son eboot.bin à shadPS4.
  assert.equal(emulateurs.ebootDe(path.join(tmp, "jeux", "sous", "CUSA00001")), path.join(tmp, "jeux", "sous", "CUSA00001", "eboot.bin"));
  assert.equal(emulateurs.EMULATEURS.ps5.exe, "kyty_emulator.exe");
  assert.deepEqual(emulateurs.EMULATEURS.ps5.args(path.join(tmp, "PPSA00001")), ["--game", path.join(tmp, "PPSA00001")]);
});

test("la recherche reconnaît les dossiers PS5 extraits et les archives ZArchive", async () => {
  const d = path.join(tmp, "jeux-ps5");
  const jeu = path.join(d, "PPSA00001");
  fs.mkdirSync(path.join(jeu, "sce_sys"), { recursive: true });
  fs.writeFileSync(path.join(jeu, "eboot.bin"), "elf");
  fs.writeFileSync(path.join(jeu, "sce_sys", "param.json"), JSON.stringify({ titleId: "PPSA00001" }));
  fs.writeFileSync(path.join(d, "AutreJeu.zar"), "ZAR");
  const trouves = await recherche.chercher([d], {});
  assert.deepEqual(trouves.map(x => [x.console, x.nom]).sort(), [["ps5", "AutreJeu.zar"], ["ps5", "PPSA00001"]]);
});

test("shadPS4 : modules et polices de la PS4 rangés dans user/", async () => {
  const Module = require("node:module");
  const charger = Module._load;
  const donnees = path.join(tmp, "donnees-ps4");
  const ici = require.resolve(path.join(racine, "emulateurs.js"));
  delete require.cache[ici];
  Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => donnees }, net: {} } : charger.call(this, r, ...a); };
  let emulateurs;
  try { emulateurs = require(ici); } finally { Module._load = charger; delete require.cache[ici]; }
  const emu = path.join(donnees, "emulateurs", "ps4");
  fs.mkdirSync(emu, { recursive: true }); fs.writeFileSync(path.join(emu, "shadPS4.exe"), "");
  // Copie FTP de la PS4 : system/common/lib (modules) et preinst/common/font + system/common/font2 (polices).
  const ps4 = path.join(tmp, "copie-ps4");
  fs.mkdirSync(path.join(ps4, "system", "common", "lib"), { recursive: true });
  fs.mkdirSync(path.join(ps4, "system", "common", "font2"), { recursive: true });
  fs.mkdirSync(path.join(ps4, "preinst", "common", "font"), { recursive: true });
  for (const n of ["libSceNgs2.sprx", "libSceFont.sprx", "libSceAutre.sprx", "lisez-moi.txt"]) fs.writeFileSync(path.join(ps4, "system", "common", "lib", n), "m");
  fs.writeFileSync(path.join(ps4, "preinst", "common", "font", "a.otf"), "f");
  fs.writeFileSync(path.join(ps4, "system", "common", "font2", "b.otf"), "f");
  const rien = () => {};
  await emulateurs.importerSysteme("ps4", "modules", [path.join(ps4, "system", "common", "lib")], rien);
  await emulateurs.importerSysteme("ps4", "polices", [ps4], rien);
  assert.deepEqual(fs.readdirSync(path.join(emu, "user", "sys_modules")).sort(), ["libSceAutre.sprx", "libSceFont.sprx", "libSceNgs2.sprx"]);
  assert.ok(fs.existsSync(path.join(emu, "user", "fonts", "font", "a.otf")));
  assert.ok(fs.existsSync(path.join(emu, "user", "fonts", "font2", "b.otf")));
  const sys = emulateurs.etatSysteme("ps4", path.join(emu, "shadPS4.exe"));
  assert.equal(sys.modules.detail, "2/15 modules utiles");
  assert.equal(sys.polices.detail, "font + font2");
  await assert.rejects(emulateurs.importerSysteme("ps4", "polices", [path.join(ps4, "system", "common", "lib")], rien), /Pas de polices PS4/);
});

// ---------- Lancement réel (faux émulateur) ----------
// Charge emulateurs.js avec un faux Electron et installe un faux émulateur (le binaire node, qui se ferme tout de suite).
function emulateursAvecFaux(dossierDonnees) {
  const Module = require("node:module");
  const charger = Module._load;
  const ici = require.resolve(path.join(racine, "emulateurs.js"));
  delete require.cache[ici];
  Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => dossierDonnees }, net: {} } : charger.call(this, r, ...a); };
  try { return require(ici); } finally { Module._load = charger; delete require.cache[ici]; }
}
function installerFaux(emulateurs, dossierDonnees, c) {
  const dir = path.join(dossierDonnees, "emulateurs", c);
  fs.mkdirSync(dir, { recursive: true });
  const exe = path.join(dir, emulateurs.EMULATEURS[c].exe);
  try { fs.linkSync(process.execPath, exe); } catch (_) { fs.copyFileSync(process.execPath, exe); }
}

test("lancer() rend la main sans erreur quand l'émulateur se ferme (toutes consoles)", async () => {
  const donnees = path.join(tmp, "lancement-reel");
  const emulateurs = emulateursAvecFaux(donnees);
  const jeu = path.join(donnees, "jeu.iso"); fs.mkdirSync(donnees, { recursive: true }); fs.writeFileSync(jeu, "x");
  for (const c of ["ps2", "ps4", "ps5"]) {
    installerFaux(emulateurs, donnees, c);
    const code = await emulateurs.lancer(c, jeu, {});
    assert.equal(typeof code, "number", c + " : lancer() doit renvoyer le code de sortie");
  }
});

test("Pokopia : dossier englobant Base Game + Update, associés puis lancés dans Eden NX2 avec l'Update", async () => {
  // Même rangement que sur le PC : Switch 2/<englobant>/{<Base>/exefs, <englobant Update>/<Update>/655360/{exefs,romfs}}
  const s2 = path.join(tmp, "Rétro-Switch 2");
  const englobant = path.join(s2, "PokÃ©monâ_¢ Pokopia Switch 2 NSP BASE GAME");
  const base = path.join(englobant, "Pokémon™ Pokopia Switch 2 NSP BASE GAME");
  const updateDossier = path.join(englobant, "PokÃ©monâ_¢ Pokopia Switch 2 NSP Update 1.0.1", "Pokémon™ Pokopia Switch 2 NSP Update 1.0.1");
  const version = path.join(updateDossier, "655360");
  fs.mkdirSync(path.join(base, "exefs"), { recursive: true });
  fs.mkdirSync(path.join(version, "exefs"), { recursive: true });
  fs.mkdirSync(path.join(version, "romfs"), { recursive: true });
  for (const d of [path.join(base, "exefs"), path.join(version, "exefs")]) {
    fs.writeFileSync(path.join(d, "main"), "exe");
    fs.writeFileSync(path.join(d, "main.npdm"), npdm("0400A3A01EE4C000"));
  }
  fs.writeFileSync(path.join(version, "romfs", "donnees.bin"), "romfs");

  // 1. La recherche trouve un seul jeu, avec son Update.
  const trouves = await recherche.chercher([s2], {});
  assert.equal(trouves.length, 1);
  assert.equal(trouves[0].chemin, base);
  assert.equal(trouves[0].miseAJourChemin, version);

  // 2. Le dossier englobant n'est pas affiché comme un jeu (il ne se lancerait pas).
  const site = path.join(tmp, "site-pokopia"); fs.mkdirSync(site, { recursive: true });
  const port = 54000 + Math.floor(Math.random() * 900);
  const entree = { nom: path.basename(base), chemin: base, dossier: true, miseAJourChemin: version, miseAJourDossier: updateDossier, miseAJourVersionCode: 655360, miseAJourNom: path.basename(updateDossier) };
  const serveur = await demarrer({ dossier: site, port, dossiers: { switch2: s2 }, bibliotheque: c => c === "switch2" ? [entree] : [] });
  try {
    const liste = await new Promise((ok, ko) => http.get({ host: "127.0.0.1", port, path: "/jeux-pc/switch2/", headers: { Host: "127.0.0.1:" + port } }, res => {
      let t = ""; res.on("data", d => t += d); res.on("end", () => ok(JSON.parse(t)));
    }).on("error", ko));
    assert.deepEqual(liste.map(j => [j.nom, j.miseAJour]), [[path.basename(base), true]]);
  } finally { serveur.close(); }

  // 3. Base sans RomFS (cas réel de Pokopia) : l'exefs de l'Update est lancé directement, sans vue temporaire.
  const donnees = path.join(tmp, "lancement-pokopia");
  const emulateurs = emulateursAvecFaux(donnees);
  installerFaux(emulateurs, donnees, "switch2-eden");
  const cible = emulateurs.cibleSwitch2("switch2-eden", base, { miseAJourChemin: version, miseAJourVersionCode: 655360 });
  assert.equal(cible.jeu, path.join(version, "exefs", "main"));
  assert.equal(cible.vue, null);
  await emulateurs.lancer("switch2-eden", base, { miseAJourChemin: version, miseAJourVersionCode: 655360 });
  assert.deepEqual(fs.readdirSync(donnees).filter(n => n.startsWith("retro-switch2-")), []);

  // 4. Base avec RomFS : vue base/ + updates/<version>, retirée après la partie.
  fs.mkdirSync(path.join(base, "romfs"), { recursive: true });
  const cible2 = emulateurs.cibleSwitch2("switch2-eden", base, { miseAJourChemin: version, miseAJourVersionCode: 655360 });
  assert.ok(cible2.jeu.endsWith(path.join("base", "exefs", "main")));
  cible2.vue.nettoyer();
  await emulateurs.lancer("switch2-eden", base, { miseAJourChemin: version, miseAJourVersionCode: 655360 });
  assert.deepEqual(fs.readdirSync(donnees).filter(n => n.startsWith("retro-switch2-")), [], "vue temporaire nettoyée");
  assert.equal(fs.readFileSync(path.join(base, "exefs", "main"), "utf8"), "exe");
  assert.equal(fs.readFileSync(path.join(version, "romfs", "donnees.bin"), "utf8"), "romfs");
});

test("Eden : la manette réglée dans un émulateur Switch sert aux autres de la famille", () => {
  const racineEmus = path.join(tmp, "famille-eden");
  const sw1 = path.join(racineEmus, "switch"), sw2 = path.join(racineEmus, "switch2-eden");
  fs.mkdirSync(path.join(sw1, "user", "config"), { recursive: true });
  const manette = { player_0_button_a: "engine:sdl,port:0,guid:030000005e040000ff02000000007801,button:0", player_0_connected: "true" };
  fs.writeFileSync(path.join(sw1, "user", "config", "retro-manette.json"), JSON.stringify(manette));
  const r = eden.reglerCommandes(sw2, true);
  assert.equal(r.manette, true);
  assert.match(fs.readFileSync(path.join(sw2, "user", "config", "qt-config.ini"), "utf8"), /player_0_button_a=.*engine:sdl/);
  // Pas encore détectée : la manette retenue reste prioritaire. Fritchii est de la même famille.
  assert.equal(eden.reglerCommandes(sw2, false).manette, true);
  assert.equal(eden.reglerCommandes(path.join(racineEmus, "switch2-fritchii"), true).manette, true);
});

// ---------- Recomps ----------
const Recomps = require("../recomps.js");
const tmpDossier = nom => fs.mkdtempSync(path.join(os.tmpdir(), "retro-" + nom + "-"));

test("recomps : le catalogue ne contient que des projets GitHub sains et des consoles connues", () => {
  const ids = new Set();
  for (const r of Recomps.CATALOGUE) {
    assert.match(r.id, /^[\w-]{1,80}$/); assert.ok(!ids.has(r.id), r.id); ids.add(r.id);
    assert.match(r.depot, /^[\w.-]+\/[\w.-]+$/);
    assert.ok(["nes", "snes", "n64", "gc", "wii", "wiiu", "switch", "switch2"].includes(r.console), r.console);
    if (r.exe) assert.equal(path.win32.basename(r.exe), r.exe);
    if (r.rom) { assert.equal(path.win32.basename(r.rom.fichier), r.rom.fichier); assert.match(r.rom.crc32, /^[0-9a-f]{8}$/); }
    for (const a of (r.disque && r.disque.arguments) || []) assert.doesNotMatch(a, /["'\s\\]|\.\./);
  }
  assert.ok(ids.size > 300);
});

test("recomps : le bon fichier Windows est choisi parmi ceux d'une publication", () => {
  const f = (name, size = 1) => ({ name, size, browser_download_url: "https://github.com/x/y/releases/download/v1/" + name });
  const choix = (...noms) => { const x = Recomps.choisirFichier(noms.map(n => f(n))); return x && x.name; };
  assert.equal(choix("Zelda64Recompiled-v1.2.2-Linux-X64.zip", "Zelda64Recompiled-v1.2.2-Windows.zip", "Zelda64Recompiled-v1.2.2-macos.zip"), "Zelda64Recompiled-v1.2.2-Windows.zip");
  assert.equal(choix("jeu-windows-arm64.zip", "jeu-windows-x64.zip", "jeu-windows-x64-pdb.zip"), "jeu-windows-x64.zip");
  assert.equal(choix("jeu-win64-update.zip", "jeu-win64.zip"), "jeu-win64.zip");
  assert.equal(choix("Source.zip", "jeu.AppImage", "jeu.apk"), null);
  assert.equal(Recomps.choisirFichier([f("..\\mal.zip"), { name: "bon.zip", size: 1, browser_download_url: "file:///c:/x.zip" }]), null);
});

test("recomps : un jeu du PC est reconnu par son nom, sans confondre les suites", () => {
  assert.ok(Recomps.memeJeu("The Legend of Zelda: Majora's Mask", "Legend of Zelda, The - Majora's Mask (USA) (Rev 1).z64"));
  assert.ok(Recomps.memeJeu("Pokémon Pokopia", "Pokopia BASE GAME"));
  assert.ok(Recomps.memeJeu("Mario Kart 8 Deluxe", "Mario Kart 8 Deluxe [0100152000022000][v0].nsp"));
  assert.ok(!Recomps.memeJeu("Mario Party", "Mario Party 2 (USA).z64"));
  assert.ok(!Recomps.memeJeu("Super Mario 64", "Super Mario Kart (USA).sfc"));
});

test("recomps : les disques et les arguments GameCube suivent la région", async () => {
  const d = tmpDossier("disque"), iso = path.join(d, "a.iso"), b = Buffer.alloc(64);
  b.write("GLMP01", 0, "latin1"); fs.writeFileSync(iso, b);
  const info = await Recomps.disqueGc(iso);
  assert.deepEqual(info, { code: "GLMP01", numero: 0, revision: 0 });
  const def = { codes: ["GLME01@0", "GLMP01@0"], formats: ["iso"], arguments: ["GLME01?--us-disc", "GLMP01?--pal-disc", "{disc}", "fullscreen?--fullscreen"], env: { PLEIN: "{fullscreen01}" } };
  assert.equal(Recomps.disqueConvient(def, info, iso), "oui");
  assert.equal(Recomps.disqueConvient({ ...def, formats: ["rvz"] }, info, iso), "format");
  assert.equal(Recomps.disqueConvient(def, { ...info, revision: 2 }, iso), "autre");
  assert.deepEqual(Recomps.argumentsDisque(def, iso, "GLMP01"), { args: ["--pal-disc", iso, "--fullscreen"], env: { PLEIN: "1" } });
  // Cartouche N64 lue dans les trois ordres d'octets
  const z = Buffer.alloc(64); z.writeUInt32BE(0x80371240, 0); z.write("ZS", 0x3c, "latin1");
  for (const [ext, f] of [["z64", x => x], ["v64", x => Buffer.from(x).swap16()], ["n64", x => Buffer.from(x).swap32()]]) {
    fs.writeFileSync(path.join(d, "a." + ext), f(z)); assert.equal(await Recomps.cartoucheN64(path.join(d, "a." + ext)), "ZS");
  }
});

// Un moteur branché sur un faux GitHub : rien n'est téléchargé pour de vrai.
function moteurDeTest(publications, contenu, copies = {}) {
  const racine = tmpDossier("recomps"), lances = [];
  const m = Recomps.creer({
    racine: path.join(racine, "recomps"), temp: racine, api: "https://api.test",
    json: async url => { const x = publications[url.replace("https://api.test/repos/", "")]; if (!x) throw new Error("404"); return x; },
    telecharger: async (url, vers, progression, _t, sha, signal) => { if (signal.aborted) throw new Error("Téléchargement arrêté"); progression({ recus: 1, total: 2 }); fs.writeFileSync(vers, url); },
    extraire: async (_a, vers) => { for (const [n, c] of Object.entries(contenu)) { fs.mkdirSync(path.dirname(path.join(vers, n)), { recursive: true }); fs.writeFileSync(path.join(vers, n), c); } },
    executer: async (exe, args, o) => { lances.push({ exe: path.basename(exe), args, env: o.env || {} }); },
    copies: c => copies[c] || [], jeux: c => (copies[c] || []).map(x => x.chemin),
  });
  return { m, lances, racine };
}

test("recomps : installation, copie du joueur posée, lancement direct, mise à jour sans perdre les sauvegardes", async () => {
  const r = Recomps.CATALOGUE.find(x => x.reglage === "snesrecomp"), d = tmpDossier("roms");
  // Une ROM de test dont l'empreinte remplace, le temps du test, celle du catalogue.
  const contenuRom = Buffer.alloc(2048, 7), avant = { ...r.rom };
  r.rom = { nom: "Jeu de test (USA)", fichier: avant.fichier, crc32: Recomps.crc32(contenuRom) };
  try {
    fs.writeFileSync(path.join(d, "renommé.smc"), Buffer.concat([Buffer.alloc(512), contenuRom])); // avec l'en-tête d'un ancien copieur
    const pub = v => ({ tag_name: v, assets: [{ name: "jeu-windows-x64.zip", size: 10, browser_download_url: "https://github.com/x/y/jeu.zip", digest: "sha256:" + "a".repeat(64) }] });
    const publications = { [r.depot + "/releases/latest"]: pub("v1") };
    const { m, lances } = moteurDeTest(publications, { "Projet/jeu.exe": "exe", "Projet/config.ini": "[Controller]\nSourceP1 = 1\n" }, { snes: [{ nom: "renommé.smc", chemin: path.join(d, "renommé.smc") }] });
    const etapes = [];
    const e = await m.installer(r.id, p => etapes.push(p.etape));
    assert.equal(e.installe, true); assert.equal(e.version, "v1"); assert.equal(e.verifie, true);
    assert.deepEqual([...new Set(etapes)], ["telecharger", "verifier", "extraire", "ranger", "preparer", "fini"]);
    const jeu = m.dossierJeu(r.id);
    assert.equal(Recomps.crc32(fs.readFileSync(path.join(jeu, r.rom.fichier))), r.rom.crc32); // en-tête retiré
    await m.lancer(r.id, { manette: true });
    assert.deepEqual(lances[0].args, ["--no-launcher"]);
    assert.match(fs.readFileSync(path.join(jeu, "config.ini"), "utf8"), /SourceP1 = 2/);
    // Sauvegarde créée par le jeu, réglage changé par le joueur : une mise à jour les garde.
    fs.mkdirSync(path.join(jeu, "saves")); fs.writeFileSync(path.join(jeu, "saves", "partie.srm"), "score");
    publications[r.depot + "/releases/latest"] = pub("v2");
    await m.installer(r.id, () => {});
    assert.equal(m.etat(r.id).version, "v2");
    assert.equal(fs.readFileSync(path.join(jeu, "saves", "partie.srm"), "utf8"), "score");
    assert.match(fs.readFileSync(path.join(jeu, "config.ini"), "utf8"), /SourceP1 = 2/);
    assert.deepEqual(m.ajoutes().find(x => x.id === r.id).fichiers.map(f => f.rel), ["saves/partie.srm"]);
    assert.deepEqual((await m.correspondances())["snes:renommé.smc"], Recomps.CATALOGUE.filter(x => x.rom && x.rom.crc32 === r.rom.crc32).map(x => x.id));
  } finally { r.rom = avant; }
});

test("recomps : Longshot vient de sa propre forge, toujours avec une empreinte", async () => {
  const r = Recomps.PAR_ID.get("longshot"), base = `${r.forge}/${r.depot}/releases/download/v9.0.0/`, nom = "LongshotLauncher-v9.0.0-windows-x64.exe", bonne = "a".repeat(64);
  const asset = (n, u = base) => ({ name: n, size: 10, browser_download_url: u + n });
  const essai = async (assets, sommes) => {
    const recu = [], racine = tmpDossier("longshot"), lances = [];
    const m = Recomps.creer({
      racine: path.join(racine, "recomps"), temp: racine, api: "https://api.test", copies: () => [], jeux: () => [], extraire: async () => assert.fail("rien à extraire"),
      json: async url => { assert.equal(url, `${r.forge}/api/v1/repos/${r.depot}/releases/latest`); if (!assets) throw new Error("403"); return { tag_name: "v9.0.0", assets }; },
      texte: async () => sommes,
      telecharger: async (url, vers, _p, _t, sha) => { recu.push({ url, sha }); fs.writeFileSync(vers, "x"); },
      executer: async exe => { lances.push(path.basename(exe)); },
    });
    const e = await m.installer("longshot", () => {});
    const c = await m.commande("longshot"); await m.lancer("longshot");
    return { ...recu[0], version: e.version, verifie: e.verifie, aide: c.aide, lance: lances[0], page: m.tout().recomps.find(x => x.id === "longshot").page };
  };
  const autres = [asset("LongshotLauncher-v9.0.0-windows-x64-portable.zip"), asset("LongshotLauncher-v9.0.0-windows-x64-setup.exe"), asset("SHA256SUMS")];
  const x = await essai([...autres, asset(nom)], `${"b".repeat(64)}  LongshotLauncher-v9.0.0-windows-x64-setup.exe\n${bonne}  ${nom}\n`);
  assert.deepEqual([x.url, x.sha, x.version, x.verifie, x.lance], [base + nom, bonne, "v9.0.0", true, "LongshotLauncher.exe"]);
  assert.match(x.aide, /Run portable/); assert.equal(x.page, "https://git.magicbean.dev/MagicBeanDev/Longshot");
  // Forge muette, empreinte absente, ou fichier hébergé ailleurs : la version connue, jamais un fichier non vérifié.
  for (const [a, s] of [[null, ""], [[...autres, asset(nom)], "rien"], [[...autres, asset(nom, "https://ailleurs.test/")], `${bonne}  ${nom}`]]) {
    const y = await essai(a, s); assert.deepEqual([y.url, y.sha, y.version], [r.secours.url, r.secours.sha256, r.secours.version]);
  }
  assert.match(r.secours.nom, new RegExp(r.fichier)); assert.match(r.secours.sha256, /^[0-9a-f]{64}$/);
});

test("recomps : sans copie, ou avec une mauvaise copie, le message dit ce qu'il faut", async () => {
  const r = Recomps.CATALOGUE.find(x => x.reglage === "nesrecomp"), d = tmpDossier("nes");
  const { m } = moteurDeTest({ [r.depot + "/releases"]: null, [r.depot + "/releases?per_page=15"]: [{ tag_name: "pre1", assets: [{ name: "jeu-win64.zip", size: 1, browser_download_url: "https://github.com/x/y/jeu.zip" }] }] }, { "jeu.exe": "x" });
  await m.installer(r.id, () => {}); // seulement une préversion publiée : elle est prise
  assert.equal(m.etat(r.id).version, "pre1"); assert.equal(m.etat(r.id).verifie, false);
  await assert.rejects(m.lancer(r.id), e => e.message.includes(r.rom.nom));
  fs.writeFileSync(path.join(d, "faux.nes"), Buffer.concat([Buffer.from("NES\x1a", "latin1"), Buffer.alloc(100)]));
  await assert.rejects(m.donnerCopie(r.id, path.join(d, "faux.nes")), /pas la version attendue/);
  assert.throws(() => m.installer("inconnue", () => {}), /inconnue/);
});

// ---------- Copies de sécurité ----------
test("sauvegardes : copier, puis remettre une copie sans rien perdre", async () => {
  const d = tmpDossier("sauvegardes"), psp = path.join(d, "psp"), jeu = path.join(psp, "memstick", "PSP", "SAVEDATA", "ULUS1");
  fs.mkdirSync(jeu, { recursive: true }); fs.writeFileSync(path.join(jeu, "DATA.BIN"), "niveau 3");
  const x360 = path.join(d, "x360"); fs.mkdirSync(path.join(x360, "content", "E03", "4D5", "00000001", "s1"), { recursive: true }); fs.mkdirSync(path.join(x360, "content", "000", "4D5", "00000002"), { recursive: true });
  fs.writeFileSync(path.join(x360, "content", "E03", "4D5", "00000001", "s1", "save.dat"), "x"); fs.writeFileSync(path.join(x360, "content", "000", "4D5", "00000002", "dlc.pak"), "gros");
  const s = require("../sauvegardes.js").creer({ racine: path.join(d, "copies"), dossierEmulateur: c => ({ psp, x360 })[c] || null, appData: null });
  const e = await s.etat();
  assert.deepEqual(e.sources.map(x => [x.id, x.nombre]), [["psp", 1], ["x360", 1]]); // le contenu téléchargé n'est pas pris
  const internes = [{ base: "retro-salon", magasin: "sauvegardes", id: "nes:Jeu.nes|1", nom: "Jeu", donnees: new Uint8Array([1, 2, 3]) }];
  const c = await s.copier(internes);
  assert.equal(c.sources.length, 3);
  fs.writeFileSync(path.join(jeu, "DATA.BIN"), "niveau 9");
  const r = await s.remettre(c.nom, internes);
  assert.equal(fs.readFileSync(path.join(jeu, "DATA.BIN"), "utf8"), "niveau 3");
  assert.deepEqual([...r.internes[0].donnees], [1, 2, 3]); assert.equal(r.internes[0].id, "nes:Jeu.nes|1");
  assert.equal(fs.readFileSync(path.join(d, "copies", r.avant, "psp", "memstick", "PSP", "SAVEDATA", "ULUS1", "DATA.BIN"), "utf8"), "niveau 9");
  await assert.rejects(s.remettre("../psp"), /inconnue/);
  assert.equal((await s.etat()).copies.length, 2);
});

test("recomps : le programme du jeu est trouvé au milieu des outils et des versions par région", () => {
  const essai = (r, ...noms) => { const d = tmpDossier("exe"); for (const n of noms) { fs.mkdirSync(path.dirname(path.join(d, n)), { recursive: true }); fs.writeFileSync(path.join(d, n), "x"); } const e = Recomps.trouverExe(d, r); return e && path.relative(d, e).replaceAll("\\", "/"); };
  assert.equal(essai({ projet: "Port 007", depot: "a/port-pc", jeu: "Agent" }, "p/ge.jpn.x86_64.exe", "p/ge.pal.x86_64.exe", "p/ge.x86_64.exe", "p/prepare/ge-convert.exe"), "p/ge.x86_64.exe");
  assert.equal(essai({ projet: "Jeu Recomp", depot: "a/JeuRecomp", jeu: "Jeu" }, "JeuRecomp.exe", "python/python.exe", "tools/N64Recomp.exe", "jeu-updater.exe"), "JeuRecomp.exe");
  assert.equal(essai({ projet: "Rien", depot: "a/rien", jeu: "Rien" }, "python/python.exe", "lisez-moi.txt"), null);
});

// ---------- Mises à jour ----------
test("mises à jour : un testeur prend la plus récente des deux listes, et la version normale remplace la version de test", () => {
  const V = require("../versions.js");
  const ordre = ["0.8.14", "0.9.0-borne.1", "0.9.0-borne.2", "0.9.0-borne.10", "0.9.0", "0.9.1-borne.1", "0.10.0"];
  for (let i = 0; i < ordre.length; i++) for (let j = 0; j < ordre.length; j++) assert.equal(V.comparer(ordre[i], ordre[j]), Math.sign(i - j), ordre[i] + " / " + ordre[j]);
  assert.ok(V.estEssai("0.9.0-borne.2")); assert.ok(!V.estEssai("0.9.0"));
  assert.equal(V.versionDuYml("version: 0.9.0-borne.2\nfiles:\n  - url: Retro.exe\n"), "0.9.0-borne.2");
  assert.equal(V.versionDuYml("<html>Not Found</html>"), null);
  const publique = v => ({ url: "publique", version: v }), essai = v => ({ url: "essai", version: v });
  assert.equal(V.plusRecente([publique("0.8.14"), essai("0.9.0-borne.2")]).url, "essai");
  assert.equal(V.plusRecente([publique("0.9.0"), essai("0.9.0-borne.2")]).url, "publique");
  assert.equal(V.plusRecente([publique("0.8.14"), essai(null)]).url, "publique");
  assert.equal(V.plusRecente([]), null);
});

test("Switch 2 : Fritchii et Recompia sont proposés, et un mod Switch 2 (0400…) est reconnu", () => {
  const e = fs.readFileSync(path.join(import.meta.dirname, "..", "emulateurs.js"), "utf8"), j = fs.readFileSync(path.join(import.meta.dirname, "..", "pages", "jeux.js"), "utf8");
  const pont = fs.readFileSync(path.join(import.meta.dirname, "..", "preload.js"), "utf8"), principal = fs.readFileSync(path.join(import.meta.dirname, "..", "main.js"), "utf8");
  for (const id of ["switch2-fritchii", "switch2-recompia"]) {
    assert.ok(e.includes(`"${id}": {`), id + " installable"); assert.ok(j.includes(`"${id}":`), id + " au choix"); assert.ok(principal.includes(`"${id}"`), id + " lançable");
  }
  assert.match(pont, /eglantine\|eden\|fritchii\|recompia/);
  assert.match(e, /ID_JEU = \/\^\(\?:0100\|0400\)/);
});
