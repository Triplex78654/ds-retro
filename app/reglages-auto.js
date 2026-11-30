// Réglages automatiques des émulateurs de la famille Eden (Switch, Lichii, Églantine, Eden NX2) selon le PC.
// Règle d'or : on ne remplace jamais un réglage changé par le joueur. Rétro ne touche qu'aux réglages
// encore « par défaut » ou à ceux qu'il a lui-même posés la fois précédente (retenus dans retro-reglages-auto.json).
const fs = require("node:fs");
const path = require("node:path");
const { lireIni, section, ecrireIni } = require("./azahar");

// Échelle de rendu d'Eden (ResolutionSetup) : 0 = ×0,5 · 1 = ×0,75 · 2 = ×1 · 3 = ×1,5 · 4 = ×2 · 5 = ×3
const RESOLUTION = { x1: "2", x1_5: "3", x2: "4" };

// Classe le PC : « faible », « moyen » ou « fort ».
function niveau(m = {}) {
  const vram = Number(m.vramGo) || 0, ram = Number(m.ramGo) || 0;
  if (m.integre || (vram && vram < 4) || (ram && ram < 12)) return "faible";
  if (vram >= 8 && (!ram || ram >= 16)) return "fort";
  return "moyen";
}

// Réglages conseillés pour un émulateur (c) et un PC (m). Seulement des réglages communs aux quatre forks.
function profil(c, m = {}) {
  const n = niveau(m);
  const renderer = {
    backend: "1",                           // Vulkan
    use_asynchronous_gpu_emulation: "true",
    use_asynchronous_shaders: "true",       // moins de saccades à la première apparition d'un effet
    use_disk_shader_cache: "true",          // les shaders déjà vus sont gardés d'une partie à l'autre
    use_vulkan_driver_pipeline_cache: "true",
  };
  if (c === "switch") {
    // Jeux Switch 1 : légers pour un PC récent, on monte la définition quand la carte graphique suit.
    renderer.resolution_setup = n === "fort" ? RESOLUTION.x2 : n === "moyen" ? RESOLUTION.x1_5 : RESOLUTION.x1;
  } else if (n !== "fort") {
    // Jeux Switch 2 : déjà lourds en ×1 ; sur un PC fort, on garde le choix de l'émulateur.
    renderer.resolution_setup = RESOLUTION.x1;
  }
  return { niveau: n, sections: { Renderer: renderer } };
}

const fichierConfig = dir => path.join(dir, "user", "config", "qt-config.ini");
const fichierMemoire = dir => path.join(dir, "user", "config", "retro-reglages-auto.json");

// Écrit le profil dans qt-config.ini. Renvoie la liste des réglages changés.
function appliquer(dir, c, m) {
  const p = profil(c, m);
  const f = fichierConfig(dir);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const sections = lireIni(fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
  let memoire = {};
  try { memoire = JSON.parse(fs.readFileSync(fichierMemoire(dir), "utf8")) || {}; } catch (_) {}
  const changes = [];
  for (const [nomSection, valeurs] of Object.entries(p.sections)) {
    const s = section(sections, nomSection);
    for (const [k, v] of Object.entries(valeurs)) {
      const cle = nomSection + "/" + k;
      const actuel = s.lire(k), parDefaut = s.lire(k + "\\default");
      const libre = actuel === undefined || parDefaut === undefined || parDefaut === "true" || (cle in memoire && memoire[cle] === actuel);
      if (!libre) continue;                 // réglé à la main par le joueur : on n'y touche pas
      if (actuel !== v || parDefaut !== "false") {
        s.ecrire(k, v);
        s.ecrire(k + "\\default", "false");
        if (actuel !== v) changes.push(k);
      }
      memoire[cle] = v;
    }
  }
  fs.writeFileSync(f, ecrireIni(sections));
  fs.writeFileSync(fichierMemoire(dir), JSON.stringify(memoire, null, 1));
  return { niveau: p.niveau, changes };
}

module.exports = { niveau, profil, appliquer, RESOLUTION };
