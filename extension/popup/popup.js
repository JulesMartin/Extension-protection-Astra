// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra : fenêtre de l'icône. État de l'appel, de la page, du compagnon ; réglages ; test de l'alerte ; sites ignorés.
import { brancher } from "../commun/reglages.js";
const $ = (id) => document.getElementById(id);
const RAISONS = { motdepasse: "mot de passe", identifiant: "identifiants", code: "code de connexion", cle: "clé secrète", carte: "carte bancaire" };
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const etatMot = (v, on, off) => (v === true ? on : v === false ? off : "à vérifier");

let onglet = null;

async function rafraichir() {
  [onglet] = await chrome.tabs.query({ active: true, currentWindow: true });
  const e = await chrome.runtime.sendMessage({ t: "etat", ongletId: onglet?.id }).catch(() => null);
  if (!e) return;
  const a = e.appel;
  if (a?.actif) {
    $("appel").innerHTML = `<div class="titre"><span class="point ${a.risque ? "rouge" : "vert"}"></span>En appel</div>` +
      a.sources.map((s) => `<div class="detail"><b>${esc(s.libelle)}</b>${s.navigateur && !s.local ? ` (${esc(s.navigateur)})` : ""} : micro ${etatMot(s.micro, "allumé", "coupé")}, caméra ${etatMot(s.camera, "allumée", "coupée")}${s.partage ? ", partage d'écran" : ""}</div>`).join("");
  } else {
    $("appel").innerHTML = `<div class="titre"><span class="point"></span>Aucun appel détecté</div><div class="detail">Google Meet et Zoom dans le navigateur${e.compagnon.connecte ? ", appli Zoom" : ""}.</div>`;
  }
  const p = e.page;
  $("page").innerHTML = p?.sensible
    ? `<div class="titre"><span class="point orange"></span>Page d'identifiants</div><div class="detail">Demande : ${RAISONS[p.raison] || "identifiants"}.</div>`
    : `<div class="titre"><span class="point"></span>Cette page : rien à signaler</div>`;
  const c = e.compagnon;
  $("compagnon").innerHTML = c.connecte
    ? `<div class="titre"><span class="point vert"></span>Compagnon ${c.plateforme === "windows" ? "Windows" : "Mac"} connecté</div><div class="detail">Appli Zoom : ${c.zoom?.enAppel ? "en réunion" : "pas en réunion"}.</div>`
    : `<div class="titre"><span class="point orange"></span>Compagnon non lancé</div><div class="detail">Meet et Zoom dans le navigateur sont protégés. Pour l'appli Zoom, lance Astra (barre des menus / zone de notification).</div>`;
  const liste = e.sitesIgnores || [];
  $("ignores").hidden = liste.length === 0;
  $("liste").innerHTML = liste.map((h) => `<li><span>${esc(h)}</span><button data-hote="${esc(h)}">Retirer</button></li>`).join("");
  $("pied").textContent = `Version ${e.version} · ${e.navigateur} · © 2026 Jules Martin`;
}

$("tester").addEventListener("click", async () => {
  if (!onglet?.id) return;
  const r = await chrome.runtime.sendMessage({ t: "tester", ongletId: onglet.id }).catch(() => null);
  if (r?.ok) window.close();
  else $("tester").textContent = "Impossible sur cette page (page du navigateur)";
});

$("liste").addEventListener("click", async (ev) => {
  const h = ev.target?.dataset?.hote;
  if (!h) return;
  await chrome.runtime.sendMessage({ t: "retirer-site", hote: h }).catch(() => {});
  rafraichir();
});

$("options").addEventListener("click", (ev) => { ev.preventDefault(); chrome.runtime.openOptionsPage(); });

brancher($("reglages"));
rafraichir();
setInterval(rafraichir, 1000);
