# Recherche complémentaire — diagnostic des scènes Three.js lentes

## Source demandée

- [Why is my Three.js scene slow?](https://threejsresources.com/blog/why-is-my-three-js-scene-slow)
- Statut au 5 décembre 2026 : contenu inaccessible via les outils de consultation, y compris les variantes avec www et slash final. Recherche du lien exact sans résultat.
- Le lien est conservé pour consultation ultérieure. Aucune affirmation ci-dessous n'est attribuée à cet article non lu.

Voir également [l'analyse des 100 conseils Utsubo](threejs-performance-reference.md).

## Sources complémentaires effectivement consultées

1. Peter Csipkay, [WebGL Explained](https://threejsresources.com/webgl), même éditeur que le lien demandé, vérifié le 31 août 2026, Three.js 0.181.1. La soumission CPU, le coût des fragments, les textures résidentes et les transparences méritent un profilage séparé. Le passage à WebGPU ne remplace pas l'optimisation des assets.
2. 3D Asset, [Why your three.js scene freezes: shader recompilation and light count](https://3d-asset.com/guides/threejs-shader-recompilation-light-count/), 5 novembre 2026. Expérience sur r180, Chrome/ANGLE et RTX 4060 Laptop : masquer une lumière a ajouté 48 programmes et coûté environ 4,8 s; annuler son intensité n'a ajouté aucun programme. Les mesures de rendu incluent une lecture GPU synchronisante : elles ne sont pas directement comparables à notre cadence de frames. Une configuration constante a un coût par fragment même quand ses lumières sont éteintes.
3. [Documentation WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html). Le renderer exige WebGL 2; les erreurs de compilation ou de liaison empêchent l'affichage des matériaux concernés. Garder le diagnostic actif pendant le développement.

## Analyse originale appliquée à Casa della Pasta

### P0 : tester la stabilité structurelle des lumières

Le code vérifié dans src/game.ts affecte light.visible à partir de createLightVisibility(camera) dans updateLighting. Cette sélection varie avec la pose du joueur. La recherche complémentaire donne une hypothèse très précise à tester : la modification du nombre de lumières et d'ombres entraîne des variantes de programmes différentes. La compilation froide peut bloquer même sur un GPU puissant. Les rapports historiques concordent avec cette hypothèse, mais ne démontrent pas que chaque stall a cette origine.

Ne pas simplement remplacer visible=false par intensity=0 sur toutes les lumières du restaurant : cela pourrait conserver un nombre excessif de samplers et augmenter le coût permanent. Ne pas remplacer non plus l'intensité calculée des pannes par une valeur fixe.

Proposer une expérience isolée sur deux pièces et un passage, avec le même ensemble valide de lumières et d'ombres conservé de part et d'autre. Comparer la sélection variable à une structure stable et des intensités pilotées par données. Mesurer avant toute généralisation. Si le nombre de contributions utiles dépasse la capacité d'une variante, évaluer une partition par surface ou un atlas d'ombres; aucun plafond arbitraire ne doit éteindre les contributions visibles.

### Distinguer les causes au lieu d'optimiser au hasard

| Hypothèse | Mesure / test discriminant |
|---|---|
| Compilation de variantes | Nouveaux identifiants de programmes et signature des compteurs de lumières/ombres; capture Chrome des appels de compilation, liaison et attente pilote. |
| Allocation GPU à froid | Compteurs de textures et buffers, première utilisation d'ombres; recherche de transferts dans la trace. |
| Coût CPU des portails | Durée de portalVisibility et lightSelectionAndFaults, nombre de polygones et intersections de la PR #20. |
| Coût de dessin | Appels par passe, CPU de soumission, triangles et fragmentation spatiale des lots. |
| Coût par pixel | Comparaison diagnostique temporaire de résolution ou d'effets à pose constante; aucune modification permanente de qualité. |
| Pression mémoire | Évolution des ressources après un parcours répété, estimation des octets par format et taille, événements de perte du contexte. |
| Logiciel / mauvais adaptateur | Identifier le renderer effectif; ne pas utiliser la CI logicielle comme benchmark RTX/Adreno. |

### Protocole de reproduction

Sur le même build, enregistrer à froid puis à chaud le franchissement d'une même porte, suivi d'une rotation dans chaque pièce. Garder la torche et les paramètres de rendu identiques. Utiliser F9 lors d'une anomalie et F8 pour exporter le traceur de la PR #20. Comparer le numéro de frame, l'identifiant de pièce, les signatures lumineuses, les ombres en attente et les temps CPU/GPU. Si nécessaire, capturer la même transition dans Chrome Performance.

Le chronométrage GPU est facultatif et asynchrone. Ne pas ajouter de readPixels, gl.finish ou de requêtes synchrones répétées au rendu de production pour imiter les mesures d'un article. Ne pas confondre le nombre de programmes, le temps CPU de renderer.render et une durée de compilation directement mesurée.

## Décisions proposées et limites

- Stabiliser d'abord le pipeline lumineux, en respectant les limites fragment et les contributions de la torche, des bougies et des luminaires défectueux.
- Conserver le batching et les textures partagées existants; les évaluer séparément si le profil le justifie.
- La première expérience est une comparaison mesurable, pas une nouvelle migration générale.
- Le résultat publié concerne r180, pas une validation du comportement interne r187 ni un benchmark de notre jeu.
- L'article demandé demeure non consulté. Cette note ne doit pas être utilisée comme résumé de cet article.
