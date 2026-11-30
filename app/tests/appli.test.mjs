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
  eden.reglerCommandes(dir, false);
  assert.match(fs.readFileSync(f, "utf8"), /player_0_button_a="code:16777220/);
  eden.reglerCommandes(dir, true);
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
  // Sans manette branchée : profil clavier/souris, comme avant.
  assert.equal(eden.reglerCommandes(sw2, false).manette, false);
});

test("Eden NX2 : prend le build en préversion le plus récent (PGO), pas la vieille v1.0.0", async () => {
  const Module = require("node:module");
  const charger = Module._load;
  const donnees = path.join(tmp, "donnees-eden-nx2");
  const ici = require.resolve(path.join(racine, "emulateurs.js"));
  delete require.cache[ici];
  const sha = "sha256:" + "b".repeat(64);
  const asset = name => ({ name, size: 10, digest: sha, browser_download_url: "https://github.com/eden-nx2/eden-nx2/releases/download/x/" + name });
  const reponses = {
    "https://api.github.com/repos/eden-nx2/eden-nx2/releases?per_page=15": [
      { tag_name: "build-5", prerelease: true, assets: [asset("eden-windows-x86_64.zip"), asset("eden-windows-x86_64-pgo.zip"), asset("eden-linux-x86_64.AppImage")] },
      { tag_name: "v1.0.0", prerelease: false, assets: [asset("eden-windows-x86_64.zip")] },
    ],
  };
  const net = { fetch: async url => ({ ok: url in reponses, status: 404, json: async () => reponses[url] }) };
  Module._load = function (r, ...a) { return r === "electron" ? { app: { getPath: () => donnees }, net } : charger.call(this, r, ...a); };
  let emulateurs;
  try { emulateurs = require(ici); } finally { Module._load = charger; delete require.cache[ici]; }
  const e = emulateurs.EMULATEURS["switch2-eden"];
  assert.equal(e.fallbackCpu, true);
  let s = await e.source();
  assert.equal(s.version, "build-5");
  assert.equal(s.nom, "eden-windows-x86_64-pgo.zip");
  // Processeur trop ancien pour la version PGO : la version standard.
  fs.mkdirSync(path.join(donnees, "emulateurs", "switch2-eden"), { recursive: true });
  fs.writeFileSync(path.join(donnees, "emulateurs", "switch2-eden", "processeur-ancien.txt"), "x");
  s = await e.source();
  assert.equal(s.nom, "eden-windows-x86_64.zip");
});

// ---------- Réglages automatiques selon le PC ----------
const auto = require(path.join(racine, "reglages-auto.js"));
test("réglages auto : niveau du PC et profil par émulateur", () => {
  assert.equal(auto.niveau({ vramGo: 12, ramGo: 32 }), "fort");
  assert.equal(auto.niveau({ vramGo: 6, ramGo: 16 }), "moyen");
  assert.equal(auto.niveau({ vramGo: 2, ramGo: 16 }), "faible");
  assert.equal(auto.niveau({ gpu: "intel", integre: true, ramGo: 16 }), "faible");
  assert.equal(auto.niveau({ vramGo: 12, ramGo: 8 }), "faible");
  assert.equal(auto.profil("switch", { vramGo: 12, ramGo: 32 }).sections.Renderer.resolution_setup, auto.RESOLUTION.x2);
  assert.equal(auto.profil("switch", { vramGo: 2, ramGo: 16 }).sections.Renderer.resolution_setup, auto.RESOLUTION.x1);
  // Switch 2 sur PC fort : on laisse la définition de l'émulateur.
  assert.equal(auto.profil("switch2-eden", { vramGo: 12, ramGo: 32 }).sections.Renderer.resolution_setup, undefined);
  assert.equal(auto.profil("switch2-eglantine", { vramGo: 6, ramGo: 16 }).sections.Renderer.resolution_setup, auto.RESOLUTION.x1);
});

test("réglages auto : ne remplace jamais un réglage changé par le joueur", () => {
  const dir = path.join(tmp, "auto-eden");
  const ini = path.join(dir, "user", "config", "qt-config.ini");
  fs.mkdirSync(path.dirname(ini), { recursive: true });
  fs.writeFileSync(ini, [
    "[Renderer]",
    "resolution_setup\\default=false", "resolution_setup=5",          // le joueur a choisi ×3
    "use_asynchronous_shaders\\default=true", "use_asynchronous_shaders=false",
    "[Controls]", "player_0_button_a=\"engine:keyboard,code:67\"",
  ].join("\n"));
  const r = auto.appliquer(dir, "switch", { vramGo: 12, ramGo: 32 });
  const t = fs.readFileSync(ini, "utf8");
  assert.match(t, /^resolution_setup=5$/m, "le choix du joueur reste");
  assert.match(t, /^use_asynchronous_shaders=true$/m);
  assert.match(t, /^backend=1$/m);
  assert.match(t, /player_0_button_a=/, "les autres sections restent");
  assert.ok(r.changes.includes("use_asynchronous_shaders"));
  // Rétro peut ensuite faire évoluer ce qu'il a lui-même posé…
  const r2 = auto.appliquer(dir, "switch", { vramGo: 6, ramGo: 16 });
  assert.equal(r2.changes.length, 0);
  // …mais si le joueur change un de ces réglages ensuite, c'est le sien qui reste.
  fs.writeFileSync(ini, fs.readFileSync(ini, "utf8").replace(/^use_asynchronous_shaders=true$/m, "use_asynchronous_shaders=false"));
  auto.appliquer(dir, "switch", { vramGo: 12, ramGo: 32 });
  assert.match(fs.readFileSync(ini, "utf8"), /^use_asynchronous_shaders=false$/m);
});
