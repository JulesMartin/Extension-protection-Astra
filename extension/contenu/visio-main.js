// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra : monde MAIN de Meet / Zoom web. Suit les pistes micro, caméra et partage d'écran que la page
// ouvre (getUserMedia, getDisplayMedia, clones) et envoie leur état au script isolé (visio.js).
// Ne lit aucun son ni aucune image. Seule action possible : rendre le micro muet pendant que tu tapes
// (piste désactivée, comme le bouton « couper » ; Meet garde son propre état et le retrouve ensuite).
(() => {
  "use strict";
  if (window.__astraPistes) return;
  try { Object.defineProperty(window, "__astraPistes", { value: true }); } catch { return; }

  const pistes = new Map(); // MediaStreamTrack → "micro" | "camera" | "partage"
  let dernier = "";

  // ─────────────── Micro muet pendant la frappe ───────────────
  // On garde ce que la page veut (« intention ») et on applique : intention ET pas bloqué.
  // La page relit toujours sa propre valeur : Meet ne voit rien et ne se désynchronise pas.
  const P = globalThis.MediaStreamTrack?.prototype;
  const desc = P && Object.getOwnPropertyDescriptor(P, "enabled");
  const lireNatif = desc?.get, ecrireNatif = desc?.set;
  const intention = new WeakMap();
  let bloqueAudio = false, minuteurBlocage = 0;

  const bloquable = (t) => pistes.get(t) === "micro";
  function appliquer(t) {
    if (!lireNatif || !bloquable(t)) return;
    try {
      if (!intention.has(t)) intention.set(t, lireNatif.call(t));
      const effectif = intention.get(t) && !bloqueAudio;
      if (lireNatif.call(t) !== effectif) ecrireNatif.call(t, effectif);
    } catch {}
  }
  function bloquerAudio(ms) {
    clearTimeout(minuteurBlocage);
    // Sécurité : le blocage s'arrête tout seul même si le script isolé disparaît (extension rechargée).
    const duree = Math.max(0, Math.min(Number(ms) || 0, 5000));
    const avant = bloqueAudio;
    bloqueAudio = duree > 0;
    if (bloqueAudio) minuteurBlocage = setTimeout(() => bloquerAudio(0), duree);
    if (avant !== bloqueAudio) { for (const t of pistes.keys()) appliquer(t); emettre(); }
  }
  if (desc?.configurable && lireNatif && ecrireNatif) {
    try {
      Object.defineProperty(P, "enabled", {
        configurable: true, enumerable: desc.enumerable,
        get: { enabled() { return bloquable(this) && intention.has(this) ? intention.get(this) : lireNatif.call(this); } }.enabled,
        set: { enabled(v) {
          if (!bloquable(this)) { const r = ecrireNatif.call(this, v); if (pistes.has(this)) emettre(); return r; }
          intention.set(this, !!v);
          appliquer(this);
          emettre();
        } }.enabled,
      });
    } catch {}
  }

  // ─────────────── État des pistes ───────────────

  function etat() {
    const e = { micro: false, camera: false, partage: false, vivantes: 0, cameraId: null, micBloque: bloqueAudio };
    for (const [t, type] of pistes) {
      if (t.readyState !== "live") { pistes.delete(t); continue; }
      e.vivantes++;
      if (!t.enabled) continue;
      e[type] = true;
      // Identifiant de la caméra (propre à ce site) : Astra regarde la même caméra que Meet.
      if (type === "camera" && !e.cameraId) { try { e.cameraId = t.getSettings?.().deviceId || null; } catch {} }
    }
    return e;
  }

  function emettre(force) {
    const texte = JSON.stringify(etat());
    if (!force && texte === dernier) return;
    dernier = texte;
    window.dispatchEvent(new CustomEvent("astra:pistes", { detail: texte }));
  }

  function suivre(t, type) {
    if (!t || pistes.has(t)) return;
    pistes.set(t, type);
    appliquer(t);
    t.addEventListener("ended", () => emettre());
    emettre();
  }

  function envelopper(proto, nom, typeDe) {
    const orig = proto && proto[nom];
    if (typeof orig !== "function") return;
    const f = {
      [nom](...args) {
        const p = orig.apply(this, args);
        Promise.resolve(p).then((flux) => {
          try { for (const t of flux.getTracks()) suivre(t, typeDe(t)); } catch {}
        }, () => {});
        return p;
      },
    }[nom];
    try { Object.defineProperty(f, "toString", { value: () => orig.toString() }); } catch {}
    proto[nom] = f;
  }

  const typeUM = (t) => (t.kind === "audio" ? "micro" : "camera");
  if (globalThis.MediaDevices) {
    envelopper(MediaDevices.prototype, "getUserMedia", typeUM);
    envelopper(MediaDevices.prototype, "getDisplayMedia", () => "partage");
  }
  // Ancienne API (callbacks)
  for (const nom of ["getUserMedia", "webkitGetUserMedia"]) {
    const orig = navigator[nom];
    if (typeof orig !== "function") continue;
    navigator[nom] = function (contraintes, ok, ko) {
      return orig.call(this, contraintes, (flux) => { try { for (const t of flux.getTracks()) suivre(t, typeUM(t)); } catch {} ok?.(flux); }, ko);
    };
  }
  if (P) {
    // Une piste clonée garde le type (et l'intention) de l'originale (Meet peut arrêter l'originale et garder le clone).
    const cloner = P.clone;
    P.clone = function clone() {
      const c = cloner.call(this);
      const type = pistes.get(this);
      if (type) {
        if (intention.has(this)) intention.set(c, intention.get(this));
        suivre(c, type);
      }
      return c;
    };
    // Piste arrêtée par la page (caméra éteinte) : on le dit tout de suite (Astra arrête alors son analyse).
    const arreterNatif = P.stop;
    P.stop = function stop() {
      const r = arreterNatif.call(this);
      if (pistes.has(this)) queueMicrotask(() => emettre());
      return r;
    };
  }

  // « enabled » peut changer sans passer par nous (autre monde) : petit contrôle régulier tant qu'une piste existe.
  setInterval(() => { if (pistes.size) emettre(); }, 400);
  // Le script isolé peut redemander l'état (rechargé après nous).
  window.addEventListener("astra:demande", () => emettre(true));
  // Le script isolé demande le micro muet pendant N ms (« 0 » : tout de suite rétabli).
  window.addEventListener("astra:micro-muet", (e) => { if (typeof e.detail === "string") bloquerAudio(e.detail); });
})();
