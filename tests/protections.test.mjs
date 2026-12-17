// Essais des protections ajoutées en 1.1 : réglages, micro muet pendant la frappe, caméra coupée si un téléphone apparaît.
// Fausse caméra (vidéo sans / avec téléphone) et faux micro (son continu) fabriqués à la volée (tests/medias.mjs).
// node tests/protections.test.mjs [--visible]
import fs from "node:fs";
import path from "node:path";
import { demarrerServeur, lancerChrome, attendre, appelSW, attendreQue, etatAlerte, cliquerAlerte, resultats, PREUVES, ID_EXTENSION, RACINE } from "./outils.mjs";
import { preparerMedias } from "./medias.mjs";

const visible = process.argv.includes("--visible");
const { verifier, liste } = resultats();
fs.mkdirSync(PREUVES, { recursive: true });
const capture = (page, nom) => page.screenshot({ path: path.join(PREUVES, `${nom}.png`) }).catch(() => {});
const mesures = {};
const EXT = `chrome-extension://${ID_EXTENSION}`;
const MEET = "https://meet.google.com/abc-defg-hij";
const SON = 0.01, SILENCE = 0.0005; // niveau (RMS) du faux micro : son continu ≈ 0,09 ; piste muette = 0

// Licence et fichiers tiers : les copies livrées dans l'extension restent identiques aux originaux.
{
  const lire = (f) => fs.readFileSync(path.join(RACINE, f));
  const memes = (a, b) => fs.existsSync(path.join(RACINE, a)) && fs.existsSync(path.join(RACINE, b)) && lire(a).equals(lire(b));
  verifier("Licence : extension/LICENSE.txt identique à LICENSE", memes("LICENSE", "extension/LICENSE.txt"));
  verifier("Composants tiers : extension/vendor/NOTICES.txt identique à THIRD_PARTY_NOTICES.md", memes("THIRD_PARTY_NOTICES.md", "extension/vendor/NOTICES.txt"));
  if (fs.existsSync(path.join(RACINE, "node_modules/@tensorflow/tfjs"))) {
    verifier("TensorFlow.js livré tel quel (identique au paquet npm)", memes("node_modules/@tensorflow/tfjs/dist/tf.min.js", "extension/vendor/tf.min.js"));
    verifier("COCO-SSD livré tel quel (identique au paquet npm)", memes("node_modules/@tensorflow-models/coco-ssd/dist/coco-ssd.min.js", "extension/vendor/coco-ssd.min.js"));
  }
}

const medias = preparerMedias();
if (!medias.sans) {
  console.log(`⏭️  Essais des protections sautés : ${medias.raison}.`);
  process.exit(0);
}
const { fermer } = await demarrerServeur();

// ─────────────── Outils ───────────────

function navigation(navigateur) {
  return async (url) => {
    const p = await navigateur.newPage();
    await p.goto(url, { waitUntil: "domcontentloaded" });
    await p.bringToFront();
    return p;
  };
}

// Requêtes réseau de la page Meet : rien ne doit partir ailleurs que vers Meet ou l'extension.
function surveillerReseau(page) {
  const sorties = [];
  page.on("request", (r) => { const u = r.url(); if (!/^(https:\/\/meet\.google\.com\/|chrome-extension:\/\/|data:|blob:)/.test(u)) sorties.push(u.slice(0, 120)); });
  return sorties;
}

