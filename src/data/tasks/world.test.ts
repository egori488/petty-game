import { describe, expect, it } from 'vitest';
import { validateSubjectTasks } from '../../content/validateContent';
import { WORLD_TASKS } from './world';

describe('Банк: окружающий мир', () => {
  it('содержит 60 корректных заданий по 12 на тему и нужные форматы', () => {
    expect(validateSubjectTasks('world', WORLD_TASKS)).toEqual([]);
    expect(WORLD_TASKS).toHaveLength(60);
  });
});
