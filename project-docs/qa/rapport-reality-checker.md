# Rapport de contrôle final : Astra (protection en appel)

Agent : TestingRealityChecker (persona du board, adaptée à une extension et à un compagnon natif). Date : 17/12/2026.
Périmètre : vérifie les trois affirmations du développeur depuis le rapport QA précédent, puis E1 à E9 et T1 à T10.

## Verdict global

**NEEDS WORK.** Pour le test de 2 minutes de Jules, le chemin principal (Meet en appel, page de connexion dans un autre onglet, « Couper micro et caméra ») marche sur les fausses pages. Mais deux défauts reproduits touchent directement E3 et « fin d'appel », et Windows n'a pas été exécuté. Ce n'est pas prêt à être présenté comme « fini ».

## 🔍 Contrôle de la réalité

**Commandes exécutées** (une à la fois, sur ce Mac, code tel qu'il est maintenant) :

| Commande | Résultat | Journal / preuve |
|---|---|---|
| `npm test` | **43/43** (extension, Chrome for Testing 152) | `/private/tmp/claude-501/s/091110929689/scratchpad/rc/npm-test-1.log` |
| `npm run test:compagnon` | **8/8** (extension + `Astra --simuler-zoom`, deux navigateurs) | `.../scratchpad/rc/compagnon-1.log` |
| `npm run test:mac` | **5/5** (niveau 1000, focus, saisie sécurisée simulée) | `.../scratchpad/rc/mac-1.log` |
| `Astra --diagnostic` | JSON au repos, pas de Zoom, pas de saisie sécurisée | sortie console |
| `bash mac/installer.sh --essai` | rien installé ni lancé (vérifié : pas de LaunchAgent, pas d'`~/Applications/Astra.app`) | sortie console |
| Essais adverses (hors projet) | 7 OK / 10 ; détails plus bas | `.../scratchpad/rc/rc-adv.mjs`, `.../scratchpad/rc/resultats-adv.json` |
| Performance (médiane de 9 essais) | voir section « Performance » | `.../scratchpad/rc/perf-median.json` |

Le binaire `mac/build/Astra.app` (12:17:16) est postérieur aux sources Swift les plus récentes (`Alerte.swift`, 12:17:06) : les tests Mac portent sur le code actuel. `bash mac/installer.sh --essai` a reconstruit `mac/build/` (le script lance `build.sh` même en essai).

**Affirmations du développeur**

1. **T2 corrigé, 5 tests ajoutés, « 38/43 avant, 43/43 après ».** *Tenu en partie.* Les 5 tests existent (`tests/extension.test.mjs`) et passent (43/43). En revanche je n'ai pas pu vérifier « 38/43 avant » : le dépôt n'a aucun commit, l'ancienne version n'existe plus. Les cas adverses du QA précédent A1 (« mot de passe oublié » dans une recherche), A2 (newsletter + « Se connecter »), A5 (shadow DOM fermé ajouté tard) et A6 (shadow DOM ouvert ajouté tard) passent maintenant. Mais deux cas restent ouverts (problèmes 2 et 3 ci-dessous), et une race dans l'état d'appel (problème 1) n'était pas couverte par le QA précédent.
2. **T8 : panneau au niveau 3 au lieu de 1000, corrigé.** *Tenu.* `mac/Sources/Alerte.swift:48-49` : `isFloatingPanel` d'abord, puis `level = .screenSaver`. `test:mac` confirme le calque 1000 et la saisie sécurisée. Réserve : le test de focus compare `lsappinfo front` avant et pendant, qui valent tous deux `com.apple.loginwindow` (écran de connexion ou session particulière) : ce test est plus faible qu'il n'en a l'air.
3. **Windows : pas de fenêtre d'alerte native, appel = processus Zoom + micro, webcam ou `CptHost`.** *Tenu comme décision, non validé à l'exécution.* `windows/Astra.ps1:100-110` : `EnAppel = MicOuvert || CameraAllumee || Partage`, uniquement si un processus Zoom ou de réunion tourne (ligne 102). Cela correspond à `project-docs/astra-architecture.md`. Mais la tâche T9 du tasklist garde le critère « fenêtre d'alerte au premier plan sans focus » : il n'a pas été mis à jour ni acté par Jules. Et sur Windows, Zoom appli n'a aucune alerte visible (seule l'icône de la zone de notification).

## 📸 Preuves visuelles

- `project-docs/qa/preuves/1-alerte-meet-connexion.png` : alerte rouge, « Stop, coupe ton micro et ta caméra », « Micro allumé », « Caméra allumée », boutons conformes, raccourcis Meet. Conforme à E4, E6, E7.
- `project-docs/qa/preuves/5-alerte-zoom-web.png` : alerte Zoom (navigateur), micro et caméra allumés, sans raccourcis (voir problème 6).
- `project-docs/qa/preuves/8-panneau-mac.png` : panneau natif « Stop, coupe ton micro et ta caméra », lisible, raccourcis Zoom ⌘⇧A / ⌘⇧V, bouton « J'ai coupé ». Conforme.
- Les autres captures (2, 3, 4, 6, 7, 9) sont régénérées par les suites ; je n'ai pas toutes ouvert.

Le design est sobre et lisible. Pas de « luxe » revendiqué dans le texte de l'alerte. Rien à redire là-dessus.

## 🧪 Parcours utilisateur (fausses pages, Chrome for Testing 152)

**Parcours A : Meet puis navigation dans le même onglet** (`rc-adv.mjs`, A1/A2 ; trace `rc-debug2.mjs`)
- A1 : `actif=false` dans `chrome.storage.session` 2,5 s après la navigation. OK.
- A2 : la page de connexion **affiche quand même l'alerte rouge** (`data-etat="danger"`), sans appel. **NON.** Voir problème 1.

**Parcours B : appel en cours, pages d'identifiants**
- Connexion (e-mail + mot de passe), champ tardif, Google, 2FA, clé API, modale, shadow ouvert tardif, composant défini 1,5 s après : OK (`npm test`, latences 8 à 101 ms).
- SPA `history.pushState` vers `/login` + champ ajouté : OK (B1).
- Iframe cross-origin, mot de passe ajouté 1 s après dans le cadre : OK (B2).
- 450 cases à cocher avant le champ mot de passe : **NON** (B3, problème 2).
- Shadow DOM fermé sur un `<div>` ajouté après le chargement, sans focus : **NON** (B4, problème 3).

**Parcours C : « J'ai coupé, continuer » puis autre site**
- Clic sur « J'ai coupé » sur un site, puis page de connexion d'un autre site : l'alerte revient. OK (C1).

**Parcours D : fin d'appel**
- Onglet Meet fermé : l'état d'appel est vidé, l'alerte disparaît (`npm test`, et E1 dans `rc-adv`). OK.
- Quitter l'appel dans Meet (`npm test`) : OK.
- Navigation dans le même onglet : **NON** (A2).

**Parcours E : compagnon Mac**
- Zoom simulé + saisie sécurisée : panneau affiché puis retiré. OK (`test:mac`).
- Compagnon arrêté, origines hostiles : OK (`test:compagnon`, 8/8).

## 🧪 Performance (E5)

Mesure : insertion de 20 000 `div` (+ 400 champs, + 50 mises à jour répétées), médiane de 9 essais par configuration, même page `site.exemple.test/perf-page` :

| Configuration | Insertion (médiane) |
|---|---|
| Sans extension (référence) | 101 ms |
| Avec extension, aucun appel | 154 ms |
| Avec extension, appel à risque | 150 ms |

Surcoût d'environ 50 ms par lot de 20 000 nœuds, soit environ 50 %. Pas de blocage, mais ce n'est pas gratuit sur une page très lourde. Latence d'alerte sur les fausses pages : 8 à 20 ms pour un champ ordinaire, 59 ms pour une modale, 101 ms pour un composant défini tard. Le critère « dès l'arrivée sur la page » est tenu sur ces cas.

Remarque : `chrome.dom.openOrClosedShadowRoot` fonctionne dans le script de contenu sur Chrome for Testing 152 (le shadow fermé d'un composant est détecté en 9 ms, `ombre-fermee`). Dia (Chromium 159) n'a pas été testé. Si l'API manque, `garde.js:175` tombe en silence sur le shadow ouvert : rien ne casse, mais les shadows fermés sont aveugles.

## 📊 Vérification des exigences

### Exigences E1 à E9

| # | Verdict | Preuve |
|---|---|---|
| **E1** Meet en appel | **PASS** sur fausses pages, **non vérifié** sur un vrai Meet | `npm test` : « Meet : appel détecté » ; `visio.js:77-91` |
| **E2** Zoom en appel | **PASS** web et appli Mac simulée. **Non vérifié** sur une vraie réunion Zoom. Windows : non exécuté | `test:compagnon` 8/8 ; `test:mac` ; `Detection.swift` ; `Astra.ps1:85-111` |
| **E3** Page d'identifiants | **PARTIEL** : 10 cas de fixtures OK, mais B3 (400 champs max) et B4 (shadow fermé sur `<div>` sans focus) échouent | `garde.js:103`, `garde.js:170-175` |
| **E4** Dès l'arrivée sur la page | **PASS** sur fixtures (latence 8 à 101 ms, SPA et iframe tardive inclus), mais l'alerte reste à tort après un départ de Meet (problème 1) | `npm test`, B1, B2, A2 |
| **E5** Hyper réactif | **PASS** sur la latence. Surcoût de 50 % sur un lot de 20 000 nœuds (accepté) | section Performance |
| **E6** Petit gadget, message visible | **PASS** Mac (panneau + icône) et extension ; **ÉCART** Windows (aucune alerte pour Zoom appli) | `8-panneau-mac.png` ; `Astra.ps1` |
| **E7** Texte d'alerte | **PASS** : « Stop, coupe ton micro et ta caméra », « C'est dangereux : quelqu'un dans l'appel pourrait voir ou entendre tes identifiants » | `npm test` (textes), `garde.js:425-428` |
| **E8** Mac (prioritaire) et Windows | **Mac PASS** en simulation. **Windows NON VÉRIFIÉ** (rien exécuté) | section Windows |
| **E9** Ça marche | **NON ENCORE** : défauts 1 à 3 ; à valider par Jules en vrai | ce rapport |

### Tâches T1 à T10

| # | Verdict | Motif |
|---|---|---|
| **T1** Manifeste, identité | **PASS** (Chrome for Testing) | Dia, Edge, Brave non essayés |
| **T2** Détection | **PARTIEL** | Les cas adverses du QA précédent (A1, A2, A5, A6) passent ; B3 et B4 échouent (problèmes 2 et 3) |
| **T3** Détection des appels | **PARTIEL** | Détection OK ; fin d'appel incorrecte après navigation (problème 1) |
| **T4** Alerte dans la page | **PASS avec réserves** | Boutons et états OK ; faux positif après départ (problème 1) ; raccourcis Zoom web absents (problème 6) |
| **T5** Popup | **PASS** | `npm test` (« Popup : s'ouvre et affiche l'état ») |
| **T6** Zoom appli Mac, caméra, saisie sécurisée | **PASS selon les critères écrits**, sur simulation | `--diagnostic` ; `test:mac` ; réunion réelle non vue |
| **T7** Serveur local | **PASS** | `test:compagnon` 8/8 |
| **T8** Alerte flottante, barre des menus, démarrage | **PARTIEL** | Niveau corrigé et vérifié ; démarrage à la connexion et barre des menus non vérifiés (`installer.sh` seulement en essai ; compagnon lancé avec `--sans-barre`) |
| **T9** Windows | **FAIL sur le critère écrit** (pas de fenêtre d'alerte). Code relu, non exécuté | problème 5 ; décision à acter par Jules |
| **T10** Contrôle final | **NEEDS WORK** | ce rapport |

## 🎯 Qualité

**Note** : B- pour l'extension et le compagnon Mac sur fixtures. C+ pour Windows (code écrit, jamais exécuté).
**Design** : Bon, sans faux luxe.
**Complétude** : environ 80 % du spec implémenté. Les écarts sont E3 (cas limites), la fin d'appel après navigation, et Windows.
**Statut de production** : **NEEDS WORK**.

## ❌ Problèmes reproductibles

### Bloquants (à corriger avant de dire « prêt »)

**1. Alerte qui reste affichée sur une page de connexion après avoir quitté Meet dans le même onglet (fausse alerte, E4 / T3).**
- Repro : ouvrir `https://meet.google.com/abc-defg-hij` (fausse page) en appel. Dans cet onglet, aller à `https://site.exemple.test/login` (`goto`, même onglet). Attendre 3 s.
- Constaté : `storage.session.appel.actif = false` (le compagnon et l'extension ont bien vidé l'appel), mais l'alerte reste `danger` sur la page de connexion, de façon stable (3,4 s observés). Aucun événement ultérieur ne la remet à zéro.
- Cause : **course entre deux lectures**. Au chargement, `lireEtat()` lit `appel` de façon asynchrone (`extension/contenu/garde.js:317-322`). Pendant cette lecture, le `storage.onChanged` apporte `appel` inactif (`garde.js:514-519`). Quand la lecture asynchrone (qui contient l'ancienne valeur active) se termine, elle écrase `appel` avec l'état périmé (`garde.js:320`). La trace instrumentée (copie du dossier `extension` dans le scratchpad) le montre : `onChanged … actif:false` puis `lireEtat … actif:true`.
- Le même mécanisme peut dans l'autre sens **rater** une alerte : page chargée au moment où l'appel commence. Non reproduit, déduit du code.
- Piste (non corrigée ici) : ne pas écraser `appel` par une lecture plus ancienne qu'un événement déjà reçu ; ou relire l'état à la fin de la lecture.

**2. Un champ mot de passe après les 400 premiers champs n'est pas vu (E3).**
- Repro : `https://site.exemple.test/beaucoup-champs` : 450 cases à cocher, puis un `<input type="password">`. En appel : aucune alerte après 4 s (B3).
- Cause : `extension/contenu/garde.js:103` : `const n = Math.min(champs.length, 400);`. L'analyse ne regarde que les 400 premiers `input`/`textarea` de chaque racine.
- Cas réaliste : une page de paramètres avec beaucoup d'options avant un formulaire « changer le mot de passe ».

### Non bloquants

**3. Shadow DOM fermé sur un élément sans tiret, ajouté après le chargement : pas d'alerte sans focus (E3, partiel).**
- Repro : `https://site.exemple.test/ombre-div-fermee` (un `<div>` avec shadow fermé contenant un mot de passe, ajouté à 600 ms). Aucune alerte après 4 s (B4). L'alerte apparaît seulement au focus du champ.
- Cause : `garde.js:170-175` : les racines fermées ne sont cherchées qu'au chargement et à l'ajout, et seulement pour les noms de balise avec un tiret (`composants`). Le focus (`garde.js:249-272`) est le seul secours. C'est une limite voulue (commentaire `garde.js:170-171`), à assumer ou à corriger.

**4. Surcoût de 50 % sur une insertion massive.** Voir section Performance. Acceptable, à surveiller sur des pages très lourdes.

**5. Windows : aucune alerte pour Zoom appli, et code jamais exécuté.**
- `windows/Astra.ps1` n'a pas de fenêtre d'alerte (`:448`, `:462-464`, `:489-496` ne changent que l'infobulle). T9 garde le critère « fenêtre d'alerte ».
- Relecture C# 5 faite à la main (sans compilateur : pas de `mono`, `csc`, `dotnet` ni `pwsh` ici) : pas d'erreur évidente trouvée (`Add-Type` référence bien `System.Web.Extensions`, `System.Windows.Forms`, `System.Drawing` ; tableaux indexés en `long` valides ; délégués anonymes compatibles). **Non prouvé.**
- Le BOM UTF-8 est présent sur les trois `.ps1` (accents OK sous PowerShell 5.1).
- Point à tester sur le PC : `Astra.ps1:16-20` relance `powershell.exe` avec `& $ps51 @a` et `-File $PSCommandPath` ; si le chemin contient des espaces (dossier utilisateur « Jules Martin »), vérifier que les guillemets passent.
- Faux positif possible : `EnUsage` considère « en réunion » dès que Zoom tient le micro (par exemple un test de micro dans les réglages).

**6. Zoom web : pas de raccourcis dans l'alerte.** `garde.js:399` ne prévoit les raccourcis que pour `app === "zoom"` (l'appli). T4 les demande pour Zoom web aussi (`project-tasks/astra-tasklist.md`, T4). Décision à trancher : Zoom web n'a peut-être pas ces raccourcis.

**7. « Ne plus m'alerter sur ce site » est permanent par hôte.** `garde.js:417` et `sw.js:154-160`. Un clic sur `accounts.google.com` coupe toutes les alertes Google jusqu'au retrait dans le popup. Choix à confirmer avec Jules.

**8. Bouton « Couper » : repli risqué sur un Meet réel.** `extension/contenu/visio.js:45-46` : si les libellés ne reconnaissent ni micro ni caméra, le code prend `boutons[0]` et `boutons[1]` parmi tous les `[data-is-muted]`. Sur le vrai Meet, d'autres éléments peuvent porter cet attribut. À vérifier en live (c'est le bouton principal de E4).

**9. Clavier pendant l'alerte.** `garde.js:497-502` bloque Tab, donc « J'ai coupé » et « Couper » ne sont accessibles qu'à la souris. Mineur pour un usage personnel.

**10. Secure Input nomme l'appli au premier plan.** Observé au QA précédent (`Detection.swift:118-132`) : l'alerte peut désigner la mauvaise appli si un processus d'arrière-plan active la saisie sécurisée. Attendu, à garder en tête.

**11. Test de focus Mac faible.** `tests/compagnon-mac.sh` : « ne prend pas le focus » compare `lsappinfo front` avant et pendant, qui valent tous deux `loginwindow` dans ce test. Il ne prouve donc pas grand-chose sur le focus réel.

**12. Hygiène.** Rien de nouveau par rapport au QA précédent : `outils/icones.swift` à la racine, `tests/pages/` vide.

## 🔬 Ce que seul Jules peut vérifier en live

- Détection d'un vrai Meet (en appel, en salle d'attente, après « Quitter ») et bon bouton cliqué par « Couper » (problème 8).
- Vraie réunion Zoom appli sur Mac : micro par processus (CoreAudio), caméra (CoreMediaIO), partage (`CptHost`), panneau au-dessus de Zoom en plein écran, pas de vol de focus.
- Dia, Edge, Brave : chargement de l'extension, `chrome.dom` (voir remarque de la section Performance), connexion au compagnon (la connexion WebSocket n'a été testée que sur Chrome for Testing).
- Installation réelle de `mac/installer.sh` (démarrage à la connexion, barre des menus) : seulement le mode `--essai` a été exécuté.
- Windows, en entier : compilation de `Astra.ps1`, détection Zoom via le registre, installation, chemins avec espaces.
- Qu'Astra ne gêne pas l'autofill du gestionnaire de mots de passe sur une vraie page.

## 🔄 Actions demandées avant « prêt »

1. Corriger la course de `lireEtat` (`garde.js:317-322` / `514-519`), puis rejouer A2 et le cas inverse (page chargée au début d'un appel).
2. Lever le plafond de 400 champs (`garde.js:103`) ou analyser la page par étapes ; rejouer B3.
3. Décider pour les shadows fermés sans tiret (problème 3), pour les raccourcis Zoom web (problème 6), et pour la fenêtre d'alerte Windows (T9). Mettre le tasklist à jour en conséquence.
4. Faire tourner `npm test`, `test:compagnon` et `test:mac` une dernière fois après correction.

**Délai de revalidation** : après les points 1 à 4, puis un essai réel par Jules (Meet, page de connexion, Zoom appli Mac).

## Effets de bord de mes essais

- `npm test`, `npm run test:compagnon` et `npm run test:mac` ont réécrit `project-docs/qa/resultats-*.json` et `project-docs/qa/preuves/*.png`. Ils reflètent le code actuel.
- `bash mac/installer.sh --essai` a reconstruit `mac/build/`. Aucune installation, aucun LaunchAgent, aucun `~/Applications/Astra.app`.
- Aucun fichier du projet modifié (`git status` : pas de commit, rien touché). Les essais adverses et la copie instrumentée de l'extension sont dans `/private/tmp/claude-501/s/091110929689/scratchpad/rc/`.
- Aucun processus Astra ni Chrome for Testing resté ouvert (vérifié).
- Aucune page réelle (`meet.google.com`, `zoom.us`) ouverte : les hôtes sont mappés sur `127.0.0.1` par `--host-resolver-rules`.

---

**TestingRealityChecker** (persona « testing-reality-checker »)
**Date** : 2026-12-17
**Preuves** : `project-docs/qa/preuves/`, `/private/tmp/claude-501/s/091110929689/scratchpad/rc/` (journaux, `resultats-adv.json`, `perf-median.json`, `rc-debug2.mjs`, copie instrumentée `ext-copie/`)
**Re-évaluation requise** : oui, après correction des problèmes 1 à 4.