const etatTelephone = (sw, motif = "https://meet.google.com/*") => sw.evaluate(async (m) => {
  const [o] = await chrome.tabs.query({ url: m });
  return o ? chrome.tabs.sendMessage(o.id, { t: "telephone-etat" }, { frameId: 0 }).catch(() => null) : null;
}, motif);
const MEET_STOP = "https://meet.google.com/arr-etat-cam";
const camPage = (p) => p.evaluate(() => flux?.getVideoTracks()[0]?.getSettings().deviceId || null);
const regler = (sw, cle, valeur) => sw.evaluate(async (c, v) => {
  const r = await chrome.storage.local.get("reglages");
  await chrome.storage.local.set({ reglages: { identifiants: true, telephone: true, clavier: true, ...(r.reglages || {}), [c]: v } });
}, cle, valeur);
const lireReglages = (sw) => sw.evaluate(() => chrome.storage.local.get("reglages").then((r) => r.reglages || null));
const bandeau = (page) => page.evaluate(() => document.querySelector("astra-bandeau")?.getAttribute("data-type") || null);
const cameraCoupee = (page) => page.evaluate(() => document.getElementById("cam").getAttribute("data-is-muted") === "true");
const micCoupe = (page) => page.evaluate(() => document.getElementById("mic").getAttribute("data-is-muted") === "true");
const niveau = (page) => page.evaluate(() => window.niveauMicro());
const visibilite = (page) => page.evaluate(() => document.visibilityState);

// Dans le faux Meet : instant (Date.now) où Astra rend le micro muet (événement du monde MAIN, pas de minuterie).
const guetterMuet = (meet) => meet.evaluate(() => {
  window.__muetA = null;
  if (!window.__guetteur) {
    window.__guetteur = true;
    addEventListener("astra:pistes", (e) => { try { if (JSON.parse(e.detail).micBloque && window.__muetA == null) window.__muetA = Date.now(); } catch {} });
  }
});
// Dans la page où l'on tape : instant de la première touche.
const guetterFrappe = (p) => p.evaluate(() => {
  window.__frappeA = null;
  if (!window.__guetteurFrappe) { window.__guetteurFrappe = true; addEventListener("keydown", () => { if (window.__frappeA == null) window.__frappeA = Date.now(); }, true); }
});

// ─────────────── A. Réglages et clavier (caméra sans téléphone) ───────────────

