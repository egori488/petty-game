import { describe, expect, it } from 'vitest';
import { buildFoodChoices } from './food';
import { createSeededRng } from './rng';
import { makePet } from '../test/fixtures';

describe('buildFoodChoices', () => {
  it('возвращает 4 уникальные карточки: 2 подходящих и 2 неподходящих', () => {
    const pet = makePet();
    for (let seed = 1; seed <= 30; seed++) {
      const choices = buildFoodChoices(pet, createSeededRng(seed));
      expect(choices).toHaveLength(4);
      expect(new Set(choices.map(f => f.id)).size).toBe(4);
      expect(choices.filter(f => f.suitable)).toHaveLength(2);
      expect(choices.filter(f => !f.suitable)).toHaveLength(2);
      expect(choices.every(f => pet.foods.some(pf => pf.id === f.id))).toBe(true);
    }
  });

  it('детерминирован для одного seed и не мутирует foods питомца', () => {
    const pet = makePet();
    const before = structuredClone(pet.foods);
    const a = buildFoodChoices(pet, createSeededRng(5));
    const b = buildFoodChoices(pet, createSeededRng(5));
    expect(a.map(f => f.id)).toEqual(b.map(f => f.id));
    expect(pet.foods).toEqual(before);
  });

  it('бросает ошибку, если у питомца меньше двух подходящих или неподходящих кормов', () => {
    const pet = makePet({ foods: makePet().foods.filter(f => f.suitable).slice(0, 1) });
    expect(() => buildFoodChoices(pet, createSeededRng(1))).toThrow();
  });
});
