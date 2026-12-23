// Moteur de thèmes de Rétro : chargé dans le <head> de chaque page (script classique, pas defer)
// pour appliquer l'apparence avant le premier affichage. Tout passe par des variables CSS (theme.css).
(function () {
  "use strict";
  const CLE = "retro-borne";
  // Couleurs de la caisse : fond, deux bandes, enseigne (et son ombre), lettres du nom.
  const CAISSES = {
    jaune: { nom: "Jaune", c: ["#ffc31f", "#1b4fd1", "#d3202b", "#d3202b", "#7d0f17", "#ffe04a"] },
    rouge: { nom: "Rouge", c: ["#d3202b", "#17171c", "#ffc31f", "#1b4fd1", "#0f2e7d", "#ffe04a"] },
    bleue: { nom: "Bleue", c: ["#1b4fd1", "#ffc31f", "#ffffff", "#d3202b", "#7d0f17", "#ffe04a"] },
    verte: { nom: "Verte", c: ["#1f8f4d", "#ffc31f", "#17171c", "#17171c", "#000000", "#7dffa1"] },
    rose: { nom: "Rose", c: ["#ff8fbb", "#6a3fd0", "#ffffff", "#6a3fd0", "#3c2180", "#ffe04a"] },
    noire: { nom: "Noire", c: ["#33333f", "#d3202b", "#ffc31f", "#d3202b", "#7d0f17", "#ffe04a"] },
  };
  const DEFAUT = { caisse: "jaune", ecran: true, animations: true, taille: 190 };

  const lire = () => { try { return { ...DEFAUT, ...JSON.parse(localStorage.getItem(CLE) || "{}") }; } catch (e) { return { ...DEFAUT }; } };
  function appliquer(p) {
    const r = document.documentElement, c = (CAISSES[p.caisse] || CAISSES.jaune).c;
    ["--caisse", "--bande-1", "--bande-2", "--enseigne", "--enseigne-ombre", "--lettres"].forEach((v, i) => r.style.setProperty(v, c[i]));
    r.style.setProperty("--accent", "#ffc31f");
    r.style.setProperty("--sur-accent", "#17171c");
    r.style.setProperty("--lueur", "0");
    r.style.setProperty("--taille-carte", Math.max(140, Math.min(280, Number(p.taille) || 190)) + "px");
    r.dataset.animations = p.animations ? "oui" : "non";
    r.dataset.ecran = p.ecran ? "oui" : "non";
  }
  function enregistrer(changement) {
    const p = { ...lire(), ...changement };
    try { localStorage.setItem(CLE, JSON.stringify(p)); } catch (e) {}
    appliquer(p);
    return p;
  }
  function reinitialiser() { try { localStorage.removeItem(CLE); } catch (e) {} appliquer(lire()); }

  window.RetroTheme = { CAISSES, DEFAUT, lire, enregistrer, reinitialiser };
  appliquer(lire());
  // Changement fait dans une autre page de l'appli : appliqué tout de suite ici aussi.
  addEventListener("storage", e => { if (e.key === CLE || e.key === null) appliquer(lire()); });

  // Raccourcis communs à toutes les pages (sauf pendant une partie).
  addEventListener("keydown", e => {
    if (document.body && document.body.classList.contains("en-jeu")) return;
    const saisie = e.target.closest && e.target.closest("input, textarea, select");
    if (e.ctrlKey && !e.altKey && !e.shiftKey) {
      const aller = { "1": "accueil.html#jeux", "2": "accueil.html#recomps", ",": "reglages.html" }[e.key];
      if (aller) { e.preventDefault(); location.href = aller; return; }
      if (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "f") {
        const champ = document.querySelector("[data-recherche]");
        if (champ) { e.preventDefault(); champ.focus(); champ.select(); }
        else if (e.key.toLowerCase() === "k") { e.preventDefault(); location.href = "accueil.html#jeux"; }
      }
    } else if (e.key === "/" && !saisie) {
      const champ = document.querySelector("[data-recherche]");
      if (champ) { e.preventDefault(); champ.focus(); }
    }
  });
})();
