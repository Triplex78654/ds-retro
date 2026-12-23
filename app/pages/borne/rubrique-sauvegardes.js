// Rubrique Sauvegardes : copies de sécurité de toutes les parties, et retour à une copie.
(function () {
  "use strict";
  const { h, dire, titre, zoneMessage, demander } = Borne, R = RetroJeux;
  const ICONES = { emulateur: "puce", recomp: "eclair", retro: "disquette" }, TEINTES = { emulateur: "#1b4fd1", recomp: "#1f8f4d", retro: "#d3202b" };
  let etat = null, internes = [], occupe = false;

  // Les jeux joués dans Rétro gardent leurs sauvegardes dans la page : consoles de salon et console DS.
  const BASES = [["retro-salon", ["sauvegardes"]], ["ds-retro", ["sauvegardes"]]];
  const ouvrirBase = nom => new Promise(ok => {
    const q = indexedDB.open(nom);
    q.onupgradeneeded = () => { q.transaction.abort(); }; // la base n'existe pas encore : on ne la crée pas
    q.onsuccess = () => ok(q.result); q.onerror = () => ok(null);
  });
  async function lireInternes() {
    const l = [];
    for (const [base, magasins] of BASES) {
      const db = await ouvrirBase(base);
      if (!db) continue;
      for (const m of magasins) if (db.objectStoreNames.contains(m)) {
        const tous = await new Promise(ok => { const q = db.transaction(m).objectStore(m).getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); });
        for (const x of tous) { const d = x.donnees instanceof Uint8Array ? x.donnees : x.donnees instanceof ArrayBuffer ? new Uint8Array(x.donnees) : null; if (d && d.length) l.push({ base, magasin: m, id: String(x.id), nom: String(x.nom || x.id).replace(/^[a-z0-9]+:/, "").replace(/\|\d+$/, ""), maj: x.maj || 0, donnees: d }); }
      }
      db.close();
    }
    return l;
  }
  async function ecrireInternes(l) {
    for (const x of l) {
      const b = BASES.find(y => y[0] === x.base && y[1].includes(x.magasin));
      const db = b && await ouvrirBase(x.base);
      if (!db) continue;
      if (db.objectStoreNames.contains(x.magasin)) await new Promise((ok, ko) => { const t = db.transaction(x.magasin, "readwrite"); t.objectStore(x.magasin).put({ id: x.id, donnees: x.donnees, maj: Date.now() }); t.oncomplete = ok; t.onerror = () => ko(t.error); });
      db.close();
    }
  }
  async function lire() {
    internes = await lireInternes();
    etat = window.retroApp ? await retroApp.sauvegardesEtat() : { sources: [], copies: [] };
    Borne.rafraichir("sauvegardes");
  }

  const quand = d => new Date(d).toLocaleDateString("fr", { day: "numeric", month: "long" }) + " à " + new Date(d).toLocaleTimeString("fr", { hour: "2-digit", minute: "2-digit" });
  const r = Borne.rubrique("sauvegardes", {
    nomBoutons: "Sauvegardes trouvées",
    ouvrir: lire,
    preparer() {
      const s = etat ? etat.sources.slice() : [];
      if (internes.length) s.unshift({ id: "dans-retro", nom: "Jeux joués dans Rétro", sorte: "retro", nombre: internes.length, taille: internes.reduce((n, x) => n + x.donnees.length, 0), maj: Math.max(...internes.map(x => x.maj)) });
      r.choix = [{ nom: "Tes sauvegardes", detail: etat ? s.length + (s.length > 1 ? " endroits" : " endroit") : "recherche…" }];
      r.boutons = s.map(x => ({ cle: x.id, titre: x.nom, note: R.taille(x.taille) + (x.maj ? " · " + R.ilYA(x.maj) : ""), icone: ICONES[x.sorte], teinte: TEINTES[x.sorte], source: x }));
    },
    vide: () => (etat ? "Pas encore de sauvegarde : joue une partie, elle apparaîtra ici" : "Recherche de tes sauvegardes…"),
    gauche(b) {
      Borne.decor("plates", "nuit");
      const derniere = etat && etat.copies[0];
      return [h("p", { class: "sur" }, "Copie de sécurité"), titre(derniere ? "Copiée " + R.ilYA(derniere.date) : "Jamais copiée"),
        b ? h("p", {}, b.titre + " : " + b.source.nombre + (b.source.nombre > 1 ? " fichiers, " : " fichier, ") + R.taille(b.source.taille) + ".") : null,
        h("p", {}, "Une copie prend toutes tes sauvegardes d'un coup, dans Documents, Rétro, Sauvegardes. Celles de la Xbox et de la PS5 n'y sont pas encore."),
        zoneMessage(r.boutons.length ? "Appuie sur Copier" : "")];
    },
    droite() {
      const l = etat ? etat.copies : [];
      return [h("h3", {}, "Tes copies"),
        l.length ? h("ol", { class: "scores" }, l.slice(0, 8).map((c, i) => h("li", {}, h("b", {}, i + 1), h("span", { class: "quoi" }, quand(c.date), h("small", {}, (c.motif ? c.motif + " · " : "") + R.taille(c.sources.reduce((n, s) => n + s.taille, 0)))), h("button", { type: "button", class: "touche", disabled: occupe, onclick: () => remettre(c) }, "Remettre")))) : h("p", { class: "discret" }, "Aucune copie pour l'instant."),
        window.retroApp ? h("button", { type: "button", class: "touche", "data-garde": "dossier", onclick: () => retroApp.sauvegardesDossier() }, "Ouvrir le dossier") : null];
    },
    gros: () => ({ nom: occupe ? "Patiente" : "Copier", inactif: occupe || !r.boutons.length || !window.retroApp, agir: copier }),
  });
  async function copier() {
    occupe = true; dire("Copie en cours…"); Borne.dessinerGros();
    const rep = await retroApp.sauvegardesCopier(await lireInternes());
    occupe = false; await lire();
    dire(rep.ok ? "C'est copié." : rep.erreur, rep.ok ? "" : "erreur");
  }
  async function remettre(c) {
    const rep = await demander({ titre: "Remettre cette copie ?", contenu: [
      h("p", {}, "Tes parties redeviennent celles du " + quand(c.date) + " : " + c.sources.map(s => s.nom).join(", ") + "."),
      h("p", {}, "Rétro copie d'abord tes sauvegardes actuelles, pour pouvoir revenir en arrière. Ferme les émulateurs avant.")], choix: [["Remettre", "oui", "oui"], ["Annuler", ""]] });
    if (rep !== "oui") return;
    occupe = true; dire("Remise en place…"); Borne.dessinerEcran();
    const x = await retroApp.sauvegardesRemettre(c.nom, await lireInternes());
    if (x.ok) await ecrireInternes(x.internes);
    occupe = false; await lire();
    dire(x.ok ? "C'est remis." + (x.ignorees.length ? " Pas remis, car plus installé : " + x.ignorees.join(", ") + "." : "") : x.erreur, x.ok ? "" : "erreur");
  }
})();
