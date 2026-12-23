// Rubrique Émulateurs : installer, mettre à jour, et ajouter les fichiers de sa propre console.
(function () {
  "use strict";
  const { h, dire, titre, zoneMessage } = Borne, R = RetroJeux;
  const LISTE = Object.values(R.CONSOLES).filter(c => c.externe).flatMap(c => (c.id === "switch2" ? Object.entries(R.EMULATEURS_SWITCH2).map(([id, nom]) => ({ id, nom, console: c })) : [{ id: c.id, nom: c.externe, console: c }]));
  const etats = {}, nouvelles = {};
  let occupe = false, charge = false;
  const manque = e => (e && e.systeme && Object.values(e.systeme).filter(f => f.obligatoire && !f.present)) || [];
  // GitHub limite le nombre de questions : une vérification toutes les 6 heures suffit.
  const memoire = () => { try { return JSON.parse(localStorage.getItem("retro-versions") || "{}") || {}; } catch (e) { return {}; } };

  const r = Borne.rubrique("emulateurs", {
    nomBoutons: "Émulateurs",
    ouvrir({ id, manque: m } = {}) { if (id) r.cle = id; lire().then(() => { if (m) dire("Avant de jouer, ajoute ce qui manque : tableau de droite.", "erreur"); verifier(); }); },
    preparer() {
      const prets = LISTE.filter(x => etats[x.id] && etats[x.id].installe).length;
      r.choix = [{ nom: "Émulateurs", detail: charge ? prets + " installé" + (prets > 1 ? "s" : "") + " sur " + LISTE.length : "lecture…" }];
      r.boutons = LISTE.map(x => {
        const e = etats[x.id], m = manque(e), n = nouvelle(x.id);
        const [note, teinte] = !e || !e.installe ? ["À installer", "#4a4a57"] : m.length ? ["Il manque : " + m[0].titre, "#a35f00"] : n ? ["Nouvelle version", "#1b4fd1"] : ["Prêt", "#1f8f4d"];
        return { cle: x.id, titre: x.nom, note: note + " · " + x.console.nom, icone: "puce", teinte, emu: x };
      });
    },
    gauche(b) {
      Borne.decor("espace", "nuit");
      const x = b.emu, e = etats[x.id], n = nouvelle(x.id);
      return [h("p", { class: "sur" }, x.console.nom), titre(x.nom),
        h("p", {}, !window.retroApp ? "Disponible dans l'appli Windows." : !e || !e.installe ? "Pas encore installé. Rétro le prend sur la page officielle du projet." : "Version " + (e.version || "inconnue") + (n ? ". La " + n + " est sortie." : ".")),
        e && e.systeme && Object.keys(e.systeme).length ? h("p", {}, "Les clés, le firmware et le BIOS viennent de ta propre console. Rétro ne les fournit pas et ils restent sur ton PC.") : null, zoneMessage()];
    },
    droite(b) {
      const x = b.emu, e = etats[x.id], sys = Object.entries((e && e.systeme) || {});
      return [h("h3", {}, sys.length ? "Fichiers de ta console" : "Jeux acceptés"),
        sys.length ? h("ul", { class: "scores" }, sys.map(([quoi, f]) => h("li", { title: f.aide }, h("span", { class: "quoi" }, f.titre, h("small", {}, f.present ? "Ajouté" + (f.detail ? " : " + f.detail : "") : f.obligatoire ? "À ajouter" : "Conseillé")),
          h("button", { type: "button", class: "touche", "data-garde": quoi, disabled: occupe, onclick: () => importer(x.id, quoi, f.dossierSeul) }, f.present ? "Changer" : "Ajouter"),
          f.dossierPossible && !f.dossierSeul ? h("button", { type: "button", class: "touche", "data-garde": quoi + "-dossier", disabled: occupe, title: "Choisir un dossier entier", onclick: () => importer(x.id, quoi, true) }, "Dossier") : null))) : h("p", {}, x.console.formats),
        x.id === "switch2-fritchii" && window.retroApp ? h("button", { type: "button", class: "touche", "data-garde": "choisir", disabled: occupe, title: "Garde ton installation à toi, avec ses clés et ses sauvegardes", onclick: () => travailler(() => retroApp.choisirFritchii(), "Rétro utilise ton Fritchii.") }, "Choisir mon Fritchii") : null,
        h("a", { class: "touche", "data-garde": "page", href: x.console.page }, "Page " + x.console.nom)];
    },
    gros(b) {
      if (!b || !window.retroApp) return null;
      const e = etats[b.emu.id];
      if (occupe) return { nom: "Patiente", inactif: true };
      if (!e || !e.installe) return { nom: "Installer", fond: "var(--bleu)", agir: () => installer(b.emu) };
      if (nouvelle(b.emu.id)) return { nom: "Mettre à jour", fond: "var(--bleu)", agir: () => installer(b.emu) };
      if (e.externe) return { nom: "Prêt", fond: "#1f8f4d", inactif: true };
      return { nom: "Vérifier", fond: "#4a4a57", agir: () => verifier(b.emu.id) };
    },
  });
  const nouvelle = id => { const e = etats[id], v = nouvelles[id]; return e && e.installe && !e.externe && v && v !== e.version ? v : null; };
  async function lire() {
    if (window.retroApp) await Promise.all(LISTE.map(async x => { etats[x.id] = await retroApp.emulateurEtat(x.id).catch(() => null); }));
    charge = true; Borne.rafraichir("emulateurs");
  }
  async function verifier(seul) {
    if (!window.retroApp) return;
    const m = memoire();
    if (seul) dire("Vérification…");
    for (const x of LISTE) {
      if (seul ? x.id !== seul : !(etats[x.id] && etats[x.id].installe)) continue;
      if (!seul && m[x.id] && Date.now() - m[x.id].date < 6 * 3600e3) { nouvelles[x.id] = m[x.id].version; continue; }
      const v = await retroApp.derniereVersionEmulateur(x.id).catch(() => null);
      if (v) { nouvelles[x.id] = v; m[x.id] = { version: v, date: Date.now() }; }
      if (seul) dire(!v ? "La page du projet ne répond pas. Réessaie plus tard." : nouvelle(x.id) ? "" : "C'est la dernière version.", v ? "" : "erreur");
    }
    try { localStorage.setItem("retro-versions", JSON.stringify(m)); } catch (e) {}
    Borne.rafraichir("emulateurs");
  }
  async function travailler(f, fini) {
    occupe = true; Borne.dessinerEcran();
    const arret = retroApp.surProgression(p => { if (Borne.active() === "emulateurs") dire(p.etape === "telechargement" && p.total ? p.texte + " : " + Math.round(p.recus / p.total * 100) + " %" : p.texte); });
    const rep = await f(); arret(); occupe = false; await lire();
    if (Borne.active() === "emulateurs") { dire(rep.ok ? fini : rep.annule ? "" : rep.erreur, rep.ok || rep.annule ? "" : "erreur"); Borne.dessinerEcran(); }
  }
  const installer = x => travailler(() => retroApp.installerEmulateur(x.id), x.nom + " est prêt.");
  const importer = (id, quoi, dossier) => travailler(() => retroApp.importerSysteme(id, quoi, Boolean(dossier)), "C'est rangé.");
})();
