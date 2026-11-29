(function () {
  "use strict";

  const CLE = "retro-liens-personnels-v1";
  const $ = id => document.getElementById(id);
  let scopeActif = "", apresChangement = null;

  function lire() {
    try {
      const donnees = JSON.parse(localStorage.getItem(CLE) || "{}");
      return donnees && typeof donnees === "object" && !Array.isArray(donnees) ? donnees : {};
    } catch (_) { return {}; }
  }
  function liste(scope) {
    const resultats = lire()[scope];
    return Array.isArray(resultats) ? resultats.filter(x => {
      if (!x || typeof x.url !== "string" || typeof x.nom !== "string") return false;
      try {
        const u = new URL(x.url);
        return u.protocol === "https:" && Boolean(u.hostname) && !u.username && !u.password;
      } catch (_) { return false; }
    }) : [];
  }
  function ecrire(donnees) {
    localStorage.setItem(CLE, JSON.stringify(donnees));
  }
  function creerLien(item) {
    const a = document.createElement("a");
    a.href = item.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = item.nom;
    return a;
  }
  function dessiner(scope, cible) {
    cible.replaceChildren();
    const liens = liste(scope);
    if (!liens.length) {
      const vide = document.createElement("li");
      vide.className = "lien-vide";
      vide.textContent = "Aucun lien enregistré pour l'instant.";
      cible.appendChild(vide);
      return;
    }
    for (const item of liens) {
      const li = document.createElement("li");
      const a = creerLien(item);
      const hote = document.createElement("small");
      try { hote.textContent = new URL(item.url).hostname; } catch (_) { hote.textContent = item.url; }
      const texte = document.createElement("span");
      texte.append(a, hote);
      const actions = document.createElement("span");
      actions.className = "actions";
      const ouvrir = document.createElement("a");
      ouvrir.className = "btn";
      ouvrir.href = item.url;
      ouvrir.target = "_blank";
      ouvrir.rel = "noopener noreferrer";
      ouvrir.textContent = "Ouvrir";
      actions.appendChild(ouvrir);
      li.append(texte, actions);
      cible.appendChild(li);
    }
  }
  function dessinerGestion() {
    const cible = $("liens-enregistres");
    cible.replaceChildren();
    const liens = liste(scopeActif);
    if (!liens.length) {
      const vide = document.createElement("li");
      vide.className = "lien-vide";
      vide.textContent = "Aucun lien enregistré. Ajoute-en un ci-dessous.";
      cible.appendChild(vide);
      return;
    }
    for (const item of liens) {
      const li = document.createElement("li");
      const a = creerLien(item);
      const detail = document.createElement("small");
      detail.textContent = item.url;
      const texte = document.createElement("span");
      texte.append(a, detail);
      const actions = document.createElement("span");
      actions.className = "actions";
      const ouvrir = document.createElement("a");
      ouvrir.className = "btn";
      ouvrir.href = item.url;
      ouvrir.target = "_blank";
      ouvrir.rel = "noopener noreferrer";
      ouvrir.textContent = "Ouvrir";
      const retirer = document.createElement("button");
      retirer.type = "button";
      retirer.className = "btn";
      retirer.textContent = "Supprimer";
      retirer.addEventListener("click", () => {
        const donnees = lire();
        donnees[scopeActif] = liste(scopeActif).filter(x => x.id !== item.id);
        try {
          ecrire(donnees);
          dessinerGestion();
          if (apresChangement) apresChangement();
          $("liens-message").textContent = "Lien supprimé.";
        } catch (_) { $("liens-message").textContent = "Impossible d'enregistrer la modification."; }
      });
      actions.append(ouvrir, retirer);
      li.append(texte, actions);
      cible.appendChild(li);
    }
  }
  function ouvrir(scope, titre, description, callback) {
    scopeActif = scope;
    apresChangement = typeof callback === "function" ? callback : null;
    $("liens-titre").textContent = titre;
    $("liens-description").textContent = description;
    $("liens-message").textContent = "";
    $("formulaire-lien").reset();
    dessinerGestion();
    const boite = $("gestion-liens");
    if (!boite.open) boite.showModal();
    $("lien-nom").focus();
  }
  $("formulaire-lien").addEventListener("submit", event => {
    event.preventDefault();
    const nom = $("lien-nom").value.trim();
    const saisie = $("lien-url").value.trim();
    let url;
    try { url = new URL(saisie); } catch (_) { url = null; }
    if (!nom || nom.length > 80 || !url || url.protocol !== "https:" || !url.hostname || url.username || url.password) {
      $("liens-message").textContent = "Entre un nom et une adresse HTTPS valide.";
      return;
    }
    const donnees = lire();
    const items = liste(scopeActif);
    items.push({ id: (window.crypto && typeof window.crypto.randomUUID === "function" ? window.crypto.randomUUID() : String(Date.now()) + Math.random()), nom, url: url.href });
    donnees[scopeActif] = items;
    try {
      ecrire(donnees);
      $("lien-url").value = "";
      $("liens-message").textContent = "Lien ajouté.";
      dessinerGestion();
      if (apresChangement) apresChangement();
      $("lien-nom").focus();
    } catch (_) { $("liens-message").textContent = "Impossible d'enregistrer ce lien sur le PC."; }
  });

  window.RetroLiens = { nombre: scope => liste(scope).length, dessiner, ouvrir };
})();
