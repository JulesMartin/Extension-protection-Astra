// Pages d'essai servies en HTTPS (certificat jetable) sous de vrais noms d'hôte, grâce à --host-resolver-rules.
// Chaque page note l'instant où le champ sensible apparaît (__champA) et celui où l'alerte apparaît (__alerteA).

const MESURE = `<script>
  window.__alerteA = null;
  new MutationObserver(() => {
    const a = document.querySelector("astra-alerte");
    if (a && a.getAttribute("data-etat") === "danger" && window.__alerteA === null) window.__alerteA = performance.now();
    if (window.__alerteA !== null && window.__alerteFin == null && (!a || a.getAttribute("data-etat") !== "danger")) window.__alerteFin = performance.now();
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-etat"] });
</script>`;

const page = (titre, corps, tete = "") => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title>${MESURE}${tete}
<style>body{font:16px -apple-system,sans-serif;max-width:640px;margin:40px auto;padding:0 16px}input,button{font:inherit;padding:8px;margin:4px 0;display:block;width:100%}</style></head><body>${corps}</body></html>`;

export const PAGES = {
  // ── Pages sans identifiants ──
  "site.exemple.test/normale": page("Article", `<h1>Un article</h1><p>Rien à taper ici.</p><input type="search" placeholder="Rechercher">`),
  "site.exemple.test/newsletter": page("Newsletter", `<h1>Newsletter</h1><form><label>Ton e-mail <input type="email" name="email" placeholder="ton@email.fr"></label><button>S'abonner</button></form>`),
  "site.exemple.test/recherche": page("Aide", `<h1>Centre d'aide</h1><form><input type="text" name="aide" placeholder="Rechercher un mot de passe oublié"><button>Chercher</button></form>`),
  "site.exemple.test/newsletter-lien": page("Newsletter", `<h1>Newsletter</h1><form><label>Ton e-mail <input type="email" name="email" placeholder="ton@email.fr"></label><button>S'abonner</button><p>Déjà abonné ? <a href="#">Se connecter</a></p></form>`),
  "site.exemple.test/contact": page("Contact", `<h1>Contact</h1><form><input name="nom" placeholder="Nom"><input type="email" name="email" placeholder="E-mail"><textarea name="message" placeholder="Message"></textarea><button>Envoyer</button></form>`),

  // ── Pages d'identifiants ──
  "site.exemple.test/login": page("Connexion", `<h1>Connexion</h1><form><input type="email" name="email" autocomplete="username" placeholder="E-mail"><input id="mdp" type="password" name="password" autocomplete="current-password" placeholder="Mot de passe"><script>window.__champA = performance.now()</script><button>Se connecter</button></form>`),
  "site.exemple.test/differee": page("Connexion différée", `<h1>Chargement…</h1><div id="zone"></div><script>
    setTimeout(() => { document.getElementById("zone").innerHTML = '<form><input type="text" name="user" placeholder="Identifiant"><input type="password" placeholder="Mot de passe"></form>'; window.__champA = performance.now(); }, 800);
  </script>`),
  "site.exemple.test/modale": page("Modale", `<h1>Accueil</h1><div id="modale" style="display:none"><form><input type="password" placeholder="Mot de passe"><button>Valider</button></form></div><script>
    setTimeout(() => { document.getElementById("modale").style.display = "block"; window.__champA = performance.now(); }, 700);
  </script>`),
  "site.exemple.test/code": page("Code", `<h1>Vérification en deux étapes</h1><form><input inputmode="numeric" autocomplete="one-time-code" placeholder="Code à 6 chiffres"><script>window.__champA = performance.now()</script><button>Vérifier</button></form>`),
  "site.exemple.test/cle-api": page("Clé API", `<h1>Réglages</h1><form><label>Clé API OpenAI <input name="openai_api_key" placeholder="sk-..."></label><script>window.__champA = performance.now()</script></form>`),
  "autre.exemple.test/afficher-mdp": page("Afficher", `<form><input id="m" type="password" placeholder="Mot de passe"><button type="button" onclick="m.type = m.type === 'password' ? 'text' : 'password'">Afficher</button></form>`),
  "site.exemple.test/ombre": page("Shadow DOM", `<h1>Composant</h1><login-box></login-box><script>
    customElements.define("login-box", class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: "open" }).innerHTML = '<input type="password" placeholder="Mot de passe">'; window.__champA = performance.now(); } });
  </script>`),
  // Shadow DOM ouvert accroché après le chargement à un élément déjà dans la page.
  "site.exemple.test/ombre-tardive": page("Shadow DOM tardif", `<h1>Accueil</h1><script>
    setTimeout(() => { const h = document.createElement("div"); document.body.append(h); h.attachShadow({ mode: "open" }).innerHTML = '<input type="password" placeholder="Mot de passe">'; window.__champA = performance.now(); }, 600);
  </script>`),
  // Shadow DOM fermé (inaccessible aux scripts de la page).
  "site.exemple.test/ombre-fermee": page("Shadow DOM fermé", `<h1>Accueil</h1><script>
    customElements.define("boite-fermee", class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: "closed" }).innerHTML = '<input type="password" placeholder="Mot de passe">'; } });
    setTimeout(() => { document.body.append(document.createElement("boite-fermee")); window.__champA = performance.now(); }, 600);
  </script>`),
  // Shadow DOM fermé sur un simple <div> ajouté après le chargement.
  "site.exemple.test/ombre-div-fermee": page("Shadow DOM fermé sur un div", `<h1>Accueil</h1><script>
    setTimeout(() => { const h = document.createElement("div"); h.attachShadow({ mode: "closed" }).innerHTML = '<input type="password" placeholder="Mot de passe">'; document.body.append(h); window.__champA = performance.now(); }, 600);
  </script>`),
  // Composant présent dans la page mais défini 1,5 s après le chargement (script chargé plus tard).
  "site.exemple.test/composant-tardif": page("Composant tardif", `<h1>Accueil</h1><connexion-tardive></connexion-tardive><script>
    addEventListener("load", () => setTimeout(() => {
      customElements.define("connexion-tardive", class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: "closed" }).innerHTML = '<input type="password" placeholder="Mot de passe">'; } });
      window.__champA = performance.now();
    }, 1500));
  </script>`),
  // 450 cases à cocher avant le champ mot de passe (formulaire de réglages, tableau…).
  "site.exemple.test/beaucoup-champs": page("Beaucoup de champs", `<h1>Réglages</h1><form id="f"></form><script>
    const f = document.getElementById("f");
    for (let i = 0; i < 450; i++) { const c = document.createElement("input"); c.type = "checkbox"; c.name = "option" + i; f.append(c); }
    const m = document.createElement("input"); m.type = "password"; m.placeholder = "Mot de passe"; f.append(m); window.__champA = performance.now();
  </script>`),
  // Page lourde pour mesurer le coût d'Astra (aucun champ).
  "site.exemple.test/lourde": page("Page lourde", `<h1>Liste</h1><div id="z"></div>`),
  "site.exemple.test/iframe": page("Avec iframe", `<h1>Paiement</h1><p>Connexion dans un cadre :</p><iframe src="https://login.exemple.test/login" style="width:100%;height:260px;border:1px solid #ccc"></iframe>`),
  "login.exemple.test/login": page("Cadre", `<form><input type="email" placeholder="E-mail"><input type="password" placeholder="Mot de passe"><button>Se connecter</button></form>`),
  "accounts.google.com/v3/signin/identifier": page("Connexion – Comptes Google", `<h1>Connexion</h1><p>Utiliser votre compte Google</p><form><input type="email" id="identifierId" name="identifier" aria-label="Adresse e-mail ou téléphone"><script>window.__champA = performance.now()</script><input type="password" name="hiddenPassword" aria-hidden="true" tabindex="-1" style="position:absolute;left:-9999px;opacity:0;width:1px;height:1px"><button>Suivant</button></form>`),

  // ── Faux Google Meet ──
  "meet.google.com/abc-defg-hij": page("Meet - abc-defg-hij", `<h1>Réunion abc-defg-hij</h1>
    <div id="barre">
      <button id="mic" data-is-muted="false" aria-label="Désactiver le micro (⌘ + d)">Micro</button>
      <button id="cam" data-is-muted="false" aria-label="Désactiver la caméra (⌘ + e)">Caméra</button>
      <button id="partage">Partager l'écran</button>
      <button id="quitter" jsname="CQylAd" aria-label="Quitter l'appel">Quitter</button>
    </div><p id="etat"></p>
    <input id="chat" type="text" aria-label="Envoyer un message aux participants" placeholder="Envoyer un message">
    <script>
      let flux = null, ecran = null;
      // Sans réduction de bruit : le son continu du faux micro (essais) reste audible.
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: true }).then((f) => { flux = f; document.getElementById("etat").textContent = "en appel"; });
      function basculer(id, kind, nom) {
        const b = document.getElementById(id);
        const coupe = b.getAttribute("data-is-muted") !== "true";
        b.setAttribute("data-is-muted", String(coupe));
        b.setAttribute("aria-label", (coupe ? "Activer " : "Désactiver ") + nom);
        flux?.getTracks().filter((t) => t.kind === kind).forEach((t) => (t.enabled = !coupe));
      }
      document.getElementById("mic").onclick = () => basculer("mic", "audio", "le micro (⌘ + d)");
      document.getElementById("cam").onclick = () => basculer("cam", "video", "la caméra (⌘ + e)");
      document.getElementById("partage").onclick = () => navigator.mediaDevices.getDisplayMedia({ video: true }).then((e) => { ecran = e; }).catch((e) => { window.__partageErreur = String(e); });
      document.getElementById("quitter").onclick = () => { flux?.getTracks().forEach((t) => t.stop()); ecran?.getTracks().forEach((t) => t.stop()); document.getElementById("barre").remove(); document.getElementById("etat").textContent = "Vous avez quitté la réunion"; };
      // Pour les essais : niveau du son qui sort du micro (ce que les autres entendraient).
      let ctxAudio = null, analyseur = null;
      window.niveauMicro = async () => {
        if (!flux || !flux.getAudioTracks().length) return null;
        if (!ctxAudio) { ctxAudio = new AudioContext(); analyseur = ctxAudio.createAnalyser(); analyseur.fftSize = 1024; ctxAudio.createMediaStreamSource(flux).connect(analyseur); }
        if (ctxAudio.state !== "running") await ctxAudio.resume().catch(() => {});
        const d = new Float32Array(analyseur.fftSize); analyseur.getFloatTimeDomainData(d);
        let s = 0; for (const x of d) s += x * x; return Math.sqrt(s / d.length);
      };
    </script>`),

  // ── Faux Meet qui éteint la caméra comme le vrai : la piste est arrêtée (stop), puis une nouvelle est ouverte ──
  "meet.google.com/arr-etat-cam": page("Meet - arr-etat-cam", `<h1>Réunion arr-etat-cam</h1>
    <div id="barre">
      <button id="mic" data-is-muted="false" aria-label="Désactiver le micro (⌘ + d)">Micro</button>
      <button id="cam" data-is-muted="false" aria-label="Désactiver la caméra (⌘ + e)">Caméra</button>
      <button id="quitter" jsname="CQylAd" aria-label="Quitter l'appel">Quitter</button>
    </div>
    <script>
      let flux = null;
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: true }).then((f) => (flux = f));
      const mic = document.getElementById("mic"), cam = document.getElementById("cam");
      mic.onclick = () => { const coupe = mic.getAttribute("data-is-muted") !== "true"; mic.setAttribute("data-is-muted", String(coupe)); flux?.getAudioTracks().forEach((t) => (t.enabled = !coupe)); };
      cam.onclick = async () => {
        if (cam.getAttribute("data-is-muted") !== "true") {
          for (const t of flux?.getVideoTracks() || []) { t.stop(); flux.removeTrack(t); }
          cam.setAttribute("data-is-muted", "true"); cam.setAttribute("aria-label", "Activer la caméra (⌘ + e)");
        } else {
          const v = await navigator.mediaDevices.getUserMedia({ video: true });
          for (const t of v.getVideoTracks()) flux.addTrack(t);
          cam.setAttribute("data-is-muted", "false"); cam.setAttribute("aria-label", "Désactiver la caméra (⌘ + e)");
        }
      };
    </script>`),

  // ── Faux Zoom dans le navigateur ──
  "app.zoom.us/wc/123456789/join": page("Zoom", `<h1>Zoom web</h1>
    <button id="zmic" aria-label="mute my microphone">Mute</button><button id="zcam" aria-label="stop my video">Stop Video</button>
    <script>
      let flux = null;
      navigator.mediaDevices.getUserMedia({ audio: true, video: true }).then((f) => (flux = f));
      zmic.onclick = () => { const on = zmic.getAttribute("aria-label").startsWith("mute"); zmic.setAttribute("aria-label", on ? "unmute my microphone" : "mute my microphone"); flux?.getAudioTracks().forEach((t) => (t.enabled = !on)); };
      zcam.onclick = () => { const on = zcam.getAttribute("aria-label").startsWith("stop"); zcam.setAttribute("aria-label", on ? "start my video" : "stop my video"); flux?.getVideoTracks().forEach((t) => t.stop()); };
    </script>`),
};

export const HOTES = [...new Set(Object.keys(PAGES).map((k) => k.split("/")[0]))];
