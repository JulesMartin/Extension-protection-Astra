// Outils des essais : serveur HTTPS des pages d'essai, lancement de Chrome for Testing avec l'extension,
// lecture et clics dans l'alerte (shadow DOM fermé, via le protocole DevTools).
import https from "node:https";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
import { PAGES, HOTES } from "./pages.mjs";

export const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const EXTENSION = path.join(RACINE, "extension");
export const ID_EXTENSION = "ibkhefnjicphhdjjdeahjacfacefbegd";
export const PREUVES = path.join(RACINE, "project-docs", "qa", "preuves");

export function chromePourEssais() {
  if (process.env.CHROME_ESSAIS) return process.env.CHROME_ESSAIS;
  const base = path.join(os.homedir(), ".cache", "puppeteer", "chrome");
  const versions = fs.existsSync(base) ? fs.readdirSync(base).sort().reverse() : [];
  for (const v of versions) {
    const mac = path.join(base, v, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing");
    const mac64 = path.join(base, v, "chrome-mac-x64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing");
    const win = path.join(base, v, "chrome-win64", "chrome.exe");
    for (const p of [mac, mac64, win]) if (fs.existsSync(p)) return p;
  }
  throw new Error("Chrome for Testing introuvable : npx @puppeteer/browsers install chrome@stable (Chrome du commerce ignore --load-extension).");
}

export const PORT_ESSAIS = 47443;
export function demarrerServeur(port = PORT_ESSAIS) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "astra-essais-"));
  const cle = path.join(dossier, "cle.pem"), cert = path.join(dossier, "cert.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", cle, "-out", cert, "-days", "2", "-subj", "/CN=astra-essais"], { stdio: "ignore" });
  const serveur = https.createServer({ key: fs.readFileSync(cle), cert: fs.readFileSync(cert) }, (req, res) => {
    const hote = (req.headers.host || "").split(":")[0];
    const chemin = req.url.split("?")[0].replace(/\/$/, "");
    const html = PAGES[`${hote}${chemin}`];
    res.writeHead(html ? 200 : 404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(html || "<h1>404</h1>");
  });
  return new Promise((ok, ko) => {
    serveur.once("error", ko);
    serveur.listen(port, "127.0.0.1", () => ok({ serveur, fermer: () => { serveur.close(); fs.rmSync(dossier, { recursive: true, force: true }); } }));
  });
}

// video : fichier .y4m servi comme caméra (sinon la mire de Chrome) ; audio : fichier .wav servi comme micro.
export async function lancerChrome({ headless = true, video = null, audio = null, args = [] } = {}) {
  const regles = HOTES.map((h) => `MAP ${h}:443 127.0.0.1:${PORT_ESSAIS}`).join(", ");
  const navigateur = await puppeteer.launch({
    executablePath: chromePourEssais(),
    headless,
    pipe: true,
    enableExtensions: [EXTENSION],
    defaultViewport: { width: 1100, height: 760 },
    args: [
      "--no-first-run", "--no-default-browser-check",
      `--host-resolver-rules=${regles}`,
      "--ignore-certificate-errors",
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
      "--auto-select-desktop-capture-source=Entire screen", "--auto-accept-this-tab-capture",
      "--window-size=1100,860",
      ...(video ? [`--use-file-for-fake-video-capture=${video}`] : []),
      // Le service audio, isolé (bac à sable macOS), ne peut pas lire le fichier : on le garde dans le processus principal.
      ...(audio ? [`--use-file-for-fake-audio-capture=${audio}`, "--disable-features=AudioServiceOutOfProcess"] : []),
      ...args,
    ],
  });
  const cible = await navigateur.waitForTarget((t) => t.type() === "service_worker" && t.url().startsWith(`chrome-extension://${ID_EXTENSION}/`), { timeout: 15000 });
  const sw = await cible.worker();
  return { navigateur, sw };
}

export const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

export async function appelSW(sw) {
  return sw.evaluate(() => chrome.storage.session.get("appel").then((r) => r.appel || null));
}

export async function attendreQue(fn, { delai = 5000, pas = 25 } = {}) {
  const debut = Date.now();
  for (;;) {
    const v = await fn().catch(() => undefined);
    if (v) return v;
    if (Date.now() - debut > delai) return v;
    await attendre(pas);
  }
}

export async function etatAlerte(page) {
  return page.evaluate(() => document.querySelector("astra-alerte")?.getAttribute("data-etat") || "aucune");
}

// Parcourt tout le DOM, shadow DOM fermés compris (pierce), cadres compris.
async function arbre(page) {
  const cdp = await page.createCDPSession();
  const { root } = await cdp.send("DOM.getDocument", { depth: -1, pierce: true });
  return { cdp, root };
}

function* noeuds(n) {
  yield n;
  for (const c of [...(n.children || []), ...(n.shadowRoots || []), ...(n.contentDocument ? [n.contentDocument] : [])]) yield* noeuds(c);
}

export async function texteAlerte(page) {
  const { cdp, root } = await arbre(page);
  let hote = null;
  for (const n of noeuds(root)) if (n.nodeName === "ASTRA-ALERTE") { hote = n; break; }
  await cdp.detach().catch(() => {});
  if (!hote) return "";
  const morceaux = [];
  for (const n of noeuds(hote)) if (n.nodeType === 3 && n.parentId && !/^\s*$/.test(n.nodeValue)) morceaux.push(n.nodeValue.trim());
  return morceaux.filter((t) => !t.startsWith(":host") && !t.includes("{")).join(" ");
}

export async function cliquerAlerte(page, action) {
  const { cdp, root } = await arbre(page);
  let cible = null;
  for (const n of noeuds(root)) {
    const a = n.attributes || [];
    for (let i = 0; i < a.length; i += 2) if (a[i] === "data-action" && a[i + 1] === action) cible = n;
    if (cible) break;
  }
  if (!cible) { await cdp.detach().catch(() => {}); throw new Error(`bouton « ${action} » introuvable dans l'alerte`); }
  const { model } = await cdp.send("DOM.getBoxModel", { nodeId: cible.nodeId });
  await cdp.detach().catch(() => {});
  const q = model.content;
  await page.mouse.click((q[0] + q[4]) / 2, (q[1] + q[5]) / 2);
}

export function resultats() {
  const liste = [];
  return {
    liste,
    verifier(nom, ok, detail = "") {
      liste.push({ nom, ok: !!ok, detail });
      console.log(`${ok ? "✅" : "❌"} ${nom}${detail ? ` — ${detail}` : ""}`);
    },
  };
}
