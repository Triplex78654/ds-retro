// Lance la vraie appli Rétro (Electron) en mode démonstration, parcourt ses pages, vérifie qu'il n'y a pas
// d'erreur dans la console et prend des captures d'écran.
//   cd app && node tests/captures.mjs [dossier-des-captures]
// Mode démo : données et dossiers de jeux dans un dossier temporaire, aucune recherche sur le PC.
// Les jeux de démonstration sont des fichiers vides aux noms de jeux libres (homebrew) ou inventés.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ici = path.dirname(fileURLToPath(import.meta.url));
const appli = path.resolve(ici, "..");
const sortie = path.resolve(process.argv[2] || path.join(appli, "captures"));
const PORT_DEBUG = 9333, ORIGINE = "http://127.0.0.1:53135";
fs.mkdirSync(sortie, { recursive: true });

// ---------- Jeux de démonstration ----------
const demo = fs.mkdtempSync(path.join(os.tmpdir(), "retro-demo-"));
const JEUX = {
  NES: ["Alter Ego.nes", "Blade Buster.nes", "Super Tilt Bro.nes", "Nebs n Debs.nes", "Lan Master.nes"],
  "Super Nintendo": ["Demo Plateformes.sfc", "Demo Course.sfc"],
  "Nintendo 64": ["Demo Aventure 3D.z64"],
  PlayStation: ["Demo Course PS1.chd"],
  "3DS": ["Demo Puzzle.cci"],
  PSP: ["Demo Rythme.iso"],
};
for (const [dossier, noms] of Object.entries(JEUX)) {
  const d = path.join(demo, "documents", "Rétro", dossier);
  fs.mkdirSync(d, { recursive: true });
  noms.forEach((n, i) => fs.writeFileSync(path.join(d, n), Buffer.alloc(40960 * (i + 1))));
}
// Nintendo 64 : seulement un en-tête avec un code de cartouche, pour vérifier que la bonne recomp est proposée.
const entete = Buffer.alloc(4096); entete.writeUInt32BE(0x80371240, 0); entete.write("ZS", 0x3c, "latin1");
fs.writeFileSync(path.join(demo, "documents", "Rétro", "Nintendo 64", "Demo Aventure 3D.z64"), entete);
// Une sauvegarde de console externe, pour la copie de sécurité (données d'Azahar, rangées à part en mode démo).
const sauve3ds = path.join(demo, "appdata", "Azahar", "sdmc", "Nintendo 3DS", "0", "0", "title", "00040000", "1", "data", "00000001");
fs.mkdirSync(sauve3ds, { recursive: true }); fs.writeFileSync(path.join(sauve3ds, "partie.dat"), "niveau 3");
// Faux GitHub : une publication dont l'archive contient un petit programme, avec sa vraie empreinte.
const fauxProjet = fs.mkdtempSync(path.join(os.tmpdir(), "retro-projet-"));
fs.writeFileSync(path.join(fauxProjet, "Demo.exe"), "#!/bin/sh\nsleep 5\n", { mode: 0o755 });
execFileSync(createRequire(import.meta.url)("7zip-bin").path7za, ["a", "-tzip", path.join(fauxProjet, "projet-windows-x64.zip"), path.join(fauxProjet, "Demo.exe")]);
const archive = fs.readFileSync(path.join(fauxProjet, "projet-windows-x64.zip"));
const fauxGithub = http.createServer((q, rep) => {
  if (q.url.endsWith(".zip")) { rep.writeHead(200, { "content-length": archive.length }); rep.write(archive.subarray(0, 100)); return setTimeout(() => rep.end(archive.subarray(100)), 2500); }
  rep.setHeader("content-type", "application/json");
  rep.end(JSON.stringify({ tag_name: "v1.0", assets: [{ name: "projet-windows-x64.zip", size: archive.length, digest: "sha256:" + createHash("sha256").update(archive).digest("hex"), browser_download_url: `http://127.0.0.1:${fauxGithub.address().port}/projet-windows-x64.zip` }] }));
});
await new Promise(ok => fauxGithub.listen(0, "127.0.0.1", ok));
// Console DS : un vrai jeu libre du catalogue et la ROM GBA des tests, pour vérifier qu'ils se lancent.
const dossierDs = path.join(demo, "documents", "Rétro", "DS");
fs.mkdirSync(dossierDs, { recursive: true });
fs.copyFileSync(path.join(appli, "..", "catalogue", "SpaceImpaktoDS.nds"), path.join(dossierDs, "SpaceImpaktoDS.nds"));
fs.copyFileSync(path.join(appli, "..", "tests", "roms", "test-rouge.gba"), path.join(dossierDs, "Test rouge.gba"));
// NES : la ROM de test des tests de bout en bout, pour vérifier que les touches réglées arrivent bien au jeu.
fs.copyFileSync(path.join(appli, "..", "tests", "roms", "test-rouge.nes"), path.join(demo, "documents", "Rétro", "NES", "Test rouge.nes"));