{
  const { navigateur, sw } = await lancerChrome({ headless: !visible, video: medias.sans, audio: medias.ton, args: ["--autoplay-policy=no-user-gesture-required"] });
  const ouvrir = navigation(navigateur);
  try {
    const meet = await ouvrir(MEET);
    const sorties = surveillerReseau(meet);
    const a = await attendreQue(async () => { const x = await appelSW(sw); return x?.actif && x.sources[0]?.micro === true && x.sources[0]?.camera === true ? x : null; }, { delai: 6000 });
    verifier("Meet : appel détecté, micro et caméra allumés", !!a);
    const n0 = await attendreQue(async () => { const n = await niveau(meet); return n > SON ? n : null; }, { delai: 4000 });
    verifier("Faux micro : le son passe avant toute frappe", n0 > SON, `niveau ${n0?.toFixed?.(3)}`);

    // Téléphone : l'analyse tourne sur une caméra sans téléphone, et ne coupe rien.
    const t0 = Date.now();
    await attendreQue(async () => (await etatTelephone(sw))?.analyse, { delai: 8000 });
    await attendre(4000);
    const e1 = await etatTelephone(sw);
    const ips = e1 ? e1.images / ((Date.now() - t0) / 1000) : 0;
    mesures.imagesParSecondeSansTelephone = Math.round(ips * 10) / 10;
    verifier("Téléphone : analyse active pendant l'appel (caméra allumée, réglage actif)", e1?.analyse && e1.images >= 6, JSON.stringify(e1));
    const camMeet = await meet.evaluate(() => flux.getVideoTracks()[0].getSettings().deviceId);
    verifier("Téléphone : Astra lit la même caméra que Meet (pas une autre)", !!e1?.cameraId && e1.cameraId === camMeet);
    verifier("Téléphone : aucune coupure sans téléphone à l'image (≈ 4 s)", !(await cameraCoupee(meet)) && (await bandeau(meet)) !== "telephone");

    // Clavier : frappe dans un autre onglet (champ de texte).
    const contact = await ouvrir("https://site.exemple.test/contact");
    verifier("Meet passe en arrière-plan quand on tape ailleurs", (await visibilite(meet)) === "hidden", await visibilite(meet));
    await guetterMuet(meet); await guetterFrappe(contact);
    await contact.click("textarea");
    await contact.keyboard.type("bonjour", { delay: 60 });
    const muetA = await attendreQue(() => meet.evaluate(() => window.__muetA), { delai: 2000 });
    const frappeA = await contact.evaluate(() => window.__frappeA);
    mesures.frappeAutreOngletVersMuetMs = muetA && frappeA ? muetA - frappeA : null;
    const nMuet = await niveau(meet);
    const vueParMeet = await meet.evaluate(() => flux.getAudioTracks()[0].enabled);
    verifier("Frappe dans un autre onglet : micro de Meet muet", !!muetA && nMuet < SILENCE, `${mesures.frappeAutreOngletVersMuetMs} ms après la 1re touche ; niveau ${nMuet?.toFixed?.(4)}`);
    verifier("Frappe : Meet garde son propre état (son bouton reste « allumé »)", vueParMeet === true && !(await micCoupe(meet)));
    verifier("Frappe : bandeau « micro coupé pendant que tu tapes » dans Meet", (await bandeau(meet)) === "clavier");
    const finFrappe = Date.now();
    const retour = await attendreQue(async () => ((await niveau(meet)) > SON ? Date.now() : null), { delai: 4000, pas: 50 });
    mesures.retourMicroApresDerniereToucheMs = retour ? retour - finFrappe : null;
    verifier("Frappe : le micro revient seul après la dernière touche", !!retour && retour - finFrappe >= 1000 && retour - finFrappe < 3000, `${mesures.retourMicroApresDerniereToucheMs} ms`);
    await attendreQue(async () => (await bandeau(meet)) === null, { delai: 3000 });
    verifier("Frappe : le bandeau s'en va ensuite", (await bandeau(meet)) === null);

    // Raccourcis et touche isolée hors champ : rien.
    await contact.evaluate(() => document.activeElement?.blur());
    await guetterMuet(meet);
    await contact.keyboard.down("Meta"); await contact.keyboard.press("e"); await contact.keyboard.up("Meta");
    await contact.keyboard.down("Control"); await contact.keyboard.press("d"); await contact.keyboard.up("Control");
    await attendre(300);
    await contact.keyboard.press("k");
    await attendre(500);
    verifier("Raccourcis ⌘E / Ctrl+D et une touche seule hors champ : micro intact", (await meet.evaluate(() => window.__muetA)) == null && (await niveau(meet)) > SON);
    // Espace maintenu hors champ (« appuyer pour parler » de Meet) : répétitions ignorées.
    await guetterMuet(meet);
    await contact.evaluate(() => { window.__repetitions = 0; addEventListener("keydown", (e) => { if (e.repeat) window.__repetitions++; }, true); });
    // puppeteer envoie « autoRepeat » quand on rappuie sur une touche déjà enfoncée.
    await contact.keyboard.down(" "); await attendre(50);
    for (let i = 0; i < 5; i++) { await contact.keyboard.down(" "); await attendre(40); }
    await contact.keyboard.up(" ");
    await attendre(400);
    const repetitions = await contact.evaluate(() => window.__repetitions);
    verifier("Espace maintenu (« appuyer pour parler ») : micro intact", repetitions >= 5 && (await meet.evaluate(() => window.__muetA)) == null, `${repetitions} répétitions`);
    // Trois touches rapides hors champ : c'est de la frappe.
    await guetterMuet(meet);
    for (const k of "abc") { await contact.keyboard.press(k); await attendre(80); }
    verifier("Trois touches rapides hors champ : micro muet", !!(await attendreQue(() => meet.evaluate(() => window.__muetA), { delai: 1500 })));
    await attendre(2200);

    // Frappe dans Meet lui-même (discussion).
    await meet.bringToFront();
    await guetterMuet(meet); await guetterFrappe(meet);
    await meet.click("#chat");
    await meet.keyboard.type("salut", { delay: 50 });
    const muetLocal = await attendreQue(() => meet.evaluate(() => window.__muetA), { delai: 1500 });
    const frappeLocal = await meet.evaluate(() => window.__frappeA);
    mesures.frappeDansMeetVersMuetMs = muetLocal && frappeLocal ? muetLocal - frappeLocal : null;
    verifier("Frappe dans Meet (discussion) : micro muet", !!muetLocal, `${mesures.frappeDansMeetVersMuetMs} ms`);
    await capture(meet, "10-clavier-bandeau");
    await attendre(2200);

    // Micro déjà coupé dans Meet : Astra ne fait rien (pas de bandeau).
    await meet.click("#mic");
    await attendreQue(async () => !(await appelSW(sw))?.sources?.[0]?.micro, { delai: 2000 });
    await attendre(300);
    await guetterMuet(meet);
    await meet.click("#chat");
    await meet.keyboard.type("abc", { delay: 50 });
    await attendre(300);
    verifier("Micro déjà coupé dans Meet : pas de blocage ni de bandeau", (await meet.evaluate(() => window.__muetA)) == null && (await bandeau(meet)) === null);
    await meet.click("#mic");
    await attendreQue(async () => (await appelSW(sw))?.sources?.[0]?.micro === true, { delai: 2000 });

    // Popup : trois interrupteurs ; « Frappe au clavier » coupé = plus de blocage.
    const popup = await ouvrir(`${EXT}/popup/popup.html`);
    await attendre(400);
    const inter = await popup.$$eval("#reglages input[data-cle]", (l) => l.map((i) => [i.dataset.cle, i.checked]));
    verifier("Popup : trois interrupteurs, tous actifs par défaut", JSON.stringify(inter) === JSON.stringify([["identifiants", true], ["telephone", true], ["clavier", true]]), JSON.stringify(inter));
    await capture(popup, "11-popup-reglages");
    await popup.click('#reglages label:has(input[data-cle="clavier"])');
    await attendre(200);
    verifier("Popup : « Frappe au clavier » coupé est enregistré", (await lireReglages(sw))?.clavier === false);
    await contact.bringToFront();
    await guetterMuet(meet);
    await contact.click("textarea");
    await contact.keyboard.type("encore", { delay: 50 });
    await attendre(400);
    verifier("Réglage « clavier » coupé : la frappe ne touche plus au micro", (await meet.evaluate(() => window.__muetA)) == null && (await niveau(meet)) > SON);
    await popup.bringToFront();
    await popup.click('#reglages label:has(input[data-cle="clavier"])');
    await attendre(200);
    verifier("Popup : « Frappe au clavier » réactivé", (await lireReglages(sw))?.clavier === true);
    await popup.close();

    // Page de réglages : « Pages d'identifiants » coupé = pas d'alerte ; réactivé = l'alerte revient.
    const options = await ouvrir(`${EXT}/options/options.html`);
    await attendre(400);
    const lignes = await options.$$eval("#reglages .reglage", (l) => l.map((x) => x.innerText.split("\n")[0]));
    verifier("Page de réglages : trois protections expliquées", lignes.length === 3, lignes.join(" | "));
    await capture(options, "12-page-reglages");
    await options.click('#reglages label:has(input[data-cle="identifiants"])');
    await attendre(200);
    verifier("Page de réglages : « Pages d'identifiants » coupé est enregistré", (await lireReglages(sw))?.identifiants === false);
    const login = await ouvrir("https://site.exemple.test/login");
    await attendre(1200);
    verifier("« Pages d'identifiants » coupé : pas d'alerte sur la page de connexion", (await etatAlerte(login)) === "aucune");
    await options.bringToFront();
    await options.click('#reglages label:has(input[data-cle="identifiants"])');
    await login.bringToFront();
    const revient = await attendreQue(async () => (await etatAlerte(login)) === "danger", { delai: 3000 });
    verifier("« Pages d'identifiants » réactivé : l'alerte revient sur la page ouverte", !!revient);
    await login.close();

    // Téléphone coupé dans les réglages : l'analyse s'arrête (la caméra est rendue), puis reprend.
    await regler(sw, "telephone", false);
    const arretee = await attendreQue(async () => (await etatTelephone(sw))?.analyse === false, { delai: 2000 });
    verifier("Réglage « téléphone » coupé : l'analyse de la caméra s'arrête", !!arretee);
    await regler(sw, "telephone", true);
    verifier("Réglage « téléphone » réactivé : l'analyse reprend", !!(await attendreQue(async () => (await etatTelephone(sw))?.analyse, { delai: 4000 })));

    // Caméra coupée dans Meet : Astra rend la caméra tout de suite.
    await meet.bringToFront();
    await meet.click("#cam");
    const tCam = Date.now();
    const rendue = await attendreQue(async () => { const e = await etatTelephone(sw); return e && !e.analyse && !e.piste ? Date.now() : null; }, { delai: 2000, pas: 10 });
    mesures.cameraCoupeeVersAnalyseArreteeMs = rendue ? rendue - tCam : null;
    verifier("Caméra coupée dans Meet : Astra arrête de la lire", !!rendue, `${mesures.cameraCoupeeVersAnalyseArreteeMs} ms`);

    verifier("Aucune requête réseau hors Meet et extension (modèle chargé depuis l'extension)", sorties.length === 0, sorties.join(", "));
    await meet.close();

    // Zoom dans le navigateur : la frappe ailleurs rend aussi son micro muet.
    const zoom = await ouvrir("https://app.zoom.us/wc/123456789/join");
    const az = await attendreQue(async () => (await appelSW(sw))?.sources?.find((x) => x.app === "zoom-web" && x.micro === true), { delai: 5000 });
    verifier("Zoom web : appel détecté, micro allumé", !!az);
    await contact.bringToFront();
    await guetterMuet(zoom);
    await contact.click("textarea");
    await contact.keyboard.type("zoom", { delay: 50 });
    const muetZoom = await attendreQue(() => zoom.evaluate(() => window.__muetA), { delai: 1500 });
    const vueParZoom = await zoom.evaluate(() => flux.getAudioTracks()[0].enabled);
    verifier("Frappe dans un autre onglet : micro de Zoom web muet (Zoom garde son état)", !!muetZoom && vueParZoom === true);
    await zoom.close();
    await attendre(500);

    // Meet qui éteint la caméra en arrêtant sa piste (comme le vrai), puis en ouvre une nouvelle.
    const m2 = await ouvrir(MEET_STOP);
    const e2 = await attendreQue(async () => { const e = await etatTelephone(sw, `${MEET_STOP}*`); return e?.analyse && e.piste === "live" ? e : null; }, { delai: 8000 });
    verifier("Meet (piste arrêtée/rouverte) : analyse sur la caméra de Meet", !!e2 && e2.cameraId === (await camPage(m2)), JSON.stringify(e2));
    const tStop = Date.now();
    await m2.evaluate(() => flux.getVideoTracks()[0].stop()); // Meet libère la caméra, bouton pas encore à jour
    const finStop = await attendreQue(async () => { const e = await etatTelephone(sw, `${MEET_STOP}*`); return e && !e.analyse && !e.piste ? Date.now() : null; }, { delai: 2000, pas: 5 });
    mesures.pisteArreteeParMeetVersAnalyseArreteeMs = finStop ? finStop - tStop : null;
    verifier("Meet arrête sa piste caméra : Astra arrête aussitôt la sienne (la lumière peut s'éteindre)", !!finStop && finStop - tStop < 500, `${mesures.pisteArreteeParMeetVersAnalyseArreteeMs} ms`);
    await m2.click("#cam"); // bouton à jour (caméra coupée)
    await attendre(300);
    await m2.click("#cam"); // nouvelle piste
    const e3 = await attendreQue(async () => { const e = await etatTelephone(sw, `${MEET_STOP}*`); return e?.analyse && e.piste === "live" ? e : null; }, { delai: 6000 });
    verifier("Caméra rallumée (nouvelle piste) : l'analyse reprend sur la nouvelle piste", !!e3 && e3.cameraId === (await camPage(m2)));
    const tOff = Date.now();
    await m2.click("#cam");
    const finOff = await attendreQue(async () => { const e = await etatTelephone(sw, `${MEET_STOP}*`); return e && !e.analyse && !e.piste ? Date.now() : null; }, { delai: 2000, pas: 5 });
    verifier("Caméra coupée par le bouton (piste arrêtée) : Astra arrête la sienne", !!finOff, finOff ? `${finOff - tOff} ms` : "");
    await m2.close();
    await contact.close();
  } catch (e) {
    verifier("Partie A terminée sans plantage", false, e.stack || String(e));
  } finally {
    await navigateur.close().catch(() => {});
  }
}

