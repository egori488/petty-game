import { describe, expect, it } from 'vitest';
import { validateSubjectTasks } from '../../content/validateContent';
import { MATH_TASKS } from './math';

describe('Банк: математика', () => {
  it('содержит 60 корректных заданий по 12 на тему и нужные форматы', () => {
    expect(validateSubjectTasks('math', MATH_TASKS)).toEqual([]);
    expect(MATH_TASKS).toHaveLength(60);
  });
});
