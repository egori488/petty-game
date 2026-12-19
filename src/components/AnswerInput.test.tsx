import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/types';
import { makeChoiceTask, makeMultiTask, makeNumericTask } from '../test/fixtures';
import { AnswerInput } from './AnswerInput';

function hideCorrectAnswer<T extends Task>(task: T): T {
  const field = task.format === 'multi' ? 'correctAnswers' : 'correctAnswer';
  Object.defineProperty(task, field, {
    get() {
      throw new Error(`AnswerInput не должен читать ${field}`);
    },
  });
  return task;
}

describe('AnswerInput', () => {
  it('choice: выводит варианты в порядке displayOrder, выбирает один и отправляет его метку', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const task = makeChoiceTask();
    render(<AnswerInput task={task} displayOrder={[2, 0, 3, 1]} onSubmit={onSubmit} />);

    const options = screen.getAllByRole('button', { pressed: false });
    expect(options.map((button) => button.textContent)).toEqual([
      task.options[2],
      task.options[0],
      task.options[3],
      task.options[1],
    ]);

    const submit = screen.getByRole('button', { name: 'Ответить' });
    expect(submit).toBeDisabled();

    const ten = screen.getByRole('button', { name: '10' });
    const eight = screen.getByRole('button', { name: '8' });
    await user.click(ten);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(submit).toBeEnabled();
    expect(ten).toHaveAttribute('aria-pressed', 'true');
    expect(eight).toHaveAttribute('aria-pressed', 'false');

    await user.click(eight);
    expect(ten).toHaveAttribute('aria-pressed', 'false');
    expect(eight).toHaveAttribute('aria-pressed', 'true');
    expect(submit).toBeEnabled();

    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('8');
  });

  it('choice: при пустом displayOrder варианты идут в исходном порядке', () => {
    const task = makeChoiceTask();
    render(<AnswerInput task={task} displayOrder={[]} onSubmit={vi.fn()} />);

    const options = screen.getAllByRole('button', { pressed: false });
    expect(options.map((button) => button.textContent)).toEqual(task.options);
  });

  it('numeric: вводит цифры с учётом maxDigits, стирает и отправляет число', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AnswerInput task={makeNumericTask({ maxDigits: 2 })} displayOrder={[]} onSubmit={onSubmit} />);

    const submit = screen.getByRole('button', { name: 'Ответить' });
    const erase = screen.getByRole('button', { name: 'Стереть' });
    const display = screen.getByTestId('numeric-display');

    expect(display).toHaveAttribute('aria-live', 'polite');
    expect(display).toHaveTextContent('—');
    expect(submit).toBeDisabled();
    expect(erase).toBeDisabled();

    await user.click(screen.getByRole('button', { name: '7' }));
    expect(display).toHaveTextContent('7');
    await user.click(screen.getByRole('button', { name: '3' }));
    expect(display).toHaveTextContent('73');
    expect(submit).toBeEnabled();
    expect(erase).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '5' }));
    expect(display).toHaveTextContent('73');

    await user.click(erase);
    expect(display).toHaveTextContent('7');
    await user.click(erase);
    expect(display).toHaveTextContent('—');
    expect(submit).toBeDisabled();
    expect(erase).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: '7' }));
    await user.click(screen.getByRole('button', { name: '3' }));
    await user.click(submit);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(73);
  });

  it('numeric: при maxDigits 1 вторая цифра игнорируется, ноль отправляется числом 0', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AnswerInput task={makeNumericTask({ maxDigits: 1 })} displayOrder={[]} onSubmit={onSubmit} />);

    const display = screen.getByTestId('numeric-display');
    await user.click(screen.getByRole('button', { name: '4' }));
    await user.click(screen.getByRole('button', { name: '5' }));
    expect(display).toHaveTextContent('4');

    await user.click(screen.getByRole('button', { name: 'Стереть' }));
    await user.click(screen.getByRole('button', { name: '0' }));
    expect(display).toHaveTextContent('0');

    await user.click(screen.getByRole('button', { name: 'Ответить' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(0);
  });

  it('multi: переключает выбор, блокирует отправку без выбора и отправляет массив меток', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const task = makeMultiTask();
    render(<AnswerInput task={task} displayOrder={[1, 0, 3, 2]} onSubmit={onSubmit} />);

    expect(
      screen.getAllByRole('button', { pressed: false }).map((button) => button.textContent),
    ).toEqual(['дом', 'аист', 'лес', 'утка']);

    const submit = screen.getByRole('button', { name: 'Ответить' });
    expect(submit).toBeDisabled();

    const stork = screen.getByRole('button', { name: 'аист' });
    const duck = screen.getByRole('button', { name: 'утка' });

    await user.click(stork);
    expect(stork).toHaveAttribute('aria-pressed', 'true');
    expect(submit).toBeEnabled();

    await user.click(stork);
    expect(stork).toHaveAttribute('aria-pressed', 'false');
    expect(submit).toBeDisabled();

    await user.click(stork);
    await user.click(duck);
    expect(stork).toHaveAttribute('aria-pressed', 'true');
    expect(duck).toHaveAttribute('aria-pressed', 'true');
    expect(submit).toBeEnabled();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const answer = onSubmit.mock.calls[0]?.[0];
    expect(Array.isArray(answer)).toBe(true);
    expect(answer).toHaveLength(2);
    expect(answer).toEqual(expect.arrayContaining(['аист', 'утка']));
  });

  it('во всех форматах у кнопок есть доступные имена, а у «Ответить» — type="button"', () => {
    const choice = makeChoiceTask();
    const first = render(<AnswerInput task={choice} displayOrder={[2, 0, 3, 1]} onSubmit={vi.fn()} />);
    for (const option of choice.options) {
      expect(within(first.container).getByRole('button', { name: option })).toHaveAttribute('type', 'button');
    }
    const choiceButtons = within(first.container).getAllByRole('button');
    for (const button of choiceButtons) {
      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAccessibleName();
    }
    expect(within(first.container).getByRole('button', { name: 'Ответить' })).toHaveAttribute('type', 'button');
    first.unmount();

    const multi = makeMultiTask();
    const second = render(<AnswerInput task={multi} displayOrder={[1, 0, 3, 2]} onSubmit={vi.fn()} />);
    for (const option of multi.options) {
      expect(within(second.container).getByRole('button', { name: option })).toHaveAttribute('type', 'button');
    }
    expect(within(second.container).getByRole('button', { name: 'Ответить' })).toHaveAttribute('type', 'button');
    second.unmount();

    const third = render(
      <AnswerInput task={makeNumericTask({ maxDigits: 2 })} displayOrder={[]} onSubmit={vi.fn()} />,
    );
    for (const digit of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']) {
      expect(within(third.container).getByRole('button', { name: digit })).toHaveAttribute('type', 'button');
    }
    expect(within(third.container).getByRole('button', { name: 'Стереть' })).toHaveAttribute('type', 'button');
    expect(within(third.container).getByRole('button', { name: 'Ответить' })).toHaveAttribute('type', 'button');
    for (const button of within(third.container).getAllByRole('button')) {
      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAccessibleName();
    }
    third.unmount();
  });

  it('не обращается к правильному ответу задания ни в одном формате', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    const choice = hideCorrectAnswer(makeChoiceTask());
    const first = render(<AnswerInput task={choice} displayOrder={[0, 1, 2, 3]} onSubmit={onSubmit} />);
    await user.click(within(first.container).getByRole('button', { name: '9' }));
    await user.click(within(first.container).getByRole('button', { name: 'Ответить' }));
    expect(onSubmit).toHaveBeenLastCalledWith('9');
    first.unmount();

    const numeric = hideCorrectAnswer(makeNumericTask({ maxDigits: 1 }));
    const second = render(<AnswerInput task={numeric} displayOrder={[]} onSubmit={onSubmit} />);
    await user.click(within(second.container).getByRole('button', { name: '4' }));
    await user.click(within(second.container).getByRole('button', { name: 'Ответить' }));
    expect(onSubmit).toHaveBeenLastCalledWith(4);
    second.unmount();

    const multi = hideCorrectAnswer(makeMultiTask());
    const third = render(<AnswerInput task={multi} displayOrder={[0, 1, 2, 3]} onSubmit={onSubmit} />);
    await user.click(within(third.container).getByRole('button', { name: 'аист' }));
    await user.click(within(third.container).getByRole('button', { name: 'утка' }));
    await user.click(within(third.container).getByRole('button', { name: 'Ответить' }));
    expect(onSubmit).toHaveBeenLastCalledWith(expect.arrayContaining(['аист', 'утка']));
  });
});