// ─────────────── B. Téléphone à l'image ───────────────

{
  const { navigateur, sw } = await lancerChrome({ headless: !visible, video: medias.avec, audio: medias.ton, args: ["--autoplay-policy=no-user-gesture-required"] });
  const ouvrir = navigation(navigateur);
  try {
    const t0 = Date.now();
    const meet = await ouvrir(MEET);
    const sorties = surveillerReseau(meet);
    const coupe1 = await attendreQue(async () => ((await cameraCoupee(meet)) ? Date.now() : null), { delai: 12000, pas: 20 });
    mesures.telephonePremiereCoupureMs = coupe1 ? coupe1 - t0 : null;
    verifier("Téléphone à l'image : caméra coupée (1re fois, modèle à charger)", !!coupe1, `${mesures.telephonePremiereCoupureMs} ms après l'ouverture de Meet`);
    verifier("Téléphone : le micro n'est pas touché", !(await micCoupe(meet)));
    verifier("Téléphone : bandeau « caméra coupée : un téléphone est visible »", (await bandeau(meet)) === "telephone");
    await capture(meet, "13-telephone-bandeau");
    const a = await attendreQue(async () => { const x = await appelSW(sw); return x?.sources?.[0]?.camera === false ? x : null; }, { delai: 2000 });
    verifier("Téléphone : l'état de l'appel voit la caméra coupée", !!a);

    // Caméra rallumée avec le téléphone toujours visible : recoupée (modèle déjà chargé).
    await attendre(1700);
    const t1 = Date.now();
    await meet.click("#cam");
    const coupe2 = await attendreQue(async () => ((await cameraCoupee(meet)) ? Date.now() : null), { delai: 6000, pas: 20 });
    mesures.telephoneRecoupeMs = coupe2 ? coupe2 - t1 : null;
    verifier("Caméra rallumée, téléphone toujours là : recoupée", !!coupe2, `${mesures.telephoneRecoupeMs} ms après le rallumage`);

    // « Je le montre exprès » : plus de coupure pendant cet appel.
    await cliquerAlerte(meet, "pause-telephone");
    await attendre(200);
    verifier("« Je le montre exprès » : bandeau « détection en pause pour cet appel »", (await bandeau(meet)) === "pause-telephone");
    await meet.click("#cam");
    await attendre(4000);
    const e = await etatTelephone(sw);
    verifier("En pause : caméra laissée allumée avec le téléphone (4 s)", !(await cameraCoupee(meet)) && e?.pause === true && !e?.analyse, JSON.stringify(e));
    await capture(meet, "14-telephone-pause");

    // « Réactiver » : la protection revient.
    const t2 = Date.now();
    await cliquerAlerte(meet, "reprendre-telephone").catch(async () => { await meet.evaluate(() => 0); throw new Error("bouton Réactiver absent"); });
    const coupe3 = await attendreQue(async () => ((await cameraCoupee(meet)) ? Date.now() : null), { delai: 6000, pas: 20 });
    verifier("« Réactiver » : la caméra est de nouveau coupée", !!coupe3, coupe3 ? `${coupe3 - t2} ms` : "");

    // Meet en arrière-plan (onglet caché) : la coupure marche quand même.
    const autre = await ouvrir("https://site.exemple.test/normale");
    await attendre(1700);
    const cache = await visibilite(meet);
    const t3 = Date.now();
    await meet.evaluate(() => document.getElementById("cam").click());
    const coupe4 = await attendreQue(async () => ((await cameraCoupee(meet)) ? Date.now() : null), { delai: 10000, pas: 25 });
    mesures.telephoneArrierePlanMs = coupe4 ? coupe4 - t3 : null;
    verifier("Meet en arrière-plan : téléphone vu et caméra coupée", cache === "hidden" && !!coupe4, `onglet ${cache} ; ${mesures.telephoneArrierePlanMs} ms`);
    await autre.close();

    // Réglage « téléphone » coupé : la caméra reste allumée.
    await regler(sw, "telephone", false);
    await meet.bringToFront();
    await attendre(1700);
    await meet.click("#cam");
    await attendre(3000);
    verifier("Réglage « téléphone » coupé : caméra laissée allumée", !(await cameraCoupee(meet)));
    await regler(sw, "telephone", true);
    verifier("Réglage réactivé : caméra coupée de nouveau", !!(await attendreQue(() => cameraCoupee(meet), { delai: 6000 })));

    verifier("Téléphone : aucune requête réseau hors Meet et extension", sorties.length === 0, sorties.join(", "));
    await meet.close();

    // Meet qui arrête et rouvre sa piste caméra : le téléphone est coupé à chaque fois.
    const m2 = await ouvrir(MEET_STOP);
    verifier("Meet (piste arrêtée/rouverte) : téléphone vu, caméra coupée", !!(await attendreQue(() => cameraCoupee(m2), { delai: 10000 })));
    const plusDePiste = await m2.evaluate(() => flux.getVideoTracks().length === 0);
    verifier("… et Meet a bien arrêté sa piste caméra", plusDePiste);
    await attendre(1700);
    await m2.click("#cam");
    // Le bouton ne passe « allumé » qu'une fois la nouvelle piste ouverte : on attend ce moment, puis la coupure.
    const t5 = await attendreQue(async () => ((await cameraCoupee(m2)) ? null : Date.now()), { delai: 4000, pas: 5 });
    const nouvelle = await m2.evaluate(() => flux.getVideoTracks().filter((t) => t.readyState === "live").length);
    const coupe5 = t5 && await attendreQue(async () => ((await cameraCoupee(m2)) ? Date.now() : null), { delai: 6000, pas: 20 });
    mesures.telephoneNouvellePisteMs = coupe5 ? coupe5 - t5 : null;
    verifier("Caméra rouverte (nouvelle piste), téléphone toujours là : recoupée", !!t5 && nouvelle === 1 && !!coupe5, `${mesures.telephoneNouvellePisteMs} ms après le rallumage`);
    await m2.close();
  } catch (e) {
    verifier("Partie B terminée sans plantage", false, e.stack || String(e));
  } finally {
    await navigateur.close().catch(() => {});
  }
}

fermer();
medias.effacer();
const ko = liste.filter((r) => !r.ok);
console.log(`\nMesures : ${JSON.stringify(mesures)}`);
console.log(`${liste.length - ko.length}/${liste.length} réussis`);
fs.writeFileSync(path.join(PREUVES, "..", "resultats-protections.json"), JSON.stringify({ date: new Date().toISOString(), mesures, resultats: liste }, null, 2));
process.exit(ko.length ? 1 : 0);
