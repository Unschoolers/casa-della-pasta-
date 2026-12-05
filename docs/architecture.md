# Architecture

## Direction des dépendances

```
main.ts (composition)
  -> game.js (orchestration historique)
      -> domain/ (règles de jeu en TypeScript pur)
      -> infrastructure/ (adaptateurs Three.js)
      -> Phaser / DOM (présentation et entrées, encore dans game.js)
```

Le domaine ne dépend ni de Phaser, ni de Three.js, ni du DOM. Les coordonnées sont des objets structurels `{ x, z }`, sans référence au moteur graphique.

## Domaine

- **GameSession** : état de la partie, transition de fin, inventaire des pages, endurance, batterie, torche, pas. Les propriétés sont accessibles en lecture; les mutations passent par des opérations explicites.
- **CollisionWorld** : règles de collision, déplacements par sous-pas et lignes de visibilité. La liste de colliders est remplie lors de la construction du décor.
- **NavigationGrid** : grille de navigation et recherche de chemin BFS; dépend seulement d'une fonction de traversabilité.
- **zones** : correspondance entre position et zone.

## Infrastructure et orchestration

`infrastructure/environment-view.js` construit le décor Three.js, les lumières et ombres de contact. Il ne décide pas des règles de déplacement. Le contrôleur existant assemble les adaptateurs et appelle le domaine. Le HUD lit les données de la session.

## Règles de développement

- Les nouvelles règles sont en TypeScript strict, testables avec Node sans WebGL.
- Une seule source de vérité pour les pages collectées et l'état de partie.
- Ne pas ajouter de dépendance au moteur graphique dans le domaine.
- Conserver les paramètres de gameplay pendant les refactorisations.
- Privilégier les tests unitaires; conserver le smoke test navigateur pour l'intégration.
- `npm run verify` doit réussir avant une livraison.

## Étapes suivantes

1. Extraire le comportement de l'ennemi et les règles d'interaction de l'orchestration.
2. Séparer le contrôleur des entrées, l'adaptateur HUD/audio Phaser et les vues de mission Three.js.
3. Migrer les adaptateurs et l'orchestrateur vers TypeScript strict, retirer les derniers états globaux et ajouter des tests d'intégration ciblés.

Pas de framework DDD, bus d'événements ou dépôt artificiel : privilégier des frontières simples adaptées au jeu.
