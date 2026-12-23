// Rubrique Manettes : la manette dessinée à l'écran s'allume quand on appuie, et chaque console a ses touches.
(function () {
  "use strict";
  const { h, titre, zoneMessage, dire } = Borne, R = RetroJeux;
  let tourne = false;
  const DANS_RETRO = ["nes", "snes", "n64", "psx"];
  const r = Borne.rubrique("manettes", {
    nomBoutons: "Commandes par console",
    ouvrir() { if (!tourne) { tourne = true; allumer(); } },
    quitter() { tourne = false; },
    preparer() {
      const n = Borne.manettes().length;
      r.choix = [{ nom: "Commandes", detail: n ? n + (n > 1 ? " manettes" : " manette") : "au clavier" }];
      r.boutons = DANS_RETRO.concat(Object.keys(R.CONSOLES).filter(c => !DANS_RETRO.includes(c))).map((c, i) => ({ cle: c, titre: R.CONSOLES[c].nom, note: DANS_RETRO.includes(c) ? "Touches à ton goût" : c === "ds" ? "Dans la console DS" : R.emulateurNom(c), icone: "manette", teinte: ["#d3202b", "#6a3fd0", "#1f8f4d", "#a35f00", "#1b4fd1"][i % 5] }));
    },
    gauche(b) {
      Borne.decor("atelier");
      const l = Borne.manettes(), regle = b && DANS_RETRO.includes(b.cle);
      return [h("p", { class: "sur" }, l.length ? "Joueur 1" : "Clavier"), titre(l.length ? Borne.nomManette(l[0]) : "Branche une manette"),
        h("p", {}, l.length ? "Appuie sur ses boutons, ils s'allument à l'écran." : "En USB ou en Bluetooth, puis appuie sur un de ses boutons pour que Windows la montre à Rétro."),
        b ? h("p", {}, b.titre + " : " + (regle ? "chaque touche se change dans Rétro." : b.cle === "ds" ? "les touches se changent dans le menu de la console DS." : "Rétro prépare " + R.emulateurNom(b.cle) + ", le reste se règle dedans.")) : null, zoneMessage()];
    },
    milieu() { const m = Borne.dessin(BorneDessins.MANETTE); m.dataset.cle = "manette"; return m; },
    droite(b) {
      const l = Borne.manettes(), regle = b && DANS_RETRO.includes(b.cle);
      return [h("h3", {}, "Joueurs"), h("ol", { class: "scores" }, [0, 1, 2, 3].map(i => h("li", {}, h("b", {}, i + 1), h("span", { class: "quoi" }, l[i] ? Borne.nomManette(l[i]) : i === 0 ? "Clavier" : "Libre")))),
        b ? h("a", { class: "touche", "data-garde": "touches", href: b.cle === "ds" ? "index.html" : "reglages.html#commandes-" + b.cle }, regle ? "Changer les touches" : "Voir les commandes") : null];
    },
    gros: () => ({ nom: "Vibrer", fond: "#6a3fd0", inactif: !Borne.manettes().some(m => m.vibrationActuator), agir: vibrer }),
  });
  async function vibrer() {
    const m = Borne.manettes().find(x => x.vibrationActuator);
    try { await m.vibrationActuator.playEffect("dual-rumble", { duration: 400, strongMagnitude: 1, weakMagnitude: .6 }); } catch (e) { dire("Cette manette ne vibre pas depuis Rétro.", "erreur"); }
  }
  function allumer() {
    if (!tourne) return;
    const m = Borne.manettes()[0];
    for (const e of document.querySelectorAll(".manette-dessin [data-b]")) e.classList.toggle("appuye", Boolean(m && m.buttons[e.dataset.b] && m.buttons[e.dataset.b].pressed));
    requestAnimationFrame(allumer);
  }
})();
