# Rapport QA : Astra (protection en appel)

## 🔍 Contrôle de la réalité

**Commandes exécutées** (le 17/12/2026, sur ce Mac) :
- `npm test` : 38/38 conformes (extension, Chrome for Testing, fausses pages). Journal : `/private/tmp/claude-501/s/091110929689/scratchpad/npm-test-1.log`.
- `npm run test:compagnon` : 8/8 conformes (extension + `Astra --simuler-zoom`).
- `mac/build/Astra.app/Contents/MacOS/Astra --diagnostic` (au repos) puis `--diagnostic --simuler-zoom`.
- `Astra --test-alerte --sans-barre` puis `screencapture -x -o -l 570` : capture du panneau natif.
- Programme d'essai `secure-input` (Carbon `EnableSecureEventInput`, compilé dans le scratchpad) + `Astra --simuler-zoom --sans-barre --debug` : Astra a affiché l'alerte réelle (`fenetre:569` dans le journal).
- `node /private/tmp/claude-501/s/091110929689/scratchpad/client-brut.cjs "<origine>"` : 6 origines hostiles, 1 origine légitime.
- `bash mac/installer.sh --essai` (sans rien installer).
- Essais adverses extension, écrits et lancés depuis le scratchpad (aucun fichier ajouté au projet) : `qa-adversarial.mjs` (13 contrôles, 9 conformes), `qa-adversarial-2.mjs` (7/7), `qa-adversarial-3.mjs` (1 contrôle sur 2 conforme).
- Relecture du code : `extension/sw.js`, `extension/contenu/garde.js`, `visio.js`, `visio-main.js`, `popup/popup.js`, `mac/Sources/*.swift`, `windows/*.ps1`.

**Captures examinées** :
- `project-docs/qa/preuves/1-alerte-meet-connexion.png` : alerte rouge, « Micro allumé », « Caméra allumée », raccourcis « Dans Meet : micro ⌘ D · caméra ⌘ E », boutons « Couper micro et caméra » / « J'ai coupé, continuer », lien « Ne plus m'alerter ». Conforme au texte de la spec.
- `project-docs/qa/preuves/4-alerte-verte-apres-couper.png` : « C'est bon, micro et caméra coupés », en vert. Conforme.
- `project-docs/qa/preuves/5-alerte-zoom-web.png` : alerte Zoom (navigateur), micro et caméra allumés. **Aucune ligne de raccourcis** (voir problème 5).
- `/private/tmp/claude-501/s/091110929689/scratchpad/qa/alerte-panneau-mac.png` : panneau natif (600×112), titre, texte, « J'ai coupé ». Lisible, conforme.

**Citation de la spec** : E4 : « dès que j'arrive sur la page elle me dit de couper mon micro et couper ma caméra dans l'appel ». T2 : « `newsletter` et `normale` **pas** détectées ». T9 : « fenêtre d'alerte au premier plan sans focus ».

## 📸 Analyse des preuves visuelles

**Ce que je vois réellement** :
- L'alerte est en plein écran avec un flou, le texte est exact, l'état de chaque appel est correct, et la mise en page est propre. Niveau de design : **bon** (pas de faux luxe).
- Les captures d'état (rouge, vert, Zoom web) correspondent aux assertions du test.
- Le panneau Mac est sobre et lisible.

**Conformité à la spec** :
- ✅ « Stop, coupe ton micro et ta caméra » : présent (preuve 1).
- ✅ Bouton « Couper » : le test vérifie que les boutons de Meet passent à `data-is-muted="true"`.
- ❌ Raccourcis Zoom web : absents (preuve 5).
- ❌ « fenêtre d'alerte au premier plan sans focus » (T9, Windows) : absente du code.

## 🧪 Résultats des essais interactifs

**Faux Meet et pages d'identifiants** (`npm test`, 38/38) : latences mesurées entre l'apparition du champ et l'alerte : connexion 17 ms, champ différé 9 ms, Google 18 ms, code 17 ms, clé API 16 ms, modale 62 ms, shadow DOM ouvert (à la création) 11 ms.

