import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  validateBank,
  validatePets,
  type ValidationIssue,
} from '../src/content/validateContent';
import { ALL_TASKS } from '../src/data/tasks/index';
import { PETS } from '../src/data/pets';
import type { PetDef } from '../src/domain/types';

const IMAGE_STATES = ['idle', 'happy'] as const;
const MIN_IMAGE_BYTES = 10_000;

function validatePetImages(pets: readonly PetDef[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  pets.forEach((pet, petIndex) => {
    for (const state of IMAGE_STATES) {
      const relativePath = pet.images[state].slice(1);
      const filePath = resolve('public', relativePath);
      const path = `pets[${petIndex}].images.${state}`;

      if (!existsSync(filePath)) {
        issues.push({
          code: 'PET_IMAGE_MISSING',
          path,
          message: `Файл «public/${relativePath}» не найден.`,
        });
        continue;
      }

      const stats = statSync(filePath);
      if (!stats.isFile() || stats.size <= MIN_IMAGE_BYTES) {
        issues.push({
          code: 'PET_IMAGE_TOO_SMALL',
          path,
          message: `Файл «public/${relativePath}» должен быть больше ${MIN_IMAGE_BYTES} байт.`,
        });
      }
    }
  });

  return issues;
}

const issues: ValidationIssue[] = [
  ...validateBank(ALL_TASKS),
  ...validatePets(PETS),
  ...validatePetImages(PETS),
];

if (issues.length === 0) {
  console.log(
    `OK: ${ALL_TASKS.length} заданий, ${PETS.length} питомцев, ${PETS.length * IMAGE_STATES.length} иллюстраций.`,
  );
  process.exitCode = 0;
} else {
  for (const issue of issues) {
    console.error(`[${issue.code}] ${issue.path}: ${issue.message}`);
  }
  process.exitCode = 1;
}
