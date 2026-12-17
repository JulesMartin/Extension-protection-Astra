// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Images de la fiche Chrome Web Store (et de la page de téléchargement), fabriquées avec la vraie interface d'Astra :
// l'extension du zip du Store (npm run paquet) tourne sur des pages neutres (banque fictive, appel vidéo fictif),
// avec une fausse caméra (avec ou sans téléphone). Rien n'est envoyé ; ni vrai Meet, ni vrai Zoom.
// npm run captures   →   store/images/*.png (1280×800, 440×280, 1400×560, icône 128×128) et docs/images/ (page de téléchargement)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
import { PAGES, HOTES } from "../tests/pages.mjs";
import { demarrerServeur, chromePourEssais, attendre, attendreQue, etatAlerte, RACINE, PORT_ESSAIS } from "../tests/outils.mjs";
import { preparerMedias } from "../tests/medias.mjs";

const SORTIE = path.join(RACINE, "store", "images");
fs.mkdirSync(SORTIE, { recursive: true });
const version = JSON.parse(fs.readFileSync(path.join(RACINE, "extension/manifest.json"), "utf8")).version;
const zip = path.join(RACINE, "dist", `astra-${version}.zip`);
if (!fs.existsSync(zip)) { console.log("Fabrique d'abord le zip : npm run paquet"); process.exit(2); }
const medias = preparerMedias();
if (!medias.sans) { console.log(`Impossible : ${medias.raison}`); process.exit(2); }

// ─────────────── Pages neutres (servies sous des noms d'hôte d'essai) ───────────────

