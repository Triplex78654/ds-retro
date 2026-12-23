// Rubrique Recomps : les jeux recompilés en vrais programmes PC, regroupés par jeu.
(function () {
  "use strict";
  const { h, dire, titre, zoneMessage } = Borne, R = RetroJeux, RC = Borne.recomps, S = RC.donnees;
  const CONSOLES = [["n64", "Nintendo 64"], ["switch", "Switch"], ["switch2", "Switch 2"], ["snes", "Super Nintendo"], ["nes", "NES"], ["gc", "GameCube"], ["wiiu", "Wii U"], ["wii", "Wii"]];
  const NOMS = Object.fromEntries(CONSOLES);
  const NIVEAUX = ["télécharger", "vérifier", "extraire", "ranger", "préparer"];
  const projets = {};   // projet choisi pour chaque jeu
  const nouvelles = {}; // dernière version connue de chaque recomp installée
  let occupe = false, groupes = [];

  // Un jeu = un bouton, même quand plusieurs projets existent.
  function grouper() {
    const m = new Map();
    for (const r of S.liste) { const k = r.console + "|" + r.jeu; if (!m.has(k)) m.set(k, { cle: k, console: r.console, jeu: r.jeu, projets: [] }); m.get(k).projets.push(r); }
    return [...m.values()];
  }
  const projetDe = g => g.projets.find(x => x.id === projets[g.cle]) || g.projets.find(x => RC.etat(x.id).enCours) || g.projets.find(x => RC.etat(x.id).installe) || g.projets.find(x => x.conseille) || g.projets[0];
  const aCopie = x => S.copies.has(x.id) || Boolean(RC.etat(x.id).copie);
  // e en chargement, j prête, m copie à montrer d'abord, i à installer
  function situation(x) {
    const e = RC.etat(x.id);
    if (e.enCours) return "e";
    const manque = !aCopie(x) && (x.methode === "auto" || x.methode === "disque");
    if (e.installe) return manque ? "m" : "j";
    return manque ? "m" : "i";
  }
  const ETATS = { j: ["Prête", "#1f8f4d"], i: ["À installer", "#1b4fd1"], m: ["Il manque ta copie", "#4a4a57"], e: ["En chargement", "#a35f00"] };

  const r = Borne.rubrique("recomps", {
    cherche: true, nomChoix: "Console", nomBoutons: "Recomps",
    ouvrir({ id, installer } = {}) {
      if (!id) return;
      const x = S.parId.get(id); if (!x) return;
      const g = x.console + "|" + x.jeu;
      projets[g] = id;
      r.vise = x.console; r.cle = g;
      if (installer) setTimeout(() => demarrerInstallation(x));
    },
    preparer(q) {
      groupes = grouper();
      const ancien = r.vise || (r.choix[r.c] && r.choix[r.c].id); r.vise = null;
      const l = f => groupes.filter(f), detail = n => n + (n > 1 ? " jeux" : " jeu");
      const miens = l(g => g.projets.some(aCopie)), pretes = l(g => g.projets.some(x => RC.etat(x.id).installe));
      r.choix = [];
      if (pretes.length) r.choix.push({ id: "pretes", nom: "Installées", detail: detail(pretes.length), l: pretes });
      if (miens.length) r.choix.push({ id: "miens", nom: "Pour tes jeux", detail: detail(miens.length), l: miens });
      for (const [id, nom] of CONSOLES) { const g = l(x => x.console === id); if (g.length) r.choix.push({ id, nom, detail: detail(g.length), l: g }); }
      if (!r.choix.length) r.choix = [{ id: "rien", nom: "Recomps", detail: "", l: [] }];
      r.c = Math.max(0, r.choix.findIndex(x => x.id === ancien));
      let liste = r.choix[r.c].l;
      const cherche = q.toLowerCase();
      if (cherche) liste = l(g => (g.jeu + " " + g.projets.map(x => x.projet).join(" ")).toLowerCase().includes(cherche));
      const melange = ["pretes", "miens"].includes(r.choix[r.c].id) || cherche;
      const ordre = { e: 0, j: 1, i: 2, m: 3 };
      r.boutons = liste.map(g => {
        const x = projetDe(g), s = situation(x), t = RC.habit(g.jeu);
        return { cle: g.cle, titre: g.jeu, note: (melange ? NOMS[g.console] + " · " : "") + ETATS[s][0], groupe: g, rang: ordre[s] * 2 - (aCopie(x) ? 1 : 0), ...t, teinte: ETATS[s][1] };
      }).sort((a, b) => a.rang - b.rang || a.titre.localeCompare(b.titre, "fr"));
    },
    vide: () => !RC.appli ? "Les recomps marchent dans l'appli Windows" : document.getElementById("q").value ? "Aucune recomp ne porte ce nom" : "Chargement…",
    gauche(b) {
      const c = RC.enCours();
      Borne.decor("atelier");
      if (c) {
        const p = c.enCours, attente = Object.values(S.etats).filter(e => e.enCours && e !== c).length;
        const part = p.total ? Math.min(1, p.recus / p.total) : 0;
        return [h("p", { class: "sur" }, "Recomp en chargement"), titre(p.titre),
          h("p", {}, "Avec " + p.projet + ". Tu peux jouer à autre chose pendant ce temps."),
          h("div", { class: "niveaux", "aria-hidden": "true" }, NIVEAUX.map((_, i) => { const s = h("span", { class: i + 1 < p.numero ? "fait" : "" }); if (i + 1 === p.numero) s.style.setProperty("--part", p.etape === "telecharger" ? part : 1); return s; })),
          h("p", { class: "clignote" }, p.numero ? "Niveau " + p.numero + " sur 5 : " + NIVEAUX[p.numero - 1] + (p.etape === "telecharger" && p.total ? " " + Math.round(part * 100) + " %" : "") : p.texte),
          attente ? h("p", {}, attente + (attente > 1 ? " autres attendent." : " autre attend.")) : null, zoneMessage()];
      }
      if (!b) return [h("p", { class: "sur" }, "Recomps"), titre("Des jeux devenus programmes PC"), h("p", {}, "Une recomp est un jeu traduit en vrai programme Windows, sans émulateur."), zoneMessage()];
      const x = projetDe(b.groupe), s = situation(x);
      return [h("p", { class: "sur" }, NOMS[x.console]), titre(x.jeu),
        h("p", {}, { auto: "Rétro donne ta copie au projet et le jeu démarre directement.", disque: "Rétro donne ton disque au projet et le jeu démarre directement.", demande: "Au premier lancement, le projet te demande ta copie du jeu, une seule fois.", assistant: "Le projet construit le jeu avec son propre assistant, à partir de ta copie. Ça peut être long." }[x.methode]),
        zoneMessage({ j: "Appuie sur Jouer", i: "Appuie sur Installer", m: "Montre ta copie", e: "" }[s])];
    },
    milieu() { const m = Borne.dessin(BorneDessins.MONNAYEUR); m.dataset.cle = "monnayeur"; return m; },
    droite(b) {
      if (!b) return null;
      const g = b.groupe, x = projetDe(g), e = RC.etat(x.id), s = situation(x), nouvelle = nouvelles[x.id];
      const aide = {
        j: e.version ? "Version " + e.version + (e.verifie ? ", fichier vérifié." : ", sans empreinte publiée par le projet.") : "",
        i: aCopie(x) ? "Ta copie est déjà sur ce PC." : x.methode === "assistant" ? "Rétro n'a pas vu ta copie, l'assistant te la demandera." : "Rétro n'a pas trouvé ta copie. Tu peux la montrer, ou le faire dans le jeu.",
        m: "Il faut : " + x.attendu + ". Rétro ne fournit aucun jeu.",
        e: "La borne y travaille en ce moment.",
      }[s];
      return [h("h3", {}, RC.enCours() ? x.jeu : x.projet),
        g.projets.length > 1 ? h("select", { class: "touche", "data-garde": "projet", "aria-label": "Projet", onchange: ev => { projets[g.cle] = ev.target.value; dire(""); Borne.rafraichir("recomps"); } }, g.projets.map(p => new Option(p.projet + (RC.etat(p.id).installe ? " · installé" : ""), p.id, false, p.id === x.id))) : RC.enCours() ? h("p", { class: "discret" }, x.projet) : null,
        x.description ? h("p", { class: "discret" }, x.description) : null,
        h("ul", { class: "scores" },
          h("li", {}, h("span", { class: "quoi" }, ETATS[s][0], h("small", {}, aide))),
          s === "i" && !aCopie(x) && x.methode === "demande" ? h("li", {}, h("span", { class: "quoi" }, "Ta copie"), h("button", { type: "button", class: "touche", "data-garde": "copie", onclick: () => montrerCopie(x) }, "Montrer")) : null,
          e.installe && nouvelle && nouvelle !== e.version ? h("li", {}, h("span", { class: "quoi" }, "Nouvelle version", h("small", {}, nouvelle)), h("button", { type: "button", class: "touche", "data-garde": "maj", onclick: () => demarrerInstallation(x) }, "Installer")) : null,
          e.installe ? h("li", {}, h("span", { class: "quoi" }, "Dossier", h("small", {}, "sauvegardes, mods, réglages")), h("button", { type: "button", class: "touche", "data-garde": "dossier", onclick: () => retroApp.recompDossier(x.id) }, "Ouvrir")) : null,
          h("li", {}, h("span", { class: "quoi" }, "Page du projet"), h("a", { class: "touche", "data-garde": "page", href: RC.lien(x), target: "_blank", rel: "noopener" }, "Voir")))];
    },
    gros(b) {
      if (!b) return null;
      const x = projetDe(b.groupe), s = situation(x);
      if (s === "e") return { nom: "Arrêter", fond: "#4a4a57", agir: () => retroApp.recompAnnuler(x.id) };
      if (s === "m") return { nom: "Montrer ma copie", fond: "#a35f00", agir: () => montrerCopie(x), inactif: occupe };
      if (s === "i") return { nom: "Installer", fond: "var(--bleu)", agir: () => demarrerInstallation(x), inactif: occupe };
      return { nom: occupe ? "Patiente" : "Jouer", agir: () => jouer(x), inactif: occupe };
    },
    surChoix(b) { if (b) verifierVersion(projetDe(b.groupe)); },
  });

  // Une seule vérification par recomp installée et par ouverture de l'appli.
  function verifierVersion(x) {
    if (!RC.etat(x.id).installe || x.id in nouvelles) return;
    nouvelles[x.id] = null;
    retroApp.recompDerniereVersion(x.id).then(v => { nouvelles[x.id] = v; if (v && v !== RC.etat(x.id).version && Borne.active() === "recomps") Borne.dessinerEcran(); });
  }
  async function montrerCopie(x) {
    if (occupe) return;
    occupe = true; const rep = await RC.donnerCopie(x.id); occupe = false;
    dire(rep.ok ? "Copie reconnue : " + rep.nom : rep.annule ? "" : rep.erreur, rep.ok || rep.annule ? "" : "erreur");
    Borne.dessinerEcran();
  }
  async function demarrerInstallation(x) {
    dire("");
    const rep = await RC.installer(x.id);
    if (!rep) return;
    delete nouvelles[x.id];
    if (Borne.active() !== "recomps") return;
    dire(rep.ok ? x.projet + " est installé." : rep.erreur, rep.ok ? "" : "erreur");
  }
  async function jouer(x) {
    if (occupe) return;
    occupe = true; dire(x.projet + " démarre. Ferme-le pour revenir ici.");
    Borne.dessinerGros();
    const rep = await RC.lancer(x.id); occupe = false;
    if (rep.ok && rep.court) dire("Le programme s'est refermé tout de suite. Ouvre son dossier ou la page du projet pour voir ce qu'il lui faut.", "erreur");
    else dire(rep.ok ? "" : rep.erreur, "erreur");
    Borne.dessinerEcran();
  }
  RC.surChangement.push(() => {
    if (Borne.active() !== "recomps") return;
    // Pendant un téléchargement, seul l'écran change : la liste reste en place.
    const s = JSON.stringify(Object.entries(S.etats).map(([k, e]) => [k, e.installe, Boolean(e.enCours), e.copie])) + S.copies.size + S.liste.length;
    if (s === r.signature) return Borne.dessinerEcran();
    r.signature = s; Borne.rafraichir("recomps");
  });
})();
