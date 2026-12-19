import { useMemo, useReducer, useRef } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PETS_BY_ID } from '../data/pets';
import { createSeededRng, type Rng } from '../domain/rng';
import {
  createInitialState,
  reduceGame,
  type GameAction,
  type GameContext,
  type GameState,
} from '../domain/session';
import { SUBJECTS, type Task, type TaskBank } from '../domain/types';
import { makeBank, makeChoiceTask, makeNumericTask } from '../test/fixtures';
import { HintPanel } from './HintPanel';
import { TaskCard, type TaskCardProps } from './TaskCard';

function hideCorrectAnswer<T extends Task>(task: T): T {
  const field = task.format === 'multi' ? 'correctAnswers' : 'correctAnswer';
  Object.defineProperty(task, field, {
    get() {
      throw new Error(`Карточка задания не должна читать ${field}`);
    },
  });
  return task;
}

function makeCardProps(overrides: Partial<TaskCardProps> = {}): TaskCardProps {
  return {
    task: makeChoiceTask(),
    displayOrder: [0, 1, 2, 3],
    feedback: 'none',
    wrongAttempts: 0,
    canSpeak: false,
    speak: vi.fn(),
    onSubmit: vi.fn(),
    onShowHint: vi.fn(),
    onRetryWithoutHint: vi.fn(),
    onRetryAfterHint: vi.fn(),
    ...overrides,
  };
}

function renderCard(overrides: Partial<TaskCardProps> = {}) {
  const props = makeCardProps(overrides);
  return { props, ...render(<TaskCard {...props} />) };
}