PAGES["site.exemple.test/banque"] = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Espace client · Banque Exemple</title><style>
  body{margin:0;font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#eef1f6;color:#1d1d1f}
  header{background:#0f2a4a;color:#fff;padding:18px 40px;font-weight:700;font-size:19px;display:flex;align-items:center;gap:10px}
  .logo{width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,#60a5fa,#1e3a8a)}
  main{display:grid;place-items:center;padding:80px 20px}
  .carte{background:#fff;border-radius:18px;box-shadow:0 10px 40px rgba(15,42,74,.12);padding:38px 42px;width:430px}
  h1{font-size:26px;margin:0 0 6px} p{margin:0 0 20px;color:#5b6472}
  label{display:block;font-size:14px;font-weight:600;margin:14px 0 6px}
  input{width:100%;box-sizing:border-box;font:inherit;padding:12px 14px;border:1px solid #cfd6e2;border-radius:10px}
  button{margin-top:24px;width:100%;font:inherit;font-weight:700;padding:13px;border:0;border-radius:10px;background:#1e3a8a;color:#fff}
</style></head><body><header><span class="logo"></span>Banque Exemple</header><main><div class="carte"><h1>Espace client</h1><p>Connecte-toi pour voir tes comptes.</p>
<form><label>Identifiant</label><input type="text" name="username" autocomplete="username"><label>Mot de passe</label><input type="password" autocomplete="current-password"><button type="button">Se connecter</button></form></div></main></body></html>`;

const SVG = {
  mic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`,
  cam: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/></svg>`,
  camOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/><path d="M2 2l20 20"/></svg>`,
  fin: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 9c-3.3 0-6.4.9-9 2.5-.6.4-.8 1.2-.4 1.8l1.6 2.3c.4.6 1.2.7 1.8.3l2.2-1.4c.4-.3.6-.8.5-1.3l-.3-1.6c1.1-.4 2.3-.6 3.6-.6s2.5.2 3.6.6l-.3 1.6c-.1.5.1 1 .5 1.3l2.2 1.4c.6.4 1.4.3 1.8-.3l1.6-2.3c.4-.6.2-1.4-.4-1.8C18.4 9.9 15.3 9 12 9z"/></svg>`,
};

PAGES["meet.google.com/xyz-demo-abc"] = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Point hebdo</title><style>
  *{box-sizing:border-box} body{margin:0;height:100vh;font:15px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#141518;color:#e8e8ea;display:flex;flex-direction:column}
  #scene{flex:1;display:flex;gap:14px;padding:16px 16px 0;min-height:0}
  #grille{flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:12px}
  .tuile{position:relative;border-radius:14px;background:#26282d;display:grid;place-items:center;overflow:hidden}
  .avatar{width:96px;height:96px;border-radius:50%;display:grid;place-items:center;font-size:40px;font-weight:650;color:#fff}
  .nom{position:absolute;left:14px;bottom:12px;font-size:14px;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,.6)}
  .moi video,.moi canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .moi canvas{display:none;filter:brightness(.38) saturate(.7)}
  #coupee{position:absolute;inset:0;display:none;place-items:center;align-content:center;gap:8px;font-weight:650;font-size:15px}
  #coupee svg{width:34px;height:34px;justify-self:center}
  .moi.coupee video{display:none} .moi.coupee canvas{display:block} .moi.coupee #coupee{display:grid}
  aside{width:330px;background:#1f2125;border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:12px}
  aside[hidden]{display:none}
  aside h3{margin:0 0 4px;font-size:16px}
  .msg{background:#2a2d32;border-radius:12px;padding:10px 12px;font-size:14px} .msg b{display:block;font-size:13px;color:#b8bcc4;margin-bottom:2px}
  aside input{margin-top:auto;font:inherit;color:#fff;background:#2a2d32;border:1px solid #3a3d44;border-radius:12px;padding:12px 14px;outline:none}
  aside input:focus{border-color:#8ab4f8}
  #barre{height:86px;display:flex;align-items:center;justify-content:center;gap:14px;position:relative}
  .heure{position:absolute;left:24px;font-weight:600;color:#c9ccd2}
  #barre button{width:52px;height:52px;border-radius:50%;border:0;background:#3a3d44;color:#fff;display:grid;place-items:center;cursor:pointer}
  #barre button svg{width:24px;height:24px}
  #barre button[data-is-muted="true"]{background:#d92d20}
  #quitter{width:68px!important;border-radius:26px!important;background:#d92d20!important}
</style></head><body>
<div id="scene">
  <div id="grille">
    <div class="tuile"><div class="avatar" style="background:#7c3aed">C</div><span class="nom">Camille</span></div>
    <div class="tuile"><div class="avatar" style="background:#0e7490">H</div><span class="nom">Hugo</span></div>
    <div class="tuile"><div class="avatar" style="background:#b45309">I</div><span class="nom">Inès</span></div>
    <div class="tuile moi" id="moi"><video id="v" autoplay muted playsinline></video><canvas id="fige" width="640" height="480"></canvas><div id="coupee">${SVG.camOff}<span>Caméra coupée</span></div><span class="nom">Toi</span></div>
  </div>
  <aside id="discussion" hidden><h3>Messages</h3>
    <div class="msg"><b>Camille</b>On regarde les chiffres du mois ?</div>
    <div class="msg"><b>Hugo</b>Je partage mon écran dans deux minutes.</div>
    <input id="chat" type="text" aria-label="Envoyer un message aux participants" placeholder="Envoyer un message">
  </aside>
</div>
<div id="barre"><span class="heure">10:42 · Point hebdo</span>
  <button id="mic" data-is-muted="false" aria-label="Désactiver le micro (⌘ + d)">${SVG.mic}</button>
  <button id="cam" data-is-muted="false" aria-label="Désactiver la caméra (⌘ + e)">${SVG.cam}</button>
  <button id="quitter" aria-label="Quitter l'appel">${SVG.fin}</button>
</div>
<script>
  if (location.hash === "#discussion") document.getElementById("discussion").hidden = false;
  let flux = null;
  const v = document.getElementById("v"), fige = document.getElementById("fige"), ctx = fige.getContext("2d");
  navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 640, height: 480 } }).then((f) => { flux = f; v.srcObject = f; document.title = "Point hebdo · en appel"; });
  // Image figée : la dernière image de la caméra avant qu'elle soit coupée.
  setInterval(() => { if (!document.getElementById("moi").classList.contains("coupee") && v.videoWidth) ctx.drawImage(v, 0, 0, 640, 480); }, 120);
  function basculer(id, kind, nom) {
    const b = document.getElementById(id);
    const coupe = b.getAttribute("data-is-muted") !== "true";
    b.setAttribute("data-is-muted", String(coupe));
    b.setAttribute("aria-label", (coupe ? "Activer " : "Désactiver ") + nom);
    flux?.getTracks().filter((t) => t.kind === kind).forEach((t) => (t.enabled = !coupe));
    if (kind === "video") document.getElementById("moi").classList.toggle("coupee", coupe);
  }
  document.getElementById("mic").onclick = () => basculer("mic", "audio", "le micro (⌘ + d)");
  document.getElementById("cam").onclick = () => basculer("cam", "video", "la caméra (⌘ + e)");
</script></body></html>`;

// ─────────────── Lancement : extension du zip, fausse caméra au choix ───────────────

const ext = fs.mkdtempSync(path.join(os.tmpdir(), "astra-captures-"));
execFileSync("unzip", ["-q", zip, "-d", ext]);
const { fermer } = await demarrerServeur();
const brut = {};

async function lancer(video) {
  const navigateur = await puppeteer.launch({
    executablePath: chromePourEssais(), headless: true, pipe: true, enableExtensions: [ext],
    defaultViewport: { width: 900, height: 563, deviceScaleFactor: 2 },
    args: ["--no-first-run", `--host-resolver-rules=${HOTES.map((h) => `MAP ${h}:443 127.0.0.1:${PORT_ESSAIS}`).join(", ")}`, "--ignore-certificate-errors",
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`, "--autoplay-policy=no-user-gesture-required"],
  });
  const cible = await navigateur.waitForTarget((t) => t.type() === "service_worker" && t.url().endsWith("/sw.js"), { timeout: 15000 });
  return { navigateur, id: new URL(cible.url()).host };
}
const ouvrir = async (navigateur, url) => { const p = await navigateur.newPage(); await p.goto(url, { waitUntil: "domcontentloaded" }); await p.bringToFront(); return p; };
const enAppel = (p) => attendreQue(() => p.evaluate(() => document.title.includes("en appel")), { delai: 8000 });
const MEET = "https://meet.google.com/xyz-demo-abc";

try {
  // 1. Page d'identifiants pendant un appel, 3. frappe au clavier, 4. popup (caméra sans téléphone)
  {
    const { navigateur, id } = await lancer(medias.sans);
    const meet = await ouvrir(navigateur, MEET);
    await enAppel(meet); await attendre(1500);

    const banque = await ouvrir(navigateur, "https://site.exemple.test/banque");
    if (!(await attendreQue(async () => (await etatAlerte(banque)) === "danger", { delai: 6000 }))) throw new Error("pas d'alerte sur la page de la banque");
    await attendre(900);
    brut.alerte = await banque.screenshot();
    await banque.close();

    const pop = await ouvrir(navigateur, `chrome-extension://${id}/popup/popup.html`);
    await attendre(900);
    const corps = await pop.$("body");
    brut.popup = await corps.screenshot();
    await pop.close();

    const disc = await ouvrir(navigateur, `${MEET}#discussion`);
    await enAppel(disc); await attendre(1200);
    await meet.close();
    await disc.click("#chat");
    await disc.keyboard.type("Je vous envoie le lien du doc", { delay: 45 });
    await attendre(250);
    brut.clavier = await disc.screenshot();
    await navigateur.close();
  }
  // 2. Téléphone visible (caméra avec téléphone)
  {
    const { navigateur } = await lancer(medias.avec);
    const meet = await ouvrir(navigateur, MEET);
    await enAppel(meet);
    const coupe = await attendreQue(() => meet.evaluate(() => document.getElementById("cam").getAttribute("data-is-muted") === "true"), { delai: 15000 });
    if (!coupe) throw new Error("caméra pas coupée par Astra");
    // L'image de la caméra d'essai (rendu d'iPhone de macOS) a servi à déclencher la détection ; elle n'est pas
    // redistribuable. Dans la vignette figée, on la remplace par un téléphone dessiné.
    await meet.evaluate(() => {
      const c = document.getElementById("fige"), x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, 640, 480); g.addColorStop(0, "#6b7280"); g.addColorStop(1, "#d6c7a1");
      x.fillStyle = g; x.fillRect(0, 0, 640, 480);
      x.save(); x.translate(390, 250); x.rotate(0.12);
      const rr = (l, t, w, h, r) => { x.beginPath(); x.roundRect(l, t, w, h, r); };
      x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = 24; x.shadowOffsetY = 10;
      x.fillStyle = "#111318"; rr(-78, -150, 156, 300, 26); x.fill();
      x.shadowColor = "transparent";
      const e = x.createLinearGradient(0, -136, 0, 136); e.addColorStop(0, "#3b5b8c"); e.addColorStop(1, "#1d2c47");
      x.fillStyle = e; rr(-68, -136, 136, 272, 18); x.fill();
      x.fillStyle = "#111318"; rr(-22, -132, 44, 12, 6); x.fill();
      x.restore();
    });
    await attendre(700);
    brut.telephone = await meet.screenshot();
    await navigateur.close();
  }

  // ─────────────── Mise en page des images de la fiche ───────────────
  const icone = `data:image/png;base64,${fs.readFileSync(path.join(RACINE, "mac/ressources/icone-1024.png")).toString("base64")}`;
  const img = (b) => `data:image/png;base64,${Buffer.from(b).toString("base64")}`;
  const STYLE = `*{box-sizing:border-box;margin:0} body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1d1d1f;-webkit-font-smoothing:antialiased}`;
  const rendu = await puppeteer.launch({ executablePath: chromePourEssais(), headless: true, pipe: true });
  async function image(nom, largeur, hauteur, html, { transparent = false } = {}) {
    const p = await rendu.newPage();
    await p.setViewport({ width: largeur, height: hauteur, deviceScaleFactor: 1 });
    await p.setContent(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${STYLE}</style></head><body style="width:${largeur}px;height:${hauteur}px;overflow:hidden">${html}</body></html>`, { waitUntil: "load" });
    await p.screenshot({ path: path.join(SORTIE, nom), omitBackground: transparent });
    await p.close();
    console.log(`✅ ${path.relative(RACINE, path.join(SORTIE, nom))}`);
  }

  const FOND = "background:linear-gradient(160deg,#fff 0%,#fff4f2 55%,#fde3df 100%)";
  const ecran = (titre, sous, capture) => `<div style="${FOND};width:1280px;height:800px;position:relative">
    <div style="position:absolute;left:0;right:0;top:34px;text-align:center">
      <div style="font-size:38px;font-weight:760;letter-spacing:-.6px">${titre}</div>
      <div style="font-size:19px;color:#55565c;margin-top:8px">${sous}</div>
    </div>
    <img src="${img(capture)}" style="position:absolute;left:140px;top:160px;width:1000px;height:625px;border-radius:14px;box-shadow:0 24px 60px rgba(80,20,15,.22),0 0 0 1px rgba(0,0,0,.06)">
  </div>`;

  await image("capture-1-identifiants.png", 1280, 800, ecran("Astra t'arrête avant que tu tapes ton mot de passe", "Une page demande tes identifiants pendant un appel Meet ou Zoom ? L'alerte s'affiche aussitôt.", brut.alerte));
  await image("capture-2-telephone.png", 1280, 800, ecran("Un téléphone dans le champ ? Ta caméra se coupe", "Pendant un appel Google Meet. Tu veux le montrer exprès ? Un clic suffit.", brut.telephone));
  await image("capture-3-clavier.png", 1280, 800, ecran("Tu tapes, ton micro se tait", "Le bruit des touches peut trahir un mot de passe. Le micro revient dès que tu t'arrêtes.", brut.clavier));
  await image("capture-4-reglages.png", 1280, 800, `<div style="${FOND};width:1280px;height:800px;display:flex;align-items:center;gap:70px;padding:0 110px">
    <div style="flex:1">
      <img src="${icone}" style="width:76px;height:76px">
      <div style="font-size:42px;font-weight:760;letter-spacing:-.6px;margin-top:22px;line-height:1.12">Tu choisis ce qui reste actif</div>
      <div style="font-size:21px;color:#55565c;margin-top:16px;line-height:1.45">Pages d'identifiants, téléphone, clavier : chaque protection s'allume ou s'éteint en un clic, depuis l'icône d'Astra.</div>
    </div>
    <img src="${img(brut.popup)}" style="width:400px;border-radius:16px;box-shadow:0 24px 60px rgba(80,20,15,.22),0 0 0 1px rgba(0,0,0,.06)">
  </div>`);
  const I = {
    champ: `<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h.01M11 12h.01M15 12h.01"/>`,
    clavier: `<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>`,
    camera: `<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>`,
    maison: `<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>`,
  };
  const carte = (icone, titre, texte) => `<div style="background:#fff;border-radius:18px;padding:26px 28px;box-shadow:0 10px 30px rgba(80,20,15,.08),0 0 0 1px rgba(0,0,0,.05)">
    <div style="width:52px;height:52px;border-radius:14px;background:#fde3df;color:#d92d20;display:grid;place-items:center"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icone}</svg></div>
    <div style="font-size:25px;font-weight:720;margin-top:16px;letter-spacing:-.3px">${titre}</div>
    <div style="font-size:19px;color:#55565c;margin-top:6px;line-height:1.4">${texte}</div></div>`;
  await image("capture-5-confidentialite.png", 1280, 800, `<div style="${FOND};width:1280px;height:800px;padding:0 110px 10px;display:flex;flex-direction:column;justify-content:center">
    <div style="text-align:center;font-size:40px;font-weight:760;letter-spacing:-.6px">Rien ne quitte ton ordinateur</div>
    <div style="text-align:center;font-size:20px;color:#55565c;margin-top:8px">Astra n'a ni compte ni serveur. Tout se passe dans ton navigateur.</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:40px">
      ${carte(I.champ, "Ce que tu tapes reste à toi", "Astra regarde le type de champ (mot de passe, code), jamais son contenu.")}
      ${carte(I.clavier, "Aucune touche retenue", "Pour couper le micro, Astra sait seulement que tu tapes, jamais quelle touche.")}
      ${carte(I.camera, "Ta caméra reste chez toi", "Les images sont analysées sur ton ordinateur pendant l'appel, puis oubliées.")}
      ${carte(I.maison, "Tu gardes la main", "Chaque protection se coupe en un clic. Désinstaller Astra efface tout.")}
    </div></div>`);

  await image("tuile-440x280.png", 440, 280, `<div style="width:440px;height:280px;background:linear-gradient(150deg,#e5392b,#b3170c);color:#fff;display:flex;flex-direction:column;justify-content:center;padding:0 34px">
    <div style="display:flex;align-items:center;gap:16px"><div style="width:70px;height:70px;border-radius:18px;background:#fff;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.18)"><img src="${icone}" style="width:52px;height:52px"></div><div style="font-size:42px;font-weight:780;letter-spacing:-.5px">Astra</div></div>
    <div style="font-size:21px;font-weight:650;margin-top:16px;line-height:1.25">Protection en appel</div>
    <div style="font-size:15px;opacity:.88;margin-top:6px;line-height:1.35">Mots de passe, téléphone, clavier : Astra veille pendant tes appels Meet et Zoom.</div>
  </div>`);
  await image("banniere-1400x560.png", 1400, 560, `<div style="width:1400px;height:560px;background:linear-gradient(150deg,#e5392b,#b3170c);color:#fff;position:relative;overflow:hidden">
    <div style="position:absolute;left:90px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center">
      <div style="display:flex;align-items:center;gap:20px"><div style="width:92px;height:92px;border-radius:24px;background:#fff;display:grid;place-items:center;box-shadow:0 8px 22px rgba(0,0,0,.18)"><img src="${icone}" style="width:68px;height:68px"></div><div style="font-size:60px;font-weight:780;letter-spacing:-.8px">Astra</div></div>
      <div style="font-size:36px;font-weight:700;margin-top:24px;line-height:1.2">Protection en appel</div>
      <div style="font-size:19px;opacity:.9;margin-top:14px;line-height:1.45">Alerte sur les pages d'identifiants, caméra coupée si un téléphone apparaît, micro muet quand tu tapes.</div>
    </div>
    <img src="${img(brut.telephone)}" style="position:absolute;left:720px;top:70px;width:760px;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.35)">
  </div>`);
  // Icône de la fiche : dessin de 96 px au centre de 128 px, marge transparente de 16 px (recommandation du Store).
  await image("icone-128.png", 128, 128, `<img src="${icone}" style="position:absolute;left:16px;top:16px;width:96px;height:96px">`, { transparent: true });
  // Page de téléchargement (docs/, GitHub Pages) : aperçu des liens partagés (1200×630), icônes, trois captures.
  const DOCS = path.join(RACINE, "docs", "images");
  fs.mkdirSync(DOCS, { recursive: true });
  const SORTIE_FICHE = SORTIE;
  async function imageDocs(nom, l, h, html, o) { const p = path.join(DOCS, nom); await image(path.relative(SORTIE_FICHE, p), l, h, html, o); }
  await imageDocs("apercu.png", 1200, 630, `<div style="width:1200px;height:630px;background:linear-gradient(150deg,#e5392b,#b3170c);color:#fff;position:relative;overflow:hidden">
    <div style="position:absolute;left:70px;top:0;bottom:0;width:520px;display:flex;flex-direction:column;justify-content:center">
      <div style="display:flex;align-items:center;gap:18px"><div style="width:84px;height:84px;border-radius:22px;background:#fff;display:grid;place-items:center;box-shadow:0 8px 22px rgba(0,0,0,.18)"><img src="${icone}" style="width:62px;height:62px"></div><div style="font-size:56px;font-weight:780;letter-spacing:-.8px">Astra</div></div>
      <div style="font-size:38px;font-weight:720;margin-top:26px;line-height:1.15;letter-spacing:-.5px">Ton mot de passe n'a rien à faire dans ton appel</div>
      <div style="font-size:20px;opacity:.9;margin-top:14px">Extension gratuite · Meet et Zoom</div>
    </div>
    <img src="${img(brut.telephone)}" style="position:absolute;left:600px;top:110px;width:640px;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.35)">
  </div>`);
  await imageDocs("icone-32.png", 32, 32, `<img src="${icone}" style="width:32px;height:32px;display:block">`, { transparent: true });
  await imageDocs("icone-64.png", 64, 64, `<img src="${icone}" style="width:64px;height:64px;display:block">`, { transparent: true });
  // Écrans bruts (sans titre), en JPEG pour un chargement rapide sur téléphone.
  for (const [nom, b] of [["ecran-identifiants", brut.alerte], ["ecran-telephone", brut.telephone], ["ecran-clavier", brut.clavier]]) {
    const png = path.join(os.tmpdir(), `${nom}-${process.pid}.png`);
    fs.writeFileSync(png, b);
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", png, "--out", path.join(DOCS, `${nom}.jpg`)], { stdio: "ignore" });
    fs.rmSync(png, { force: true });
    console.log(`✅ docs/images/${nom}.jpg`);
  }
  await rendu.close();
} finally {
  fermer();
  fs.rmSync(ext, { recursive: true, force: true });
  medias.effacer();
}