**Essais adverses** (`qa-adversarial*.mjs`, scratchpad) :
- A1 ❌ : champ texte « Rechercher un mot de passe oublié » pendant un appel → alerte.
- A2 ❌ : newsletter (e-mail seul) avec « Déjà abonné ? Se connecter » dans le formulaire → alerte.
- A3 ✅ : « Code promo » → pas d'alerte.
- A4 ✅ : `autocomplete="one-time-code"` sur un champ texte → alerte.
- A5 ❌ : shadow DOM **fermé** ajouté après le chargement, sans focus → aucune alerte (C2 : même après focus, aucune alerte).
- A6 ❌ : shadow DOM **ouvert** ajouté après le chargement → alerte seulement après le focus du champ (délai > 3 s sans focus).
- A7 ✅ : iframe de connexion ajoutée après le chargement → alerte.
- A8 ✅ : l'appel démarre alors que la page de connexion est déjà ouverte → alerte en 112 ms, sans recharger.
- A9 ✅ : clavier bloqué pendant l'alerte (rien ne passe dans les champs de la page).
- A10 ✅ : après « J'ai coupé, continuer », la frappe revient.
- A11 ✅ : le texte de l'alerte n'affiche aucune valeur saisie.
- B1 ✅ : le champ mot de passe est retiré → l'alerte disparaît.
- B2 ✅ : « Ne plus m'alerter » ferme l'alerte, le site est enregistré, il n'y a plus d'alerte après rechargement, et le retrait par le popup la fait revenir.
- B3 ✅ : « Tester l'alerte » (message du popup) affiche l'alerte.

**Compagnon Mac** :
- Origines : `https://evil.example`, `null`, `chrome-extension://aaaa…`, `…begdX`, `http://127.0.0.1:47823`, origine vide → `403 Forbidden`, aucun état. `chrome-extension://ibkhefnjicphhdjjdeahjacfacefbegd` → `101`, état reçu.
- `--diagnostic` au repos : `zoom.enAppel=false`, `saisieSecurisee.active=false`. Zoom ne tournait pas pendant mon essai.
- Secure Input : `--diagnostic` voit `active=true`, et Astra affiche l'alerte (journal : « Tu es en appel (Zoom) et Notes attend un mot de passe »). L'appli nommée est celle qui était au premier plan (Notes), pas le programme d'essai, qui n'était pas actif (voir problème 8).

## 📊 Problèmes reproductibles (du plus grave au moins grave)

1. **[Moyen] Faux positif : un champ texte qui parle de « mot de passe » déclenche l'alerte**
   - Repro : ouvrir un Meet en appel (`meet.google.com/abc-defg-hij`, fausse page). Ouvrir une page avec `<input type="text" placeholder="Rechercher un mot de passe oublié">` (sans `type=password`). L'alerte passe en `danger` (A1).
   - Cause : `extension/contenu/garde.js:71`. `RE_MDP` suffit pour une raison « motdepasse » même si le champ n'est pas `type="password"`.
   - Preuve : sortie de `qa-adversarial.mjs`, ligne A1 (`état=danger`).

2. **[Moyen] Faux positif : une newsletter avec un lien « Se connecter » déclenche l'alerte**
   - Repro : appel Meet en cours. Ouvrir un formulaire avec un champ e-mail seul, un bouton « S'abonner » et un texte « Déjà abonné ? Se connecter » dans le même `<form>` (A2).
   - Cause : `garde.js:37` (`RE_FORM_CONNEXION` contient « se connecter »), `:79-84` (`formulaireDeConnexion` lit tout le texte du formulaire), `:122-124` (un champ e-mail devient « identifiant » dès que le formulaire est « de connexion »).
   - Écart : la spec veut qu'une newsletter ne soit pas détectée (T2). Le README dit « Un formulaire de newsletter ou de contact ne déclenche rien », ce qui est faux pour ce cas.