describe('TaskCard', () => {
  it('показывает предмет, тему и текст задания в модальном диалоге с атрибутами карточки', () => {
    const task = makeChoiceTask({ topic: 'Сложение и вычитание' });
    renderCard({ task });

    const card = screen.getByTestId('task-card');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBe(card);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'task-prompt');
    expect(dialog).toHaveAttribute('data-task-id', task.id);
    expect(dialog).toHaveAttribute('data-subject', task.subject);
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(dialog).toHaveAccessibleName(task.prompt);
    expect(dialog).toHaveFocus();

    expect(within(dialog).getByText('Математика')).toBeInTheDocument();
    expect(within(dialog).getByText(task.topic)).toBeInTheDocument();
    const heading = within(dialog).getByRole('heading', { level: 2, name: task.prompt });
    expect(heading).toHaveAttribute('id', 'task-prompt');
  });

  it('фокусирует карточку при монтировании и смене task.id, не перехватывая фокус при прочих ререндерах', () => {
    const outside = document.createElement('button');
    outside.type = 'button';
    outside.textContent = 'Снаружи';
    document.body.appendChild(outside);

    try {
      const task = makeChoiceTask();
      const { props, rerender } = renderCard({ task });
      expect(screen.getByTestId('task-card')).toHaveFocus();

      outside.focus();
      expect(outside).toHaveFocus();

      rerender(<TaskCard {...props} feedback="wrong" wrongAttempts={1} />);
      expect(screen.getByTestId('task-card')).not.toHaveFocus();
      expect(outside).toHaveFocus();

      const nextTask = makeChoiceTask({ id: 'math-003', prompt: 'Сколько будет 2 + 2?' });
      rerender(<TaskCard {...props} task={nextTask} />);
      expect(screen.getByTestId('task-card')).toHaveFocus();
    } finally {
      outside.remove();
    }
  });

  it('переводит фокус на предложение помощи после ошибки, на подсказку после «Объясни» и на поле ответа после повтора', () => {
    const task = makeChoiceTask();
    const { props, rerender } = renderCard({ task });

    const option = screen.getByRole('button', { name: task.correctAnswer });
    option.focus();
    expect(option).toHaveFocus();

    // После отправки неверного ответа сфокусированная кнопка исчезает из DOM.
    rerender(<TaskCard {...props} feedback="wrong" wrongAttempts={1} />);
    expect(screen.queryByRole('button', { name: task.correctAnswer })).not.toBeInTheDocument();
    expect(screen.getByTestId('task-wrong')).toHaveFocus();

    rerender(<TaskCard {...props} feedback="hint" wrongAttempts={1} />);
    expect(screen.getByTestId('hint-panel')).toHaveFocus();
    expect(screen.getByRole('region', { name: 'Как решать' })).toBe(screen.getByTestId('hint-panel'));

    rerender(<TaskCard {...props} feedback="none" wrongAttempts={1} />);
    const optionGroup = screen.getByRole('group', { name: 'Варианты ответа' });
    expect(within(optionGroup).getAllByRole('button')[0]).toHaveFocus();
    expect(screen.getByTestId('task-card')).not.toHaveFocus();
  });

  it('после ошибки, подсказки и повтора с цифровой клавиатурой фокусирует первую цифру', () => {
    const task = makeNumericTask();
    const { props, rerender } = renderCard({ task });

    screen.getByRole('button', { name: '4' }).focus();
    rerender(<TaskCard {...props} feedback="wrong" wrongAttempts={1} />);
    expect(screen.getByTestId('task-wrong')).toHaveFocus();

    rerender(<TaskCard {...props} feedback="hint" wrongAttempts={1} />);
    expect(screen.getByTestId('hint-panel')).toHaveFocus();

    rerender(<TaskCard {...props} feedback="none" wrongAttempts={1} />);
    expect(screen.getByRole('button', { name: '1' })).toHaveFocus();
  });

  it('удерживает фокус внутри карточки Tab и Shift+Tab и пропускает недоступные кнопки', async () => {
    const user = userEvent.setup();
    const task = makeChoiceTask();
    renderCard({ task });

    const card = screen.getByTestId('task-card');
    expect(card).toHaveFocus();
    const optionButtons = within(screen.getByRole('group', { name: 'Варианты ответа' })).getAllByRole(
      'button',
    );
    const submit = screen.getByRole('button', { name: 'Ответить' });
    expect(submit).toBeDisabled();

    await user.tab();
    expect(optionButtons[0]).toHaveFocus();
    for (let index = 1; index < optionButtons.length; index += 1) {
      await user.tab();
      expect(optionButtons[index]).toHaveFocus();
    }
    expect(submit).not.toHaveFocus();

    // С последнего варианта Tab возвращает фокус на первый, а не выпускает наружу.
    await user.tab();
    expect(optionButtons[0]).toHaveFocus();
    // С первого Shift+Tab возвращает фокус на последний.
    await user.tab({ shift: true });
    expect(optionButtons[optionButtons.length - 1]).toHaveFocus();
  });

  it('после ошибки удерживает Tab между кнопками предложения помощи', async () => {
    const user = userEvent.setup();
    const task = makeChoiceTask();
    const { props, rerender } = renderCard({ task });

    const option = screen.getByRole('button', { name: task.correctAnswer });
    option.focus();
    rerender(<TaskCard {...props} feedback="wrong" wrongAttempts={1} />);
    expect(screen.getByTestId('task-wrong')).toHaveFocus();

    const showHint = screen.getByRole('button', { name: 'Объясни' });
    const retry = screen.getByRole('button', { name: 'Попробую сам' });

    await user.tab();
    expect(showHint).toHaveFocus();
    await user.tab();
    expect(retry).toHaveFocus();
    await user.tab();
    expect(showHint).toHaveFocus();
    await user.tab({ shift: true });
    expect(retry).toHaveFocus();
  });

  it('возвращает фокус на элемент, активный до открытия карточки, после её закрытия', () => {
    const outside = document.createElement('button');
    outside.type = 'button';
    outside.textContent = 'Снаружи';
    document.body.appendChild(outside);

    try {
      outside.focus();
      expect(outside).toHaveFocus();
      const { unmount } = renderCard();
      expect(screen.getByTestId('task-card')).toHaveFocus();

      unmount();
      expect(outside).toHaveFocus();
    } finally {
      outside.remove();
    }
  });

  it('canSpeak=true: один раз озвучивает task.speech, не повторяет при ререндере и повторяет по кнопке', async () => {
    const user = userEvent.setup();
    const speak = vi.fn();
    const task = makeChoiceTask({ speech: 'Сколько будет четыре плюс пять?' });
    const { props, rerender } = renderCard({ task, canSpeak: true, speak });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Сколько будет четыре плюс пять?');

    rerender(<TaskCard {...props} />);
    expect(speak).toHaveBeenCalledTimes(1);

    const speakAgain = vi.fn();
    rerender(<TaskCard {...props} speak={speakAgain} />);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speakAgain).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Прослушать задание' }));
    expect(speakAgain).toHaveBeenCalledTimes(1);
    expect(speakAgain).toHaveBeenCalledWith('Сколько будет четыре плюс пять?');
  });

  it('без task.speech озвучивает prompt', () => {
    const speak = vi.fn();
    const task = makeChoiceTask();
    expect(task.speech).toBeUndefined();
    renderCard({ task, canSpeak: true, speak });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith(task.prompt);
  });

  it('canSpeak=false: нет автоозвучки и кнопки прослушивания; при включении озвучки говорит один раз', () => {
    const speak = vi.fn();
    const task = makeChoiceTask({ speech: 'Сколько будет четыре плюс пять?' });
    const { props, rerender } = renderCard({ task, canSpeak: false, speak });

    expect(speak).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Прослушать задание' })).not.toBeInTheDocument();

    rerender(<TaskCard {...props} canSpeak />);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Сколько будет четыре плюс пять?');
    expect(screen.getByRole('button', { name: 'Прослушать задание' })).toBeInTheDocument();

    rerender(<TaskCard {...props} canSpeak />);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('при смене task.id озвучивает новое задание', () => {
    const speak = vi.fn();
    const first = makeChoiceTask();
    const second = makeChoiceTask({ id: 'math-005', prompt: 'Сколько будет 3 + 3?' });
    const { props, rerender } = renderCard({ task: first, canSpeak: true, speak });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith(first.prompt);

    rerender(<TaskCard {...props} task={second} />);
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak).toHaveBeenLastCalledWith(second.prompt);
  });

  it('feedback=none: показывает AnswerInput и не показывает предложение помощи', () => {
    renderCard({ feedback: 'none' });

    expect(screen.getByRole('button', { name: 'Ответить' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '8' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Объясни' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Попробую сам' })).not.toBeInTheDocument();
    expect(screen.queryByText('Почти! Это не совсем то.')).not.toBeInTheDocument();
  });

  it('feedback=wrong: скрывает AnswerInput, показывает мягкое предложение помощи и вызывает колбэки', async () => {
    const user = userEvent.setup();
    const onShowHint = vi.fn();
    const onRetryWithoutHint = vi.fn();
    renderCard({ feedback: 'wrong', wrongAttempts: 1, onShowHint, onRetryWithoutHint });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '8' })).not.toBeInTheDocument();

    expect(screen.getByText('Почти! Это не совсем то.')).toBeInTheDocument();
    expect(screen.getByText('Хочешь, объясню, как решать?')).toBeInTheDocument();
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Почти! Это не совсем то.');
    expect(status).toHaveTextContent('Хочешь, объясню, как решать?');

    await user.click(screen.getByRole('button', { name: 'Объясни' }));
    expect(onShowHint).toHaveBeenCalledTimes(1);
    expect(onRetryWithoutHint).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Попробую сам' }));
    expect(onRetryWithoutHint).toHaveBeenCalledTimes(1);
    expect(onShowHint).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('feedback=hint: показывает HintPanel, скрывает AnswerInput, не раскрывает ответ и вызывает onRetryAfterHint', async () => {
    const user = userEvent.setup();
    const onRetryAfterHint = vi.fn();
    const task = hideCorrectAnswer(makeChoiceTask());
    renderCard({ task, feedback: 'hint', wrongAttempts: 1, onRetryAfterHint });

    expect(screen.getByRole('dialog')).toBe(screen.getByTestId('task-card'));
    expect(screen.getByRole('heading', { name: 'Как решать' })).toBeInTheDocument();
    expect(screen.getByText(task.hint.rule)).toBeInTheDocument();
    expect(screen.getByText(task.hint.example)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Понятно, попробовать снова' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Объясни' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Попробую сам' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '9' })).not.toBeInTheDocument();
    expect(screen.queryByText('9')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Понятно, попробовать снова' }));
    expect(onRetryAfterHint).toHaveBeenCalledTimes(1);
  });

  it('feedback=hint при canSpeak=true: озвучивает только подсказку, не повторяя задание', () => {
    const speak = vi.fn();
    const task = makeChoiceTask({ speech: 'Сколько будет четыре плюс пять?' });
    const { props, rerender } = renderCard({ task, canSpeak: true, speak });
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Сколько будет четыре плюс пять?');

    rerender(<TaskCard {...props} feedback="hint" wrongAttempts={1} />);
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak).toHaveBeenLastCalledWith(`${task.hint.rule} ${task.hint.example}`);

    rerender(<TaskCard {...props} feedback="hint" wrongAttempts={1} />);
    expect(speak).toHaveBeenCalledTimes(2);
  });
});

