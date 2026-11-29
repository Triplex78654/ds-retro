// Moteur de thèmes de Rétro : chargé dans le <head> de chaque page (script classique, pas defer)
// pour appliquer l'apparence avant le premier affichage. Tout passe par des variables CSS (theme.css).
(function () {
  "use strict";
  const CLE = "retro-theme";
  const PALETTES = {
    violet: { nom: "Lavande", couleur: "#978bd0" },
    bleu: { nom: "Bleu ardoise", couleur: "#7896c4" },
    rouge: { nom: "Terre cuite", couleur: "#c77f88" },
    vert: { nom: "Sauge", couleur: "#75a98d" },
    orange: { nom: "Ambre", couleur: "#c49a68" },
    rose: { nom: "Rose poudré", couleur: "#b982a2" },
  };
  const FONDS = {
    japon: { nom: "Pixel Art japonais", description: "Mont Fuji, cerisiers et lanternes", fichier: "fonds/pixel-japonais.svg" },
    gaming: { nom: "Gaming Room", description: "Setup gaming violet et consoles rétro", fichier: "fonds/gaming-room.svg" },
  };
  // schema : "dark" | "light" | "light dark" (suit Windows). Sombre par défaut : c'est l'identité de Rétro.
  const DEFAUT = { palette: "violet", perso: "#978bd0", schema: "dark", fond: "japon", lueur: 18, animations: true, taille: 190, accueilRecents: true, accueilStats: true };

  const lire = () => { try { return { ...DEFAUT, ...JSON.parse(localStorage.getItem(CLE) || "{}") }; } catch (e) { return { ...DEFAUT }; } };
  const couleurDe = p => (p.palette === "perso" ? p.perso : (PALETTES[p.palette] || PALETTES.violet).couleur);
  // Texte lisible sur la couleur d'accent (noir sur vert/orange, blanc sur violet/bleu…).
  function surAccent(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return "#fff";
    const lin = i => { const v = parseInt(m[1].slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
    return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? "#0b0a12" : "#fff";
  }
  function appliquer(p) {
    const r = document.documentElement;
    let meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) { meta = document.createElement("meta"); meta.name = "color-scheme"; document.head.prepend(meta); }
    meta.content = ["dark", "light", "light dark"].includes(p.schema) ? p.schema : "dark";
    const c = couleurDe(p);
    const fond = FONDS[p.fond] || FONDS.japon;
    r.style.setProperty("--image-fond", 'url("' + fond.fichier + '")');
    r.dataset.fond = p.fond in FONDS ? p.fond : "japon";
    r.style.setProperty("--accent", c);
    r.style.setProperty("--sur-accent", surAccent(c));
    r.style.setProperty("--lueur", String(Math.max(0, Math.min(100, Number(p.lueur) || 0)) / 100));
    r.style.setProperty("--taille-carte", Math.max(140, Math.min(280, Number(p.taille) || 190)) + "px");
    r.dataset.animations = p.animations ? "oui" : "non";
  }
  function enregistrer(changement) {
    const p = { ...lire(), ...changement };
    try { localStorage.setItem(CLE, JSON.stringify(p)); } catch (e) {}
    appliquer(p);
    return p;
  }
  function reinitialiser() { try { localStorage.removeItem(CLE); } catch (e) {} appliquer(lire()); }

  window.RetroTheme = { PALETTES, FONDS, DEFAUT, lire, enregistrer, reinitialiser, couleurDe, surAccent };
  appliquer(lire());
  // Changement fait dans une autre page de l'appli : appliqué tout de suite ici aussi.
  addEventListener("storage", e => { if (e.key === CLE || e.key === null) appliquer(lire()); });

  // Raccourcis communs à toutes les pages (sauf pendant une partie).
  addEventListener("keydown", e => {
    if (document.body && document.body.classList.contains("en-jeu")) return;
    const saisie = e.target.closest && e.target.closest("input, textarea, select");
    if (e.ctrlKey && !e.altKey && !e.shiftKey) {
      const aller = { "1": "accueil.html", "2": "bibliotheque.html", ",": "reglages.html" }[e.key];
      if (aller) { e.preventDefault(); location.href = aller; return; }
      if (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "f") {
        const champ = document.querySelector("[data-recherche]");
        if (champ) { e.preventDefault(); champ.focus(); champ.select(); }
        else if (e.key.toLowerCase() === "k") { e.preventDefault(); location.href = "bibliotheque.html"; }
      }
    } else if (e.key === "/" && !saisie) {
      const champ = document.querySelector("[data-recherche]");
      if (champ) { e.preventDefault(); champ.focus(); }
    }
  });
})();