execFileSync(process.execPath, ["preparer.mjs"], { cwd: appli, stdio: "inherit" });
const electron = createRequire(import.meta.url)(path.join(appli, "node_modules", "electron"));
const app = spawn(electron, [...(process.platform === "linux" ? ["--no-sandbox"] : []), ...(process.platform === "linux" || process.env.CI ? ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] : []), "--remote-debugging-port=" + PORT_DEBUG, "."], { cwd: appli, env: { ...process.env, RETRO_DEMO: demo, RETRO_GITHUB_API: `http://127.0.0.1:${fauxGithub.address().port}` }, stdio: "inherit" });
const fin = code => { fauxGithub.close(); try { app.kill(); } catch (e) {} setTimeout(() => { try { fs.rmSync(demo, { recursive: true, force: true }); } catch (e) {} process.exit(code); }, 800); };
const pause = ms => new Promise(ok => setTimeout(ok, ms));

// ---------- Protocole de débogage de Chromium ----------
let cible = null;
for (let i = 0; i < 60 && !cible; i++) {
  await pause(500);
  try { cible = (await (await fetch(`http://127.0.0.1:${PORT_DEBUG}/json/list`)).json()).find(t => t.type === "page" && t.url.startsWith(ORIGINE)); } catch (e) {}
}
if (!cible) { console.error("L'appli n'a pas démarré."); fin(1); }
const ws = new WebSocket(cible.webSocketDebuggerUrl);
await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
let n = 0;
const attentes = new Map(), ecouteurs = [];
ws.onmessage = m => {
  const d = JSON.parse(m.data);
  if (d.id && attentes.has(d.id)) { const [ok, ko] = attentes.get(d.id); attentes.delete(d.id); d.error ? ko(new Error(d.error.message)) : ok(d.result); }
  else ecouteurs.forEach(f => f(d));
};
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++n; attentes.set(id, [ok, ko]); ws.send(JSON.stringify({ id, method, params })); });
const erreurs = [];
ecouteurs.push(d => {
  if (d.method === "Runtime.exceptionThrown") erreurs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") erreurs.push(d.params.args.map(a => a.value ?? a.description).join(" "));
  if (d.method === "Log.entryAdded" && d.params.entry.level === "error") erreurs.push(d.params.entry.text + " " + (d.params.entry.url || ""));
});
await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Log.enable");
const evaluer = async code => {
  // Le bloc { } garde les const de chaque essai à part ; la valeur rendue est celle de la dernière instruction.
  const r = await cdp("Runtime.evaluate", { expression: "{" + code + "\n}", returnByValue: true });
  if (r.exceptionDetails) throw new Error("Évaluation : " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
};
async function aller(page) {
  const charge = new Promise(ok => { const f = d => { if (d.method === "Page.loadEventFired") { ecouteurs.splice(ecouteurs.indexOf(f), 1); ok(); } }; ecouteurs.push(f); });
  await cdp("Page.navigate", { url: ORIGINE + "/" + page });
  await charge; await pause(900);
}
async function taille(width, height) { await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }); }
async function capture(nom) {
  const { data } = await cdp("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(sortie, nom + ".png"), Buffer.from(data, "base64"));
  console.log("capture", nom);
}
const verifier = (condition, message) => { if (!condition) { erreurs.push("Vérification : " + message); console.error("✗", message); } else console.log("✓", message); };

try {
  await taille(1440, 900);
  const plaque = () => evaluer("document.getElementById('plaque-nom').textContent + '|' + document.getElementById('plaque-detail').textContent");
  const rubrique = async id => { await evaluer(`Borne.aller(${JSON.stringify(id)}); true`); await pause(700); };
  const console_ = async id => { await evaluer(`const s = document.getElementById('plaque'), i = Borne.etat().choix.findIndex(x => x.id === ${JSON.stringify(id)}); s.value = i; s.dispatchEvent(new Event('change')); true`); await pause(300); };
  const jeton = async nom => { await evaluer(`[...document.querySelectorAll('.jeton')].find(b => b.querySelector('.nom span').textContent === ${JSON.stringify(nom)}).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); true`); await pause(250); };
  await aller("accueil.html");
  verifier(await plaque() === "Tous tes jeux|14 jeux", "la borne montre les 14 jeux du PC (DS compris)");
  verifier(await evaluer("Borne.etat().choix.find(x => x.id === 'nes').detail") === "6 jeux", "la borne compte les jeux NES du dossier");
  // Historique de démonstration : quelques lancements, favoris et parties.
  await evaluer(`localStorage.setItem("retro-recents", JSON.stringify([
    { cle: "nes:Super Tilt Bro.nes", console: "nes", nom: "Super Tilt Bro.nes", date: Date.now() - 3e5 },
    { cle: "snes:Demo Plateformes.sfc", console: "snes", nom: "Demo Plateformes.sfc", date: Date.now() - 7.2e6 },
    { cle: "nes:Alter Ego.nes", console: "nes", nom: "Alter Ego.nes", date: Date.now() - 9e7 }]));
    localStorage.setItem("retro-favoris", JSON.stringify(["nes:Alter Ego.nes", "n64:Demo Aventure 3D.z64"]));
    localStorage.setItem("retro-parties", JSON.stringify({ "nes:Super Tilt Bro.nes": [{ date: Date.now() - 3e5, duree: 42 * 6e4 }, { date: Date.now() - 9e7, duree: 95 * 6e4 }, { date: Date.now() - 27e7, duree: 12 * 6e4 }] })); true`);
  await aller("accueil.html");
  verifier(await evaluer("document.querySelector('.jeton .nom span').textContent") === "Super Tilt Bro", "le dernier jeu lancé est le premier bouton");
  verifier(await evaluer("[...document.querySelectorAll('#droite .scores .valeur')].map(e => e.textContent).join()") === "42 min,1 h 35,12 min", "le tableau montre la durée des parties");
  await evaluer("Borne.montrerMaj({ phase: 'disponible', nouvelle: '9.9.9' }); true");
  verifier(await evaluer("!document.getElementById('maj').hidden && document.getElementById('maj').textContent === 'Mettre à jour Rétro'"), "le bouton de mise à jour est sur l'enseigne");
  await capture("borne-jeux");
  await taille(800, 600); await capture("borne-maj-800"); await taille(1440, 900);
  await evaluer("Borne.montrerMaj({ phase: 'a-jour', version: '0.0.0' }); true"); await capture("borne-a-jour");
  await console_("favoris");
  verifier(await evaluer("document.querySelectorAll('.jeton').length") === 2, "le levier ouvre les favoris");
  await evaluer("const q = document.getElementById('q'); q.value = 'demo'; q.dispatchEvent(new Event('input')); true");
  verifier(await evaluer("document.querySelectorAll('.jeton').length") === 6, "la recherche filtre instantanément");
  await evaluer("const q = document.getElementById('q'); q.value = ''; q.dispatchEvent(new Event('input')); true");
  // Clavier : les flèches passent d'un bouton à l'autre et l'écran suit.
  await console_("nes");
  await evaluer("document.querySelector('.jeton').focus(); true");
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "ArrowRight", key: "ArrowRight", windowsVirtualKeyCode: 39 });
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "ArrowRight", key: "ArrowRight", windowsVirtualKeyCode: 39 });
  await pause(200);
  verifier(await evaluer("document.activeElement === document.querySelectorAll('.jeton')[1] && document.querySelector('#gauche h2').textContent === document.activeElement.querySelector('.nom span').textContent"), "les flèches choisissent un jeu et l'écran suit");
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "PageDown", key: "PageDown", windowsVirtualKeyCode: 34 });
  await pause(300);
  verifier(!(await plaque()).startsWith("NES"), "Page suivante change de console");
  await console_("xbox");
  verifier(await evaluer("document.querySelector('#gauche h2').textContent") === "Insère un jeu", "une console vide dit où mettre les jeux");
  await capture("borne-console-vide");

  // Recomps : le jeu N64 est reconnu par son code, la recomp s'installe depuis le faux GitHub, puis se lance.
  await console_("n64"); await jeton("Demo Aventure 3D"); await pause(600);
  verifier(await evaluer("[...document.querySelectorAll('#gauche .touche')].some(b => b.textContent === 'Recomp')"), "un jeu reconnu propose sa recomp");
  await evaluer("[...document.querySelectorAll('#gauche .touche')].find(b => b.textContent === 'Recomp').click(); true"); await pause(200);
  verifier(await evaluer("document.getElementById('gros').textContent") === "Installer", "la recomp pas encore installée propose « Installer »");
  await capture("borne-jeu-recomp");
  await evaluer("document.getElementById('gros').click(); true"); await pause(900);
  verifier(await evaluer("Borne.active() === 'recomps' && document.getElementById('boite').open && /github\\.com/.test(document.getElementById('boite').textContent)"), "l'installation demande d'abord, avec l'adresse du projet");
  await capture("borne-recomp-question");
  await evaluer("document.querySelector('#boite .oui').click(); true"); await pause(1500);
  verifier(await evaluer("/Niveau 1 sur 5/.test(document.getElementById('gauche').textContent)"), "le chargement avance par niveaux");
  await capture("borne-recomp-chargement");
  await pause(4000);
  verifier(await evaluer("document.getElementById('gros').textContent === 'Jouer' && /fichier vérifié/.test(document.getElementById('droite').textContent)"), "la recomp est prête et son fichier vérifié");
  await capture("borne-recomp-prete");
  await rubrique("recomps"); await console_("switch");
  verifier(await evaluer("document.querySelectorAll('.jeton').length") > 50, "les recomps Switch sont listées");
  await capture("borne-recomps-switch");
  await console_("gc"); await jeton("Luigi's Mansion");
  verifier(await evaluer("document.getElementById('gros').textContent") === "Montrer ma copie", "sans copie, la borne demande de la montrer");

  // Sauvegardes : copie, puis retour à la copie.
  await rubrique("sauvegardes"); await pause(500);
  verifier(await evaluer("document.querySelectorAll('.jeton').length") === 1, "les sauvegardes de la 3DS sont trouvées");
  await evaluer("document.getElementById('gros').click(); true"); await pause(1200);
  const copies = path.join(demo, "documents", "Rétro", "Sauvegardes");
  verifier(fs.existsSync(copies) && fs.readdirSync(copies).length === 1 && await evaluer("document.querySelectorAll('#droite .scores li').length") === 1, "la copie de sécurité est faite et listée");
  await capture("borne-sauvegardes");
  fs.writeFileSync(path.join(sauve3ds, "partie.dat"), "perdu");
  await evaluer("document.querySelector('#droite .scores .touche').click(); true"); await pause(300);
  await evaluer("document.querySelector('#boite .oui').click(); true"); await pause(1500);
  verifier(fs.readFileSync(path.join(sauve3ds, "partie.dat"), "utf8") === "niveau 3" && fs.readdirSync(copies).length === 2, "remettre une copie rend la partie, après une copie de plus");

  await rubrique("manettes"); await capture("borne-manettes");
  verifier(await evaluer("Boolean(document.querySelector('.manette-dessin'))"), "la manette est dessinée à l'écran");
  // Manette simulée : le dessin s'allume, RB / LB changent de rubrique, RT de console, la croix de bouton, A valide.
  await evaluer(`window.__m = { id: "Xbox 360 Controller (XInput STANDARD GAMEPAD)", index: 0, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [__m]; document.hasFocus = () => true; dispatchEvent(new Event("gamepadconnected")); true`);
  await pause(200);
  const presser = async i => { await evaluer(`__m.buttons[${i}].pressed = true; true`); await pause(120); const allume = await evaluer(`Boolean(document.querySelector('.manette-dessin [data-b="${i}"].appuye'))`); await evaluer(`__m.buttons[${i}].pressed = false; true`); await pause(250); return allume; };
  verifier(await presser(2) && (await evaluer("document.getElementById('manette-etat').textContent")) === "Manette Xbox branchée", "la manette est reconnue et ses boutons s'allument");
  await capture("borne-manette-branchee");
  await presser(5); verifier(await evaluer("Borne.active()") === "emulateurs", "RB passe à la rubrique suivante");
  await presser(4); await presser(4); await presser(4); verifier(await evaluer("Borne.active()") === "recomps", "LB revient en arrière");
  const consoleAvant = await plaque(); await presser(7); verifier(await plaque() !== consoleAvant, "RT change de console");
  await evaluer("document.querySelector('.jeton').focus(); true"); await presser(15);
  verifier(await evaluer("document.querySelectorAll('.jeton')[1].getAttribute('aria-pressed')") === "true", "la croix choisit le bouton voisin");
  await presser(0); verifier(await evaluer("document.getElementById('boite').open"), "A valide (ici, la question avant d'installer)");
  await presser(1); verifier(!(await evaluer("document.getElementById('boite').open")), "B referme la question");
  await evaluer("delete navigator.getGamepads; delete document.hasFocus; dispatchEvent(new Event('gamepaddisconnected')); true");

  await rubrique("emulateurs"); await jeton("PCSX2"); await capture("borne-emulateurs");
  verifier(await evaluer("document.querySelectorAll('.jeton').length") === 13, "les 13 émulateurs sont listés");
  await rubrique("jeux");

  // Console DS : catalogue comme les autres consoles, puis la fiche lance le jeu dans la console DS.
  await aller("salon.html?console=ds");
  verifier(await evaluer("[...document.querySelectorAll('#jeux .carte .titre-jeu > span')].map(n => n.textContent).sort().join(',')") === "SpaceImpaktoDS,Test rouge", "le catalogue DS liste les jeux DS / GBA du PC");
  await capture("catalogue-ds");
  await aller("salon.html?console=ds&jeu=" + encodeURIComponent("Test rouge.gba"));
  verifier(await evaluer("document.getElementById('fiche').open"), "la fiche d'un jeu DS s'ouvre");
  const versDs = new Promise(ok => { const f = d => { if (d.method === "Page.loadEventFired") { ecouteurs.splice(ecouteurs.indexOf(f), 1); ok(); } }; ecouteurs.push(f); });
  await evaluer("document.getElementById('fiche-lancer').click(); true");
  await versDs; await pause(6000);
  verifier(await evaluer("location.pathname === '/index.html' && document.body.classList.contains('mode-gba') && !document.body.classList.contains('chargement') && !document.getElementById('erreur').textContent"), "« Lancer le jeu » démarre le jeu GBA dans la console DS");
  await capture("console-ds-en-jeu");
  await aller("index.html");
  verifier(await evaluer("[...document.querySelectorAll('#grille .cart .nom')].map(n => n.textContent).sort().join(',')") === "SpaceImpaktoDS,Test rouge", "la console DS montre aussi les jeux du PC");

  await aller("salon.html?console=nes");
  verifier(await evaluer("document.querySelectorAll('#jeux .carte').length") === 6, "le catalogue NES liste ses jeux");
  await capture("console-nes");
  await aller("salon.html?console=nes&jeu=" + encodeURIComponent("Alter Ego.nes"));
  verifier(await evaluer("document.getElementById('fiche').open && document.getElementById('fiche-titre').textContent === 'Alter Ego'"), "la fiche du jeu s'ouvre depuis un lien");
  verifier(await evaluer("document.getElementById('fiche-favori').getAttribute('aria-pressed')") === "true", "la fiche montre le favori");
  await capture("fiche-jeu");
  await evaluer("document.getElementById('fiche-favori').click(); true");
  verifier(await evaluer("!JSON.parse(localStorage.getItem('retro-favoris')).includes('nes:Alter Ego.nes')"), "le bouton favori enregistre le choix");
  await evaluer("document.getElementById('fiche-favori').click(); true");

  await aller("salon.html?console=3ds");
  await pause(600);
  await capture("console-3ds");

  // Commandes : on règle « A » de la NES sur une autre touche, puis on vérifie que le jeu la reçoit.
  const touche = async (code, key) => { for (const type of ["keyDown", "keyUp"]) await cdp("Input.dispatchKeyEvent", { type, code, key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }); };
  await aller("reglages.html");
  await evaluer("const d = [...document.querySelectorAll('#liste-commandes details')].find(x => x.querySelector('summary').textContent.startsWith('NES')); d.open = true; d.querySelector('[data-cle=\"a:clavier\"]').click(); true");
  await touche("KeyP", "p");
  verifier(JSON.parse(await evaluer("localStorage.getItem('retro-commandes')")).nes.a.clavier.join() === "KeyP", "Réglages › Commandes enregistre la nouvelle touche");
  await evaluer("document.querySelector('#commandes').scrollIntoView(); true");
  await capture("reglages-commandes");
  await aller("salon.html?console=nes&jeu=" + encodeURIComponent("Test rouge.nes"));
  await evaluer("document.getElementById('fiche-lancer').click(); true");
  await pause(7000);
  await evaluer("window.__entrees = []; const gm = EJS_emulator.gameManager, s = gm.simulateInput.bind(gm); gm.simulateInput = (j, i, v) => { __entrees.push([j, i, v]); return s(j, i, v); }; true");
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyP", key: "p", windowsVirtualKeyCode: 80 });
  await pause(300);
  verifier(await evaluer("__entrees.some(([j, i, v]) => j === 0 && i === 8 && v === 1)"), "la touche réglée appuie bien sur A dans le jeu NES");
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyP", key: "p", windowsVirtualKeyCode: 80 });
  await evaluer("localStorage.removeItem('retro-commandes'); true");

  // Partie lancée depuis la borne : le jeu démarre sans repasser par la fiche, et quitter ramène à la borne.
  await aller("accueil.html"); await console_("nes"); await jeton("Test rouge");
  const versJeu = new Promise(ok => { const f = d => { if (d.method === "Page.loadEventFired") { ecouteurs.splice(ecouteurs.indexOf(f), 1); ok(); } }; ecouteurs.push(f); });
  await evaluer("document.getElementById('gros').click(); true"); await versJeu; await pause(6000);
  verifier(await evaluer("document.body.classList.contains('en-jeu') && Boolean(document.querySelector('#game canvas'))"), "« Jouer » démarre le jeu NES directement");
  await capture("borne-en-jeu");
  await evaluer("document.getElementById('menu-jeu').click(); true"); await pause(400); await capture("borne-pause");
  const versBorne = new Promise(ok => { const f = d => { if (d.method === "Page.loadEventFired") { ecouteurs.splice(ecouteurs.indexOf(f), 1); ok(); } }; ecouteurs.push(f); });
  await evaluer("document.getElementById('quitter').click(); true"); await versBorne;
  verifier(await evaluer("location.pathname === '/accueil.html'"), "quitter le jeu ramène à la borne");

  await aller("reglages.html");
  await capture("reglages");
  // Couleurs de la borne : changement immédiat et retenu
  for (const caisse of ["bleue", "verte", "noire"]) {
    await evaluer(`document.querySelector('input[name=caisse][value=${caisse}]').click(); true`);
    await aller("accueil.html");
    verifier(await evaluer(`getComputedStyle(document.documentElement).getPropertyValue('--caisse').trim() === RetroTheme.CAISSES.${caisse}.c[0]`), `borne ${caisse} appliquée et retenue`);
    await capture("borne-" + caisse);
    await aller("reglages.html");
  }
  await evaluer("RetroTheme.reinitialiser(); true");
  // Résolutions
  for (const [w, h] of [[1280, 788], [1280, 720], [1920, 1080], [800, 600]]) {
    await taille(w, h);
    await aller("accueil.html");
    verifier(await evaluer("document.documentElement.scrollWidth <= innerWidth"), `pas de défilement horizontal en ${w}×${h}`);
    await capture(`accueil-${w}x${h}`);
  }
} catch (e) { erreurs.push(String(e.stack || e)); }

ws.close();
// Messages connus et sans gravité : EmulatorJS essaie d'abord ses fichiers minifiés (absents) puis prend les autres ;
// (et cherche une nouvelle version sur Internet : sans réseau, il s'en passe) ; le cœur demande à garder l'écran allumé, refusé quand la fenêtre de test n'est pas au premier plan.
const CONNUES = [/emulator\.min\.(js|css)/, /localization\/fr\.json/, /WakeLock|Wake Lock/, /cdn\.emulatorjs\.org|checkForUpdates/];
erreurs.splice(0, erreurs.length, ...erreurs.filter(e => !CONNUES.some(r => r.test(e))));
if (erreurs.length) { console.error("\nErreurs :\n- " + erreurs.join("\n- ")); fin(1); }
else { console.log("\nAucune erreur dans la console. Captures dans " + sortie); fin(0); }
