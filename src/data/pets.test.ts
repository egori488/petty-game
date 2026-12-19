import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIONS, PET_IDS } from '../domain/types';
import { validatePets } from '../content/validateContent';
import { PETS, PETS_BY_ID } from './pets';

describe('питомцы', () => {
  it('шесть питомцев проходят валидатор', () => {
    expect(validatePets(PETS)).toEqual([]);
    expect(PETS.map(p => p.id)).toEqual([...PET_IDS]);
  });

  it('у каждого питомца есть фразы для всех 8 действий и корма 3/3', () => {
    for (const pet of PETS) {
      for (const action of ACTIONS) {
        expect(pet.needPhrases[action].trim().length).toBeGreaterThan(0);
        expect(pet.donePhrases[action].trim().length).toBeGreaterThan(0);
      }
      expect(pet.foods.filter(f => f.suitable)).toHaveLength(3);
      expect(pet.foods.filter(f => !f.suitable)).toHaveLength(3);
      expect(PETS_BY_ID[pet.id]).toBe(pet);
    }
  });

  it('все 12 иллюстраций существуют и весят больше 10 КБ', () => {
    for (const pet of PETS) {
      for (const state of ['idle', 'happy'] as const) {
        const file = resolve('public', pet.images[state].replace(/^\//, ''));
        expect(existsSync(file), file).toBe(true);
        expect(statSync(file).size).toBeGreaterThan(10_000);
      }
    }
  });
});
