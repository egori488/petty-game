import { ACTIONS, type ActionId } from './types';
import type { Rng } from './rng';

export const FIRST_NEED: ActionId = 'feed';

export function pickNextNeed(recentNeeds: readonly ActionId[], rng: Rng): ActionId {
  const recentWindow = recentNeeds.slice(-4);
  let candidates = ACTIONS.filter((action) => !recentWindow.includes(action));

  if (candidates.length === 0) {
    const lastNeed = recentNeeds[recentNeeds.length - 1];
    candidates = ACTIONS.filter((action) => action !== lastNeed);
  }

  const index = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return candidates[index] as ActionId;
}
