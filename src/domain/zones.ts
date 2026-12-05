const zones = [
  ['Trattoria & Restaurant', 'Cuisine Professionnelle', 'Salle à Manger & Bar'],
  ['Salon Familial', 'Cuisine & Réserves', 'Salle Privée'],
  ['Salon & Détente', 'Grand Hall', 'Salle à Manger'],
  ['Cellier & Chambre Froide', 'Couloir des Chambres', 'Buanderie & Réserves'],
  ['Garde-Manger & Chambres', 'Bureau & Archives', 'Laboratorio di Pasta'],
] as const;

export function zoneAt(x: number, z: number): string {
  const row = z < -30 ? 0 : z < -12 ? 1 : z < 8 ? 2 : z < 28 ? 3 : 4;
  const column = x < -18 ? 0 : x < 12 ? 1 : 2;
  return zones[row][column];
}
