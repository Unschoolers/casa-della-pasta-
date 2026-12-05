# La Casa della Pasta — La dernière recette

Survival horror 3D à la première personne, pour mobile et PC.

## Développement
Node.js 24. `npm install`, puis `npm run dev`. Pour vérifier localement : `npm run verify` (ESLint, TypeScript, tests unitaires et build), puis `npx playwright install chromium`, `npm run test:browser`.

ESLint couvre les sources JavaScript et TypeScript, les tests et les fichiers de configuration. Les avertissements et erreurs bloquent la CI. Utilise `npm run lint` pour une vérification rapide.

## Architecture
- Phaser 4.2.1 : boucle de jeu, HUD WebGL, événements, audio et animations d'interface.
- Three.js r187 : scène et rendu 3D WebGL 2, éclairage et matériaux.
- Vite : assemblage des modules et dépendances locales; base relative pour GitHub Pages.
- TypeScript strict pour toutes les sources : domaine, orchestration et adaptateurs Three.js, Phaser et DOM.

Voir [l'architecture et les étapes de migration](docs/architecture.md).

Les niveaux lumineux ont été recalibrés pour les nouvelles unités Three.js; la validation visuelle sur un téléphone réel reste nécessaire. Le test navigateur vérifie le démarrage et les commandes, pas la direction artistique ni un parcours complet.

Les commandes clavier utilisent les événements DOM synchrones, indépendants du rendu Phaser, pour ne pas perdre les pressions rapides. Les commandes tactiles partagent les mêmes actions de jeu.

Le numéro de version affiché sur l'écran d'accueil provient de `package.json`, injecté par Vite au démarrage du serveur de développement et lors du build.

## Déploiement
GitHub Actions valide les PR et publie uniquement le build validé de main sur GitHub Pages. La source Pages doit être GitHub Actions.

La CI utilise le cache npm (clé basée sur `package.json` tant que le lockfile n'est pas versionné), utilise Google Chrome préinstallé sur le runner Ubuntu pour le smoke test (sans téléchargement de navigateur ni installation de bibliothèques système) et annule les exécutions obsolètes d'une même PR. Le navigateur local reste celui fourni par Playwright par défaut; `PLAYWRIGHT_USE_SYSTEM_CHROME=1 npm run test:browser` utilise un Chrome déjà installé. La version de Chrome du runner peut évoluer avec son image. Les mêmes contrôles restent obligatoires; l'artifact Pages est préparé directement après validation sur main.
