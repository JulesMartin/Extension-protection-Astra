// Essais extension ↔ compagnon Mac (Astra.app) : Zoom (appli) simulé, deux navigateurs en même temps, arrêt du compagnon.
// node tests/compagnon.test.mjs   (Astra ne doit pas déjà tourner : il occupe le port 47823)
import fs from "node:fs";
import path from "node:path";
import { spawn, execSync } from "node:child_process";
import { demarrerServeur, lancerChrome, attendre, appelSW, attendreQue, etatAlerte, texteAlerte, resultats, RACINE, PREUVES } from "./outils.mjs";

const BINAIRE = path.join(RACINE, "mac", "build", "Astra.app", "Contents", "MacOS", "Astra");
const { verifier, liste } = resultats();
fs.mkdirSync(PREUVES, { recursive: true });

try { execSync("lsof -nP -iTCP:47823 -sTCP:LISTEN", { stdio: "pipe" }); console.error("Astra tourne déjà (port 47823) : quitte-le avant les essais."); process.exit(2); } catch {}
if (!fs.existsSync(BINAIRE)) { console.error("Construis d'abord : bash mac/build.sh"); process.exit(2); }

const compagnon = (args) => spawn(BINAIRE, ["--sans-barre", ...args], { stdio: "ignore" });
const { fermer } = await demarrerServeur();
let astra = compagnon(["--simuler-zoom"]);
await attendre(800);
const A = await lancerChrome();
let B = null;

const ouvrir = async (nav, url) => { const p = await nav.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.bringToFront(); return p; };

try {
  // ── 1. Zoom (appli) simulé ──
  const a1 = await attendreQue(async () => { const a = await appelSW(A.sw); return a?.sources?.find((s) => s.app === "zoom") ? a : null; }, { delai: 8000 });
  verifier("L'extension se connecte au compagnon et reçoit « Zoom en réunion »", !!a1, a1 ? JSON.stringify(a1.sources) : "");
  const p = await ouvrir(A.navigateur, "https://site.exemple.test/login");
  const d = await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? 1 : null));
  verifier("Zoom (appli) en réunion : alerte sur la page de connexion", !!d);
  const t = await texteAlerte(p);
  verifier("Texte : Zoom (appli) + raccourcis ⌘⇧A / ⌘⇧V", /Zoom \(appli\)/.test(t) && /⌘ ⇧ A/.test(t) && /⌘ ⇧ V/.test(t), t.slice(0, 160));
  verifier("Pas de bouton « Couper » pour l'appli Zoom (Astra ne peut pas la couper)", !/Couper micro et caméra/.test(t));
  await attendre(250);
  await p.screenshot({ path: path.join(PREUVES, "7-alerte-zoom-appli.png") });

  // ── 2. Compagnon arrêté : plus d'appel Zoom, l'alerte part ──
  astra.kill("SIGTERM");
  const fin = await attendreQue(async () => ((await etatAlerte(p)) === "aucune" ? 1 : null), { delai: 5000 });
  verifier("Compagnon arrêté : l'état Zoom est oublié et l'alerte disparaît", !!fin);
  await p.close();

  // ── 3. Deux navigateurs : Meet dans B, page de connexion dans A ──
  astra = compagnon([]);
  await attendre(800);
  // L'extension de A se reconnecte seule (essai 1 s après la coupure, puis à la minute) : on attend qu'elle le soit.
  B = await lancerChrome();
  const meet = await ouvrir(B.navigateur, "https://meet.google.com/abc-defg-hij");
  await attendreQue(async () => ((await appelSW(B.sw))?.actif ? 1 : null));
  // Une page d'identifiants dans A le fait se reconnecter tout de suite au compagnon (relancé entre-temps).
  const p2 = await ouvrir(A.navigateur, "https://accounts.google.com/v3/signin/identifier");
  const vuParA = await attendreQue(async () => { const a = await appelSW(A.sw); return a?.sources?.find((s) => s.app === "meet" && !s.local) ? a : null; }, { delai: 8000, pas: 100 });
  verifier("Meet ouvert dans un autre navigateur : vu par le premier", !!vuParA, vuParA ? JSON.stringify(vuParA.sources.map((s) => [s.libelle, s.navigateur, s.micro])) : "");
  const d2 = await attendreQue(async () => ((await etatAlerte(p2)) === "danger" ? 1 : null));
  verifier("Connexion Google dans le premier navigateur : alerte (Meet de l'autre navigateur)", !!d2);
  await meet.close();
  const fin2 = await attendreQue(async () => ((await etatAlerte(p2)) === "aucune" ? 1 : null), { delai: 5000 });
  verifier("Meet fermé dans l'autre navigateur : l'alerte disparaît", !!fin2);
} catch (e) {
  verifier("Essais terminés sans plantage", false, e.stack || String(e));
} finally {
  await A.navigateur.close().catch(() => {});
  await B?.navigateur.close().catch(() => {});
  astra.kill("SIGTERM");
  fermer();
}

const ko = liste.filter((r) => !r.ok);
console.log(`\n${liste.length - ko.length}/${liste.length} réussis`);
fs.writeFileSync(path.join(PREUVES, "..", "resultats-compagnon.json"), JSON.stringify({ date: new Date().toISOString(), resultats: liste }, null, 2));
process.exit(ko.length ? 1 : 0);
