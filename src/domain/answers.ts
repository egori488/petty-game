import type { AnswerValue, Task } from './types';

export function isCorrectAnswer(task: Task, answer: AnswerValue): boolean {
  switch (task.format) {
    case 'choice':
      return typeof answer === 'string' && answer === task.correctAnswer;
    case 'numeric':
      return typeof answer === 'number' && Number.isFinite(answer) && answer === task.correctAnswer;
    case 'multi': {
      if (!Array.isArray(answer)) {
        return false;
      }
      const unique = new Set(answer);
      if (unique.size !== answer.length || answer.length !== task.correctAnswers.length) {
        return false;
      }
      return answer.every((item) => task.correctAnswers.includes(item));
    }
  }
}
