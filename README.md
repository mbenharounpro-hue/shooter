# Shooter TPS

Maquette jouable d'un jeu de tir à la troisième personne : couverture, shootdodge, parkour, ralenti par ligne de vue. Une balle en tête suffit. Solo (parcours, stand de tir, couloir de couverts, arène avec bots) et multijoueur de 1 contre 1 à 5 contre 5.

## Jouer

Il faut un ordinateur avec clavier et souris, et une version récente de Chrome, Edge ou Firefox.

Pour une partie en ligne : **Multijoueur → Créer la partie → Copier le lien**, puis envoie le lien à tes amis.

## Lancer sur son ordinateur

Le jeu doit passer par un petit serveur local (ouvrir `index.html` directement ne marche pas) :

```
python3 -m http.server 8000
```

Puis ouvre http://localhost:8000.

## Mettre en ligne

Dans **Settings → Pages**, choisis **Deploy from a branch**, branche `main`, dossier `/ (root)`. Chaque envoi sur `main` met le site à jour.

## Fichiers

| Fichier | Rôle |
|---|---|
| `js/config.js` | tous les réglages : vitesses, armes, dégâts, ralenti |
| `js/game.js` | joueur, tirs, bots, caméra, affichage |
| `js/man.js` | personnages et animations |
| `js/level.js` | géométrie de la carte et collisions |
| `js/world.js` | décor et lumière |
| `js/physics.js` | corps désarticulés et caisses (Jolt) |
| `js/net.js` | règles du multijoueur : équipes, manches, scores |
| `js/p2p.js` | liaison directe entre les navigateurs |
| `js/lobby.js` | menu du multijoueur |

## Limites connues

- Les joueurs sont reliés directement : chacun peut voir l'adresse IP des autres. Certains réseaux (école, entreprise) bloquent ce type de liaison ; il faut alors ajouter un serveur TURN dans `js/p2p.js`.
- Pas d'anti-triche : c'est l'ordinateur du tireur qui décide si la balle touche.
- Three.js et Jolt sont chargés depuis jsDelivr.
