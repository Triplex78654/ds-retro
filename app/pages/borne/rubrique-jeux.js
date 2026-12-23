// Rubrique Jeux : les jeux du PC, console par console, lancés avec l'émulateur ou la recomp.
(function () {
  "use strict";
  const { h, dire, titre, zoneMessage, aller } = Borne, R = RetroJeux, RC = Borne.recomps;
  const NOMS = { ds: "DS et Game Boy" };
  const nomConsole = id => NOMS[id] || (R.CONSOLES[id] || {}).nom || id;
  const lireObjet = k => { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) { return {}; } };
  let jeux = [], charge = false, onglet = "Parties", occupe = false;
  const dossiers = {}, emus = {};

  const r = Borne.rubrique("jeux", {
    cherche: true, nomChoix: "Console", nomBoutons: "Tes jeux",
    preparer(q) {
      const fav = R.favoris(), par = {};
      for (const j of jeux) (par[j.console] || (par[j.console] = [])).push(j);
      const n = l => (l ? l.length : 0), mot = x => x + (x > 1 ? " jeux" : " jeu");
      const consoles = Object.keys(R.CONSOLES).sort((a, b) => (n(par[b]) > 0) - (n(par[a]) > 0));
      const ancien = r.choix[r.c] && r.choix[r.c].id;
      r.choix = [{ id: "tous", nom: "Tous tes jeux", detail: charge ? mot(jeux.length) : "recherche…", jeux }];
      const favoris = jeux.filter(j => fav.has(R.cle(j)));
      if (favoris.length) r.choix.push({ id: "favoris", nom: "Favoris", detail: mot(favoris.length), jeux: favoris });
      for (const c of consoles) r.choix.push({ id: c, nom: nomConsole(c), detail: n(par[c]) ? mot(n(par[c])) : "aucun jeu", jeux: par[c] || [] });
      const vise = ancien || localStorage.getItem("retro-borne-console") || "tous";
      r.c = Math.max(0, r.choix.findIndex(x => x.id === vise));
      const actuel = r.choix[r.c], cherche = q.toLowerCase();
      let l = actuel.jeux;
      if (cherche) l = jeux.filter(j => (RC.titreJeu(j.nom) + " " + j.nom).toLowerCase().includes(cherche));
      if (actuel.id === "tous" || cherche) {
        const rang = new Map(R.recents().map((x, i) => [x.cle, i]));
        l = [...l].sort((a, b) => (rang.get(R.cle(a)) ?? 999) - (rang.get(R.cle(b)) ?? 999) || RC.titreJeu(a.nom).localeCompare(RC.titreJeu(b.nom), "fr"));
      }
      const melange = actuel.id === "tous" || actuel.id === "favoris" || cherche;
      r.boutons = l.map(j => {
        const t = RC.titreJeu(j.nom), rec = RC.pour(j);
        const recomp = rec.some(x => RC.etat(x.id).installe) ? "Recomp prête" : rec.length ? "Recomp" : "";
        return { cle: R.cle(j), titre: t, note: [melange ? nomConsole(j.console) : "", recomp].filter(Boolean).join(" · "), jeu: j, ...RC.habit(t) };
      });
    },
    surLevier: c => localStorage.setItem("retro-borne-console", c.id),
    surChoix() { onglet = "Parties"; },
    vide() {
      const c = r.choix[r.c];
      if (document.getElementById("q").value) return "Aucun jeu ne porte ce nom";
      return !charge ? "Rétro cherche tes jeux…" : R.CONSOLES[c.id] ? "Pas encore de jeu " + c.nom : "Pas encore de jeu";
    },
    gauche(b) {
      const c = r.choix[r.c];
      if (!b) {
        Borne.decor("atelier");
        const chemin = dossiers[c.id];
        if (R.CONSOLES[c.id] && chemin === undefined && window.retroApp) { dossiers[c.id] = null; retroApp.cheminDossier(c.id).then(x => { dossiers[c.id] = x; Borne.rafraichir("jeux"); }); }
        const C = R.CONSOLES[c.id];
        return [h("p", { class: "sur" }, c.nom), titre("Insère un jeu"),
          h("p", {}, chemin ? ["Mets tes jeux dans ", h("code", {}, chemin), ". Rétro cherche aussi tout seul dans ton PC."] : "Rétro cherche tes jeux tout seul dans tes dossiers et tes disques."),
          C ? h("p", {}, C.formats) : null, zoneMessage()];
      }
      const j = b.jeu;
      Borne.decor(b.decor, b.palette);
      const rec = RC.pour(j), m = mode(j, rec);
      return [
        h("p", { class: "sur" }, nomConsole(j.console)), titre(b.titre),
        rec.length ? h("div", { class: "choix" },
          h("button", { type: "button", class: "touche", "data-garde": "emu", "aria-pressed": String(m === "emu"), onclick: () => garderMode(j, "emu") }, "Émulateur"),
          h("button", { type: "button", class: "touche", "data-garde": "recomp", "aria-pressed": String(m !== "emu"), onclick: () => garderMode(j, (rec.find(x => RC.etat(x.id).installe) || rec.find(x => x.conseille) || rec[0]).id) }, "Recomp"),
          m !== "emu" && rec.length > 1 ? h("select", { class: "touche", "data-garde": "projet", "aria-label": "Projet de recomp", onchange: e => garderMode(j, e.target.value) }, rec.map(x => new Option(x.projet, x.id, false, x.id === m))) : null) : null,
        h("p", {}, phrase(j, m)), zoneMessage(m !== "emu" && !RC.etat(m).installe ? "" : "Appuie sur Jouer")];
    },
    droite(b) {
      if (!b) return null;
      const j = b.jeu, rec = RC.pour(j), m = mode(j, rec);
      return [h("div", { class: "onglets" }, ["Parties", "Mods", "Options"].map(o => h("button", { type: "button", class: "touche", "data-garde": "o" + o, "aria-pressed": String(o === onglet), onclick: () => { onglet = o; Borne.dessinerEcran(); } }, o))),
        onglet === "Parties" ? parties(j, rec) : onglet === "Mods" ? mods(j, m) : options(j, rec)].flat();
    },
    gros(b) {
      if (!b) return window.retroApp ? { nom: "Ajouter un dossier", agir: ajouterDossier, fond: "var(--bleu)", inactif: occupe } : null;
      const m = mode(b.jeu, RC.pour(b.jeu));
      if (m !== "emu" && !RC.etat(m).installe) return { nom: "Installer", fond: "var(--bleu)", agir: () => aller("recomps", { id: m, installer: true }) };
      return { nom: occupe ? "Patiente" : "Jouer", inactif: occupe, agir: () => jouer(b.jeu, m) };
    },
  });

  // ---------- Émulateur ou recomp : retenu pour chaque jeu ----------
  function mode(j, rec) {
    const v = lireObjet("retro-modes")[R.cle(j)];
    if (v === "emu" || rec.some(x => x.id === v)) return v;
    const installee = rec.find(x => RC.etat(x.id).installe);
    return installee ? installee.id : "emu";
  }
  function garderMode(j, m) {
    try { localStorage.setItem("retro-modes", JSON.stringify({ ...lireObjet("retro-modes"), [R.cle(j)]: m })); } catch (e) {}
    dire(""); Borne.dessinerEcran();
  }
  function phrase(j, m) {
    if (m !== "emu") { const x = RC.donnees.parId.get(m); return x.projet + ", un vrai programme PC" + (RC.etat(m).installe ? "." : ". Il reste à l'installer."); }
    const C = R.CONSOLES[j.console];
    if (!C.externe) return C.ds ? "Dans la console DS de Rétro." : "Directement dans Rétro.";
    const e = emus[R.emulateurId(j.console)], nom = R.emulateurNom(j.console);
    if (!e) return "Avec " + nom + ".";
    if (!e.installe) return "Avec " + nom + ", installé tout seul au premier lancement.";
    const manque = manqueDe(e, j);
    return manque ? "Avec " + nom + ". Il manque : " + manque.titre + "." : "Avec " + nom + " " + (e.version || "") + (j.miseAJour ? ", mise à jour du jeu trouvée." : ", prêt.");
  }
  const manqueDe = (e, j) => (e && e.systeme && (Object.entries(e.systeme).find(([quoi, f]) => f.obligatoire && !f.present && !(j.console === "switch2" && quoi === "cles" && /\.nup$/i.test(j.nom))) || [])[1]) || null;

  // ---------- Tableau de droite ----------
  const duree = ms => { const m = Math.round(ms / 60000); return m < 1 ? "1 min" : m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
  const jour = d => { const j = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return j === 0 ? "Aujourd'hui" : j === 1 ? "Hier" : j < 7 ? new Date(d).toLocaleDateString("fr", { weekday: "long" }).replace(/^./, c => c.toUpperCase()) : new Date(d).toLocaleDateString("fr", { day: "numeric", month: "long" }); };
  function parties(j, rec) {
    const l = R.parties(R.cle(j)).concat(rec.flatMap(x => R.parties("recomp:" + x.id).map(p => ({ ...p, recomp: true })))).sort((a, b) => b.date - a.date);
    if (!l.length) { const d = R.dernierLancement(j); return h("p", { class: "discret" }, d ? "Lancé " + R.ilYA(d) + ". Tes prochaines parties s'affichent ici avec leur durée." : "Pas encore de partie. À toi d'ouvrir le tableau des scores."); }
    const total = l.reduce((n, p) => n + p.duree, 0);
    return [h("ol", { class: "scores" }, l.slice(0, 4).map((p, i) => h("li", {}, h("b", {}, i + 1), h("span", { class: "quoi" }, jour(p.date), p.recomp ? h("small", {}, "avec la recomp") : null), h("span", { class: "valeur" }, duree(p.duree))))),
      l.length > 1 ? h("p", { class: "discret" }, "En tout : " + duree(total)) : null];
  }
  function mods(j, m) {
    if (m !== "emu") return [h("p", {}, "Les mods de cette recomp se mettent dans son dossier, ou depuis son propre menu."), h("button", { type: "button", class: "touche", "data-garde": "dossier", disabled: !RC.etat(m).installe, onclick: () => retroApp.recompDossier(m) }, "Ouvrir son dossier")];
    if (!["switch", "switch2"].includes(j.console)) { const nom = R.emulateurNom(j.console); return h("p", { class: "discret" }, nom ? "Pour cette console, les mods se règlent dans " + nom + "." : "Pas de mods pour les jeux joués directement dans Rétro."); }
    const id = R.emulateurId(j.console), e = emus[id], l = (e && e.mods) || [];
    return [h("ul", { class: "scores" }, l.length ? l.map(x => h("li", {}, h("b", {}, "+"), h("span", { class: "quoi" }, x.nom, h("small", {}, "jeu " + x.id)), h("button", { type: "button", class: "touche", onclick: async () => { const rep = await retroApp.retirerMod(id, x.id, x.nom); if (rep.ok) { emus[id] = rep.etat; Borne.dessinerEcran(); } else dire(rep.erreur, "erreur"); } }, "Retirer"))) : h("li", {}, h("span", { class: "quoi" }, "Aucun mod dans " + R.emulateurNom(j.console)))),
      h("button", { type: "button", class: "touche", "data-garde": "mod", disabled: occupe || !window.retroApp, onclick: () => ajouterMod(id) }, "Ajouter un mod (.zip, .7z)")];
  }
  async function ajouterMod(id) {
    const rep = await avecProgression(() => retroApp.importerMod(id, false));
    if (rep.ok) { emus[id] = rep.etat; dire("Mod ajouté. Il se charge tout seul au lancement."); } else if (!rep.annule) dire(rep.erreur, "erreur"); else dire("");
    Borne.dessinerEcran();
  }
  function options(j, rec) {
    const fav = R.estFavori(j), C = R.CONSOLES[j.console];
    return h("ul", { class: "scores" },
      h("li", {}, h("span", { class: "quoi" }, "Favori"), h("button", { type: "button", class: "touche", "data-garde": "fav", "aria-pressed": String(fav), onclick: () => { R.basculerFavori(j); Borne.ouvrir("jeux"); } }, fav ? "Oui" : "Non")),
      j.console === "switch2" ? h("li", {}, h("span", { class: "quoi" }, "Émulateur"), h("select", { class: "touche", "data-garde": "moteur", "aria-label": "Émulateur Switch 2", onchange: e => { R.choisirEmulateur("switch2", e.target.value); lireEmulateur("switch2"); Borne.dessinerEcran(); } }, Object.entries(R.EMULATEURS_SWITCH2).map(([id, n]) => new Option(n, id, false, id === R.emulateurId("switch2"))))) : null,
      h("li", {}, h("span", { class: "quoi" }, "Fiche du jeu", h("small", {}, C.externe ? "fichiers de la console, liens" : "réglages, liens")), h("a", { class: "touche", href: R.lienFiche(j) }, "Ouvrir")),
      window.retroApp ? h("li", {}, h("span", { class: "quoi" }, "Dossier de la console"), h("button", { type: "button", class: "touche", onclick: () => retroApp.ouvrirDossier(j.console) }, "Ouvrir")) : null);
  }

  // ---------- Lancement ----------
  async function avecProgression(f) {
    occupe = true; Borne.dessinerGros();
    const arret = retroApp.surProgression(p => dire(p.etape === "telechargement" && p.total ? p.texte + " : " + Math.round(p.recus / p.total * 100) + " %" : p.texte));
    try { return await f(); } catch (e) { return { ok: false, erreur: String(e.message || e) }; } finally { arret(); occupe = false; Borne.dessinerGros(); }
  }
  async function jouer(j, m) {
    if (occupe) return;
    if (m !== "emu") {
      occupe = true; Borne.dessinerGros(); R.noterLancement(j);
      dire("La recomp démarre. Ferme-la pour revenir ici.");
      const rep = await RC.lancer(m);
      occupe = false;
      dire(!rep.ok ? rep.erreur : rep.court ? "La recomp s'est refermée tout de suite. Regarde son dossier (onglet Mods) ou la page du projet." : "", rep.ok && !rep.court ? "" : "erreur");
      return Borne.dessinerEcran();
    }
    const C = R.CONSOLES[j.console];
    if (!C.externe) { if (C.ds) R.noterLancement(j); location.href = C.ds ? "index.html?jeu=" + encodeURIComponent(j.nom) : R.lienFiche(j) + "&lancer=1"; return; }
    if (!window.retroApp) return dire("Cette console marche dans l'appli Windows.", "erreur");
    const emu = R.emulateurId(j.console);
    let e = await retroApp.emulateurEtat(emu);
    if (!e.installe) {
      const rep = await avecProgression(() => retroApp.installerEmulateur(emu));
      if (!rep.ok) return dire("Installation impossible : " + rep.erreur + ". Vérifie ta connexion.", "erreur");
      e = rep.etat;
    }
    emus[emu] = e;
    if (manqueDe(e, j)) return aller("emulateurs", { id: emu, manque: true });
    R.noterLancement(j);
    let disposition = {};
    try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) for (const [code, lettre] of await navigator.keyboard.getLayoutMap()) if (/^Key[A-Z]$/.test(code)) disposition[code] = lettre; } catch (x) {}
    dire(e.nom + " s'ouvre. Ferme-le pour revenir ici.");
    const debut = Date.now();
    const rep = await avecProgression(() => retroApp.lancerExterne(j.console, j.nom, { manette: Borne.manettes().length > 0, disposition, emulateur: emu }));
    if (rep.ok) R.noterPartie(R.cle(j), debut, Date.now() - debut);
    dire(rep.ok ? rep.info || "" : "Lancement impossible : " + rep.erreur, rep.ok ? "" : "erreur");
    Borne.rafraichir("jeux");
  }
  async function ajouterDossier() {
    occupe = true; dire("Choisis un dossier ou un disque où chercher tes jeux."); Borne.dessinerGros();
    const rep = await retroApp.chercherJeux(); occupe = false;
    dire(rep.annule ? "" : rep.ok ? rep.trouves + (rep.trouves > 1 ? " jeux trouvés." : " jeu trouvé.") : rep.erreur, rep.ok || rep.annule ? "" : "erreur");
    await lister();
  }

  // ---------- Données ----------
  async function lister() { jeux = await R.listerTout(); charge = true; Borne.rafraichir("jeux"); }
  async function lireEmulateur(c) {
    if (!window.retroApp || !R.CONSOLES[c].externe) return;
    const id = R.emulateurId(c); emus[id] = await retroApp.emulateurEtat(id).catch(() => null);
    if (Borne.active() === "jeux") Borne.dessinerEcran();
  }
  RC.surChangement.push(() => Borne.rafraichir("jeux"));
  lister().then(async () => {
    await Promise.all([...new Set(jeux.map(j => j.console))].map(lireEmulateur));
    const b = document.activeElement === document.body && document.querySelector('.jeton[aria-pressed="true"]'); if (b) b.focus({ preventScroll: true });
    RC.charger();
  });
  if (window.retroApp) {
    let dernier = 0;
    addEventListener("focus", () => { if (Date.now() - dernier > 3000 && !occupe) { dernier = Date.now(); lister(); } });
    retroApp.surRecherche(p => { if (p.etape === "fini" && p.resultat) lister().then(RC.relier); });
  }
})();
