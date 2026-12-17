# Politique de confidentialité d'Astra

*Dernière mise à jour : 17 décembre 2026. Éditeur : Jules Martin.*

Astra est une extension de navigateur (et un petit programme compagnon pour Mac et Windows) qui te protège pendant un appel Google Meet ou Zoom. **Astra ne collecte, n'enregistre, ne vend et n'envoie aucune donnée personnelle.** Astra n'a pas de serveur.

## Ce qu'Astra regarde, et ce qu'il en fait

| Quoi | Pourquoi | Où ça va |
|---|---|---|
| Le type des champs d'une page (mot de passe, code, carte…), leurs libellés et leur visibilité | Savoir si la page demande des identifiants | Reste dans ton navigateur. **La valeur d'un champ n'est jamais lue.** |
| L'état de ton appel : appel en cours, micro, caméra et partage d'écran allumés ou non (Google Meet, Zoom) | Savoir s'il faut t'alerter | Reste dans ton navigateur et, s'il est lancé, dans le compagnon Astra sur ton ordinateur |
| Le fait que tu tapes du texte (réglage « Frappe au clavier ») | Rendre ton micro muet pendant la frappe | Rien n'est gardé. **Astra ne sait jamais quelle touche tu tapes** : seulement qu'il s'agit d'un caractère. |
| Les images de ta caméra pendant un appel Google Meet (réglage « Téléphone visible ») | Repérer un téléphone et couper ta caméra | Analysées sur ton ordinateur par un modèle inclus dans l'extension, environ 3 images par seconde, puis oubliées. **Aucune image n'est envoyée ni enregistrée.** |
| Tes réglages et la liste des sites où tu as choisi de ne plus être alerté | Les retrouver | Stockés dans ton navigateur (`chrome.storage`) |

## Communication

- L'extension ne parle qu'au compagnon Astra, sur ton propre ordinateur (`127.0.0.1`, port 47823), pour savoir si l'appli Zoom est en réunion et partager l'état des appels entre tes navigateurs. Rien ne passe par Internet.
- Le compagnon n'accepte que l'extension Astra et ne fait qu'afficher ou cacher une alerte.
- Aucune statistique, aucun outil d'analyse, aucune publicité.

## Autorisations demandées par l'extension

- **Accès à tous les sites** : repérer une page d'identifiants quel que soit le site, et lire l'état de Google Meet et de Zoom.
- **storage** : garder tes réglages. **scripting** : charger la détection du téléphone seulement dans l'onglet Google Meet qui en a besoin. **alarms** : retrouver le compagnon s'il démarre après le navigateur.
- La caméra est lue avec l'autorisation que tu as déjà donnée à Google Meet, seulement pendant un appel où ta caméra est allumée.

## Tes choix

Chaque protection se coupe dans les réglages de l'extension (icône Astra, ou page « Réglages »). Désinstaller l'extension efface tout ce qu'elle a stocké.

## Contact

Pour toute question sur cette politique : l'adresse de contact indiquée sur la fiche de l'extension.