3. **[Moyen] Faux négatif / écart E4 : shadow DOM ouvert créé après le chargement, détecté seulement au focus**
   - Repro : appel Meet en cours. Ouvrir une page qui, 800 ms après le chargement, crée un élément avec `attachShadow({mode:"open"})` contenant `<input type="password">`, sans y toucher. Aucune alerte après 3 s. Alerte seulement après `focus()` (A6).
   - Cause : `garde.js:158-169` (les racines ouvertes ne sont cherchées qu'au chargement) et `:489-490`. Le MutationObserver n'observe pas les racines créées plus tard. La seule autre voie est `surFocus` (`:194-197`).

4. **[Moyen] Faux négatif : shadow DOM fermé jamais détecté (même au focus)**
   - Repro : appel Meet en cours. Ouvrir une page qui crée, 800 ms après le chargement, un élément avec `attachShadow({mode:"closed"})` contenant `<input type="password">`. Aucune alerte, même après `DOM.focus` sur le champ (A5, C2).
   - Cause : `garde.js:158-169` ne voit pas `el.shadowRoot` quand la racine est fermée. `garde.js:184` (`composedPath()[0]`) ne voit pas non plus les nœuds d'une racine fermée depuis un écouteur du document.
   - La spec ne cite pas explicitement les shadow DOM fermés. Je le classe donc en moyen comme lacune, pas en défaut dans un critère écrit.

5. **[Faible] Zoom web : les raccourcis ⌘⇧A / ⌘⇧V ne sont pas affichés**
   - Repro : appel Zoom web (`app.zoom.us/wc/123456789/join`, fausse page), page de connexion. L'alerte n'affiche aucune ligne de raccourcis (preuve `project-docs/qa/preuves/5-alerte-zoom-web.png`).
   - Cause : `garde.js:326` (les raccourcis Zoom ne sont prévus que pour `app === "zoom"`) et `:333-338` (`zoom-web` tombe dans la branche sans raccourcis).
   - Écart : T4 demande « raccourcis (⌘D / ⌘E Meet, ⌘⇧A / ⌘⇧V Zoom) ».

6. **[Élevé pour T9, faible pour l'usage immédiat] Windows : aucune fenêtre d'alerte**
   - Constat par lecture : `windows/Astra.ps1` ne contient ni formulaire ni fenêtre `TopMost`. `Appli` n'a qu'une icône de zone de notification (`:448`, `:462-464`). `Appli.Changement` (`:489-496`) ne fait que changer le texte de l'infobulle.
   - Écart : T9 demande une « fenêtre d'alerte au premier plan sans focus ». Sur Windows, l'alerte n'existe donc que dans le navigateur, pas pour l'appli Zoom ni pour les mots de passe hors navigateur. Windows n'est pas prioritaire (spec), mais le critère est écrit.
   - Le script n'a pas été exécuté (pas de pwsh, mono ni dotnet ici).

7. **[Faible, à vérifier] Windows : « en appel » possible sans Zoom.exe**
   - `windows/Astra.ps1:100-110` : `EnAppel = MicOuvert || CameraAllumee || Partage`. Si un processus de réunion (`aomhost`…) tourne sans `Zoom.exe`, le registre peut donner `EnAppel=true`.
   - Écart avec `project-docs/astra-architecture.md` (« Zoom en appel = `Zoom.exe` **et** … »). Non vérifié, car rien ne tourne ici.

8. **[Observation] Mac : l'alerte « Secure Input » nomme l'appli au premier plan**
   - Mon programme d'essai a activé la saisie sécurisée sans être au premier plan. L'OS a attribué le PID à Notes (`Detection.swift:118-132`). L'alerte dit donc « Notes attend un mot de passe ». C'est le comportement attendu, mais l'alerte peut désigner la mauvaise appli si un processus d'arrière-plan active la saisie sécurisée.

9. **[Observation] « Ne plus m'alerter sur ce site » est permanent par hôte**
   - `garde.js:417`, `sw.js:154-160`. Un clic sur `accounts.google.com` coupe l'alerte sur Google jusqu'au retrait dans le popup (B2 vérifié). C'est un choix à confirmer avec Jules.

10. **[Observation, non vérifié] Meet : repli sur les deux premiers `data-is-muted`**
    - `contenu/visio.js:45-46` : si aucun libellé ne reconnaît micro et caméra, le code prend `boutons[0]` et `boutons[1]`. Sur le vrai Meet, d'autres éléments peuvent porter `data-is-muted`. À vérifier sur un vrai Meet par Jules, ce qui n'est pas possible ici.

11. **[Observation] Accessibilité clavier**
    - Tant que l'alerte est affichée, `bloquerTouches` (`garde.js:424-429`) bloque Tab. « J'ai coupé » et « Couper » ne sont accessibles qu'à la souris.

**Hygiène** (sans impact fonctionnel) :
- `tests/pages/` est un dossier vide.
- `outils/icones.swift` est à la racine du projet, hors de l'arborescence prévue.
- Le test de partage d'écran (`extension.test.mjs`, section 8) ne fait qu'afficher une info si le partage n'est pas détecté. Le test passe donc sans rien vérifier dans ce cas.

## 🎯 Verdicts par tâche

| Tâche | Verdict | Preuve principale |
|---|---|---|
| **T1** Manifeste, identité fixe, icônes | **PASS** (Chrome for Testing seulement) | `extension/manifest.json` (`key`), `tests/outils.mjs` `lancerChrome` (service worker `chrome-extension://ibkhef…`), icônes 16/32/48/128 présentes. Dia, Edge et Brave non testés. |
| **T2** Détection des pages d'identifiants | **FAIL** | Critères de fixtures OK (`extension.test.mjs` sections 3-4, latences 9-62 ms). Échecs reproductibles : problèmes 1, 2, 3 (et 4, lacune). |
| **T3** Détection des appels | **PASS** | Meet : `extension.test.mjs` lignes « Meet : appel détecté », « Quitter l'appel Meet », « Onglet Meet fermé » ; Zoom web : « Zoom (navigateur) : appel détecté » ; `visio-main.js:37-57` (getUserMedia, getDisplayMedia, clone). |
| **T4** Alerte dans la page | **PASS avec réserve** | Preuves 1, 4 ; B1 (champ retiré → alerte partie) ; B2 (« Ne plus m'alerter ») ; « revient si le micro se rallume » testé. Réserve : problème 5 (raccourcis Zoom web). |
| **T5** Popup | **PASS** | `extension.test.mjs` « Popup : s'ouvre » ; B2 (liste des sites, « Retirer ») ; B3 (« Tester l'alerte »). |
| **T6** Détection Zoom (appli) + caméra + Secure Input | **PASS selon les critères écrits**, avec réserve | Diagnostic au repos (`zoom.enAppel=false`) ; Secure Input vu (`saisieSecurisee.active=true`). **Non testé** : Zoom réel en réunion, micro par processus réel, caméra réelle (CMIO) : seulement simulés. |
| **T7** Serveur local | **PASS** | `compagnon.test.mjs` 8/8 ; `client-brut.cjs` : 6 origines refusées, 1 acceptée. Ping 20 s : code seulement (`sw.js:256`, `Serveur.swift:49`), non mesuré. |
| **T8** Alerte flottante, barre des menus, démarrage | **NON DÉTERMINÉ** (partiel) | Panneau : capture OK (`alerte-panneau-mac.png`), déclenché par Secure Input réel. Non vérifié : absence de vol de focus (`nonactivatingPanel` lu, pas testé), passage au-dessus du plein écran Zoom, icône de la barre des menus (toujours lancé avec `--sans-barre`), démarrage à la connexion (`installer.sh --essai` seulement). |
| **T9** Windows | **FAIL** (sur le critère écrit « fenêtre d'alerte ») | Lecture de `windows/Astra.ps1` : pas de fenêtre d'alerte (problème 6). Jamais exécuté : **NON TESTÉ**. |

## 🎯 Qualité honnête

**Note de qualité** : **Bon** pour l'extension (Meet, Zoom web, pages d'identifiants) et le compagnon Mac sur les essais faits. **Basique / non vérifié** pour Windows. Pas **Excellent** : trois faux positifs ou faux négatifs reproductibles sur des pages réelles plausibles, et le shadow DOM fermé est aveugle.

**Niveau de design** : **Bon**. L'alerte est lisible et sobre, elle ne fait pas luxe.

**Prêt pour la production** : **NON DÉTERMINÉ**. Rien n'a été testé sur un vrai Meet ni un vrai Zoom (interdit par les règles), donc le comportement réel reste à confirmer par Jules.
- Les écarts T2 (problèmes 1 à 3) et T9 (problème 6) sont reproductibles et ne doivent pas être cochés `[x]` en l'état.
- Le cas Meet + connexion (le cas principal de la demande) fonctionne sur les fixtures.

**Lacunes de couverture (non vérifiable ici)** :
- Vrais Meet et Zoom (règle : aucune ouverture de pages réelles).
- Zoom appli réel : réunion, micro par processus, caméra CMIO, partage (`CptHost`), micro coupé dans Zoom.
- Navigateurs autres que Chrome for Testing (Dia, Edge, Brave).
- Installation réelle et démarrage à la connexion (`installer.sh` non exécuté hors `--essai`).
- Windows : aucune exécution (pas de pwsh, mono ni dotnet). Compilation du C# non vérifiée.
- Panneau Mac : pas de test de focus, de plein écran Zoom ni de barre des menus.
- Ping 20 s et reconnexion automatique du compagnon : non mesurés.

## 🔄 Étapes suivantes requises

**Statut** : **FAIL** pour T2 et T9 (défauts reproductibles). **NON DÉTERMINÉ** pour T6 (Zoom réel) et T8 (installation, barre des menus). Le reste est **PASS**.

**Problèmes à corriger** (sans les corriger ici) :
1. `garde.js:71` : une raison « motdepasse » doit exiger `type=password` ou un `autocomplete` de mot de passe, pas seulement le libellé (A1).
2. `garde.js:122-124` et `:79-84` : un champ e-mail seul dans un formulaire « de connexion » ne doit pas suffire quand le formulaire contient aussi un lien « Se connecter » (A2). Ou : exiger aussi un champ mot de passe, ou un contexte d'URL.
3. `garde.js:158-169`, `:489-490` : observer les nouvelles racines ouvertes (ou attacher une observation à chaque `attachShadow`) pour que la détection soit à l'arrivée (A6).
4. Shadow DOM fermés : à décider avec Jules (lacune, problème 4).
5. `garde.js:333-338` : ajouter les raccourcis Zoom web (problème 5).
6. `windows/Astra.ps1` : ajouter la fenêtre d'alerte `TopMost` sans focus (T9), ou acter qu'elle est reportée.

**Délai de retest** : **OUI**, après correction de 1 à 3 et 5 ; puis un essai réel par Jules (Meet réel, page de connexion), et un essai du compagnon Mac avec Zoom réel en réunion.

## Effets de bord de mes essais (à savoir)

Les commandes autorisées (`npm test`, `npm run test:compagnon`) ont réécrit `project-docs/qa/resultats-extension.json`, `project-docs/qa/resultats-compagnon.json` et les captures `project-docs/qa/preuves/1` à `7`. Le dépôt git n'a aucun commit, donc je ne peux pas restaurer les anciennes versions. `mac/installer.sh --essai` a reconstruit `mac/build/` (l'étape de build tourne même en essai). Aucun autre fichier du projet n'a été modifié, et aucun `tests/qa-*` n'a été laissé. Aucun processus Astra ni Chrome n'est resté ouvert.

---

**QA Agent** : EvidenceQA (agent `testing-evidence-collector`)
**Date des preuves** : 2026-12-17
**Captures** : `project-docs/qa/preuves/` (régénérées), `/private/tmp/claude-501/s/091110929689/scratchpad/qa/alerte-panneau-mac.png`
