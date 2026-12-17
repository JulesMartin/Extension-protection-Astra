// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra : sur Google Meet et Zoom (navigateur), dit au service worker si un appel est en cours,
// et si le micro, la caméra et le partage d'écran sont allumés. Exécute « couper » (clic sur les boutons de l'appli).
// Réglages (popup / page de réglages) :
//  - clavier : micro muet pendant que tu tapes (Meet et Zoom web), rétabli 1,5 s après la dernière touche ;
//  - téléphone (Meet seulement) : regarde ta caméra, sur ton ordinateur, et la coupe si un téléphone apparaît.
//    Aucune image ne sort de l'ordinateur : le modèle (COCO-SSD) est dans l'extension et tourne ici.
(() => {
  "use strict";
  if (!globalThis.chrome?.runtime?.id) return;
  try { globalThis.__astraVisio?.arreter?.(); } catch {}

  const HOTE = location.hostname;
  const APP = /(^|\.)meet\.google\.com$/i.test(HOTE) ? "meet" : /(^|\.)zoom\.(us|com)$/i.test(HOTE) ? "zoom-web" : null;
  if (!APP) return;

  const DEFAUTS = { identifiants: true, telephone: true, clavier: true };
  const DUREE_MUET = 1500;                                       // micro muet jusqu'à 1,5 s après la dernière touche
  const TEL = { SEUIL: 0.55, PERIODE: 300, FENETRE: 3, MIN: 2, REPOS: 1500, ECHEC: 15000 };

  let vivant = true;
  let pistes = { micro: false, camera: false, partage: false, vivantes: 0, cameraId: null, micBloque: false, connu: false };
  let dernier = "";
  let dernierCalcul = null;
  let minuteur = 0, battement = 0, obs = null;
  let cacheRaccrocher = { t: -1e9, v: false };
  let reglages = { ...DEFAUTS };
  let pauseTelephone = false, pauseClavier = false;   // « pour cet appel » (repart à zéro à l'appel suivant)
  let appelEnCours = false;

  const RE_MICRO = /micro|\bmic\b|microphone|mikrofon|micr[oó]fono|microfone|⌘\s*\+?\s*d\b|ctrl\s*\+\s*d\b/i;
  const RE_CAMERA = /cam[ée]ra|camera|kamera|c[aá]mara|c[aâ]mera|webcam|vid[ée]o|⌘\s*\+?\s*e\b|ctrl\s*\+\s*e\b/i;
  const SEL_RACCROCHER = [
    '[jsname="CQylAd"]',
    '[aria-label*="Leave call" i]', '[aria-label*="Quitter l\'appel" i]', '[aria-label*="Quitter l’appel" i]',
    '[aria-label*="Raccrocher" i]', '[aria-label*="Quitter la réunion" i]', '[aria-label*="Leave meeting" i]',
    '[aria-label*="Hang up" i]', '[aria-label*="Anruf verlassen" i]', '[aria-label*="Abandonar llamada" i]',
  ].join(",");

  const codeMeet = () => /^\/[a-z]{3,4}-[a-z]{4}-[a-z]{3,4}(\/|$)/i.test(location.pathname) || /^\/lookup\//i.test(location.pathname);
  const pageZoomWeb = () => /\/wc\//i.test(location.pathname) || /\/(webclient|meeting)\b/i.test(location.pathname);

  function texte(el) {
    return [el.getAttribute("aria-label"), el.getAttribute("data-tooltip"), el.getAttribute("data-tooltip-label"), el.getAttribute("title")].filter(Boolean).join(" ");
  }

  function iconeTexte(nom) {
    for (const el of document.querySelectorAll("i, span.google-material-icons, span.material-icons-extended, span.google-symbols")) {
      if ((el.textContent || "").trim() === nom) return el;
    }
    return null;
  }

  function lireMeet() {
    const boutons = [...document.querySelectorAll("[data-is-muted]")];
    let mic = boutons.find((b) => RE_MICRO.test(texte(b)) && !RE_CAMERA.test(texte(b)));
    let cam = boutons.find((b) => RE_CAMERA.test(texte(b)) && b !== mic);
    // Langue inconnue : dans la barre de Meet, le micro vient avant la caméra.
    if (!mic && !cam && boutons.length >= 2) { mic = boutons[0]; cam = boutons[1]; }
    const allume = (b) => (b ? b.getAttribute("data-is-muted") !== "true" : null);
    // Bouton « raccrocher » : recherche un peu plus coûteuse, au plus une fois par seconde.
    const maintenant = performance.now();
    if (maintenant - cacheRaccrocher.t > 1000) {
      cacheRaccrocher = { t: maintenant, v: !!(document.querySelector(SEL_RACCROCHER) || (boutons.length === 0 ? null : iconeTexte("call_end"))) };
    }
    const raccrocher = cacheRaccrocher.v;
    return { mic, cam, micro: allume(mic), camera: allume(cam), raccrocher, nbBoutons: boutons.length };
  }

  function boutonZoom(re) {
    for (const b of document.querySelectorAll("button, [role=button]")) if (re.test(texte(b) || b.textContent || "")) return b;
    return null;
  }

  function lireZoom() {
    // Zoom web : « Mute » = micro allumé, « Unmute » = coupé ; « Stop Video » = caméra allumée, « Start Video » = coupée.
    const coupeMic = boutonZoom(/^\s*(mute( my)?( microphone| audio)?|couper (le |mon )?(micro|son)|d[ée]sactiver (le |mon )?(micro|son))\b/i);
    const ouvreMic = boutonZoom(/^\s*(unmute( my)?( microphone| audio)?|r[ée]activer (le |mon )?(micro|son)|activer (le |mon )?(micro|son))\b/i);
    const coupeCam = boutonZoom(/^\s*(stop( my)? video|arr[êe]ter (la |ma )?vid[ée]o|d[ée]sactiver (la |ma )?(vid[ée]o|cam[ée]ra))\b/i);
    const ouvreCam = boutonZoom(/^\s*(start( my)? video|d[ée]marrer (la |ma )?vid[ée]o|activer (la |ma )?(vid[ée]o|cam[ée]ra))\b/i);
    return {
      coupeMic, coupeCam,
      micro: coupeMic ? true : ouvreMic ? false : null,
      camera: coupeCam ? true : ouvreCam ? false : null,
      boutons: !!(coupeMic || ouvreMic || coupeCam || ouvreCam),
    };
  }

  function calculer() {
    let enAppel = false, micro = null, camera = null;
    if (APP === "meet") {
      if (!codeMeet()) return { app: APP, enAppel: false, micro: null, camera: null, partage: !!pistes.partage, principal: window === window.top };
      const d = lireMeet();
      enAppel = codeMeet() && (d.raccrocher || d.nbBoutons > 0 || pistes.vivantes > 0);
      micro = d.micro ?? (pistes.connu ? pistes.micro : null);
      camera = d.camera ?? (pistes.connu ? pistes.camera : null);
    } else {
      if (!pageZoomWeb() && !pistes.vivantes) return { app: APP, enAppel: false, micro: null, camera: null, partage: false, principal: window === window.top };
      const d = lireZoom();
      enAppel = pageZoomWeb() && (pistes.vivantes > 0 || d.boutons);
      micro = d.micro ?? (pistes.connu ? pistes.micro : null);
      camera = d.camera ?? (pistes.connu ? pistes.camera : null);
    }
    return { app: APP, enAppel, micro, camera, partage: !!pistes.partage, principal: window === window.top };
  }

  function envoyer(force) {
    if (!vivant) return;
    const e = calculer();
    dernierCalcul = e;
    suivreAppel(e);
    // Un sous-cadre sans appel ne dit rien (évite d'effacer l'état du cadre principal).
    if (!e.enAppel && !e.principal && !dernier) return;
    const cle = JSON.stringify(e);
    if (!force && cle === dernier) return;
    dernier = cle;
    try { chrome.runtime.sendMessage({ t: "visio", etat: e }).catch(() => {}); } catch { arreter(); }
  }

  function cliquer(el) {
    if (!el) return false;
    const opts = { bubbles: true, cancelable: true, composed: true, view: window };
    try {
      el.dispatchEvent(new PointerEvent("pointerdown", opts));
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      el.dispatchEvent(new PointerEvent("pointerup", opts));
      el.dispatchEvent(new MouseEvent("mouseup", opts));
    } catch {}
    el.click();
    return true;
  }

  function couper() {
    let fait = false;
    if (APP === "meet") {
      const d = lireMeet();
      if (d.micro === true) fait = cliquer(d.mic) || fait;
      if (d.camera === true) fait = cliquer(d.cam) || fait;
    } else {
      const d = lireZoom();
      if (d.micro === true) fait = cliquer(d.coupeMic) || fait;
      if (d.camera === true) fait = cliquer(d.coupeCam) || fait;
    }
    relancerEnvois();
    return fait;
  }

  function relancerEnvois() { for (const ms of [80, 300, 800, 1600]) setTimeout(() => envoyer(), ms); }

  // Début et fin d'appel : les pauses « pour cet appel » repartent à zéro, l'analyse s'arrête.
  function suivreAppel(e) {
    if (e.enAppel !== appelEnCours) {
      appelEnCours = e.enAppel;
      if (!appelEnCours) { pauseTelephone = false; pauseClavier = false; liberer(); cacherBandeau(); }
    }
    verifierTelephone(e);
  }

  // ─────────────── Clavier : micro muet pendant la frappe ───────────────
  // Appelé par garde.js (même cadre) ou par le service worker (frappe dans un autre onglet).
  // On ne sait jamais quelle touche : seulement qu'on tape.

  function frappe() {
    if (!vivant || !reglages.clavier || pauseClavier) return false;
    const e = dernierCalcul || calculer();
    if (!e.enAppel || e.micro === false) return false;
    dispatchEvent(new CustomEvent("astra:micro-muet", { detail: String(DUREE_MUET) }));
    if (typeBandeau !== "telephone" && typeBandeau !== "pause-telephone") montrerBandeau("clavier");
    return true;
  }

  function relacherMicro() { dispatchEvent(new CustomEvent("astra:micro-muet", { detail: "0" })); }

  // ─────────────── Téléphone : caméra coupée si un téléphone apparaît (Meet) ───────────────

  let analyse = null;          // { cameraId, arret, piste, lecteur, historique }
  let modele = null, chargement = null;
  let dernierEchec = -1e9, derniereCoupure = -1e9;

  // On ne lit la caméra que si Meet l'a vraiment ouverte (piste vivante et active) et qu'on sait laquelle :
  // jamais une autre caméra, et rien ne reste allumé quand Meet l'éteint.
  function doitAnalyser(e) {
    return APP === "meet" && vivant && reglages.telephone && !pauseTelephone && e.enAppel && e.camera === true && window === window.top
      && pistes.camera === true && !!pistes.cameraId
      && performance.now() - derniereCoupure > TEL.REPOS && performance.now() - dernierEchec > TEL.ECHEC;
  }

  function verifierTelephone(e) {
    if (!e) return;
    if (doitAnalyser(e)) {
      if (analyse && analyse.cameraId !== pistes.cameraId) arreterAnalyse(); // autre caméra choisie dans Meet
      if (!analyse) demarrerAnalyse(pistes.cameraId);
    } else if (analyse) arreterAnalyse();
  }

  function chargerModele() {
    if (modele) return Promise.resolve(modele);
    if (!chargement) {
      chargement = (async () => {
        if (!globalThis.cocoSsd || typeof globalThis.tf?.setBackend !== "function") {
          const r = await chrome.runtime.sendMessage({ t: "telephone-charger" });
          if (!r?.ok || !globalThis.cocoSsd) throw new Error("bibliothèque de détection non chargée");
        }
        const tf = globalThis.tf;
        // Onglet en arrière-plan : les minuteries sont ralenties ; sans « fence », la lecture du GPU n'en dépend pas.
        try { tf.env().set("WEBGL_FENCE_API_ENABLED", false); tf.env().set("WEBGL_DISJOINT_QUERY_TIMER_EXTENSION_VERSION", 0); } catch {}
        if (!(await tf.setBackend("webgl").catch(() => false))) await tf.setBackend("cpu");
        await tf.ready();
        const m = await globalThis.cocoSsd.load({ base: "lite_mobilenet_v2", modelUrl: chrome.runtime.getURL("modeles/ssdlite_mobilenet_v2/model.json") });
        if (!vivant) { try { m.dispose(); } catch {} throw new Error("arrêté"); }
        modele = m;
        return m;
      })().finally(() => { chargement = null; });
    }
    return chargement;
  }

  async function demarrerAnalyse(cameraId) {
    const s = { cameraId, arret: false, piste: null, lecteur: null, historique: [], images: 0 };
    analyse = s;
    try {
      const m = await chargerModele();
      if (s.arret) return;
      // Notre propre lecture de la caméra de Meet (même appareil, partagé par le navigateur).
      const flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: cameraId } } });
      s.piste = flux.getVideoTracks()[0] || null;
      if (s.arret || !s.piste) { flux.getTracks().forEach((t) => t.stop()); return; }
      await boucle(s, m);
    } catch (err) {
      if (!s.arret) { dernierEchec = performance.now(); journal("détection du téléphone indisponible : " + (err?.message || err)); }
    } finally {
      if (analyse === s) arreterAnalyse();
    }
  }

  async function boucle(s, m) {
    const toile = document.createElement("canvas");
    const ctx = toile.getContext("2d", { alpha: false });
    const dessiner = (source, l, h) => {
      if (!l || !h) return false;
      const largeur = 320, hauteur = Math.max(1, Math.round((largeur * h) / l));
      if (toile.width !== largeur || toile.height !== hauteur) { toile.width = largeur; toile.height = hauteur; }
      ctx.drawImage(source, 0, 0, largeur, hauteur);
      return true;
    };
    if (typeof globalThis.MediaStreamTrackProcessor === "function") {
      // Les images arrivent au rythme de la caméra, même onglet en arrière-plan (pas de minuterie ralentie).
      const lecteur = new MediaStreamTrackProcessor({ track: s.piste }).readable.getReader();
      s.lecteur = lecteur;
      let precedente = -1e9;
      while (!s.arret) {
        const { value: image, done } = await lecteur.read();
        if (done || s.arret) { try { image?.close(); } catch {} break; }
        const t = performance.now();
        if (t - precedente < TEL.PERIODE) { image.close(); continue; }
        precedente = t;
        let ok = false;
        try { ok = dessiner(image, image.displayWidth, image.displayHeight); } finally { image.close(); }
        if (ok) await examiner(s, m, toile);
      }
    } else {
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([s.piste]);
      await v.play();
      while (!s.arret) {
        if (dessiner(v, v.videoWidth, v.videoHeight)) await examiner(s, m, toile);
        await new Promise((r) => setTimeout(r, TEL.PERIODE));
      }
      v.srcObject = null;
    }
  }

  async function examiner(s, m, toile) {
    let vu = false;
    try {
      const r = await m.detect(toile, 6, 0.3);
      vu = r.some((d) => d.class === "cell phone" && d.score >= TEL.SEUIL);
    } catch { return; }
    if (s.arret) return;
    s.images++;
    s.historique.push(vu);
    if (s.historique.length > TEL.FENETRE) s.historique.shift();
    // Au moins 2 des 3 dernières images : une seule image douteuse ne coupe rien.
    if (s.historique.filter(Boolean).length >= TEL.MIN) telephoneVu();
  }

  function telephoneVu() {
    derniereCoupure = performance.now();
    arreterAnalyse();
    const d = lireMeet();
    // On ne clique que si la caméra est allumée (un clic de trop la rallumerait).
    const fait = d.camera === true && cliquer(d.cam);
    montrerBandeau(fait ? "telephone" : "telephone-manuel");
    try { chrome.runtime.sendMessage({ t: "telephone-vu", coupe: fait }).catch(() => {}); } catch {}
    relancerEnvois();
  }

  function arreterAnalyse() {
    const s = analyse;
    analyse = null;
    if (!s) return;
    s.arret = true;
    try { s.lecteur?.cancel().catch(() => {}); } catch {}
    try { s.piste?.stop(); } catch {}
  }

  // Fin d'appel, réglage coupé : on rend la caméra et la mémoire du modèle.
  function liberer() {
    arreterAnalyse();
    if (modele) { try { modele.dispose(); } catch {} modele = null; }
  }

  function journal(texte) { try { console.info("[Astra] " + texte); } catch {} }

  // ─────────────── Bandeau (dans Meet / Zoom web) ───────────────

  let bandeau = null, ombreBandeau = null, typeBandeau = null, minuteurBandeau = 0;
  const ICONE_TEL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/><path d="M3 3l18 18"/></svg>`;
  const ICONE_CLAVIER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>`;

  const CONTENUS = {
    telephone: { icone: ICONE_TEL, rouge: true, titre: "Caméra coupée : un téléphone est visible", texte: "Range-le, puis rallume ta caméra.", boutons: [["pause-telephone", "Je le montre exprès"], ["fermer", "OK"]], duree: 12000 },
    "telephone-manuel": { icone: ICONE_TEL, rouge: true, titre: "Un téléphone est visible : coupe ta caméra", texte: "Astra n'a pas trouvé le bouton de la caméra.", boutons: [["pause-telephone", "Je le montre exprès"], ["fermer", "OK"]], duree: 12000 },
    "pause-telephone": { icone: ICONE_TEL, titre: "Détection du téléphone en pause pour cet appel", texte: "Ta caméra ne sera plus coupée si un téléphone apparaît.", boutons: [["reprendre-telephone", "Réactiver"], ["fermer", "OK"]], duree: 8000 },
    clavier: { icone: ICONE_CLAVIER, titre: "Micro coupé pendant que tu tapes", texte: "Il revient dès que tu t'arrêtes.", boutons: [["pause-clavier", "Pas pendant cet appel"]], duree: DUREE_MUET + 700 },
  };

  function creerBandeau() {
    if (bandeau) return;
    bandeau = document.createElement("astra-bandeau");
    bandeau.setAttribute("popover", "manual");
    bandeau.style.cssText = "all: initial !important; position: fixed !important; inset: auto 0 96px 0 !important; margin: 0 auto !important; width: max-content !important; max-width: calc(100vw - 32px) !important; height: auto !important; padding: 0 !important; border: 0 !important; background: transparent !important; overflow: visible !important; z-index: 2147483647 !important; display: block !important;";
    ombreBandeau = bandeau.attachShadow({ mode: "closed" });
    ombreBandeau.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
        .b { display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 14px; border-radius: 14px; background: #1f1f22; color: #fff;
          box-shadow: 0 10px 34px rgba(0,0,0,.35), 0 0 0 1px rgba(255,255,255,.08); max-width: 640px; }
        .i { flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.12); }
        .rouge .i { background: #d92d20; }
        .i svg { width: 19px; height: 19px; }
        .t { font-size: 14px; font-weight: 650; line-height: 1.3; }
        .s { font-size: 12.5px; opacity: .78; line-height: 1.3; margin-top: 1px; }
        .btns { display: flex; gap: 6px; margin-left: 6px; flex: none; }
        button { all: unset; cursor: pointer; font-size: 13px; font-weight: 650; padding: 8px 11px; border-radius: 9px; background: rgba(255,255,255,.12); color: #fff; white-space: nowrap; }
        button:hover { background: rgba(255,255,255,.2); }
        button:focus-visible { outline: 2px solid #8ab4f8; outline-offset: 2px; }
      </style>
      <div class="b" role="status" aria-live="polite"></div>`;
    ombreBandeau.addEventListener("click", surClicBandeau);
  }

  function montrerBandeau(type) {
    const c = CONTENUS[type];
    if (!c || !vivant || window !== window.top) return;
    creerBandeau();
    if (typeBandeau !== type) {
      const b = ombreBandeau.querySelector(".b");
      b.classList.toggle("rouge", !!c.rouge);
      b.innerHTML = `<div class="i">${c.icone}</div><div><div class="t">${c.titre}</div><div class="s">${c.texte}</div></div>
        <div class="btns">${c.boutons.map(([a, l]) => `<button data-action="${a}">${l}</button>`).join("")}</div>`;
      typeBandeau = type;
      bandeau.setAttribute("data-type", type);
    }
    if (!bandeau.isConnected) (document.documentElement || document).appendChild(bandeau);
    try { if (!bandeau.matches(":popover-open")) bandeau.showPopover(); } catch {}
    clearTimeout(minuteurBandeau);
    if (c.duree) minuteurBandeau = setTimeout(cacherBandeau, c.duree);
  }

  function cacherBandeau() {
    clearTimeout(minuteurBandeau);
    typeBandeau = null;
    if (!bandeau) return;
    try { bandeau.hidePopover?.(); } catch {}
    bandeau.removeAttribute("data-type");
    bandeau.remove();
  }

  function surClicBandeau(e) {
    const b = e.composedPath().find((x) => x?.dataset?.action);
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const a = b.dataset.action;
    if (a === "pause-telephone") { pauseTelephone = true; arreterAnalyse(); montrerBandeau("pause-telephone"); }
    else if (a === "reprendre-telephone") { pauseTelephone = false; derniereCoupure = -1e9; cacherBandeau(); envoyer(); }
    else if (a === "pause-clavier") { pauseClavier = true; relacherMicro(); cacherBandeau(); }
    else cacherBandeau();
  }

  // ─────────────── Messages ───────────────

  function surMessage(m, _exp, repondre) {
    if (!vivant || !m) return;
    if (m.t === "couper") { repondre?.({ fait: couper() }); }
    else if (m.t === "visio-etat") { envoyer(true); repondre?.(calculer()); }
    else if (m.t === "frappe") { repondre?.({ fait: frappe() }); }
    else if (m.t === "telephone-etat") {
      repondre?.({ analyse: !!analyse, images: analyse?.images || 0, modele: !!modele, pause: pauseTelephone, cameraId: analyse?.cameraId || null, piste: analyse?.piste?.readyState || null });
    }
  }

  function surPistes(e) {
    let p;
    try { p = { ...JSON.parse(e.detail), connu: true }; } catch { return; }
    const avant = pistes.micBloque;
    pistes = p;
    // Fin du micro muet : le bandeau « clavier » s'en va peu après.
    if (avant && !p.micBloque && typeBandeau === "clavier") { clearTimeout(minuteurBandeau); minuteurBandeau = setTimeout(cacherBandeau, 600); }
    envoyer();
  }

  function surStockage(ch, zone) {
    if (!vivant || zone !== "local" || !ch.reglages) return;
    reglages = { ...DEFAUTS, ...(ch.reglages.newValue || {}) };
    if (!reglages.clavier) { relacherMicro(); if (typeBandeau === "clavier") cacherBandeau(); }
    if (!reglages.telephone) liberer();
    envoyer();
  }

  function arreter() {
    if (!vivant) return;
    vivant = false;
    clearInterval(minuteur); clearInterval(battement);
    try { obs?.disconnect(); } catch {}
    liberer();
    relacherMicro();
    cacherBandeau();
    removeEventListener("astra:pistes", surPistes);
    try { chrome.runtime.onMessage.removeListener(surMessage); chrome.storage.onChanged.removeListener(surStockage); } catch {}
  }
  globalThis.__astraVisio = { arreter, frappe };

  addEventListener("astra:pistes", surPistes);
  chrome.runtime.onMessage.addListener(surMessage);
  try { chrome.storage.onChanged.addListener(surStockage); } catch {}
  chrome.storage?.local?.get?.("reglages").then((r) => { reglages = { ...DEFAUTS, ...(r?.reglages || {}) }; envoyer(); }).catch(() => {});
  dispatchEvent(new CustomEvent("astra:demande"));

  // Bouton coupé / allumé : réaction immédiate ; le reste (appel qui commence, qui finit) : toutes les 250 ms.
  const demarrerObs = () => {
    try {
      obs = new MutationObserver(() => envoyer());
      obs.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-is-muted", "aria-label"] });
    } catch {}
  };
  if (document.documentElement) demarrerObs(); else document.addEventListener("readystatechange", demarrerObs, { once: true });
  minuteur = setInterval(() => envoyer(), 250);
  battement = setInterval(() => { if (dernier && JSON.parse(dernier).enAppel) envoyer(true); }, 10000);
  addEventListener("pagehide", () => {
    liberer();
    try { chrome.runtime.sendMessage({ t: "visio", etat: { app: APP, enAppel: false, micro: null, camera: null, partage: false, principal: window === window.top } }).catch(() => {}); } catch {}
  });
  addEventListener("pageshow", (e) => { if (e.persisted) { dernier = ""; envoyer(true); } });
  envoyer(true);
})();