describe('HintPanel', () => {
  it('canSpeak=true: один раз озвучивает правило и пример, повторяет по кнопке и вызывает onRetry', async () => {
    const user = userEvent.setup();
    const speak = vi.fn();
    const onRetry = vi.fn();
    const task = makeChoiceTask();
    const hintText = `${task.hint.rule} ${task.hint.example}`;

    const { rerender } = render(<HintPanel task={task} canSpeak speak={speak} onRetry={onRetry} />);

    const region = screen.getByRole('region', { name: 'Как решать' });
    expect(region).toBeInTheDocument();
    expect(within(region).getByRole('heading', { name: 'Как решать' })).toBeInTheDocument();
    expect(within(region).getByText(task.hint.rule)).toBeInTheDocument();
    expect(within(region).getByText(task.hint.example)).toBeInTheDocument();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith(hintText);

    rerender(<HintPanel task={task} canSpeak speak={speak} onRetry={onRetry} />);
    expect(speak).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Прослушать подсказку' }));
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak).toHaveBeenLastCalledWith(hintText);

    await user.click(screen.getByRole('button', { name: 'Понятно, попробовать снова' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('canSpeak=false: не вызывает speak и не показывает кнопку прослушивания', () => {
    const speak = vi.fn();
    const task = makeChoiceTask();
    render(<HintPanel task={task} canSpeak={false} speak={speak} onRetry={vi.fn()} />);

    expect(speak).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Прослушать подсказку' })).not.toBeInTheDocument();
    expect(screen.getByText(task.hint.rule)).toBeInTheDocument();
    expect(screen.getByText(task.hint.example)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Понятно, попробовать снова' })).toBeInTheDocument();
  });

  it('при смене task.id озвучивает подсказку новой задачи', () => {
    const speak = vi.fn();
    const first = makeChoiceTask();
    const second = makeChoiceTask({
      id: 'math-010',
      hint: {
        rule: 'Сначала посчитай десятки, потом единицы.',
        example: 'Например, 10 + 3 = 13.',
      },
    });
    const { rerender } = render(<HintPanel task={first} canSpeak speak={speak} onRetry={vi.fn()} />);
    expect(speak).toHaveBeenCalledTimes(1);

    rerender(<HintPanel task={second} canSpeak speak={speak} onRetry={vi.fn()} />);
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak).toHaveBeenLastCalledWith(`${second.hint.rule} ${second.hint.example}`);
  });

  it('не обращается к правильному ответу задания', () => {
    const task = hideCorrectAnswer(makeChoiceTask());
    expect(() =>
      render(<HintPanel task={task} canSpeak={false} speak={vi.fn()} onRetry={vi.fn()} />),
    ).not.toThrow();
    expect(screen.getByText(task.hint.rule)).toBeInTheDocument();
  });
});

function GameHarness({
  bank,
  seed,
  speak,
}: {
  bank: TaskBank;
  seed: number;
  speak: (text: string) => void;
}) {
  const rngRef = useRef<Rng>(createSeededRng(seed));
  const ctx = useMemo<GameContext>(() => {
    const tasksById = new Map<string, Task>();
    for (const subject of SUBJECTS) {
      for (const task of bank[subject]) {
        tasksById.set(task.id, task);
      }
    }
    return { bank, tasksById, petsById: PETS_BY_ID, rng: rngRef.current };
  }, [bank]);

  const [state, dispatch] = useReducer(
    (current: GameState, action: GameAction) => reduceGame(current, action, ctx),
    undefined,
    createInitialState,
  );

  const task = state.currentTaskId === null ? undefined : ctx.tasksById.get(state.currentTaskId);
  const pet = state.selectedPetId === null ? undefined : PETS_BY_ID[state.selectedPetId];

  return (
    <div>
      <div
        data-testid="game-state"
        data-phase={state.phase}
        data-stars={state.stars}
        data-task-id={state.currentTaskId ?? ''}
        data-display-order={state.displayOrder.join(',')}
        data-wrong-attempts={state.wrongAttempts}
        data-feedback={state.taskFeedback}
      />
      {state.selectedPetId === null && (
        <button type="button" onClick={() => dispatch({ type: 'SELECT_PET', petId: 'cat' })}>
          Выбрать питомца
        </button>
      )}
      {state.phase === 'idle' && state.activeNeed === 'feed' && (
        <button type="button" onClick={() => dispatch({ type: 'SELECT_ACTION', action: 'feed' })}>
          Покормить
        </button>
      )}
      {state.phase === 'choose-food' && state.chooseFood !== null && pet !== undefined && (
        <div data-testid="food-choices">
          {state.chooseFood.choices.map((foodId) => {
            const food = pet.foods.find((item) => item.id === foodId);
            if (food === undefined) {
              return null;
            }
            return (
              <button
                key={foodId}
                type="button"
                data-suitable={food.suitable ? 'true' : 'false'}
                onClick={() => dispatch({ type: 'PICK_FOOD', foodId })}
              >
                {food.label}
              </button>
            );
          })}
        </div>
      )}
      {state.phase === 'task' && task !== undefined && (
        <TaskCard
          task={task}
          displayOrder={state.displayOrder}
          feedback={state.taskFeedback}
          wrongAttempts={state.wrongAttempts}
          canSpeak={false}
          speak={speak}
          onSubmit={(answer) => dispatch({ type: 'SUBMIT_ANSWER', answer })}
          onShowHint={() => dispatch({ type: 'SHOW_HINT' })}
          onRetryWithoutHint={() => dispatch({ type: 'RETRY_WITHOUT_HINT' })}
          onRetryAfterHint={() => dispatch({ type: 'RETRY_AFTER_HINT' })}
        />
      )}
      {state.phase === 'reaction' && <p>Питомец доволен! Звёзд: {state.stars}</p>}
    </div>
  );
}

describe('TaskCard с реальным редьюсером', () => {
  it('ошибка → подсказка → повтор с перемешанными вариантами → верный ответ даёт реакцию и одну звезду', async () => {
    const user = userEvent.setup();
    const bank = makeBank(2);
    const speak = vi.fn();
    render(<GameHarness bank={bank} seed={7} speak={speak} />);

    const gameState = () => screen.getByTestId('game-state');

    await user.click(screen.getByRole('button', { name: 'Выбрать питомца' }));
    await user.click(screen.getByRole('button', { name: 'Покормить' }));

    const foodChoices = within(screen.getByTestId('food-choices')).getAllByRole('button');
    const suitable = foodChoices.find((button) => button.getAttribute('data-suitable') === 'true');
    expect(suitable).toBeDefined();
    await user.click(suitable as HTMLElement);

    expect(gameState()).toHaveAttribute('data-phase', 'task');
    const card = screen.getByTestId('task-card');
    const taskId = card.getAttribute('data-task-id');
    expect(taskId).not.toBeNull();
    const orderBefore = gameState().getAttribute('data-display-order');
    expect(orderBefore).not.toBe('');

    // Неверный ответ: в банке makeBank верный вариант «да», выбираем «нет».
    await user.click(within(card).getByRole('button', { name: 'нет' }));
    await user.click(within(card).getByRole('button', { name: 'Ответить' }));

    expect(gameState()).toHaveAttribute('data-phase', 'task');
    expect(gameState()).toHaveAttribute('data-feedback', 'wrong');
    expect(gameState()).toHaveAttribute('data-wrong-attempts', '1');
    expect(screen.getByTestId('task-card')).toHaveAttribute('data-task-id', taskId);
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();
    expect(screen.getByText('Почти! Это не совсем то.')).toBeInTheDocument();
    expect(screen.getByText('Хочешь, объясню, как решать?')).toBeInTheDocument();

    // Подсказка.
    await user.click(screen.getByRole('button', { name: 'Объясни' }));
    expect(gameState()).toHaveAttribute('data-feedback', 'hint');
    expect(screen.getByTestId('task-card')).toHaveAttribute('data-task-id', taskId);
    expect(screen.getByRole('heading', { name: 'Как решать' })).toBeInTheDocument();
    expect(
      screen.getByText('Прочитай задание внимательно и выбери один подходящий вариант.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();

    // «Понятно, попробовать снова»: та же задача, варианты перемешаны, черновик очищен.
    await user.click(screen.getByRole('button', { name: 'Понятно, попробовать снова' }));
    expect(gameState()).toHaveAttribute('data-feedback', 'none');
    expect(gameState()).toHaveAttribute('data-wrong-attempts', '1');
    const cardAfterRetry = screen.getByTestId('task-card');
    expect(cardAfterRetry).toHaveAttribute('data-task-id', taskId);
    const orderAfter = gameState().getAttribute('data-display-order');
    expect(orderAfter).not.toBe(orderBefore);
    expect(within(cardAfterRetry).getByRole('button', { name: 'Ответить' })).toBeDisabled();
    expect(within(cardAfterRetry).getByRole('button', { name: 'да' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(cardAfterRetry).getByRole('button', { name: 'нет' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // Верный ответ.
    await user.click(within(cardAfterRetry).getByRole('button', { name: 'да' }));
    await user.click(within(cardAfterRetry).getByRole('button', { name: 'Ответить' }));

    expect(gameState()).toHaveAttribute('data-phase', 'reaction');
    expect(gameState()).toHaveAttribute('data-stars', '1');
    expect(screen.queryByTestId('task-card')).not.toBeInTheDocument();
    expect(screen.getByText('Питомец доволен! Звёзд: 1')).toBeInTheDocument();
  });
});
