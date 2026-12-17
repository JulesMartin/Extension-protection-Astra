// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra : repère les pages qui demandent des identifiants et, si un appel est en cours,
// affiche tout de suite l'alerte « coupe ton micro et ta caméra ».
// Injecté à document_start dans chaque page et chaque cadre. Ne lit jamais le contenu d'un champ.
(() => {
  "use strict";
  if (!globalThis.chrome?.runtime?.id) return;
  // Réinjection (installation, mise à jour) : on arrête l'ancienne copie avant de démarrer.
  try { globalThis.__astraGarde?.arreter?.(); } catch {}

  const PRINCIPAL = window === window.top;
  const MAC = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || "");
  const ORIGINE = location.origin && location.origin !== "null" ? location.origin : "";
  const HOTE = location.hostname;

  let vivant = true;
  let appel = null;            // état d'appel calculé par le service worker
  let ignores = {};            // « J'ai coupé » : { origine: { appelId, signature } }
  let sitesIgnores = [];       // « Ne plus m'alerter sur ce site »
  let reglages = { identifiants: true, telephone: true, clavier: true }; // popup / page de réglages
  let moi = { sensible: false, raison: null };      // ce cadre
  let cadres = { sensible: false, raison: null };   // sous-cadres (cadre principal seulement)
  let focusSensible = null;    // dernier champ sensible qui a pris le focus (shadow DOM compris)
  let test = null;             // alerte de test (popup)
  let candidatsCaches = false; // un champ caché pourrait apparaître : petite vérification régulière
  let minuteurCaches = 0;
  let analysePrevue = false;
  let dernierEnvoi = "";
  const racinesOmbre = new Set();

  // ─────────────── Détection des champs ───────────────

  const TYPES_IGNORES = new Set(["hidden", "submit", "button", "checkbox", "radio", "image", "reset", "file", "range", "color", "search", "date", "datetime-local", "month", "week", "time"]);
  const RE_CODE = /\b(otp|totp|2fa|mfa|2-?step|one[- ]time)\b|code (de |d')?(v[ée]rification|s[ée]curit[ée]|confirmation|connexion|validation|authentification)|verification code|security code|authenticat(or|ion) code|passcode|code pin|\bpin\b/i;
  const RE_CLE = /api[ _-]?key|cl[ée]s? (d'|de l'|d')?api|\bsecret\b|client[ _-]?secret|access[ _-]?token|api[ _-]?token|bearer|jeton (d'acc[eè]s|d'api|secret)|private[ _-]?key|cl[ée] priv[ée]e/i;
  const RE_CARTE = /\b(cvv|cvc|cvv2|cryptogramme)\b|card ?number|num[ée]ro de (la )?carte|carte bancaire|credit card|expiration date|date d'expiration/i;
  const RE_MDP = /\b(mot de passe|password|passwort|contrase[ñn]a|senha|passphrase)\b/i;
  const RE_IDENTIFIANT = /e-?mail|courriel|\blogin\b|identifiant|username|user ?name|user ?id|utilisateur|identifier|\buser\b|account|compte|t[ée]l[ée]phone|phone|mobile/i;
  const RE_FORM_CONNEXION = /se connecter|connexion|connecte[rz]?[- ]vous|s'identifier|identifiez[- ]vous|identification|sign ?in|log ?in|log ?on|continuer avec (google|apple|microsoft|facebook)|continue with (google|apple|microsoft|facebook)|mot de passe oubli[ée]|forgot (your )?password|password|mot de passe|passkey|cl[ée] d'acc[eè]s/i;
  const RE_RECHERCHE = /\b(recherche[rz]?|rechercher|chercher|search|find|trouver|filtrer|filter|query)\b/i;
  const RE_OUBLI = /oubli|forgot|perdu|lost|reset|r[ée]initialis/i;
  const RE_HOTE_CONNEXION = /^(accounts?|login|logon|signin|sign-in|auth|sso|id|identity|idp|idmsa|appleid|passport|connexion|secure|my|account-public)\.|^(accounts\.google\.com|login\.microsoftonline\.com|login\.live\.com|account\.live\.com|signin\.aws\.amazon\.com|id\.atlassian\.com|github\.com|gitlab\.com|bitbucket\.org)$|\.(okta|auth0|onelogin|okta-emea|oktapreview)\.com$/i;
  const RE_CHEMIN_CONNEXION = /(^|[\/_.-])(log-?in|log-?on|sign-?in|sign-?on|sign-?up|register|auth|authenticate|authorize|oauth2?|sso|saml|sessions?|connexion|se-connecter|identification|identifier|password|passwd|mot-de-passe|motdepasse|reset|recover|2fa|mfa|otp|verify|verification|challenge)([\/_.?#=-]|$)/i;

  // Libellés <label for="…"> d'une racine, lus une fois par analyse : el.labels parcourt toute la page
  // à chaque appel (200 champs sur une grosse page = des dizaines de ms).
  let cartesLibelles = null;
  function carteLibelles(racine) {
    let c = cartesLibelles?.get(racine);
    if (c) return c;
    c = new Map();
    try { for (const l of racine.querySelectorAll("label[for]")) { const f = l.getAttribute("for"); if (f && !c.has(f)) c.set(f, (l.textContent || "").slice(0, 120)); } } catch {}
    cartesLibelles?.set(racine, c);
    return c;
  }

  function libelle(el) {
    let t = [el.name, el.id, el.placeholder, el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("data-testid")].filter(Boolean).join(" ");
    try {
      if (cartesLibelles) {
        const l = el.closest("label");
        if (l) t += " " + (l.textContent || "").slice(0, 120);
        if (el.id) t += " " + (carteLibelles(el.getRootNode()).get(el.id) || "");
      } else if (el.labels) for (const l of el.labels) t += " " + (l.textContent || "").slice(0, 120);
      const lb = el.getAttribute("aria-labelledby");
      if (lb) for (const id of lb.split(/\s+/)) t += " " + (el.ownerDocument.getElementById(id)?.textContent || "").slice(0, 120);
    } catch {}
    return t;
  }

  function visible(el) {
    if (!el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    if (r.right < -20 || r.bottom < -20) return false; // champ « hors écran » pour gestionnaires de mots de passe
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.05) return false;
    return true;
  }

  // Raison forte (le champ seul suffit) ou « identifiant » (il faut un contexte de connexion).
  function raisonDuChamp(el, ac, type) {
    if (type === "number") return /\bone-time-code\b/.test(ac) || RE_CODE.test(libelle(el)) ? "code" : null;
    if (type === "password" || /\b(current-password|new-password)\b/.test(ac)) return "motdepasse";
    if (/\bone-time-code\b/.test(ac)) return "code";
    if (/\bcc-(number|csc|exp|exp-month|exp-year)\b/.test(ac)) return "carte";
    if (/\bwebauthn\b/.test(ac) || /\busername\b/.test(ac)) return "identifiant!";
    if (el.getAttribute("role") === "searchbox" || el.name === "q" || el.closest?.("[role=search]")) return null;
    const lib = libelle(el);
    if (!lib) return type === "email" || type === "tel" ? "identifiant?" : null;
    if (RE_RECHERCHE.test(lib)) return null;
    if (RE_MDP.test(lib) && !RE_IDENTIFIANT.test(lib) && !RE_OUBLI.test(lib)) return "motdepasse";
    if (RE_CODE.test(lib)) return "code";
    if (RE_CLE.test(lib)) return "cle";
    if (RE_CARTE.test(lib)) return "carte";
    if (type === "email" || type === "tel" || RE_IDENTIFIANT.test(lib)) return "identifiant?";
    return null;
  }

  function formulaireDeConnexion(el) {
    const f = el.form || el.closest?.("form, [role=form], [role=dialog]");
    if (!f) return false;
    // Texte du formulaire sans ses liens : « Déjà abonné ? Se connecter » sous une newsletter n'en fait pas une page de connexion.
    let texte = [f.getAttribute("aria-label"), f.getAttribute("name"), f.id, f.getAttribute("action")].filter(Boolean).join(" ") + " ";
    const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n && texte.length < 3000; n = w.nextNode()) {
      const p = n.parentElement;
      if (!p || p.closest("a:not([role=button]), script, style, noscript, template")) continue;
      texte += n.nodeValue + " ";
    }
    for (const b of f.querySelectorAll("input[type=submit], input[type=button], button, [role=button]")) texte += " " + (b.value || b.getAttribute("aria-label") || "");
    return RE_FORM_CONNEXION.test(texte.slice(0, 4000));
  }

  const ORDRE = { motdepasse: 5, code: 4, cle: 3, carte: 2, identifiant: 1 };

  // Champs sûrs, cherchés en premier et sans plafond (sélecteur natif, rapide même sur une page énorme).
  const SEL_FORTS = 'input[type="password" i], input[autocomplete*="password" i], input[autocomplete*="one-time-code" i], input[autocomplete*="cc-" i], input[autocomplete*="webauthn" i], input[autocomplete*="username" i]';

  function analyserRacine(racine, etat) {
    let forts, champs;
    try { forts = racine.querySelectorAll(SEL_FORTS); champs = racine.querySelectorAll("input, textarea"); } catch { return; }
    for (const el of forts) if (examinerChamp(el, etat)) return;
    // Les autres (libellés à lire) : 400 au plus, sans compter cases à cocher, boutons… (types ignorés).
    let lus = 0;
    for (let i = 0; i < champs.length && i < 8000 && lus < 400; i++) {
      const el = champs[i];
      const type = (el.getAttribute("type") || (el.tagName === "TEXTAREA" ? "textarea" : "text")).toLowerCase();
      if (TYPES_IGNORES.has(type) && !el.__astraMdp) continue;
      lus++;
      if (examinerChamp(el, etat)) return;
    }
  }

  // true = mot de passe visible trouvé : inutile de chercher plus loin.
  function examinerChamp(el, etat) {
    const type = (el.getAttribute("type") || (el.tagName === "TEXTAREA" ? "textarea" : "text")).toLowerCase();
    // Un champ mot de passe passé en « texte » par « afficher le mot de passe » reste sensible.
    if (el.__astraMdp && type === "text") { if (visible(el)) { etat.fort = "motdepasse"; return true; } return false; }
    if (TYPES_IGNORES.has(type)) return false;
    const ac = (el.getAttribute("autocomplete") || "").toLowerCase();
    if (el.tagName === "TEXTAREA" && !RE_CLE.test(libelle(el))) return false;
    const raison = raisonDuChamp(el, ac, type);
    if (!raison) return false;
    if (raison === "motdepasse" && type === "password") el.__astraMdp = true;
    if (!visible(el)) {
      etat.caches = true;
      if (type === "password") etat.mdpCache = true;
      return false;
    }
    if (raison === "identifiant?") { etat.identifiants.push(el); return false; }
    const r = raison === "identifiant!" ? "identifiant" : raison;
    if (!etat.fort || ORDRE[r] > ORDRE[etat.fort]) etat.fort = r;
    return etat.fort === "motdepasse";
  }

  function analyser() {
    cartesLibelles = new Map();
    try { return analyserPage(); } finally { cartesLibelles = null; }
  }

  function analyserPage() {
    const etat = { fort: null, identifiants: [], caches: false, mdpCache: false };
    analyserRacine(document, etat);
    if (etat.fort !== "motdepasse") for (const r of racinesOmbre) { if (r.host?.isConnected) analyserRacine(r, etat); else racinesOmbre.delete(r); }
    let raison = etat.fort;
    if (!raison && etat.identifiants.length) {
      const contexte = RE_HOTE_CONNEXION.test(HOTE) || RE_CHEMIN_CONNEXION.test(location.pathname + location.search) || etat.mdpCache;
      if (contexte || etat.identifiants.some(formulaireDeConnexion)) raison = "identifiant";
    }
    if (!raison && focusSensible && focusSensible.isConnected && visible(focusSensible)) raison = focusSensible.__astraRaison || "motdepasse";
    candidatsCaches = etat.caches && !raison;
    return raison;
  }

  // Au plus une analyse toutes les 40 ms pendant le chargement (la première part tout de suite).
  let derniereAnalyse = 0;
  function planifierAnalyse() {
    if (analysePrevue || !vivant) return;
    analysePrevue = true;
    const attente = Math.max(0, 40 - (performance.now() - derniereAnalyse));
    const go = () => { analysePrevue = false; lancerAnalyse(); };
    if (attente === 0) queueMicrotask(go); else setTimeout(go, attente);
  }

  function lancerAnalyse() {
    if (!vivant || !document.documentElement) return;
    derniereAnalyse = performance.now();
    const raison = analyser();
    const avant = moi.sensible + ":" + moi.raison;
    moi = { sensible: !!raison, raison };
    if (avant !== moi.sensible + ":" + moi.raison) signaler();
    evaluer();
    gererCaches();
  }

  function gererCaches() {
    const besoin = candidatsCaches && !document.hidden;
    if (besoin && !minuteurCaches) minuteurCaches = setInterval(lancerAnalyse, 150);
    else if (!besoin && minuteurCaches) { clearInterval(minuteurCaches); minuteurCaches = 0; }
  }

  // Racine d'ombre d'un élément, fermée comprise (chrome.dom, Chrome 88+). Pour rester léger, les racines
  // fermées ne sont cherchées que sur les composants (nom avec « - »), sur les éléments ajoutés à la page
  // sans enfant visible (un hôte fermé n'en a en général pas ; 20 par lot, l'appel coûte ~0,5 ms) et au focus.
  function ombreDe(el, partout) {
    if (el.tagName === "ASTRA-ALERTE") return null;
    let r = el.shadowRoot;
    if (!r && (partout || el.tagName.includes("-"))) { try { r = chrome.dom?.openOrClosedShadowRoot?.(el) || null; } catch {} }
    return r || null;
  }

  function ajouterRacine(r) {
    if (!r || racinesOmbre.has(r)) return false;
    racinesOmbre.add(r);
    try { observateur.observe(r, OPTIONS_OBS); } catch {}
    return true;
  }

  // Parcours borné d'un bout de page : racines d'ombre (formulaires dans un shadow DOM) et composants
  // pas encore définis. Au chargement, puis sur chaque bout de page ajouté.
  let sondesFermees = 0;
  function parcourirOmbres(depuis, limite, sonderDepart) {
    let vus = 0, ajout = false;
    if (!depuis) return { ajout, vus };
    const w = document.createTreeWalker(depuis, NodeFilter.SHOW_ELEMENT);
    for (let el = w.currentNode; el && vus < limite; el = w.nextNode()) {
      if (el.nodeType !== 1) continue;
      vus++;
      const r = ombreDe(el, sonderDepart && el === depuis && !el.firstElementChild && sondesFermees++ < 20);
      if (r && ajouterRacine(r)) {
        ajout = true;
        const sous = parcourirOmbres(r, limite - vus, false);
        vus += sous.vus;
      }
      if (el.tagName.includes("-") && el.tagName !== "ASTRA-ALERTE" && !el.matches(":defined")) attendreDefinition(el);
    }
    return { ajout, vus };
  }

  // Composants pas encore définis (<login-form> chargé plus tard) : leur shadow DOM arrive à la définition,
  // sans changement visible dans la page. On les regarde toutes les 200 ms, 20 s au plus.
  const enAttente = new Set();
  let minuteurAttente = 0, finAttente = 0;
  function attendreDefinition(el) {
    if (enAttente.has(el) || enAttente.size >= 300) return;
    enAttente.add(el);
    finAttente = performance.now() + 20000;
    if (minuteurAttente) return;
    minuteurAttente = setInterval(() => {
      let ajout = false;
      for (const x of enAttente) {
        if (!x.isConnected) { enAttente.delete(x); continue; }
        if (x.matches(":defined")) { enAttente.delete(x); if (parcourirOmbres(x, 2000, false).ajout) ajout = true; }
      }
      if (ajout) planifierAnalyse();
      if (!enAttente.size || performance.now() > finAttente || !vivant) { clearInterval(minuteurAttente); minuteurAttente = 0; enAttente.clear(); }
    }, 200);
  }

  // Champs ajoutés ou retirés, type changé (« afficher le mot de passe »). Un champ caché qui devient
  // visible est vu par la vérification toutes les 150 ms (seulement s'il en existe un).
  const OPTIONS_OBS = { childList: true, subtree: true, attributes: true, attributeFilter: ["type", "autocomplete"] };
  const contientChamp = (n) => n.nodeType === 1 && (n.tagName === "INPUT" || n.tagName === "TEXTAREA" || (n.firstElementChild && (n.getElementsByTagName("input").length > 0 || n.getElementsByTagName("textarea").length > 0)));
  const observateur = new MutationObserver((liste) => {
    let analyse = false, budget = 3000;
    sondesFermees = 0;
    for (const m of liste) {
      if (m.type === "attributes") { if (m.target.tagName === "INPUT") analyse = true; continue; }
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (!analyse && contientChamp(n)) analyse = true;
        // Shadow DOM accroché à un élément ajouté (ouvert ou fermé), composants pas encore définis.
        if (budget > 0 && n.tagName !== "ASTRA-ALERTE") {
          const r = parcourirOmbres(n, budget, true);
          budget -= r.vus;
          if (r.ajout) analyse = true;
        }
      }
      if (!analyse && moi.sensible) for (const n of m.removedNodes) if (contientChamp(n)) { analyse = true; break; }
    }
    if (analyse) planifierAnalyse();
  });

  function surFocus(e) {
    let el = e.composedPath?.()[0] || e.target;
    // Racine d'ombre fermée : l'événement s'arrête à l'hôte, on descend jusqu'au champ qui a le focus.
    for (let i = 0; el && el.nodeType === 1 && i < 6 && el.tagName !== "INPUT" && el.tagName !== "TEXTAREA"; i++) {
      const r = ombreDe(el, true);
      if (!r || !r.activeElement) break;
      ajouterRacine(r);
      el = r.activeElement;
    }
    if (!el || (el.tagName !== "INPUT" && el.tagName !== "TEXTAREA")) return;
    const type = (el.getAttribute("type") || "text").toLowerCase();
    let r = raisonDuChamp(el, (el.getAttribute("autocomplete") || "").toLowerCase(), type);
    if (el.__astraMdp) r = "motdepasse";
    if (r === "identifiant?") r = RE_HOTE_CONNEXION.test(HOTE) || RE_CHEMIN_CONNEXION.test(location.pathname) || formulaireDeConnexion(el) ? "identifiant" : null;
    if (r === "identifiant!") r = "identifiant";
    if (!r) return;
    el.__astraRaison = r;
    focusSensible = el;
    if (el.getRootNode() instanceof ShadowRoot && !racinesOmbre.has(el.getRootNode())) {
      racinesOmbre.add(el.getRootNode());
      try { observateur.observe(el.getRootNode(), OPTIONS_OBS); } catch {}
    }
    planifierAnalyse();
  }

  // ─────────────── État d'appel ───────────────

  function signatureCourante() { return test ? "test" : appel?.signature || ""; }
  function sensibleIci() { return moi.sensible || cadres.sensible; }
  function raisonIci() {
    const a = moi.raison, b = cadres.raison;
    if (!a) return b; if (!b) return a;
    return ORDRE[a] >= ORDRE[b] ? a : b;
  }

  function dejaIgnore() {
    if (sitesIgnores.includes(HOTE)) return true;
    const i = ignores[ORIGINE];
    if (!i || !appel || i.appelId !== appel.id) return false;
    // Ignoré tant que rien de nouveau ne s'allume (micro rallumé = nouvelle alerte).
    const vu = new Set(String(i.signature || "").split("|"));
    return String(appel.signature || "").split("|").filter(Boolean).every((x) => vu.has(x));
  }

  function evaluer() {
    if (!PRINCIPAL || !vivant) return;
    if (test) { afficher("danger"); return; }
    if (!appel?.actif || !sensibleIci() || sitesIgnores.includes(HOTE) || reglages.identifiants === false) { cacher(); return; }
    if (!appel.risque) { if (alerteVisible()) afficher("ok"); return; }
    if (dejaIgnore()) { cacher(); return; }
    afficher("danger");
  }

  function signaler() {
    if (!vivant) return;
    try {
      if (PRINCIPAL) {
        const m = { t: "page", sensible: sensibleIci(), raison: raisonIci(), visible: !document.hidden };
        const cle = JSON.stringify(m);
        if (cle === dernierEnvoi) return;
        dernierEnvoi = cle;
        chrome.runtime.sendMessage(m).catch(() => {});
      } else {
        chrome.runtime.sendMessage({ t: "cadre", sensible: moi.sensible, raison: moi.raison }).catch(() => {});
      }
    } catch { arreter(); }
  }

  // Nombre de changements reçus par clé : une lecture lancée avant un changement ne doit pas l'écraser
  // (la réponse de storage.get peut arriver après storage.onChanged).
  const changements = { appel: 0, ignores: 0, sitesIgnores: 0, reglages: 0 };
  function lireEtat() {
    const vu = { ...changements };
    const appliquer = (r) => {
      if (!r) return;
      if (changements.appel === vu.appel) appel = r.appel || null;
      if (changements.ignores === vu.ignores) ignores = r.ignores || {};
    };
    const s = chrome.storage?.session;
    const local = chrome.storage?.local?.get?.(["sitesIgnores", "reglages"]).then((r) => {
      if (changements.sitesIgnores === vu.sitesIgnores) sitesIgnores = r.sitesIgnores || [];
      if (changements.reglages === vu.reglages) reglages = { ...reglages, ...(r.reglages || {}) };
    }).catch(() => {});
    const session = s?.get?.(["appel", "ignores"]).then(appliquer)
      .catch(() => chrome.runtime.sendMessage({ t: "etat-appel" }).then(appliquer).catch(() => {}));
    return Promise.all([local, session]).then(() => evaluer());
  }

  // ─────────────── Alerte ───────────────

  let hote = null, ombre = null, etatAffiche = "cache", minuteurOk = 0, minuteurTest = 0, minuteurRelecture = 0;

  const RAISONS = {
    motdepasse: "un mot de passe",
    identifiant: "tes identifiants",
    code: "un code de connexion",
    cle: "une clé secrète",
    carte: "ta carte bancaire",
  };

  const RACCOURCIS = MAC
    ? { meetMicro: "⌘ D", meetCamera: "⌘ E", zoomMicro: "⌘ ⇧ A", zoomCamera: "⌘ ⇧ V", zoomPartage: "⌘ ⇧ S" }
    : { meetMicro: "Ctrl D", meetCamera: "Ctrl E", zoomMicro: "Alt A", zoomCamera: "Alt V", zoomPartage: "Alt S" };

  function alerteVisible() { return etatAffiche !== "cache" && hote?.isConnected; }

  function creer() {
    if (hote?.isConnected) return;
    hote = document.createElement("astra-alerte");
    hote.setAttribute("popover", "manual");
    hote.style.cssText = "all: initial !important; position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: transparent !important; overflow: visible !important; z-index: 2147483647 !important; display: block !important; pointer-events: auto !important;";
    ombre = hote.attachShadow({ mode: "closed" });
    ombre.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
        .fond { position: fixed; inset: 0; display: flex; align-items: flex-start; justify-content: center; padding: 7vh 16px 16px;
          background: rgba(60, 6, 12, .55); backdrop-filter: blur(18px) saturate(.6); -webkit-backdrop-filter: blur(18px) saturate(.6); }
        .fond.ok { background: rgba(4, 48, 24, .35); }
        .carte { width: min(560px, 100%); background: #fff; color: #1d1d1f; border-radius: 18px; overflow: hidden;
          box-shadow: 0 24px 80px rgba(0,0,0,.45), 0 0 0 1px rgba(0,0,0,.06); }
        .tete { background: #d92d20; color: #fff; padding: 18px 22px 16px; display: flex; gap: 14px; align-items: center; }
        .ok .tete { background: #12a150; }
        .icone { flex: none; width: 42px; height: 42px; border-radius: 50%; background: rgba(255,255,255,.18); display: grid; place-items: center; }
        .icone svg { width: 24px; height: 24px; }
        h1 { margin: 0; font-size: 21px; line-height: 1.2; font-weight: 750; letter-spacing: -.01em; }
        .sous { margin: 3px 0 0; font-size: 14px; opacity: .95; line-height: 1.35; }
        .corps { padding: 16px 22px 18px; }
        .corps p { margin: 0 0 12px; font-size: 14.5px; line-height: 1.45; color: #3a3a3c; }
        ul { list-style: none; margin: 0 0 16px; padding: 0; display: grid; gap: 8px; }
        li { border: 1px solid #ececf0; border-radius: 12px; padding: 10px 12px; font-size: 14px; line-height: 1.4; }
        li b { font-weight: 650; }
        .puces { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
        .puce { font-size: 12.5px; padding: 3px 9px; border-radius: 99px; background: #fdecea; color: #b42318; font-weight: 600; }
        .puce.coupe { background: #e7f6ec; color: #0e7a3c; }
        .puce.inconnu { background: #fff4e5; color: #9a5b00; }
        kbd { font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; background: #f2f2f5; border: 1px solid #dcdce2; border-bottom-width: 2px; border-radius: 6px; padding: 1px 6px; color: #1d1d1f; }
        .boutons { display: flex; gap: 10px; flex-wrap: wrap; }
        button { all: unset; cursor: pointer; font-size: 14.5px; font-weight: 650; padding: 11px 16px; border-radius: 11px; text-align: center; }
        button:focus-visible { outline: 3px solid #1d64f2; outline-offset: 2px; }
        .principal { background: #d92d20; color: #fff; flex: 1 1 220px; }
        .principal:hover { background: #b42318; }
        .second { background: #f2f2f5; color: #1d1d1f; flex: 1 1 160px; }
        .second:hover { background: #e6e6eb; }
        .lien { all: unset; cursor: pointer; display: block; margin: 14px auto 0; font-size: 12.5px; color: #6e6e73; text-decoration: underline; text-align: center; }
        .marque { font-size: 11px; color: #8e8e93; text-align: center; margin-top: 10px; letter-spacing: .02em; }
      </style>
      <div class="fond" part="fond"><div class="carte" role="alertdialog" aria-modal="true" aria-labelledby="t"></div></div>`;
    ombre.addEventListener("click", surClic);
    try { (document.documentElement || document).appendChild(hote); } catch { return; }
  }

  function echapper(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }

  function puce(etat, allume, coupe, inconnu) {
    if (etat === true) return `<span class="puce">${allume}</span>`;
    if (etat === false) return `<span class="puce coupe">${coupe}</span>`;
    return `<span class="puce inconnu">${inconnu}</span>`;
  }

  function ligneSource(s) {
    const nav = s.navigateur ? ` <span style="color:#8e8e93;font-weight:400">· ${echapper(s.navigateur)}</span>` : "";
    if (s.app === "zoom") {
      return `<li><b>${echapper(s.libelle)}</b>${nav}<div class="puces">
        ${puce(s.micro, "Micro ouvert", "Micro coupé", "Micro : vérifie")}
        ${puce(s.camera, "Caméra allumée", "Caméra coupée", "Caméra : vérifie")}
        ${s.partage ? '<span class="puce">Partage d\'écran en cours</span>' : ""}
        </div><div style="margin-top:7px;color:#3a3a3c">Dans Zoom : micro <kbd>${RACCOURCIS.zoomMicro}</kbd> · caméra <kbd>${RACCOURCIS.zoomCamera}</kbd>${s.partage ? ` · partage <kbd>${RACCOURCIS.zoomPartage}</kbd>` : ""}</div></li>`;
    }
    const meet = s.app === "meet";
    return `<li><b>${echapper(s.libelle)}</b>${nav}<div class="puces">
      ${puce(s.micro, "Micro allumé", "Micro coupé", "Micro : vérifie")}
      ${puce(s.camera, "Caméra allumée", "Caméra coupée", "Caméra : vérifie")}
      ${s.partage ? '<span class="puce">Partage d\'écran en cours</span>' : ""}
      </div>${meet ? `<div style="margin-top:7px;color:#3a3a3c">Dans Meet : micro <kbd>${RACCOURCIS.meetMicro}</kbd> · caméra <kbd>${RACCOURCIS.meetCamera}</kbd></div>` : ""}</li>`;
  }

  function contenu(etat) {
    const sources = test ? [{ cle: "test", app: "meet", libelle: "Google Meet (test)", micro: true, camera: true, partage: false }] : appel?.sources || [];
    const raison = test ? "motdepasse" : raisonIci();
    if (etat === "ok") {
      return `<div class="tete"><div class="icone">${ICONE_OK}</div><div><h1 id="t">C'est bon, micro et caméra coupés</h1><p class="sous">Tu peux taper tes identifiants.</p></div></div>`;
    }
    const peutCouper = sources.some((s) => (s.app === "meet" || s.app === "zoom-web") && s.local && (s.micro !== false || s.camera !== false));
    const partage = sources.some((s) => s.partage);
    const quoi = RAISONS[raison] || "des identifiants";
    return `
      <div class="tete"><div class="icone">${ICONE_STOP}</div><div>
        <h1 id="t">Stop, coupe ton micro et ta caméra</h1>
        <p class="sous">Tu es en appel et cette page demande ${quoi}.</p></div></div>
      <div class="corps">
        <p>C'est dangereux : quelqu'un dans l'appel pourrait voir ou entendre tes identifiants${partage ? ", et <b>tu partages ton écran</b>" : ""}. Coupe tout avant de taper.</p>
        <ul>${sources.map(ligneSource).join("")}</ul>
        <div class="boutons">
          ${peutCouper || test ? `<button class="principal" data-action="couper">Couper micro et caméra</button>` : ""}
          <button class="${peutCouper || test ? "second" : "principal"}" data-action="continuer">J'ai coupé, continuer</button>
        </div>
        <button class="lien" data-action="ignorer-site">Pas une page d'identifiants ? Ne plus m'alerter sur ${echapper(HOTE || "ce site")}</button>
        <div class="marque">Astra · protection en appel</div>
      </div>`;
  }

  const ICONE_STOP = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v0M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.7"/><path d="M19 10v2a7 7 0 0 1-.6 2.8M5 10v2a7 7 0 0 0 11.9 5"/><path d="M12 19v3"/><path d="M2 2l20 20"/></svg>`;
  const ICONE_OK = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;

  function afficher(etat) {
    if (!PRINCIPAL) return;
    creer();
    if (!ombre) return;
    const html = contenu(etat);
    const carte = ombre.querySelector(".carte");
    const fond = ombre.querySelector(".fond");
    if (carte.__html !== html) { carte.innerHTML = html; carte.__html = html; }
    fond.classList.toggle("ok", etat === "ok");
    hote.setAttribute("data-etat", etat);
    if (!hote.isConnected) (document.documentElement || document).appendChild(hote);
    try { if (!hote.matches(":popover-open")) hote.showPopover(); } catch {}
    if (etat === "danger") {
      clearTimeout(minuteurOk); minuteurOk = 0;
      // Filet de sécurité : tant que l'alerte est rouge, on relit l'état d'appel (un changement manqué ne la laisse pas affichée).
      if (!minuteurRelecture) minuteurRelecture = setInterval(() => { if (vivant && etatAffiche === "danger" && !test) lireEtat(); }, 1500);
      // On retire le focus du champ : rien ne s'écrit tant que l'alerte est là.
      const actif = document.activeElement;
      if (actif && actif !== hote && /^(INPUT|TEXTAREA|IFRAME|SELECT)$/.test(actif.tagName)) try { actif.blur(); } catch {}
    } else if (etat === "ok" && !minuteurOk) {
      minuteurOk = setTimeout(() => { minuteurOk = 0; if (etatAffiche === "ok") cacher(); }, 1400);
    }
    etatAffiche = etat;
  }

  function cacher() {
    if (etatAffiche === "cache") return;
    etatAffiche = "cache";
    clearTimeout(minuteurOk); minuteurOk = 0;
    clearInterval(minuteurRelecture); minuteurRelecture = 0;
    try { hote?.hidePopover?.(); } catch {}
    hote?.setAttribute("data-etat", "cache");
    hote?.remove();
  }

  function surClic(e) {
    const b = e.composedPath().find((x) => x?.dataset?.action);
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const a = b.dataset.action;
    if (test) { clearTimeout(minuteurTest); test = null; if (a === "couper") { afficher("ok"); } else cacher(); evaluer(); return; }
    if (a === "couper") {
      chrome.runtime.sendMessage({ t: "couper" }).catch(() => {});
      b.textContent = "Je coupe…";
    } else if (a === "continuer") {
      if (appel) {
        ignores = { ...ignores, [ORIGINE]: { appelId: appel.id, signature: appel.signature } };
        chrome.runtime.sendMessage({ t: "ignorer", origine: ORIGINE, appelId: appel.id, signature: appel.signature }).catch(() => {});
      }
      cacher();
    } else if (a === "ignorer-site") {
      if (HOTE && !sitesIgnores.includes(HOTE)) sitesIgnores = [...sitesIgnores, HOTE];
      chrome.runtime.sendMessage({ t: "ignorer-site", hote: HOTE }).catch(() => {});
      cacher();
    }
  }

  // Tant que l'alerte rouge est là, les touches ne vont pas dans la page.
  function bloquerTouches(e) {
    if (etatAffiche !== "danger" || !hote) return;
    if (e.composedPath?.().includes(hote)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  }

  // ─────────────── Clavier ───────────────
  // Pendant un appel Meet / Zoom web de ce navigateur, une frappe ici rend le micro muet un instant.
  // On ne retient jamais la touche : on regarde seulement si c'est un caractère (pas un raccourci ⌘ / Ctrl).
  const NON_TEXTE = new Set(["checkbox", "radio", "button", "submit", "reset", "image", "file", "range", "color", "hidden"]);
  let frappesRecentes = [], dernierEnvoiFrappe = -1e9;

  function editable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    if (el.tagName === "TEXTAREA") return true;
    return el.tagName === "INPUT" && !NON_TEXTE.has((el.type || "").toLowerCase());
  }

  function micAProteger() {
    return !!appel?.actif && (appel.sources || []).some((s) => s.local && (s.app === "meet" || s.app === "zoom-web") && s.micro !== false);
  }

  function surTouche(e) {
    // Touche maintenue (répétition) : ignorée. Meet rallume le micro tant qu'on tient Espace (« appuyer pour parler »).
    if (!vivant || reglages.clavier === false || !e.isTrusted || e.repeat || !micAProteger()) return;
    const k = e.key;
    if (typeof k !== "string" || k.length !== 1) return;          // caractère imprimable seulement
    if (e.metaKey || (e.ctrlKey && !e.altKey)) return;             // raccourci (⌘D, Ctrl+E…) ; AltGr (Ctrl+Alt) écrit des caractères
    const t = performance.now();
    frappesRecentes = frappesRecentes.filter((x) => t - x < 1500);
    frappesRecentes.push(t);
    // Dans un champ : dès la 1re touche. Ailleurs (raccourcis d'un site, lecteur vidéo…) : 3 touches en 1,5 s.
    if (!editable(e.composedPath?.()[0] || e.target) && frappesRecentes.length < 3) return;
    if (t - dernierEnvoiFrappe < 250) return;
    dernierEnvoiFrappe = t;
    let local = false;
    try { local = !!globalThis.__astraVisio?.frappe?.(); } catch {}
    try { chrome.runtime.sendMessage({ t: "frappe", local }).catch(() => {}); } catch { arreter(); }
  }

  // ─────────────── Messages et démarrage ───────────────

  function surMessage(m, _exp, repondre) {
    if (!vivant || !m) return;
    if (m.t === "cadres" && PRINCIPAL) { cadres = { sensible: !!m.sensible, raison: m.raison || null }; signaler(); evaluer(); }
    else if (m.t === "tester" && PRINCIPAL) { test = true; clearTimeout(minuteurTest); minuteurTest = setTimeout(() => { test = null; evaluer(); if (!appel?.actif || !sensibleIci()) cacher(); }, 12000); afficher("danger"); repondre?.({ ok: true }); }
    else if (m.t === "appel") { appel = m.appel || null; evaluer(); }
    else if (m.t === "analyse") { lancerAnalyse(); repondre?.({ sensible: sensibleIci(), raison: raisonIci() }); }
  }

  function surStockage(ch, zone) {
    if (!vivant) return;
    if (zone === "session") {
      if (ch.appel) { changements.appel++; appel = ch.appel.newValue || null; }
      if (ch.ignores) { changements.ignores++; ignores = ch.ignores.newValue || {}; }
      if (ch.appel || ch.ignores) evaluer();
    } else if (zone === "local") {
      if (ch.sitesIgnores) { changements.sitesIgnores++; sitesIgnores = ch.sitesIgnores.newValue || []; }
      if (ch.reglages) { changements.reglages++; reglages = { identifiants: true, telephone: true, clavier: true, ...(ch.reglages.newValue || {}) }; }
      if (ch.sitesIgnores || ch.reglages) evaluer();
    }
  }

  function surVisibilite() {
    if (!vivant) return;
    if (!document.hidden) lancerAnalyse();
    signaler();
    gererCaches();
  }

  function arreter() {
    if (!vivant) return;
    vivant = false;
    try { observateur.disconnect(); } catch {}
    clearInterval(minuteurCaches); clearInterval(minuteurAttente); clearInterval(minuteurRelecture); clearTimeout(minuteurOk); clearTimeout(minuteurTest);
    try { hote?.remove(); } catch {}
    removeEventListener("focusin", surFocus, true);
    removeEventListener("keydown", bloquerTouches, true);
    removeEventListener("keydown", surTouche, true);
    removeEventListener("keypress", bloquerTouches, true);
    removeEventListener("beforeinput", bloquerTouches, true);
    document.removeEventListener("visibilitychange", surVisibilite);
    try { chrome.runtime.onMessage.removeListener(surMessage); chrome.storage.onChanged.removeListener(surStockage); } catch {}
  }

  globalThis.__astraGarde = { arreter };

  chrome.runtime.onMessage.addListener(surMessage);
  chrome.storage.onChanged.addListener(surStockage);
  addEventListener("focusin", surFocus, true);
  addEventListener("keydown", surTouche, { capture: true, passive: true });
  addEventListener("keydown", bloquerTouches, true);
  addEventListener("keypress", bloquerTouches, true);
  addEventListener("beforeinput", bloquerTouches, true);
  document.addEventListener("visibilitychange", surVisibilite);
  addEventListener("pageshow", () => { dernierEnvoi = ""; lancerAnalyse(); });

  lireEtat();
  const demarrer = () => {
    if (!vivant) return;
    try { observateur.observe(document.documentElement || document, OPTIONS_OBS); } catch {}
    lancerAnalyse();
  };
  if (document.documentElement) demarrer(); else document.addEventListener("readystatechange", demarrer, { once: true });
  const parcourir = () => { parcourirOmbres(document.documentElement, 8000, false); lancerAnalyse(); };
  document.addEventListener("DOMContentLoaded", parcourir, { once: true });
  addEventListener("load", parcourir, { once: true });
})();
