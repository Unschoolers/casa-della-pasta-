import type { Point } from './collision-world.ts';
import type { GameSession } from './game-session.ts';

export const EXIT = { x: 11.43, z: 4, kind: 'exit' } as const;
export const PAGES = [
  { kind: 'page', x: -12.5, z: -4.4, y: 1.205, name: 'Cuisine', hint: 'Cuisine professionnelle' },
  { kind: 'page', x: -29, z: -41.75, y: 1.065, name: 'Trattoria', hint: 'Trattoria, au nord-ouest' },
  { kind: 'page', x: -10, z: 39.25, y: 1.065, name: 'Archives', hint: 'Bureau, au sud' },
] as const;
export type RecipePage = typeof PAGES[number];
export type Interaction = RecipePage | typeof EXIT;
export type InteractionResult = 'none' | 'locked' | 'escaped' | 'collected';

export function nextPage(session: GameSession) {
  return PAGES.find(page => !session.hasPage(page.name));
}

export function nearestInteraction(position: Point, session: GameSession, visible: (a: Point, b: Point) => boolean): Interaction | null {
  let nearest: Interaction | null = null, best = 2.65;
  for (const item of [...PAGES.filter(page => !session.hasPage(page.name)), EXIT]) {
    const distance = Math.hypot(item.x - position.x, item.z - position.z);
    if (distance < best && visible(position, item)) { best = distance; nearest = item; }
  }
  return nearest;
}

export function interactWith(session: GameSession, item: Interaction | null): InteractionResult {
  if (!session.isPlaying || !item) return 'none';
  if (item.kind === 'exit') return session.canEscape ? 'escaped' : 'locked';
  return session.collectPage(item.name) ? 'collected' : 'none';
}
