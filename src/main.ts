import { init } from './game.ts';

try {
  init();
} catch (error) {
  console.error(error);
  document.getElementById('intro')!.textContent = 'Impossible de démarrer le jeu. Vérifie la compatibilité WebGL 2 du navigateur.';
  const button = document.getElementById('start-btn') as HTMLButtonElement;
  button.textContent = 'INDISPONIBLE';
  button.disabled = true;
}
