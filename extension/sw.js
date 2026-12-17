// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra : service worker. Met en commun les appels (onglets Meet / Zoom web de ce navigateur,
// appli Zoom et autres navigateurs via le compagnon) et publie l'état dans chrome.storage.session,
// que chaque page lit pour afficher l'alerte sans aller-retour.

const PORT = 47823;
const VERSION = chrome.runtime.getManifest().version;
const RE_VISIO = /^https:\/\/(meet\.google\.com\/|([a-z0-9-]+\.)*zoom\.(us|com)\/)/i;
const LIBELLES = { meet: "Google Meet", "zoom-web": "Zoom (navigateur)", zoom: "Zoom (appli)" };

chrome.storage.session.setAccessLevel?.({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" }).catch(() => {});

let visios = {};   // "onglet:cadre" → { app, enAppel, micro, camera, partage, ongletId, cadreId }
let cadres = {};   // ongletId → { cadreId: { sensible, raison } }
let pages = {};    // ongletId → { sensible, raison, visible, hote }
let ignores = {};  // origine → { appelId, signature }
let appel = null;
let externes = { connecte: false, zoom: null, appels: [], plateforme: null, navigateur: null };
let dernierPublie = "";
// Réglages (popup, page de réglages) : tout est actif par défaut.
const DEFAUTS = { identifiants: true, telephone: true, clavier: true };
let reglages = { ...DEFAUTS };
const FICHIERS_TELEPHONE = ["telephone/prepa.js", "vendor/tf.min.js", "vendor/coco-ssd.min.js"];

const NAVIGATEUR = (() => {
  const marques = (navigator.userAgentData?.brands || []).map((b) => b.brand).filter((b) => !/not.?a.?brand|chromium/i.test(b));
  return marques[0] || "Chromium";
})();

// ─────────────── État ───────────────

const pret = (async () => {
  try {
    const s = await chrome.storage.session.get(["visios", "cadres", "pages", "appel", "ignores"]);
    visios = s.visios || {}; cadres = s.cadres || {}; pages = s.pages || {}; appel = s.appel || null; ignores = s.ignores || {};
  } catch {}
  try { reglages = { ...DEFAUTS, ...((await chrome.storage.local.get("reglages")).reglages || {}) }; } catch {}
  await verifierOnglets();
  recalculer();
})();

async function verifierOnglets() {
  let onglets = [];
  try { onglets = await chrome.tabs.query({}); } catch { return; }
  const ids = new Set(onglets.map((o) => o.id));
  for (const [k, v] of Object.entries(visios)) if (!ids.has(v.ongletId)) delete visios[k];
  for (const id of Object.keys(pages)) if (!ids.has(Number(id))) delete pages[id];
  for (const id of Object.keys(cadres)) if (!ids.has(Number(id))) delete cadres[id];
}

const pire = (a, b) => (a === true || b === true ? true : a === null || b === null || a === undefined || b === undefined ? null : false);

function sourcesLocales() {
  const parOnglet = new Map();
  for (const v of Object.values(visios)) {
    if (!v.enAppel) continue;
    let o = parOnglet.get(v.ongletId);
    if (!o) {
      o = { cle: `${v.app}#${v.ongletId}`, app: v.app, libelle: LIBELLES[v.app] || v.app, micro: false, camera: false, partage: false, ongletId: v.ongletId, local: true };
      parOnglet.set(v.ongletId, o);
    }
    o.micro = pire(o.micro, v.micro);
    o.camera = pire(o.camera, v.camera);
    o.partage = o.partage || !!v.partage;
  }
  return [...parOnglet.values()];
}

function recalculer() {
  const sources = sourcesLocales();
  const z = externes.connecte ? externes.zoom : null;
  if (z?.enAppel) {
    sources.push({
      cle: "zoom", app: "zoom", libelle: LIBELLES.zoom, local: false,
      // Zoom garde souvent le micro ouvert même coupé : ouvert = « vérifie », fermé = coupé.
      micro: z.micOuvert ? null : false,
      camera: z.cameraAllumee ? true : false,
      partage: !!z.partage,
    });
  }
  if (externes.connecte) {
    for (const a of externes.appels || []) sources.push({ ...a, cle: `${a.navigateur || "autre"}:${a.cle}`, local: false });
  }
  const actif = sources.length > 0;
  const signature = sources
    .flatMap((s) => [s.micro !== false && `${s.cle}:micro`, s.camera !== false && `${s.cle}:camera`, s.partage && `${s.cle}:partage`])
    .filter(Boolean).sort().join("|");
  const id = actif ? (appel?.actif ? appel.id : Date.now()) : null;
  appel = { actif, id, depuis: actif ? (appel?.actif ? appel.depuis : Date.now()) : null, risque: !!signature, signature, sources };
  publier();
  informerCompagnon();
  majBadge();
}

function publier() {
  const donnees = { appel, visios, cadres, pages, ignores };
  const texte = JSON.stringify(donnees);
  if (texte === dernierPublie) return;
  dernierPublie = texte;
  chrome.storage.session.set(donnees).catch(() => {});
}

function majBadge() {
  const texte = appel?.actif ? (appel.risque ? "!" : "✓") : "";
  chrome.action.setBadgeText({ text: texte }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ color: appel?.risque ? "#d92d20" : "#12a150" }).catch(() => {});
  chrome.action.setTitle({ title: appel?.actif ? `Astra : en appel (${appel.sources.map((s) => s.libelle).join(", ")})` : "Astra : aucun appel" }).catch(() => {});
}

// ─────────────── Messages ───────────────

chrome.runtime.onMessage.addListener((m, exp, repondre) => {
  if (!m || typeof m.t !== "string") return;
  const onglet = exp.tab?.id;
  const cadre = exp.frameId ?? 0;
  (async () => {
    await pret;
    switch (m.t) {
      case "visio": {
        if (onglet == null) return repondre?.({});
        const cle = `${onglet}:${cadre}`;
        const e = m.etat || {};
        if (e.enAppel) visios[cle] = { app: e.app, enAppel: true, micro: e.micro ?? null, camera: e.camera ?? null, partage: !!e.partage, ongletId: onglet, cadreId: cadre };
        else delete visios[cle];
        recalculer();
        if (e.enAppel) connecter("utile");
        return repondre?.({});
      }
      case "page": {
        if (onglet == null) return repondre?.({});
        let hote = "";
        try { hote = new URL(exp.url).hostname; } catch {}
        pages[onglet] = { sensible: !!m.sensible, raison: m.raison || null, visible: !!m.visible, hote };
        if (!m.sensible) delete pages[onglet];
        publier();
        informerCompagnon();
        if (m.sensible) connecter("utile");
        return repondre?.({});
      }
      case "cadre": {
        if (onglet == null) return repondre?.({});
        const c = (cadres[onglet] ||= {});
        if (m.sensible) c[cadre] = { sensible: true, raison: m.raison || null };
        else delete c[cadre];
        envoyerCadres(onglet);
        publier();
        if (m.sensible) connecter("utile");
        return repondre?.({});
      }
      case "couper": {
        const cibles = Object.values(visios).filter((v) => v.enAppel);
        const res = await Promise.all(cibles.map((v) => chrome.tabs.sendMessage(v.ongletId, { t: "couper" }, { frameId: v.cadreId }).catch(() => null)));
        return repondre?.({ cibles: cibles.length, faits: res.filter((r) => r?.fait).length });
      }
      case "ignorer": {
        if (m.origine) ignores[m.origine] = { appelId: m.appelId, signature: m.signature || "" };
        publier();
        return repondre?.({});
      }
      case "ignorer-site":
      case "retirer-site": {
        const { sitesIgnores = [] } = await chrome.storage.local.get("sitesIgnores");
        const liste = new Set(sitesIgnores);
        if (m.t === "ignorer-site" && m.hote) liste.add(m.hote); else liste.delete(m.hote);
        await chrome.storage.local.set({ sitesIgnores: [...liste].sort() });
        return repondre?.({ sitesIgnores: [...liste].sort() });
      }
      case "etat-appel":
        return repondre?.({ appel, ignores });
      case "frappe": {
        // Frappe dans un onglet : micro muet dans les appels Meet / Zoom web de ce navigateur.
        if (!reglages.clavier) return repondre?.({ cibles: 0 });
        const cibles = Object.values(visios).filter((v) => v.enAppel && !(m.local && v.ongletId === onglet && v.cadreId === cadre));
        await Promise.all(cibles.map((v) => chrome.tabs.sendMessage(v.ongletId, { t: "frappe" }, { frameId: v.cadreId }).catch(() => null)));
        return repondre?.({ cibles: cibles.length });
      }
      case "telephone-charger": {
        // Bibliothèque de détection (TensorFlow.js + COCO-SSD) : chargée seulement dans l'onglet Meet qui en a besoin.
        if (onglet == null || !reglages.telephone || !/^https:\/\/meet\.google\.com\//i.test(exp.url || "")) return repondre?.({ ok: false });
        const ok = await chrome.scripting.executeScript({ target: { tabId: onglet, frameIds: [cadre] }, files: FICHIERS_TELEPHONE }).then(() => true, () => false);
        return repondre?.({ ok });
      }
      case "telephone-vu":
        return repondre?.({});
      case "etat": {
        const { sitesIgnores = [] } = await chrome.storage.local.get("sitesIgnores");
        return repondre?.({
          appel, page: m.ongletId != null ? pages[m.ongletId] || null : null, sitesIgnores, reglages, version: VERSION, navigateur: NAVIGATEUR,
          compagnon: { connecte: externes.connecte, plateforme: externes.plateforme, zoom: externes.zoom, essais: reco.essais },
        });
      }
      case "tester": {
        const ok = await chrome.tabs.sendMessage(m.ongletId, { t: "tester" }, { frameId: 0 }).catch(() => null);
        return repondre?.({ ok: !!ok });
      }
      case "analyser": {
        const r = await chrome.tabs.sendMessage(m.ongletId, { t: "analyse" }, { frameId: 0 }).catch(() => null);
        return repondre?.(r);
      }
      default:
        return repondre?.({});
    }
  })();
  return true;
});

function envoyerCadres(onglet) {
  const c = Object.values(cadres[onglet] || {});
  const ordre = { motdepasse: 5, code: 4, cle: 3, carte: 2, identifiant: 1 };
  const raison = c.map((x) => x.raison).sort((a, b) => (ordre[b] || 0) - (ordre[a] || 0))[0] || null;
  chrome.tabs.sendMessage(onglet, { t: "cadres", sensible: c.length > 0, raison }, { frameId: 0 }).catch(() => {});
}

// ─────────────── Onglets ───────────────

chrome.tabs.onRemoved.addListener(async (id) => {
  await pret;
  for (const [k, v] of Object.entries(visios)) if (v.ongletId === id) delete visios[k];
  delete pages[id]; delete cadres[id];
  recalculer();
});

chrome.tabs.onUpdated.addListener(async (id, info) => {
  if (!info.url && info.status !== "loading") return;
  await pret;
  let change = false;
  if (info.url && !RE_VISIO.test(info.url)) {
    for (const [k, v] of Object.entries(visios)) if (v.ongletId === id) { delete visios[k]; change = true; }
  }
  if (info.status === "loading" && info.url) { if (cadres[id]) { delete cadres[id]; change = true; } }
  if (change) recalculer();
});

// Installation / mise à jour : on injecte les scripts dans les onglets déjà ouverts (pas besoin de les recharger).
chrome.runtime.onInstalled.addListener(async () => {
  await pret;
  const onglets = await chrome.tabs.query({ url: ["http://*/*", "https://*/*", "file:///*"] }).catch(() => []);
  for (const o of onglets) {
    if (o.discarded) continue;
    const cible = { tabId: o.id, allFrames: true };
    chrome.scripting.executeScript({ target: cible, files: ["contenu/garde.js"] }).catch(() => {});
    if (RE_VISIO.test(o.url || "")) {
      chrome.scripting.executeScript({ target: cible, files: ["contenu/visio-main.js"], world: "MAIN" }).catch(() => {});
      chrome.scripting.executeScript({ target: cible, files: ["contenu/visio.js"] }).catch(() => {});
    }
  }
});

chrome.runtime.onStartup.addListener(() => { pret.then(() => connecter("force")); });

// ─────────────── Compagnon (appli Zoom, autres navigateurs) ───────────────

let ws = null;
let minuteurPing = 0;
let dernierEnvoiCompagnon = "";
const reco = { essais: 0, minuteur: 0, dernier: 0 };

// mode : "force" (démarrage, coupure), "utile" (appel ou page d'identifiants : on veut l'état de Zoom),
// sinon minuterie. Sans compagnon lancé, on espace les essais (chaque échec laisse une ligne dans la console).
function connecter(mode) {
  if (ws && ws.readyState <= 1) return;
  const maintenant = Date.now();
  let delai = reco.essais <= 3 ? 2000 : reco.essais <= 10 ? 60000 : 600000;
  if (mode === "utile") delai = Math.min(delai, 60000);
  if (mode !== "force" && maintenant - reco.dernier < delai) return;
  reco.dernier = maintenant;
  clearTimeout(reco.minuteur);
  let s;
  try { s = new WebSocket(`ws://127.0.0.1:${PORT}/`); } catch { reco.essais++; return; }
  ws = s;
  s.onopen = () => {
    reco.essais = 0;
    dernierEnvoiCompagnon = "";
    s.send(JSON.stringify({ t: "bonjour", navigateur: NAVIGATEUR, version: VERSION }));
    informerCompagnon();
    clearInterval(minuteurPing);
    minuteurPing = setInterval(() => { try { s.send('{"t":"ping"}'); } catch {} }, 20000);
  };
  s.onmessage = async (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.t !== "etat") return;
    await pret;
    externes = { connecte: true, zoom: m.zoom || null, appels: Array.isArray(m.appels) ? m.appels : [], plateforme: m.plateforme || null, navigateur: m.navigateur || null };
    recalculer();
  };
  s.onclose = () => {
    if (ws === s) ws = null;
    clearInterval(minuteurPing);
    reco.essais++;
    const etaitConnecte = externes.connecte;
    externes = { connecte: false, zoom: null, appels: [], plateforme: null, navigateur: null };
    if (etaitConnecte) { recalculer(); reco.minuteur = setTimeout(() => connecter("force"), 1000); }
  };
  s.onerror = () => {};
}

function informerCompagnon() {
  if (!ws || ws.readyState !== 1) return;
  const appels = sourcesLocales().map(({ cle, app, libelle, micro, camera, partage }) => ({ cle, app, libelle, navigateur: NAVIGATEUR, micro, camera, partage }));
  const pageSensible = Object.values(pages).some((p) => p.sensible && p.visible);
  const texte = JSON.stringify({ t: "etat", appels, pageSensible, identifiants: reglages.identifiants !== false });
  if (texte === dernierEnvoiCompagnon) return;
  dernierEnvoiCompagnon = texte;
  try { ws.send(texte); } catch {}
}

chrome.storage.onChanged.addListener((ch, zone) => {
  if (zone !== "local" || !ch.reglages) return;
  reglages = { ...DEFAUTS, ...(ch.reglages.newValue || {}) };
  informerCompagnon();
});

chrome.alarms.create("astra-compagnon", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "astra-compagnon") pret.then(() => connecter()); });

pret.then(() => connecter("force"));
