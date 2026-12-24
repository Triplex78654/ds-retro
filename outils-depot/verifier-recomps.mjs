// Vérifie chaque recomp du catalogue sur GitHub : le projet existe, il publie un fichier Windows, et Rétro y trouve le programme à lancer.
//   GH_TOKEN=… node outils-depot/verifier-recomps.mjs [rapport.json] [taille maximale à ouvrir, en Mo]
// Les fichiers sont ouverts puis effacés : aucun programme n'est lancé, rien n'est gardé.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "app");
const require = createRequire(path.join(app, "package.json"));
const R = require("./recomps.js"), sept = require("7zip-bin").path7za;
const [rapport = "recomps-verifiees.json", max = "60"] = process.argv.slice(2);
const entetes = { "User-Agent": "Retro-verification", Accept: "application/vnd.github+json", ...(process.env.GH_TOKEN && { Authorization: "Bearer " + process.env.GH_TOKEN }) };
async function lire(chemin) {
  const r = await fetch("https://api.github.com" + chemin, { headers: entetes });
  if (r.status === 403 || r.status === 429) throw new Error("GitHub limite les questions (" + r.status + ")");
  return r.ok ? r.json() : null;
}
async function voir(r) {
  const v = { projet: r.projet, depot: r.depot, console: r.console };
  const depot = await lire("/repos/" + r.depot);
  if (!depot) return { ...v, probleme: "dépôt introuvable" };
  v.etoiles = depot.stargazers_count; v.archive = depot.archived || undefined;
  let pub = await lire(`/repos/${r.depot}/releases/latest`), a = pub && R.choisirFichier(pub.assets);
  if (!a) for (const x of (await lire(`/repos/${r.depot}/releases?per_page=15`)) || []) { a = !x.draft && R.choisirFichier(x.assets); if (a) { pub = x; break; } }
  if (!a) return { ...v, probleme: "pas de fichier Windows" };
  Object.assign(v, { version: pub.tag_name, fichier: a.name, taille: a.size, empreinte: /^sha256:/.test(a.digest || "") });
  if (a.size > Number(max) * 1e6) return { ...v, ouvert: false };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "recomp-"));
  try {
    const b = Buffer.from(await (await fetch(a.browser_download_url)).arrayBuffer());
    if (v.empreinte && "sha256:" + createHash("sha256").update(b).digest("hex") !== a.digest) return { ...v, probleme: "empreinte différente" };
    const f = path.join(tmp, "f" + path.extname(a.name)), dans = path.join(tmp, "x");
    fs.writeFileSync(f, b); fs.mkdirSync(dans);
    if (/\.exe$/i.test(a.name)) { v.exe = a.name; return v; }
    execFileSync(sept, ["x", "-y", "-o" + dans, f], { stdio: "ignore", maxBuffer: 1 << 26 });
    const l = fs.readdirSync(dans); if (l.length === 1 && /\.(zip|7z)$/i.test(l[0])) execFileSync(sept, ["x", "-y", "-o" + dans, path.join(dans, l[0])], { stdio: "ignore" });
    const exe = R.trouverExe(dans, r);
    v.exe = exe ? path.relative(dans, exe).replaceAll("\\", "/") : null;
    v.autres = fs.readdirSync(dans, { recursive: true }).filter(n => /\.exe$/i.test(n)).slice(0, 12);
    if (!exe) v.probleme = "programme introuvable";
    return v;
  } catch (e) { return { ...v, probleme: String(e.message).slice(0, 200) }; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
// Les projets sur leur propre forge ne sont pas sur GitHub : pas vérifiés ici.
const file = R.CATALOGUE.filter(r => !r.forge), resultat = {};
await Promise.all(Array.from({ length: 6 }, async () => { for (let r; (r = file.shift());) { resultat[r.id] = await voir(r).catch(e => ({ projet: r.projet, depot: r.depot, probleme: String(e.message) })); const x = resultat[r.id]; console.log((x.probleme ? "✗ " : "✓ ") + r.id + " · " + (x.probleme || [x.version, x.fichier, x.exe].filter(Boolean).join(" · "))); } }));
fs.writeFileSync(rapport, "{\n" + Object.keys(resultat).sort().map(k => JSON.stringify(k) + ":" + JSON.stringify(resultat[k])).join(",\n") + "\n}\n");
const v = Object.values(resultat);
console.log(`\n${v.filter(x => !x.probleme).length} recomps sur ${v.length} s'installent.`);
