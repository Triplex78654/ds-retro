(function () {
  "use strict";

  const CLE = "retro-vitrine-theme";
  const meta = document.querySelector('meta[name="color-scheme"]');
  let mode = "dark";
  try {
    const sauvegarde = localStorage.getItem(CLE);
    if (sauvegarde === "light" || sauvegarde === "dark") mode = sauvegarde;
  } catch (_) {}
  if (meta) meta.content = mode;

  function installerBouton() {
    const bouton = document.querySelector("[data-theme-toggle]");
    if (!bouton) return;
    function afficher() {
      if (meta) meta.content = mode;
      const clair = mode === "dark";
      bouton.textContent = clair ? "☀ Clair" : "☾ Sombre";
      bouton.setAttribute("aria-label", clair ? "Passer au thème clair" : "Passer au thème sombre");
      bouton.setAttribute("aria-pressed", String(mode === "light"));
    }
    bouton.addEventListener("click", () => {
      mode = mode === "dark" ? "light" : "dark";
      try { localStorage.setItem(CLE, mode); } catch (_) {}
      afficher();
    });
    afficher();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installerBouton, { once: true });
  else installerBouton();
})();
