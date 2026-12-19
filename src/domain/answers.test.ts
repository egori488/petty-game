import { describe, expect, it } from 'vitest';
import { isCorrectAnswer } from './answers';
import { makeChoiceTask, makeMultiTask, makeNumericTask } from '../test/fixtures';

describe('isCorrectAnswer', () => {
  const choice = makeChoiceTask({ options: ['7', '9', '10', '6'], correctAnswer: '9' });
  const numeric = makeNumericTask({ correctAnswer: 7, maxDigits: 1 });
  const multi = makeMultiTask({ options: ['аист', 'дом', 'утка', 'лес'], correctAnswers: ['аист', 'утка'] });

  it('проверяет выбор одного варианта', () => {
    expect(isCorrectAnswer(choice, '9')).toBe(true);
    expect(isCorrectAnswer(choice, '7')).toBe(false);
    expect(isCorrectAnswer(choice, 9)).toBe(false);
  });

  it('проверяет числовой ответ только числом', () => {
    expect(isCorrectAnswer(numeric, 7)).toBe(true);
    expect(isCorrectAnswer(numeric, 7.0)).toBe(true);
    expect(isCorrectAnswer(numeric, '7')).toBe(false);
    expect(isCorrectAnswer(numeric, Number.NaN)).toBe(false);
  });

  it('проверяет мультивыбор без учёта порядка и без дублей', () => {
    expect(isCorrectAnswer(multi, ['утка', 'аист'])).toBe(true);
    expect(isCorrectAnswer(multi, ['аист'])).toBe(false);
    expect(isCorrectAnswer(multi, ['аист', 'утка', 'лес'])).toBe(false);
    expect(isCorrectAnswer(multi, ['аист', 'аист'])).toBe(false);
    expect(isCorrectAnswer(multi, 'аист')).toBe(false);
  });
});
