// Essais de bout en bout de l'extension (Chrome for Testing, pages d'essai, faux Meet avec fausse caméra et faux micro).
// node tests/extension.test.mjs [--visible]
import fs from "node:fs";
import path from "node:path";
import {
  demarrerServeur, lancerChrome, attendre, appelSW, attendreQue, etatAlerte, texteAlerte, cliquerAlerte, resultats, PREUVES,
} from "./outils.mjs";

const visible = process.argv.includes("--visible");
const { verifier, liste } = resultats();
fs.mkdirSync(PREUVES, { recursive: true });
const capture = (page, nom) => page.screenshot({ path: path.join(PREUVES, `${nom}.png`) }).catch(() => {});

const { fermer } = await demarrerServeur();
const { navigateur, sw } = await lancerChrome({ headless: !visible });
const latences = {};

async function ouvrir(url) {
  const p = await navigateur.newPage();
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await p.bringToFront();
  return p;
}

async function latence(page, nom) {
  const ms = await attendreQue(() => page.evaluate(() => (window.__alerteA != null && window.__champA != null ? window.__alerteA - window.__champA : null)), { delai: 4000 });
  if (ms != null) latences[nom] = Math.round(ms * 10) / 10;
  return ms;
}

try {
  // ── 1. Sans appel : aucune alerte ──
  const login0 = await ouvrir("https://site.exemple.test/login");
  await attendre(800);
  verifier("Sans appel, page de connexion : pas d'alerte", (await etatAlerte(login0)) === "aucune");
  const a0 = await appelSW(sw);
  verifier("Sans appel : état « aucun appel »", !a0?.actif);
  await login0.close();

  // ── 2. Faux Meet : appel détecté ──
  const meet = await ouvrir("https://meet.google.com/abc-defg-hij");
  const a1 = await attendreQue(async () => { const a = await appelSW(sw); return a?.actif && a.sources[0]?.micro === true && a.sources[0]?.camera === true ? a : null; });
  verifier("Meet : appel détecté", a1?.actif, a1 ? `${a1.sources.map((s) => `${s.libelle} micro=${s.micro} caméra=${s.camera}`).join(", ")}` : "rien");
  verifier("Meet : micro et caméra vus allumés", a1?.sources?.[0]?.micro === true && a1?.sources?.[0]?.camera === true);

  // ── 3. Pages d'identifiants pendant l'appel ──
  const cas = [
    ["connexion (e-mail + mot de passe)", "https://site.exemple.test/login", "connexion"],
    ["champ ajouté après 0,8 s", "https://site.exemple.test/differee", "differee"],
    ["Google, étape e-mail (mot de passe caché)", "https://accounts.google.com/v3/signin/identifier", "google"],
    ["code de vérification (2FA)", "https://site.exemple.test/code", "code"],
    ["clé API", "https://site.exemple.test/cle-api", "cle-api"],
    ["modale de connexion qui s'ouvre", "https://site.exemple.test/modale", "modale"],
    ["formulaire dans un shadow DOM", "https://site.exemple.test/ombre", "ombre"],
    ["shadow DOM ouvert ajouté après le chargement", "https://site.exemple.test/ombre-tardive", "ombre-tardive"],
    ["shadow DOM fermé", "https://site.exemple.test/ombre-fermee", "ombre-fermee"],
    ["shadow DOM fermé sur un <div> ajouté plus tard", "https://site.exemple.test/ombre-div-fermee", "ombre-div-fermee"],
    ["composant défini 1,5 s après le chargement", "https://site.exemple.test/composant-tardif", "composant-tardif"],
    ["mot de passe après 450 cases à cocher", "https://site.exemple.test/beaucoup-champs", "beaucoup-champs"],
  ];
  for (const [nom, url, court] of cas) {
    const p = await ouvrir(url);
    const etat = await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? "danger" : null), { delai: 4000 });
    const ms = await latence(p, court);
    verifier(`Alerte : ${nom}`, etat === "danger", ms != null ? `${Math.round(ms)} ms après l'apparition du champ` : "");
    if (court === "connexion") {
      const t = await texteAlerte(p);
      verifier("Texte : « coupe ton micro et ta caméra »", /coupe ton micro et ta caméra/i.test(t));
      verifier("Texte : « quelqu'un… pourrait voir ou entendre tes identifiants »", /pourrait voir ou entendre tes identifiants/i.test(t));
      verifier("Texte : état Meet (micro allumé, caméra allumée)", /Micro allumé/.test(t) && /Caméra allumée/.test(t));
      await capture(p, "1-alerte-meet-connexion");
      // Les touches ne vont pas dans le champ tant que l'alerte est là.
      await p.focus("#mdp").catch(() => {});
      await p.keyboard.type("secret");
      const valeur = await p.$eval("#mdp", (e) => e.value);
      verifier("Pendant l'alerte, rien ne s'écrit dans le champ", valeur === "", `valeur="${valeur}"`);
    }
    if (court === "google") await capture(p, "2-alerte-google-identifiant");
    await p.close();
  }

  // Iframe d'une autre origine : l'alerte s'affiche dans la page principale.
  {
    const p = await ouvrir("https://site.exemple.test/iframe");
    const etat = await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? "danger" : null), { delai: 4000 });
    verifier("Alerte : connexion dans une iframe d'un autre site", etat === "danger");
    await capture(p, "3-alerte-iframe");
    await p.close();
  }

  // ── 4. Pas de fausse alerte ──
  for (const [nom, url] of [["newsletter (e-mail seul)", "https://site.exemple.test/newsletter"], ["page normale", "https://site.exemple.test/normale"], ["formulaire de contact", "https://site.exemple.test/contact"], ["recherche « mot de passe oublié »", "https://site.exemple.test/recherche"], ["newsletter avec un lien « Se connecter »", "https://site.exemple.test/newsletter-lien"]]) {
    const p = await ouvrir(url);
    await attendre(900);
    verifier(`Pas d'alerte : ${nom}`, (await etatAlerte(p)) === "aucune");
    await p.close();
  }

  // ── 5. « Afficher le mot de passe » : toujours sensible ──
  {
    const p = await ouvrir("https://autre.exemple.test/afficher-mdp");
    await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? 1 : null));
    await cliquerAlerte(p, "continuer");
    await p.evaluate(() => { document.getElementById("m").type = "text"; });
    await attendre(300);
    const r = await sw.evaluate(async () => {
      const [o] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      return chrome.tabs.sendMessage(o.id, { t: "analyse" }, { frameId: 0 });
    }).catch(() => null);
    verifier("Mot de passe affiché en clair : page toujours vue comme sensible", r?.sensible === true, JSON.stringify(r));
    await p.close();
  }

  // ── 6. Bouton « Couper micro et caméra » ──
  {
    const p = await ouvrir("https://site.exemple.test/login");
    await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? 1 : null));
    await cliquerAlerte(p, "couper");
    const ok = await attendreQue(async () => ((await etatAlerte(p)) === "ok" ? "ok" : null), { delai: 3000 });
    await capture(p, "4-alerte-verte-apres-couper");
    const boutons = await meet.evaluate(() => [document.getElementById("mic").getAttribute("data-is-muted"), document.getElementById("cam").getAttribute("data-is-muted")]);
    verifier("Couper : les boutons de Meet passent à « coupé »", boutons[0] === "true" && boutons[1] === "true", boutons.join(","));
    verifier("Couper : l'alerte devient verte", ok === "ok");
    const cachee = await attendreQue(async () => ((await etatAlerte(p)) === "aucune" ? 1 : null), { delai: 3000 });
    verifier("Couper : l'alerte disparaît ensuite", !!cachee);
    const a = await appelSW(sw);
    verifier("Couper : appel toujours en cours mais sans risque", a?.actif && !a.risque);

    // Le micro se rallume dans Meet → l'alerte revient.
    await meet.evaluate(() => document.getElementById("mic").click());
    const retour = await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? 1 : null), { delai: 3000 });
    verifier("Micro rallumé dans Meet : l'alerte revient sur la page de connexion", !!retour);
    const t = await texteAlerte(p);
    verifier("Texte : micro allumé, caméra coupée", /Micro allumé/.test(t) && /Caméra coupée/.test(t));

    // « J'ai coupé, continuer » : plus d'alerte sur ce site pour ce qui est déjà allumé…
    await cliquerAlerte(p, "continuer");
    await attendre(200);
    verifier("« J'ai coupé, continuer » : l'alerte se ferme", (await etatAlerte(p)) === "aucune");
    await p.reload({ waitUntil: "domcontentloaded" });
    await attendre(700);
    verifier("Même site rechargé : pas de nouvelle alerte", (await etatAlerte(p)) === "aucune");
    // … mais si la caméra se rallume, ça revient.
    await meet.evaluate(() => document.getElementById("cam").click());
    const retour2 = await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? 1 : null), { delai: 3000 });
    verifier("Caméra rallumée : l'alerte revient", !!retour2);
    await cliquerAlerte(p, "continuer");

    // ── 7. Fin d'appel ──
    await p.reload({ waitUntil: "domcontentloaded" });
    await meet.evaluate(() => document.getElementById("quitter").click());
    const fini = await attendreQue(async () => { const a = await appelSW(sw); return a && !a.actif ? 1 : null; }, { delai: 4000 });
    verifier("Quitter l'appel Meet : plus d'appel", !!fini);
    await p.close();
  }

  // Onglet Meet fermé (nouvel appel puis fermeture)
  await meet.reload({ waitUntil: "domcontentloaded" });
  const re = await attendreQue(async () => ((await appelSW(sw))?.actif ? 1 : null));
  verifier("Nouvel appel Meet détecté après rechargement", !!re);
  {
    const p = await ouvrir("https://site.exemple.test/login");
    const d = await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? 1 : null));
    verifier("Nouvel appel : l'alerte revient (« J'ai coupé » valait pour l'appel précédent)", !!d);
    await meet.close();
    const partie = await attendreQue(async () => ((await etatAlerte(p)) === "aucune" ? 1 : null), { delai: 4000 });
    verifier("Onglet Meet fermé : l'alerte disparaît", !!partie);
    await p.close();
  }

  // ── 8. Partage d'écran (si Chrome sans écran l'accepte) ──
  {
    const m = await ouvrir("https://meet.google.com/abc-defg-hij");
    await attendreQue(async () => ((await appelSW(sw))?.actif ? 1 : null));
    await m.click("#partage");
    const a = await attendreQue(async () => { const x = await appelSW(sw); return x?.sources?.some((s) => s.partage) ? x : null; }, { delai: 3000 });
    const erreur = await m.evaluate(() => window.__partageErreur || "");
    if (a) verifier("Partage d'écran détecté", true);
    else console.log(`ℹ️  Partage d'écran non essayé ici (${erreur || "refusé par Chrome sans écran"})`);
    await m.close();
  }

  // ── 8 bis. Quitter Meet en allant sur une page de connexion dans le même onglet : pas d'alerte qui reste ──
  {
    let restees = 0, eclairs = 0, pire = 0;
    for (let i = 0; i < 4; i++) {
      const m = await ouvrir("https://meet.google.com/abc-defg-hij");
      await attendreQue(async () => ((await appelSW(sw))?.actif ? 1 : null));
      await m.goto("https://site.exemple.test/login", { waitUntil: "domcontentloaded" });
      await attendreQue(async () => { const a = await appelSW(sw); return a && !a.actif ? 1 : null; }, { delai: 3000 });
      await attendre(1200);
      if ((await etatAlerte(m)) !== "aucune") restees++;
      const d = await m.evaluate(() => (window.__alerteA != null ? (window.__alerteFin ?? performance.now()) - window.__alerteA : null));
      if (d != null) { eclairs++; pire = Math.max(pire, d); }
      await m.close();
    }
    verifier("Meet quitté pour une page de connexion dans le même onglet : aucune alerte ne reste (4 essais)", restees === 0, `${restees} restée(s) ; ${eclairs} brève(s), ${Math.round(pire)} ms au plus`);
  }

  // ── 9. Zoom dans le navigateur ──
  {
    const z = await ouvrir("https://app.zoom.us/wc/123456789/join");
    const a = await attendreQue(async () => { const x = await appelSW(sw); return x?.sources?.find((s) => s.app === "zoom-web" && s.micro === true) ? x : null; });
    verifier("Zoom (navigateur) : appel détecté, micro allumé", !!a, a ? JSON.stringify(a.sources.map((s) => [s.libelle, s.micro, s.camera])) : "");
    const p = await ouvrir("https://site.exemple.test/login");
    const d = await attendreQue(async () => ((await etatAlerte(p)) === "danger" ? 1 : null));
    verifier("Zoom (navigateur) : alerte sur la page de connexion", !!d);
    await capture(p, "5-alerte-zoom-web");
    await cliquerAlerte(p, "couper");
    const ok = await attendreQue(async () => { const x = await appelSW(sw); const s = x?.sources?.find((y) => y.app === "zoom-web"); return s && s.micro === false && s.camera === false ? 1 : null; }, { delai: 3000 });
    verifier("Zoom (navigateur) : « Couper » coupe micro et caméra", !!ok);
    await p.close(); await z.close();
  }

  // ── 10. Popup ──
  {
    const p = await ouvrir("https://site.exemple.test/normale");
    const popup = await navigateur.newPage();
    await popup.goto(`chrome-extension://ibkhefnjicphhdjjdeahjacfacefbegd/popup/popup.html`);
    await attendre(500);
    const txt = await popup.evaluate(() => document.body.innerText);
    verifier("Popup : s'ouvre et affiche l'état", /Aucun appel détecté|En appel/.test(txt), txt.split("\n").slice(0, 3).join(" | "));
    await capture(popup, "6-popup");
    await popup.close(); await p.close();
  }
} catch (e) {
  verifier("Essais terminés sans plantage", false, e.stack || String(e));
} finally {
  await navigateur.close().catch(() => {});
  fermer();
}

const ko = liste.filter((r) => !r.ok);
console.log(`\nLatences (apparition du champ → alerte) : ${JSON.stringify(latences)}`);
console.log(`${liste.length - ko.length}/${liste.length} réussis`);
fs.writeFileSync(path.join(PREUVES, "..", "resultats-extension.json"), JSON.stringify({ date: new Date().toISOString(), latences, resultats: liste }, null, 2));
process.exit(ko.length ? 1 : 0);
