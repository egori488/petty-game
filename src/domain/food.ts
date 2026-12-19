import type { FoodOption, PetDef } from './types';
import { shuffle, type Rng } from './rng';

export function buildFoodChoices(pet: PetDef, rng: Rng): FoodOption[] {
  const suitable = pet.foods.filter((food) => food.suitable);
  const unsuitable = pet.foods.filter((food) => !food.suitable);
  if (suitable.length < 2 || unsuitable.length < 2) {
    throw new Error('Need at least two suitable and two unsuitable foods');
  }

  const picked = [
    ...shuffle(suitable, rng).slice(0, 2),
    ...shuffle(unsuitable, rng).slice(0, 2),
  ];
  return shuffle(picked, rng);
}
