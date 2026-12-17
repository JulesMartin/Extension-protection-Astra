// Essai du zip du Chrome Web Store (npm run paquet) : décompressé, chargé tel quel, il a un autre identifiant
// (pas de "key") et doit marcher pareil : popup, alerte sur une page d'identifiants pendant un faux appel Meet.
// node tests/paquet.test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
import { demarrerServeur, chromePourEssais, attendre, attendreQue, etatAlerte, resultats, RACINE, ID_EXTENSION, PORT_ESSAIS } from "./outils.mjs";
import { HOTES } from "./pages.mjs";

const { verifier, liste } = resultats();
const version = JSON.parse(fs.readFileSync(path.join(RACINE, "extension/manifest.json"), "utf8")).version;
const zip = path.join(RACINE, "dist", `astra-${version}.zip`);
if (!fs.existsSync(zip)) { console.log("Fabrique d'abord le zip : npm run paquet"); process.exit(2); }
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "astra-zip-"));
execFileSync("unzip", ["-q", zip, "-d", dossier]);

const { fermer } = await demarrerServeur();
const navigateur = await puppeteer.launch({
  executablePath: chromePourEssais(), headless: true, pipe: true, enableExtensions: [dossier],
  args: ["--no-first-run", `--host-resolver-rules=${HOTES.map((h) => `MAP ${h}:443 127.0.0.1:${PORT_ESSAIS}`).join(", ")}`, "--ignore-certificate-errors", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
try {
  const cible = await navigateur.waitForTarget((t) => t.type() === "service_worker" && t.url().startsWith("chrome-extension://") && t.url().endsWith("/sw.js"), { timeout: 15000 });
  const id = new URL(cible.url()).host;
  const sw = await cible.worker();
  const m = await sw.evaluate(() => chrome.runtime.getManifest());
  verifier("Zip : manifeste sans \"key\", même version", !("key" in m) && m.version === version, `(${m.version})`);
  verifier("Zip : identifiant différent de la version GitHub (attendu sans \"key\")", id !== ID_EXTENSION, `(${id})`);

  const pop = await navigateur.newPage();
  await pop.goto(`chrome-extension://${id}/popup/popup.html`);
  await attendre(500);
  verifier("Zip : popup avec les trois interrupteurs", (await pop.$$("#reglages input")).length === 3);
  await pop.close();

  const meet = await navigateur.newPage();
  await meet.goto("https://meet.google.com/abc-defg-hij", { waitUntil: "domcontentloaded" });
  await attendreQue(() => meet.evaluate(() => document.getElementById("etat")?.textContent === "en appel"), { delai: 8000 });
  const login = await navigateur.newPage();
  await login.goto("https://login.exemple.test/login", { waitUntil: "domcontentloaded" });
  const ok = await attendreQue(async () => (await etatAlerte(login)) === "danger", { delai: 5000 });
  verifier("Zip : alerte sur une page d'identifiants pendant un appel Meet", ok);
} finally {
  await navigateur.close();
  fermer();
  fs.rmSync(dossier, { recursive: true, force: true });
}
const ko = liste.filter((r) => !r.ok).length;
console.log(`\n${liste.length - ko}/${liste.length} réussis`);
process.exit(ko ? 1 : 0);
