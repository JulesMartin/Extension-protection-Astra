# Suite donnée aux rapports QA (17/12/2026)

Rapports : `rapport-evidence-collector.md` (QA), puis `rapport-reality-checker.md` (contrôle final). Les deux agents ont été lancés avec les consignes exactes des agents « testing-evidence-collector » et « testing-reality-checker » du board.

État final des tests, sur le code actuel :
- `npm test` : **46/46** ;
- `npm run test:compagnon` : **8/8** ;
- `npm run test:mac` : **5/5**.

Chaque correction a son test de non-régression. Ce test échoue sur l'ancienne version et passe sur la nouvelle : vérifié en remettant l'ancien `garde.js`.

**Revérification indépendante.** Les scripts des deux agents ont été relancés **sans modification** sur le code final :
- `rc-adv.mjs` (Reality Checker) : **10/10**, dont A2 (Meet quitté dans le même onglet), B3 (450 cases) et B4 (shadow DOM fermé sur un div), qui échouaient avant ;
- `qa-adversarial.mjs` : **12/12** ;
- `qa-adversarial-2.mjs` : **7/7** ;
- `qa-adversarial-3.mjs` : seul C1 change. Ce n'était pas un test mais le constat du défaut (« pas d'alerte avant focus ») : l'alerte vient maintenant avant le focus.

| # | Problème | Trouvé par | Suite |
|---|---|---|---|
| 1 | Fausse alerte : recherche « mot de passe oublié » | QA | Corrigé : un champ de recherche n'est jamais sensible par son libellé. Test « Pas d'alerte : recherche… ». |
| 2 | Fausse alerte : newsletter + lien « Se connecter » | QA | Corrigé : le texte des liens du formulaire ne compte plus. Test « Pas d'alerte : newsletter avec un lien… ». |
| 3 | Shadow DOM ouvert ajouté après le chargement : alerte seulement au focus | QA | Corrigé : les racines d'ombre sont cherchées dans chaque bout de page ajouté. Test : alerte en 5 à 10 ms. |
| 4 | Shadow DOM fermé jamais vu | QA | Corrigé avec `chrome.dom.openOrClosedShadowRoot`, au focus compris. Tests : composant fermé et `<div>` fermé ajouté plus tard. |
| 5 | Panneau Mac au niveau 3 au lieu de 1000 (sous Zoom en plein écran) | Trouvé en revérifiant T8 | Corrigé dans `Alerte.swift` (ordre `isFloatingPanel` puis `level`). `tests/compagnon-mac.sh` : niveau 1000, pas de vol de focus. |
| 6 | **Bloquant** : alerte qui reste après avoir quitté Meet pour une page de connexion dans le même onglet | Reality Checker | Corrigé : la lecture de départ de `storage.session` n'écrase plus un changement plus récent (compteur par clé). En plus, l'état est relu toutes les 1,5 s tant que l'alerte est rouge. Test sur 4 essais : aucune alerte ne reste. Parfois un éclair de 0 ms (allumé et éteint dans la même image, jamais dessiné). |
| 7 | **Bloquant** : mot de passe après 400 champs non vu | Reality Checker | Corrigé : les champs sûrs (mot de passe, code, carte, `autocomplete`) sont cherchés d'abord, sans plafond. Le plafond de 400 ne compte plus les cases à cocher. Test « 450 cases à cocher ». |
| 8 | Coût sur une insertion de 20 000 nœuds | Reality Checker | Deux causes trouvées en mesurant des variantes. `el.labels` parcourt toute la page pour chaque champ : remplacé par une table des `<label for>` lue une fois par analyse. `chrome.dom.openOrClosedShadowRoot` coûte environ 0,5 ms par appel : seulement sur les éléments ajoutés sans enfant, 20 par lot. Le `:not(:defined)` sans borne est supprimé. Scénario du Reality Checker : « petites mises à jour » 11 ms, contre 0 à 9 ms sans Astra (environ 50 ms avant). « Gros ajout » trop bruité pour conclure (11 à 80 ms sans Astra). |
| 9 | Windows : pas de fenêtre d'alerte native | QA, Reality Checker | Choix voulu, écrit dans l'architecture : rien sous Windows ne signale de façon fiable un mot de passe hors navigateur. En principe, l'alerte de l'extension couvre Meet et Zoom web, et l'appli Zoom via le compagnon. **Compagnon Windows jamais exécuté.** |
| 10 | Zoom web : pas de raccourcis affichés | QA, Reality Checker | Laissé tel quel : le bouton « Couper micro et caméra » coupe Zoom web, et les raccourcis du client web n'ont pas été vérifiés. |
| 11 | « Ne plus m'alerter » est définitif pour le site | QA, Reality Checker | Voulu et écrit dans le README. On le retire depuis la fenêtre de l'extension. |
| 12 | Meet : repli sur l'ordre des boutons si les libellés changent | QA, Reality Checker | À vérifier pendant l'essai réel de Jules. |

Reste à vérifier par Jules, en vrai :
- vrai Google Meet et vraie appli Zoom ;
- Dia, Edge et Brave (connexion au compagnon, `chrome.dom`) ;
- installation et démarrage à l'ouverture de session ;
- Windows en entier.
