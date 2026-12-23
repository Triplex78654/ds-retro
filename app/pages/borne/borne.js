// Le meuble : rubriques, levier, boutons, écran, gros bouton, clavier et manette.
// Chaque rubrique (borne/jeux.js, recomps.js…) s'inscrit avec Borne.rubrique(id, { … }) et décrit ce qu'elle montre.
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  // Petit constructeur d'éléments : les textes passent toujours par textContent.
  function h(nom, props = {}, ...enfants) {
    const e = document.createElement(nom);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k in e && !k.startsWith("aria")) e[k] = v; else e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...enfants.flat().filter(x => x !== null && x !== undefined && x !== false));
    return e;
  }
  const dessin = html => { const t = document.createElement("template"); t.innerHTML = html; return t.content.firstElementChild; }; // seulement les dessins fixes de dessins.js

  const RUBRIQUES = {}, ORDRE = ["jeux", "recomps", "sauvegardes", "manettes", "emulateurs"];
  let active = null, message = null;
  const rubrique = (id, def) => { RUBRIQUES[id] = { id, choix: [], c: 0, boutons: [], cle: null, ...def }; return RUBRIQUES[id]; };
  const cur = () => RUBRIQUES[active];

  // ---------- Écran ----------
  let sceneVue = "";
  function decor(nom, palette) {
    const k = nom + "/" + palette;
    if (k === sceneVue) return;
    sceneVue = k;
    const s = BorneDessins.scene(nom, palette);
    $("tube").style.background = s.ciel;
    $("scene").innerHTML = s.svg; // dessins fixes de dessins.js
  }
  const titre = t => h("h2", { class: t.length > 34 ? "tres-long" : t.length > 20 ? "long" : "" }, t);
  // Message du bas de la fiche : aide, progression ou erreur. Il disparaît quand on choisit autre chose.
  function dire(texte, sorte) { message = texte ? { texte, sorte, cle: cur().cle } : null; dessinerMessage(); }
  function dessinerMessage() {
    const zone = $("gauche").querySelector("[data-message]");
    if (!zone) return;
    zone.className = message ? "message" + (message.sorte ? " " + message.sorte : "") : zone.dataset.repos ? "clignote" : "";
    zone.textContent = message ? message.texte : zone.dataset.repos || "";
    zone.hidden = !zone.textContent;
  }
  const zoneMessage = repos => { const p = h("p", { "data-message": "" }); p.dataset.repos = repos || ""; return p; };

  function dessinerEcran() {
    const r = cur(), b = choisi();
    const garde = document.activeElement && $("tube").contains(document.activeElement) ? document.activeElement.dataset.garde : null;
    const haut = $("droite").scrollTop;
    $("gauche").replaceChildren(...[r.gauche(b)].flat().filter(Boolean));
    const m = r.milieu ? r.milieu(b) : null;
    if ((m ? m.dataset.cle : "") !== ($("milieu").dataset.cle || "")) { $("milieu").replaceChildren(...(m ? [m] : [])); $("milieu").dataset.cle = m ? m.dataset.cle : ""; }
    const d = r.droite ? [r.droite(b)].flat().filter(Boolean) : [];
    $("droite").hidden = !d.length; $("droite").replaceChildren(...d); $("droite").scrollTop = haut;
    dessinerMessage();
    dessinerGros();
    if (garde) { const e = $("tube").querySelector(`[data-garde="${CSS.escape(garde)}"]`); if (e) e.focus({ preventScroll: true }); }
  }
  function dessinerGros() {
    const g = cur().gros(choisi()) || { nom: "", inactif: true }, e = $("gros");
    e.textContent = g.nom; e.disabled = Boolean(g.inactif) || !g.agir;
    const mot = Math.max(...g.nom.split(/[\s\u00ad]/).map(x => x.length));
    e.className = "gros" + (mot > 7 || g.nom.length > 14 ? " petit" : mot > 6 || g.nom.length > 9 ? " moyen" : "");
    e.style.setProperty("--fond-gros", g.fond || "var(--rouge)");
  }
  const agir = () => { const g = cur().gros(choisi()); if (g && g.agir && !g.inactif) g.agir(); };

  // ---------- Boutons ----------
  const choisi = () => { const r = cur(); return r.boutons.find(b => b.cle === r.cle) || null; };
  const attributs = b => ({ "aria-pressed": String(b.cle === cur().cle), "data-cle": b.cle });
  function jeton(b) {
    const icone = document.createElementNS("http://www.w3.org/2000/svg", "svg"); icone.setAttribute("viewBox", "0 0 24 24"); icone.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", BorneDessins.ICONES[b.icone] || BorneDessins.ICONES.etoile); icone.append(p);
    const dome = h("span", { class: "dome" }, icone); dome.style.setProperty("--teinte", b.teinte || "#4a4a57");
    return h("button", { type: "button", class: "jeton", ...attributs(b), title: b.titre },
      dome, h("span", { class: "nom" }, h("span", {}, b.titre), b.note ? h("small", {}, b.note) : null));
  }
  function dessinerBoutons() {
    const r = cur(), ul = $("boutons");
    const garde = ul.contains(document.activeElement);
    if (!r.boutons.some(b => b.cle === r.cle)) { r.cle = r.boutons.length ? r.boutons[0].cle : null; message = null; }
    ul.classList.toggle("vide", !r.boutons.length);
    ul.setAttribute("aria-label", r.nomBoutons || "Choix");
    if (!r.boutons.length) ul.replaceChildren(h("li", {}, r.vide ? r.vide() : "Rien ici pour l'instant"));
    else ul.replaceChildren(...r.boutons.map(b => h("li", {}, jeton(b))));
    if (garde) { const e = boutonDe(r.cle); if (e) e.focus({ preventScroll: true }); }
    montrerChoisi();
  }
  const boutonDe = cle => [...$("boutons").querySelectorAll(".jeton")].find(b => b.dataset.cle === cle) || null;
  // Seulement la liste défile, jamais la page entière.
  function montrerChoisi() {
    const e = boutonDe(cur().cle), ul = $("boutons");
    if (!e) return;
    const a = e.getBoundingClientRect(), z = ul.getBoundingClientRect();
    if (a.top < z.top) ul.scrollTop -= z.top - a.top + 8; else if (a.bottom > z.bottom) ul.scrollTop += a.bottom - z.bottom + 8;
  }
  function choisir(cle) {
    const r = cur();
    if (r.cle === cle) return;
    const avant = boutonDe(r.cle), apres = boutonDe(cle);
    r.cle = cle; message = null;
    if (avant) avant.setAttribute("aria-pressed", "false");
    if (apres) apres.setAttribute("aria-pressed", "true");
    if (r.surChoix) r.surChoix(choisi());
    montrerChoisi(); dessinerEcran();
  }
  $("boutons").addEventListener("focusin", e => { const b = e.target.closest(".jeton"); if (b && !souris) choisir(b.dataset.cle); });
  // Souris ou doigt : un clic choisit, un double-clic lance. Clavier et manette : Entrée ou A lance directement.
  let souris = false;
  addEventListener("pointerdown", () => { souris = true; }, true);
  addEventListener("pointerup", () => setTimeout(() => { souris = false; }), true);
  $("boutons").addEventListener("click", e => { const b = e.target.closest(".jeton"); if (!b) return; if (e.detail === 0 && b.dataset.cle === cur().cle) return agir(); choisir(b.dataset.cle); });
  $("boutons").addEventListener("dblclick", e => { if (e.target.closest(".jeton")) agir(); });
  $("gros").addEventListener("click", agir);

  // ---------- Levier ----------
  let retour = 0;
  function dessinerPlaque() {
    const r = cur(), c = r.choix[r.c] || { nom: "", detail: "" };
    $("levier").classList.toggle("fixe", r.choix.length < 2);
    $("plaque-nom").textContent = c.nom; $("plaque-nom").className = c.nom.length > 13 ? "long" : "";
    $("plaque-detail").textContent = c.detail || ""; $("plaque-detail").hidden = !c.detail;
    $("plaque").setAttribute("aria-label", r.nomChoix || "Console");
    $("plaque").replaceChildren(...r.choix.map((x, i) => new Option(x.nom + (x.detail ? " · " + x.detail : ""), i, false, i === r.c)));
  }
  function tourner(d) {
    const r = cur();
    if (r.choix.length < 2) return;
    allerChoix((r.c + d + r.choix.length) % r.choix.length);
    document.documentElement.style.setProperty("--penche", d * 20 + "deg");
    clearTimeout(retour); retour = setTimeout(() => document.documentElement.style.setProperty("--penche", "0deg"), 170);
  }
  function allerChoix(i) { const r = cur(); r.c = i; r.cle = null; message = null; if (r.surLevier) r.surLevier(r.choix[i]); dessiner(); $("boutons").scrollTop = 0; }
  $("avant").addEventListener("click", () => tourner(-1));
  $("apres").addEventListener("click", () => tourner(1));
  $("plaque").addEventListener("change", e => allerChoix(Number(e.target.value)));

  // ---------- Rubriques ----------
  function dessiner() {
    const r = cur();
    if (r.preparer) r.preparer($("q").value.trim());
    if (r.c >= r.choix.length) r.c = 0;
    dessinerPlaque(); dessinerBoutons();
    dessinerEcran();
  }
  // Redessine seulement si la rubrique est à l'écran (données arrivées après coup).
  const rafraichir = id => { if (id === active) dessiner(); };
  function ouvrir(id, options = {}) {
    if (!RUBRIQUES[id]) id = "jeux";
    const change = id !== active;
    if (change && active && cur().quitter) cur().quitter();
    active = id; if (change) message = null;
    for (const a of document.querySelectorAll(".rubriques a")) a.getAttribute("href") === "#" + id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    document.title = "Rétro · " + (document.querySelector('.rubriques a[aria-current="page"]') || {}).textContent;
    $("q").parentElement.querySelectorAll("#q, label").forEach(e => { e.hidden = !cur().cherche; });
    if (change) $("q").value = "";
    if (cur().ouvrir) cur().ouvrir(options);
    dessiner();
  }
  const aller = (id, options) => { if (location.hash === "#" + id) return ouvrir(id, options); attente = options; location.hash = id; };
  let attente = null;
  addEventListener("hashchange", () => { const o = attente || {}; attente = null; ouvrir(location.hash.slice(1), o); });
  $("q").addEventListener("input", () => { cur().cle = null; dessiner(); });
  $("q").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); const b = $("boutons").querySelector(".jeton"); if (b) b.focus(); } if (e.key === "Escape") { $("q").value = ""; dessiner(); } });

  // ---------- Boîte de dialogue : { titre, contenu: [éléments], choix: [[nom, valeur, classe]] } → valeur ou null ----------
  function demander({ titre: t, contenu, choix }) {
    const b = $("boite");
    return new Promise(ok => {
      b.replaceChildren(h("h2", { id: "boite-titre" }, t), ...contenu, h("div", { class: "choix" }, choix.map(([nom, v, classe]) => h("button", { type: "button", class: "touche " + (classe || ""), onclick: () => { b.returnValue = v; b.close(v); } }, nom))));
      b.returnValue = "";
      b.addEventListener("close", () => ok(b.returnValue || null), { once: true });
      b.showModal();
      const e = b.querySelector(".choix button"); if (e) e.focus();
    });
  }

  // ---------- Clavier et manette ----------
  const NAV = "#tube :is(button, select, a[href]):not(:disabled), .jeton, .levier :is(.rond, select), #gros:not(:disabled), .rubriques a, .marquise :is(button, input)";
  const NAV_BOITE = "dialog[open] :is(button, a[href])";
  const nav = () => ($("boite").open ? NAV_BOITE : NAV);
  addEventListener("keydown", e => {
    const t = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.target.closest("input")) return;
    if (t && !(e.target.closest("select") && t[1])) { e.preventDefault(); return deplacer(...t); }
    if ($("boite").open) return;
    if (e.key === "PageUp") { e.preventDefault(); tourner(-1); }
    if (e.key === "PageDown") { e.preventDefault(); tourner(1); }
  });
  function deplacer(dx, dy) {
    souris = false;
    if (!document.activeElement || document.activeElement === document.body) { const b = boutonDe(cur().cle); if (b && !$("boite").open) return b.focus(); }
    RetroJeux.deplacer(nav(), dx, dy);
  }
  const changerRubrique = d => { const i = (ORDRE.indexOf(active) + d + ORDRE.length + 1) % (ORDRE.length + 1); if (i === ORDRE.length) location.href = "reglages.html"; else aller(ORDRE[i]); };
  const manettes = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
  let avant = null, repete = 0;
  function boucle() {
    const m = manettes()[0];
    if (!m) avant = null;
    else if (document.hasFocus()) {
      const b = i => Boolean(m.buttons[i] && m.buttons[i].pressed);
      const e = { g: b(14) || m.axes[0] < -0.6, d: b(15) || m.axes[0] > 0.6, h: b(12) || m.axes[1] < -0.6, bas: b(13) || m.axes[1] > 0.6, a: b(0), b: b(1), lb: b(4), rb: b(5), lt: b(6), rt: b(7) };
      // Un bouton déjà enfoncé en arrivant sur la page ne compte pas.
      if (avant && !(cur().manette && cur().manette(m, avant, e))) {
        const neuf = k => e[k] && !avant[k];
        const dir = ["g", "d", "h", "bas"].find(k => e[k]);
        if (dir && (neuf(dir) || performance.now() > repete)) { repete = performance.now() + (neuf(dir) ? 380 : 110); deplacer(...{ g: [-1, 0], d: [1, 0], h: [0, -1], bas: [0, 1] }[dir]); }
        if (neuf("a") && document.activeElement && document.activeElement.matches(nav())) document.activeElement.click();
        if ($("boite").open) { if (neuf("b")) $("boite").close(); }
        else {
          if (neuf("b") && !$("boutons").contains(document.activeElement)) { const x = boutonDe(cur().cle); if (x) x.focus(); }
          if (neuf("lb")) changerRubrique(-1); if (neuf("rb")) changerRubrique(1);
          if (neuf("lt")) tourner(-1); if (neuf("rt")) tourner(1);
        }
      }
      avant = e;
    }
    requestAnimationFrame(boucle);
  }
  const nomManette = m => {
    const id = m.id.toLowerCase();
    if (/xbox|xinput|045e/.test(id)) return "Manette Xbox";
    if (/dualsense|0ce6/.test(id)) return "Manette DualSense"; if (/054c|dualshock|playstation/.test(id)) return "Manette PlayStation";
    if (/057e|pro controller|joy-con/.test(id)) return "Manette Switch";
    return m.id.replace(/\s*\(.*$/, "").trim() || "Manette";
  };
  function etatManettes() {
    const l = manettes();
    $("manette-etat").textContent = l.length > 1 ? l.length + " manettes branchées" : l.length ? nomManette(l[0]) + " branchée" : "Pas de manette branchée";
  }
  for (const e of ["gamepadconnected", "gamepaddisconnected"]) addEventListener(e, () => { etatManettes(); if (active === "manettes") dessiner(); });

  // ---------- Mise à jour de l'appli : toujours sur l'enseigne, en jaune quand il y a quelque chose à faire ----------
  const MAJ = { inconnue: "Chercher une mise à jour", recherche: "Recherche…", "a-jour": "Rétro est à jour", erreur: "Mise à jour : réessayer", installation: "Rétro se rouvre bientôt…" };
  let maj = {};
  function montrerMaj(e) {
    maj = e;
    const b = $("maj"), agir = ["disponible", "prete", "portable"].includes(e.phase);
    b.hidden = e.phase === "developpement";
    b.textContent = e.phase === "disponible" ? "Mettre à jour Rétro" : e.phase === "telechargement" ? "Mise à jour " + (e.pourcent || 0) + " %" : e.phase === "prete" ? "Redémarrer Rétro" : e.phase === "portable" ? "Télécharger la nouvelle version" : MAJ[e.phase] || MAJ.inconnue;
    b.disabled = ["telechargement", "recherche", "installation"].includes(e.phase);
    b.classList.toggle("principal", agir);
    b.title = agir && e.nouvelle ? "Version " + e.nouvelle : e.phase === "erreur" ? e.erreur || "" : e.version ? "Version " + e.version + ". Clique pour vérifier." : "";
  }
  function boutonMaj() {
    if (!window.retroApp || !retroApp.majEtat) return;
    retroApp.surMaj(montrerMaj); retroApp.majEtat().then(montrerMaj);
    $("maj").addEventListener("click", () => ({ prete: retroApp.majInstaller, disponible: retroApp.majTelecharger, portable: retroApp.majPage })[maj.phase]?.() ?? retroApp.majVerifier().then(montrerMaj));
  }

  function demarrer() {
    etatManettes(); boutonMaj();
    ouvrir(location.hash.slice(1) || "jeux");
    const b = boutonDe(cur().cle); if (b) b.focus({ preventScroll: true });
    boucle();
  }
  window.Borne = { h, dessin, rubrique, rafraichir, dessinerEcran, dessinerGros, dire, decor, titre, zoneMessage, choisir, aller, ouvrir, demander, demarrer, montrerMaj, manettes, nomManette, active: () => active, choisi, etat: () => cur() };
})();
