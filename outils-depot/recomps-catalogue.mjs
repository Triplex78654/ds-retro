// Refait app/recomps-catalogue.json à partir du catalogue libre de Mango (licence MIT, voir le champ « source »).
//   node outils-depot/recomps-catalogue.mjs <catalog.json de Mango>
// Le catalogue est figé dans l'appli exprès : aucune liste distante ne décide des programmes que Rétro propose.
// Relis les changements avec git diff avant de publier une nouvelle version.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [source] = process.argv.slice(2);
if (!source) { console.error("Donne le chemin du catalog.json de Mango."); process.exit(1); }
const m = JSON.parse(fs.readFileSync(source, "utf8"));
const CONSOLES = { NES: "nes", SNES: "snes", N64: "n64", GameCube: "gc", Wii: "wii", "Wii U": "wiiu", Switch: "switch", "Switch 2": "switch2" };
const DEPOT = /^[\w.-]{1,100}\/[\w.-]{1,100}$/;
// Pas pour Windows, ou abandonnés par leurs auteurs.
const ECARTES = /android|\[discontinued\]/i;
// Rapport du workflow « Recomps » : les projets sans programme Windows utilisable sortent de la liste, et les étoiles GitHub
// choisissent le projet montré en premier quand un jeu en a plusieurs.
const dossier = path.dirname(fileURLToPath(import.meta.url));
let rapport = {}; try { rapport = JSON.parse(fs.readFileSync(path.join(dossier, "recomps-verifiees.json"), "utf8")); } catch (e) { console.warn("Pas de rapport de vérification : rien n'est écarté."); }
// Projets ajoutés à la main, absents de Mango (Longshot, sur sa propre forge).
const ajouts = JSON.parse(fs.readFileSync(path.join(dossier, "recomps-ajouts.json"), "utf8"));
const vus = new Set(ajouts.map(x => x.id));
const recomps = [...(m.items || []), ...(m.more_items || []), ...(m.newer_items || [])].filter(x => {
  if (!CONSOLES[x.platform] || !DEPOT.test(x.repo) || ECARTES.test(x.project_name) || !/^[\w-]{1,80}$/.test(x.id) || vus.has(x.id) || (rapport[x.id] && rapport[x.id].probleme)) return false;
  vus.add(x.id); return true;
}).map(x => {
  const r = { id: x.id, console: CONSOLES[x.platform], jeu: x.name.replace(/\s*\((HeyListen|Switch 2|Switch 2 Edition)\)$/i, ""), projet: x.project_name, depot: x.repo };
  if (x.description) r.description = x.description;
  if (x.recommended) r.conseille = true;
  if (rapport[x.id] && rapport[x.id].etoiles) r.etoiles = rapport[x.id].etoiles;
  if (x.exe) r.exe = x.exe;
  if (x.setup) r.reglage = x.setup;
  if (x.play_args && x.platform === "SNES") r.arguments = x.play_args;
  if (x.rom) r.rom = { nom: x.rom.name, fichier: x.rom.file, crc32: x.rom.crc32.toLowerCase(), ...(x.rom.sha256 && { sha256: x.rom.sha256.toLowerCase() }), ...(x.rom.sha1 && { sha1: x.rom.sha1.toLowerCase() }) };
  if (x.n64_ids && x.n64_ids.length) r.cartouches = x.n64_ids;
  if (x.disc) r.disque = { nom: x.disc.name, codes: x.disc.ids, arguments: x.disc.args || [], ...(x.disc.formats && { formats: x.disc.formats }), ...(x.disc.env && { env: x.disc.env }), ...(x.disc.programs && { programmes: x.disc.programs }) };
  return r;
});
recomps.push(...ajouts);
recomps.sort((a, b) => a.console.localeCompare(b.console) || a.jeu.localeCompare(b.jeu, "fr") || a.projet.localeCompare(b.projet, "fr"));
const sortie = path.join(dossier, "..", "app", "recomps-catalogue.json");
fs.writeFileSync(sortie, JSON.stringify({
  source: "Catalogue des projets tiré de Mango (https://github.com/therealshulgin/mango), Copyright (c) 2026 therealshulgin, licence MIT : voir recomps-catalogue.LICENCE.txt",
  date: m.updated_at || null, recomps,
}).replace(/\{"id":/g, '\n{"id":') + "\n");
console.log(recomps.length + " recomps écrites dans app/recomps-catalogue.json");
