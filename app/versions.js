// Numéros de version : lesquels sont des versions de test, lequel est le plus récent, et sur quelle liste le prendre.
// Règles de semver : 0.9.0-borne.2 < 0.9.0-borne.10 < 0.9.0 (une version de test passe avant la version normale du même numéro).
function decouper(v) {
  const m = String(v).trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  return m && { nombres: [m[1], m[2], m[3]].map(Number), essai: m[4] ? m[4].split(".") : [] };
}
function comparer(a, b) {
  const x = decouper(a), y = decouper(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i++) if (x.nombres[i] !== y.nombres[i]) return Math.sign(x.nombres[i] - y.nombres[i]);
  if (!x.essai.length || !y.essai.length) return Math.sign(y.essai.length - x.essai.length);
  for (let i = 0; i < Math.max(x.essai.length, y.essai.length); i++) {
    const p = x.essai[i], q = y.essai[i];
    if (p === undefined || q === undefined) return p === undefined ? -1 : 1;
    if (p === q) continue;
    const n = /^\d+$/.test(p), m = /^\d+$/.test(q);
    return n && m ? Math.sign(p - q) : n !== m ? (n ? -1 : 1) : p < q ? -1 : 1;
  }
  return 0;
}
const estEssai = v => { const d = decouper(v); return Boolean(d && d.essai.length); };
// Première ligne utile de latest.yml, écrit par electron-builder : « version: 0.9.0-borne.2 ».
const versionDuYml = t => { const m = String(t).match(/^version:\s*['"]?([^\s'"]+)/m); return m && decouper(m[1]) ? m[1] : null; };
// listes : [{ url, version }] ; la plus récente gagne, la première en cas d'égalité.
const plusRecente = listes => listes.filter(l => l.version).reduce((a, b) => (!a || comparer(b.version, a.version) > 0 ? b : a), null);

module.exports = { comparer, estEssai, versionDuYml, plusRecente };
