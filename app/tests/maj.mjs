// Essai du bouton de mise à jour, sur Windows (GitHub) : installe la version de test précédente, ouvre-la,
// clique sur « Mettre à jour Rétro » puis « Redémarrer Rétro », et vérifie que la nouvelle version est bien installée.
//   node tests/maj.mjs <installateur précédent.exe> <version attendue>
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [installateur, attendue] = process.argv.slice(2);
const pause = ms => new Promise(ok => setTimeout(ok, ms));
const echec = t => { console.error("✗ " + t); process.exit(1); };
execFileSync(installateur, ["/S", "/currentuser"], { stdio: "inherit" });
const programmes = path.join(process.env.LOCALAPPDATA, "Programs");
const trouver = () => fs.readdirSync(programmes).map(d => path.join(programmes, d, "Retro.exe")).find(f => fs.existsSync(f));
let exe; for (let i = 0; i < 60 && !(exe = fs.existsSync(programmes) && trouver()); i++) await pause(1000);
if (!exe) echec("Rétro n'est pas installé dans " + programmes);
await pause(3000);
const version = () => { try { return execFileSync("powershell", ["-NoProfile", "-Command", "(Get-Item -LiteralPath $env:RETRO_EXE).VersionInfo.ProductVersion"], { env: { ...process.env, RETRO_EXE: exe } }).toString().trim(); } catch (e) { return ""; } };
console.log("Installé : " + version() + " (" + exe + ")");

const PORT = 9337;
spawn(exe, ["--remote-debugging-port=" + PORT, "--enable-unsafe-swiftshader"], { detached: true, stdio: "ignore" }).unref();
let page; for (let i = 0; i < 60 && !page; i++) { await pause(1000); page = await fetch(`http://127.0.0.1:${PORT}/json`).then(r => r.json()).then(l => l.find(x => x.type === "page" && /53134/.test(x.url))).catch(() => null); }
if (!page) echec("Rétro ne s'ouvre pas");
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
let n = 0; const attente = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (attente.has(d.id)) { attente.get(d.id)(d.result); attente.delete(d.id); } };
const evaluer = e => new Promise(ok => { const id = ++n; attente.set(id, r => ok(r && r.result && r.result.value)); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression: e, awaitPromise: true, returnByValue: true } })); });
const phase = async (voulue, secondes) => {
  let e; for (let i = 0; i < secondes; i++) { e = await evaluer("retroApp.majEtat()"); if (e && e.phase === voulue) return e; if (e && e.phase === "erreur") echec("Erreur de mise à jour : " + e.erreur); await pause(1000); }
  echec(`Phase « ${voulue} » jamais atteinte : ${JSON.stringify(e)}`);
};
await pause(5000);
const e = await phase("disponible", 60);
if (e.nouvelle !== attendue) echec(`Propose ${e.nouvelle} au lieu de ${attendue}`);
const bouton = () => evaluer("(b => b.hidden ? '' : b.textContent)(document.getElementById('maj'))");
if (await bouton() !== "Mettre à jour Rétro") echec("Le bouton n'est pas sur l'enseigne : " + await bouton());
console.log("✓ le bouton propose " + e.nouvelle);
await evaluer("document.getElementById('maj').click(); true");
await phase("prete", 300);
if (await bouton() !== "Redémarrer Rétro") echec("Le bouton ne propose pas de redémarrer : " + await bouton());
console.log("✓ téléchargée");
evaluer("document.getElementById('maj').click(); true");
let v = ""; for (let i = 0; i < 120; i++) { await pause(2000); v = version(); if (v.startsWith(attendue)) break; }
if (!v.startsWith(attendue)) echec(`Toujours en ${v} après l'installation`);
console.log("✓ installée : " + v);
process.exit(0);
