// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Réglages d'Astra : trois protections indépendantes, actives par défaut. Partagé par le popup et la page de réglages.

export const DEFAUTS = { identifiants: true, telephone: true, clavier: true };

export const REGLAGES = [
  {
    cle: "identifiants",
    titre: "Pages d'identifiants",
    court: "Alerte si une page demande un mot de passe pendant un appel",
    long: "Pendant un appel Google Meet ou Zoom, une page qui demande un mot de passe, un code ou une carte bancaire affiche l'alerte « coupe ton micro et ta caméra ». Le compagnon Mac suit aussi ce réglage pour les mots de passe hors du navigateur.",
  },
  {
    cle: "telephone",
    titre: "Téléphone visible (Google Meet)",
    court: "Coupe ta caméra si un téléphone apparaît",
    long: "Pendant un appel Google Meet, Astra regarde ta caméra sur ton ordinateur (environ 3 images par seconde) et la coupe si un téléphone apparaît. Aucune image ne quitte ton ordinateur. Tu veux montrer ton téléphone exprès ? Clique « Je le montre exprès » dans le bandeau : la détection se met en pause jusqu'à la fin de l'appel.",
  },
  {
    cle: "clavier",
    titre: "Frappe au clavier",
    court: "Micro muet pendant que tu tapes",
    long: "Pendant un appel Google Meet ou Zoom dans ce navigateur, ton micro devient muet dès que tu tapes du texte (dans n'importe quel onglet), puis revient 1,5 s après la dernière touche. Le bruit des touches peut trahir ce que tu tapes. Astra ne retient jamais les touches : seulement le fait que tu tapes.",
  },
];

export async function lire() {
  const r = await chrome.storage.local.get("reglages").catch(() => ({}));
  return { ...DEFAUTS, ...(r.reglages || {}) };
}

export async function ecrire(cle, valeur) {
  const actuels = await lire();
  await chrome.storage.local.set({ reglages: { ...actuels, [cle]: !!valeur } });
}

// Affiche les interrupteurs dans « conteneur » et les garde à jour (changement fait ailleurs compris).
export async function brancher(conteneur, { detaille = false } = {}) {
  const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  conteneur.innerHTML = REGLAGES.map((r) => `
    <label class="reglage">
      <span class="txt"><b>${esc(r.titre)}</b><small>${esc(detaille ? r.long : r.court)}</small></span>
      <input type="checkbox" role="switch" data-cle="${r.cle}">
      <span class="bascule" aria-hidden="true"></span>
    </label>`).join("");
  const maj = (v) => { for (const i of conteneur.querySelectorAll("input[data-cle]")) i.checked = v[i.dataset.cle] !== false; };
  maj(await lire());
  conteneur.addEventListener("change", (e) => { const i = e.target; if (i?.dataset?.cle) ecrire(i.dataset.cle, i.checked); });
  chrome.storage.onChanged.addListener((ch, zone) => { if (zone === "local" && ch.reglages) maj({ ...DEFAUTS, ...(ch.reglages.newValue || {}) }); });
}
