// Ce que les rubriques Jeux et Recomps partagent : habillage des titres, liste des recomps, installation et lancement.
(function () {
  "use strict";
  const { h, demander } = Borne, R = RetroJeux;

  // ---------- Habillage d'un jeu : icône, décor, couleurs, d'après son titre ----------
  const GENRES = [
    ["course", ["drapeau", "roue"], /kart|racing|\brac(e|er|ers)\b|gran turismo|f-?zero|rally|excite|cruis|need for speed|\bnfs\b|forza|burnout|ridge|wipeout|snowboard|1080|\bssx\b|top gear|course|moto|drift|riders|driver/i],
    ["espace", ["eclair", "etoile"], /star ?fox|star wars|\bstar\b|space|galaxy|metroid|xeno|halo|ratchet|gradius|r-type|alien|astro|mass effect|starfield|rogue/i],
    ["aventure", ["epee", "feuille"], /zelda|link'?s|fantasy|pok[eé]mon|pokopia|fire emblem|animal crossing|dragon|skyrim|souls|\bring\b|witcher|golden sun|chrono|earthbound|quest|kingdom|colossus|god of war|uncharted|resident|castlevania|hyrule|\bmana\b|persona|monster|assassin|last of us|horizon|aventure|eternal/i],
    ["plates", ["etoile", "gemme", "goutte"], /mario|kirby|donkey|\bdk|sonic|banjo|crash|spyro|rayman|yoshi|wario|splatoon|\bjak\b|mega ?man|luigi|bomberman|plateforme|pikmin|paper/i],
  ];
  const TEINTES = ["#1f8f4d", "#d3202b", "#a35f00", "#138a7a", "#6a3fd0", "#c23a78", "#1b4fd1", "#8a4a1a", "#0f7f96"];
  const CIELS = { course: ["bleu", "ocre", "vert", "rose"], espace: ["nuit"], aventure: ["vert", "ocre", "nuit", "bleu"], plates: ["bleu", "rose", "ocre", "vert"] };
  const hacher = t => { let v = 7; for (const c of String(t).toLowerCase()) v = (v * 31 + c.charCodeAt(0)) >>> 0; return v; };
  function habit(titre) {
    const n = hacher(titre), g = GENRES.find(x => x[2].test(titre)) || GENRES[[2, 3, 1][n % 3]];
    return { decor: g[0], icone: g[1][n % g[1].length], teinte: TEINTES[(n >>> 3) % TEINTES.length], palette: CIELS[g[0]][(n >>> 5) % CIELS[g[0]].length] };
  }
  // « Legend of Zelda, The - Majora's Mask (USA) (Rev 1).z64 » → « The Legend of Zelda : Majora's Mask »
  function titreJeu(nom) {
    const t = R.nomLisible(nom), propre = t.replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/\s+/g, " ").trim() || t;
    return propre.replace(/^(.+?), (The|A|An|Le|La|Les)\b/i, "$2 $1").replace(/ - /g, " : ");
  }

  // ---------- Recomps ----------
  const S = { liste: [], parId: new Map(), etats: {}, parJeu: {}, copies: new Set(), pret: false };
  const appli = Boolean(window.retroApp && retroApp.recompsTout);
  const surChangement = [];
  const prevenir = () => { for (const f of surChangement) f(); };
  async function charger() {
    if (!appli) { S.pret = true; return prevenir(); }
    const t = await retroApp.recompsTout();
    S.liste = t.recomps; S.etats = t.etats; S.parId = new Map(t.recomps.map(r => [r.id, r]));
    S.pret = true; prevenir();
    await relier();
  }
  // Quels jeux du PC ont une recomp (lecture des fichiers : une seule fois par fichier, ensuite c'est retenu).
  async function relier() {
    if (!appli) return;
    S.parJeu = await retroApp.recompsCorrespondances().catch(() => ({}));
    S.copies = new Set(Object.values(S.parJeu).flat());
    prevenir();
  }
  const pour = j => (S.parJeu[R.cle(j)] || []).map(id => S.parId.get(id)).filter(Boolean);
  // Quand un jeu a plusieurs projets : celui qui est installé, sinon le conseillé, sinon le plus suivi sur GitHub.
  const meilleur = l => l.find(x => etat(x.id).installe) || l.find(x => x.conseille) || [...l].sort((a, b) => b.etoiles - a.etoiles)[0];
  const etat = id => S.etats[id] || { installe: false };
  const enCours = () => Object.values(S.etats).find(e => e.enCours && e.enCours.etape !== "attente") || Object.values(S.etats).find(e => e.enCours) || null;
  if (appli) retroApp.surRecomp(p => {
    S.etats[p.id] = { ...(S.etats[p.id] || {}), enCours: p.etape === "fini" ? null : p };
    prevenir();
  });

  const lien = r => r.page || "https://github.com/" + r.depot;
  // Un projet d'un inconnu ne s'installe jamais sans que le joueur l'ait vu.
  async function installer(id) {
    const r = S.parId.get(id), e = etat(id);
    if (!r || e.enCours) return null;
    if (!e.installe) {
      const rep = await demander({
        titre: "Installer " + r.projet + " ?",
        contenu: [
          h("p", {}, "C'est un vrai programme Windows, fait par des passionnés et pas par Rétro. Il vient de leur page : ", h("a", { href: lien(r), target: "_blank", rel: "noopener" }, lien(r).replace("https://", "")), "."),
          h("p", {}, "Rétro vérifie que le fichier reçu est bien celui publié là-bas, mais pas ce que fait le programme. Installe-le si tu fais confiance au projet."),
          h("p", {}, "Le jeu n'est pas dedans : il faut ta propre copie."),
        ],
        choix: [["Installer", "oui", "oui"], ["Annuler", ""]],
      });
      if (rep !== "oui") return null;
    }
    S.etats[id] = { ...e, enCours: { id, titre: r.jeu, projet: r.projet, etape: "attente", numero: 0, texte: "En file d'attente" } };
    prevenir();
    const rep = await retroApp.recompInstaller(id);
    S.etats[id] = rep.ok ? { ...rep.etat, enCours: null } : { ...e, enCours: null };
    prevenir();
    return rep;
  }
  async function lancer(id) {
    const debut = Date.now();
    const rep = await retroApp.recompLancer(id, { manette: Borne.manettes().length > 0 });
    if (rep.ok) R.noterPartie("recomp:" + id, debut, rep.duree || 0);
    const t = await retroApp.recompsTout(); S.etats = t.etats; prevenir();
    return rep;
  }
  async function donnerCopie(id) {
    const rep = await retroApp.recompDonnerCopie(id);
    if (rep.ok) { S.copies.add(id); S.etats[id] = { ...etat(id), copie: rep.nom }; prevenir(); }
    return rep;
  }
  Borne.recomps = { appli, charger, relier, pour, meilleur, etat, enCours, installer, lancer, donnerCopie, lien, surChangement, donnees: S, habit, titreJeu };
})();
