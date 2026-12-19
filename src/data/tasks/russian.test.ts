import { describe, expect, it } from 'vitest';
import { validateSubjectTasks } from '../../content/validateContent';
import { RUSSIAN_TASKS } from './russian';

describe('Банк: русский язык', () => {
  it('содержит 60 корректных заданий по 12 на тему и нужные форматы', () => {
    expect(validateSubjectTasks('russian', RUSSIAN_TASKS)).toEqual([]);
    expect(RUSSIAN_TASKS).toHaveLength(60);
  });
});
