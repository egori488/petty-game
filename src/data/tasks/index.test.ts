import { describe, expect, it } from 'vitest';
import { validateBank } from '../../content/validateContent';
import { ALL_TASKS, TASKS_BY_ID, TASKS_BY_SUBJECT } from './index';

describe('общий банк заданий', () => {
  it('содержит 240 валидных заданий: по 60 на предмет и 5 тем по 12', () => {
    expect(ALL_TASKS).toHaveLength(240);
    expect(validateBank(ALL_TASKS)).toEqual([]);
    expect(Object.values(TASKS_BY_SUBJECT).map(list => list.length)).toEqual([60, 60, 60, 60]);
    expect(TASKS_BY_ID.size).toBe(240);
  });

  it('все три формата ответа представлены в достаточном объёме', () => {
    const count = (format: string) => ALL_TASKS.filter(t => t.format === format).length;
    expect(count('choice')).toBe(116);
    expect(count('numeric')).toBe(68);
    expect(count('multi')).toBe(56);
  });
});
