// Dessins de la borne : icônes des boutons, décors de l'écran, monnayeur et manette. Tout est inventé pour Rétro.
(function () {
  "use strict";
  const ICONES = {
    epee: "M20 3l1 1-1 4-9 9-3-3 9-9zM6 13l5 5-2 1-1-1-3 3-2-2 3-3-1-1z",
    drapeau: "M5 2h2v20H5zM8 3h12l-3 5 3 5H8z",
    gemme: "M7 3h10l5 6-10 12L2 9z",
    feuille: "M4 20C3 9 10 3 21 3c0 11-6 18-15 16l6-8z",
    goutte: "M12 2c5 6 7 9 7 13a7 7 0 0 1-14 0c0-4 2-7 7-13z",
    etoile: "M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.6 5.7 21.5l1.6-7.2L2 9.6 9 9z",
    eclair: "M13 2L4 14h6l-1 8 9-12h-6z",
    roue: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8z",
    disquette: "M3 3h14l4 4v14H3zM7 3v6h9V3zM7 13v8h10v-8z",
    manette: "M7 7h10a6 6 0 0 1 5.6 8l-1 2.6a2.6 2.6 0 0 1-4.3.9L15 16H9l-2.300 2.500a2.600 2.600 0 0 1-4.300-.9l-1-2.600A6 6 0 0 1 7 7zM6 10v1.500H4.500v2H6V15h2v-1.500h1.500v-2H8V10zM16.500 10a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z",
    puce: "M8 2h2v3h4V2h2v3h3v3h3v2h-3v4h3v2h-3v3h-3v3h-2v-3h-4v3H8v-3H5v-3H2v-2h3v-4H2V8h3V5h3zM9 9v6h6V9z",
  };
  // Ciel, astre, loin, près, sol
  const PALETTES = { vert: ["#8fd8ff", "#fff0a0", "#4a9c8c", "#3b6f5b", "#2f8f4a"], bleu: ["#58b4ff", "#ffe04a", "#2f7fd6", "#7be06a", "#3d9a45"], ocre: ["#ffb36b", "#fff0a0", "#c9663a", "#8a3f22", "#a8562a"], nuit: ["#141a4a", "#ff9d5c", "#2b2f7a", "#7dd3ff", "#c7cbe8"], rose: ["#ffb9d6", "#fff6b0", "#f283b4", "#ffffff", "#c74f8e"] };
  const etoiles = l => l.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
  const DECORS = {
    aventure: p => `<path d="M300 330l170-190 90 100 80-70 190 160z" fill="${p[2]}"/><path d="M600 210h16v-26h12v14h12v-14h12v14h12v-14h12v26h14v130H600z" fill="${p[3]}"/><path d="M0 330q280-70 560-10t540-20v120H0z" fill="${p[4]}"/><path d="M470 420q60-60 40-84 40 8 90 84z" fill="${p[1]}" opacity=".55"/>`,
    course: p => `<path d="M0 250q160-60 330-10t360-20 410 20v180H0z" fill="${p[2]}"/><path d="M0 280h1100v140H0z" fill="${p[4]}"/><path d="M530 280h60l250 140H280z" fill="#2b2b33"/><path d="M530 280h-10L230 420h50zM590 280h10l290 140h-50z" fill="#fff"/><path d="M557 290h6l3 20h-12zM552 322h16l5 32h-26zM544 368h32l9 52h-50z" fill="${p[1]}"/>`,
    plates: p => `<path d="M0 360q200-50 420-10t680-10v80H0z" fill="${p[2]}"/><rect x="390" y="290" width="170" height="34" rx="10" fill="${p[4]}"/><rect x="390" y="290" width="170" height="13" rx="6" fill="${p[3]}"/><rect x="610" y="220" width="130" height="34" rx="10" fill="${p[4]}"/><rect x="610" y="220" width="130" height="13" rx="6" fill="${p[3]}"/><g fill="${p[1]}" stroke="#17171c" stroke-width="4">${etoiles([[430, 258, 14], [474, 258, 14], [518, 258, 14], [650, 188, 14], [698, 188, 14]])}</g>`,
    espace: p => `<ellipse cx="560" cy="150" rx="140" ry="26" fill="none" stroke="${p[3]}" stroke-width="12"/><path d="M482 150a78 78 0 0 1 156 0z" fill="${p[1]}"/><path d="M500 390l60-120 60 120-60-26z" fill="${p[4]}"/><path d="M546 384l14 30 14-30z" fill="${p[3]}"/><g fill="#fff">${etoiles([[420, 90, 4], [730, 70, 5], [700, 250, 4], [440, 240, 5], [780, 330, 4], [380, 350, 4]])}</g>`,
    atelier: () => `<path d="M0 340q240-70 560-20t540-30v130H0z" fill="#232a78"/><path d="M0 380q300-40 620 0t480-20v60H0z" fill="#3a3fa8"/><g fill="#fff">${etoiles([[90, 60, 4], [260, 40, 3], [410, 100, 4], [520, 40, 5], [700, 60, 4], [560, 300, 4], [1010, 40, 4]])}</g>`,
  };
  function scene(decor, palette) {
    const p = PALETTES[palette] || PALETTES.nuit;
    return { ciel: decor === "atelier" ? "#141a4a" : p[0], svg: (decor === "atelier" ? "" : `<circle cx="560" cy="150" r="78" fill="${p[1]}"/>`) + (DECORS[decor] || DECORS.atelier)(p) };
  }
  const MONNAYEUR = '<svg class="monnayeur" viewBox="0 0 230 270" role="img" aria-label="Un monnayeur : une copie du jeu donne une recomp"><rect x="20" y="10" width="190" height="250" rx="16" fill="#c9cad3"/><rect x="32" y="22" width="166" height="226" rx="10" fill="#8e909d"/><rect x="92" y="44" width="46" height="112" rx="8" fill="#17171c"/><rect x="109" y="54" width="12" height="92" rx="6" fill="#ffc31f"/><g class="clignote"><circle cx="58" cy="60" r="8" fill="#ffe04a"/><circle cx="172" cy="60" r="8" fill="#ffe04a"/></g><circle cx="162" cy="118" r="42" fill="#ffc31f" stroke="#17171c" stroke-width="6"/><circle cx="162" cy="118" r="30" fill="none" stroke="#b8790a" stroke-width="4"/><path d="M150 100h18l8 8v28h-26z" fill="#17171c"/><path d="M154 106h14v14h-14z" fill="#ffc31f"/><rect x="50" y="180" width="130" height="50" rx="8" fill="#d3202b"/><g text-anchor="middle" font-family="Rubik, sans-serif" font-weight="700" font-size="16" fill="#fff"><text x="115" y="201">1 copie =</text><text x="115" y="221">1 recomp</text></g></svg>';
  // Manette générique ; data-b = numéro du bouton dans l'API Gamepad.
  const b = (n, forme, x, y, t) => `<g><${forme} data-b="${n}"/>${t ? `<text x="${x}" y="${y + 5}">${t}</text>` : ""}</g>`;
  const rond = (n, x, y, r, t) => b(n, `circle cx="${x}" cy="${y}" r="${r}"`, x, y, t);
  const barre = (n, x, y, l, h, t) => b(n, `rect x="${x}" y="${y}" width="${l}" height="${h}" rx="8"`, x + l / 2, y + h / 2, t);
  const MANETTE = '<svg class="manette-dessin" viewBox="0 0 420 300" role="img" aria-label="Dessin de ta manette : les boutons s\'allument quand tu appuies">'
    + barre(6, 66, 6, 70, 26, "LT") + barre(7, 284, 6, 70, 26, "RT") + barre(4, 56, 38, 92, 24, "LB") + barre(5, 272, 38, 92, 24, "RB")
    + '<path d="M110 66h200c56 0 78 44 88 104 8 50 12 108-24 112-30 3-44-40-74-64H120c-30 24-44 67-74 64-36-4-32-62-24-112 10-60 32-104 88-104z" fill="#c9cad3" stroke="#17171c" stroke-width="7"/>'
    + rond(10, 112, 122, 27, "L") + rond(11, 262, 184, 27, "R") + rond(16, 210, 100, 14, "")
    + barre(8, 164, 122, 32, 18, "") + barre(9, 224, 122, 32, 18, "")
    + barre(12, 146, 156, 24, 26, "") + barre(13, 146, 202, 24, 26, "") + barre(14, 120, 180, 26, 24, "") + barre(15, 170, 180, 26, 24, "")
    + rond(0, 312, 152, 17, "A") + rond(1, 344, 122, 17, "B") + rond(2, 280, 122, 17, "X") + rond(3, 312, 92, 17, "Y") + "</svg>";
  window.BorneDessins = { ICONES, PALETTES: Object.keys(PALETTES), scene, MONNAYEUR, MANETTE };
})();
