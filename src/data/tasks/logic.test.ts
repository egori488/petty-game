import { describe, expect, it } from 'vitest';
import { validateSubjectTasks } from '../../content/validateContent';
import { LOGIC_TASKS } from './logic';

describe('Банк: логика', () => {
  it('содержит 60 корректных заданий по 12 на тему и нужные форматы', () => {
    expect(validateSubjectTasks('logic', LOGIC_TASKS)).toEqual([]);
    expect(LOGIC_TASKS).toHaveLength(60);
  });
});
