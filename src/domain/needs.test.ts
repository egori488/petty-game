import { describe, expect, it } from 'vitest';
import { ACTIONS, type ActionId } from './types';
import { FIRST_NEED, pickNextNeed } from './needs';
import { createSeededRng } from './rng';

describe('потребности', () => {
  it('первая потребность — покормить', () => {
    expect(FIRST_NEED).toBe('feed');
  });

  it('не выбирает потребность из последних четырёх', () => {
    const recent: ActionId[] = ['feed', 'play', 'sleep', 'water'];
    expect(pickNextNeed(recent, () => 0)).toBe('pet');
    expect(pickNextNeed(recent, () => 0.9999)).toBe('walk');
  });

  it('за 400 выборов не повторяет потребность в окне 4 и использует все 8 действий', () => {
    const rng = createSeededRng(123);
    let recent: ActionId[] = ['feed'];
    const seen = new Set<ActionId>();
    for (let i = 0; i < 400; i++) {
      const next = pickNextNeed(recent, rng);
      expect(recent.slice(-4)).not.toContain(next);
      recent = [...recent, next].slice(-4);
      seen.add(next);
    }
    expect([...seen].sort()).toEqual([...ACTIONS].sort());
  });

  it('учитывает только последние четыре элемента длинного списка', () => {
    const recent: ActionId[] = ['feed', 'water', 'play', 'sleep', 'pet', 'toilet'];
    // последние четыре: play, sleep, pet, toilet; кандидаты по порядку ACTIONS: feed, water, groom, walk
    expect(pickNextNeed(recent, () => 0.3)).toBe('water');
  });
});
