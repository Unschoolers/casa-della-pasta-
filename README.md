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

Références pour les changements de rendu : [analyse des 100 conseils Three.js](docs/threejs-performance-reference.md) et [diagnostic des scènes lentes](docs/threejs-slow-scene-research.md). Consulter ces notes avant toute optimisation graphique.

Le profil 3D privilégie la qualité native de l'écran, l'anticrénelage, les textures 1024 et les ombres haute résolution, sans réduction automatique de qualité ni plafond arbitraire de lumières. Les niveaux lumineux ont été recalibrés pour les nouvelles unités Three.js; la validation visuelle sur un téléphone réel reste nécessaire. Le test navigateur vérifie le démarrage et les commandes, pas la direction artistique ni un parcours complet.

Les commandes clavier utilisent les événements DOM synchrones, indépendants du rendu Phaser, pour ne pas perdre les pressions rapides. Les commandes tactiles partagent les mêmes actions de jeu.

L'écran d'accueil affiche la version de `package.json` et, pour chaque build GitHub Actions, le numéro d'exécution, le numéro de tentative et les sept premiers caractères du SHA du commit construit (ex. `v0.14.0 · build 123.1 · abcdef0`). Chaque nouvelle exécution ou relance produit un identifiant différent, même si la version de publication reste identique. Vite injecte ces informations dans le HTML du build testé puis déployé, sans modifier `package.json`. Les builds locaux portent la mention `local`.

## Déploiement
GitHub Actions valide les PR et publie uniquement le build validé de main sur GitHub Pages. La source Pages doit être GitHub Actions.

La CI exécute deux jobs en parallèle : ESLint, TypeScript et tests unitaires sur `ubuntu-slim`, puis build de production et smoke test WebGL sur `ubuntu-24.04` avec Google Chrome préinstallé (aucun téléchargement de navigateur). Le déploiement sur `ubuntu-slim` dépend de la réussite des deux jobs; l'artifact déployé est exactement le build testé par le navigateur. Les deux jobs utilisent le cache npm (clé basée sur `package.json` tant que le lockfile n'est pas versionné). Les exécutions obsolètes d'une même PR sont annulées. En local, Playwright utilise toujours son Chromium par défaut; `PLAYWRIGHT_USE_SYSTEM_CHROME=1 npm run test:browser` sélectionne un Chrome déjà installé. La version de Chrome du runner peut évoluer.
