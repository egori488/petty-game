import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import { STORAGE_KEY } from './domain/persistence';
import { createSeededRng } from './domain/rng';
import type { ActionId, FoodOption, PetDef, Task, TaskBank } from './domain/types';
import type { SpeechService } from './speech/speech';
import { makeBank, makeSixPets } from './test/fixtures';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function makeFakeSpeech(supported = true) {
  return {
    supported,
    speak: vi.fn<(text: string) => void>(),
    cancel: vi.fn<() => void>(),
  };
}

interface AppDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  bank: TaskBank;
  pets: PetDef[];
  rng: () => number;
  speech: SpeechService;
}

function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    storage: overrides.storage === undefined ? memoryStorage() : overrides.storage,
    bank: overrides.bank ?? makeBank(2),
    pets: overrides.pets ?? makeSixPets(),
    rng: overrides.rng ?? createSeededRng(2026),
    speech: overrides.speech ?? makeFakeSpeech(),
  };
}

function findTask(bank: TaskBank, taskId: string): Task {
  for (const tasks of Object.values(bank)) {
    const found = tasks.find((task) => task.id === taskId);
    if (found) {
      return found;
    }
  }
  throw new Error(`Задание ${taskId} не найдено`);
}

function getActionButton(need: ActionId): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(`button[data-action="${need}"]`);
  if (!button) {
    throw new Error(`Не найдена кнопка действия ${need}`);
  }
  return button;
}

async function pickShownFood(
  user: UserEvent,
  pet: PetDef,
  suitable: boolean,
): Promise<FoodOption> {
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('button[data-food-id]'),
  );
  expect(buttons).toHaveLength(4);
  for (const button of buttons) {
    const food = pet.foods.find((item) => item.id === button.dataset.foodId);
    if (food && food.suitable === suitable) {
      await user.click(button);
      return food;
    }
  }
  throw new Error(`Не найден показанный корм suitable=${String(suitable)}`);
}

async function startGame(user: UserEvent, petName = 'Барсик'): Promise<void> {
  await user.click(screen.getByRole('button', { name: new RegExp(petName) }));
  await user.click(screen.getByRole('button', { name: 'Начать' }));
  expect(screen.queryByRole('heading', { name: /Знакомься/ })).not.toBeInTheDocument();
}

async function answerTask(user: UserEvent, answer: 'да' | 'нет' = 'да'): Promise<void> {
  const card = screen.getByTestId('task-card');
  await user.click(within(card).getByRole('button', { name: answer }));
  await user.click(within(card).getByRole('button', { name: 'Ответить' }));
}

async function finishReaction(user: UserEvent): Promise<void> {
  const overlay = screen.getByTestId('reaction-overlay');
  await user.click(within(overlay).getByRole('button', { name: 'Дальше' }));
  expect(screen.queryByTestId('reaction-overlay')).not.toBeInTheDocument();
}

describe('App', () => {
  it('показывает оболочку игры', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /мой питомец/i })).toBeInTheDocument();
  });

  it('первый запуск: выбор питомца, онбординг и первая потребность', async () => {
    const deps = makeDeps();
    const user = userEvent.setup();
    render(<App {...deps} />);

    expect(screen.getByRole('heading', { name: 'Мой питомец' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Кого выберем?' })).toBeInTheDocument();
    expect(document.querySelectorAll('button[data-pet-id]')).toHaveLength(6);
    expect(screen.queryByTestId('stars')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Барсик/ }));
    expect(screen.getByRole('heading', { name: 'Знакомься, Барсик!' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Начать' }));
    expect(screen.queryByRole('heading', { name: /Знакомься/ })).not.toBeInTheDocument();
    expect(screen.getByTestId('need-bubble')).toHaveTextContent('Я хочу кушать!');
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '0');
    expect(screen.getByRole('button', { name: 'Покормить' })).toBeInTheDocument();
  });

  it('неверное действие не тратит задание и показывает подсказку', async () => {
    const deps = makeDeps();
    const user = userEvent.setup();
    render(<App {...deps} />);
    await startGame(user);

    await user.click(screen.getByRole('button', { name: 'Поиграть' }));

    expect(screen.queryByTestId('task-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('food-feedback')).not.toBeInTheDocument();
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '0');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Питомец хочет другого. Посмотри на облачко!',
    );
    expect(screen.getByTestId('need-bubble')).toHaveTextContent('Я хочу кушать!');
    expect(screen.getByTestId('need-bubble')).toHaveAttribute('data-need', 'feed');
    expect(screen.getByRole('button', { name: 'Поиграть' })).toHaveAttribute(
      'data-nudging',
      'true',
    );
  });

  it('подсказка о неверном действии исчезает через 900 мс, а повторный клик перезапускает таймер', () => {
    vi.useFakeTimers();
    try {
      const deps = makeDeps();
      render(<App {...deps} />);
      fireEvent.click(screen.getByRole('button', { name: /Барсик/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Начать' }));

      fireEvent.click(screen.getByRole('button', { name: 'Поиграть' }));
      expect(screen.getByRole('status')).toHaveTextContent(
        'Питомец хочет другого. Посмотри на облачко!',
      );
      expect(screen.getByTestId('need-bubble')).toHaveAttribute('data-nudging', 'true');

      act(() => {
        vi.advanceTimersByTime(899);
      });
      expect(screen.getByTestId('need-bubble')).toHaveAttribute('data-nudging', 'true');
      expect(screen.getByRole('status')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByTestId('need-bubble')).not.toHaveAttribute('data-nudging');

      fireEvent.click(screen.getByRole('button', { name: 'Поиграть' }));
      act(() => {
        vi.advanceTimersByTime(600);
      });
      fireEvent.click(screen.getByRole('button', { name: 'Поиграть' }));
      act(() => {
        vi.advanceTimersByTime(600);
      });
      expect(screen.getByTestId('need-bubble')).toHaveAttribute('data-nudging', 'true');
      expect(screen.getByRole('status')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByTestId('need-bubble')).not.toHaveAttribute('data-nudging');
    } finally {
      vi.useRealTimers();
    }
  });

  it('кормление: неподходящий корм, задание, ошибка, подсказка, повтор и награда', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    render(<App {...deps} />);
    await startGame(user);

    await user.click(screen.getByRole('button', { name: 'Покормить' }));
    const foodDialog = screen.getByRole('dialog', { name: 'Чем угостим Барсика?' });
    expect(foodDialog.querySelectorAll('button[data-food-id]')).toHaveLength(4);

    const badFood = await pickShownFood(user, pet, false);
    expect(screen.getByTestId('food-feedback')).toHaveTextContent(badFood.reaction);
    expect(screen.queryByTestId('task-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '0');

    const goodFood = await pickShownFood(user, pet, true);
    expect(goodFood.suitable).toBe(true);
    const card = screen.getByTestId('task-card');
    expect(['math', 'russian', 'world', 'logic']).toContain(card.dataset.subject);
    const taskId = card.dataset.taskId;
    expect(taskId).toBeTruthy();
    const task = findTask(deps.bank, taskId ?? '');
    expect(within(card).getByText(task.topic)).toBeInTheDocument();
    expect(within(card).getByText(task.prompt)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /Чем угостим/ })).not.toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'нет' }));
    await user.click(within(card).getByRole('button', { name: 'Ответить' }));

    expect(within(card).queryByRole('button', { name: 'да' })).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'нет' })).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();
    expect(screen.getByText('Почти! Это не совсем то.')).toBeInTheDocument();
    expect(screen.getByText('Хочешь, объясню, как решать?')).toBeInTheDocument();
    expect(screen.getByTestId('task-card')).toHaveAttribute('data-task-id', taskId);
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '0');

    await user.click(screen.getByRole('button', { name: 'Объясни' }));
    expect(screen.getByRole('heading', { name: 'Как решать' })).toBeInTheDocument();
    expect(screen.getByText(task.hint.rule)).toBeInTheDocument();
    expect(screen.getByText(task.hint.example)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Понятно, попробовать снова' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Понятно, попробовать снова' }));
    const retryCard = screen.getByTestId('task-card');
    expect(retryCard).toHaveAttribute('data-task-id', taskId);
    expect(within(retryCard).getByRole('button', { name: 'да' })).toBeInTheDocument();
    expect(within(retryCard).getByRole('button', { name: 'нет' })).toBeInTheDocument();
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '0');

    await answerTask(user, 'да');
    const overlay = screen.getByTestId('reaction-overlay');
    expect(within(overlay).getByRole('img', { name: `${pet.name} радуется` })).toHaveAttribute(
      'src',
      pet.images.happy,
    );
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');

    await finishReaction(user);
    expect(screen.getByRole('group', { name: 'Действия' })).toBeInTheDocument();
    const bubble = screen.getByTestId('need-bubble');
    const nextNeed = bubble.dataset.need as ActionId;
    expect(nextNeed).not.toBe('feed');
    expect(bubble).not.toHaveTextContent('Я хочу кушать!');
    expect(bubble).toHaveTextContent(pet.needPhrases[nextNeed]!);
  });

  it('сохраняет и восстанавливает незавершённое задание после перезапуска', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    const first = render(<App {...deps} />);
    await startGame(user);
    await user.click(screen.getByRole('button', { name: 'Покормить' }));
    await pickShownFood(user, pet, true);
    const taskId = screen.getByTestId('task-card').dataset.taskId;
    expect(taskId).toBeTruthy();
    first.unmount();

    const secondSpeech = makeFakeSpeech();
    render(
      <App
        storage={deps.storage}
        bank={deps.bank}
        pets={deps.pets}
        rng={createSeededRng(2026)}
        speech={secondSpeech}
      />,
    );

    expect(screen.queryByRole('heading', { name: /Знакомься/ })).not.toBeInTheDocument();
    expect(screen.getByText('Барсик')).toBeInTheDocument();
    expect(screen.getByTestId('task-card')).toHaveAttribute('data-task-id', taskId);
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '0');

    await answerTask(user, 'да');
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');
    await finishReaction(user);
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');
  });

  it('переживает повреждённое и недоступное хранилище', async () => {
    const deps = makeDeps();
    const corrupt: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: () => '{oops',
      setItem: vi.fn(),
    };
    const first = render(
      <App
        storage={corrupt}
        bank={deps.bank}
        pets={deps.pets}
        rng={createSeededRng(2026)}
        speech={makeFakeSpeech()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Кого выберем?' })).toBeInTheDocument();
    expect(document.querySelectorAll('button[data-pet-id]')).toHaveLength(6);
    expect(screen.queryByTestId('stars')).not.toBeInTheDocument();
    first.unmount();

    const throwing: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: vi.fn(() => {
        throw new Error('Хранилище недоступно для чтения');
      }),
      setItem: vi.fn(() => {
        throw new Error('Хранилище недоступно для записи');
      }),
    };
    const user = userEvent.setup();
    render(
      <App
        storage={throwing}
        bank={deps.bank}
        pets={deps.pets}
        rng={createSeededRng(2026)}
        speech={makeFakeSpeech()}
      />,
    );

    await startGame(user);
    await user.click(screen.getByRole('button', { name: 'Покормить' }));
    await pickShownFood(user, deps.pets[0]!, true);
    await answerTask(user, 'да');
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');
    expect(throwing.getItem).toHaveBeenCalled();
    expect(throwing.setItem).toHaveBeenCalled();
  });

  it('озвучка: недоступный синтез не мешает игре, доступный озвучивает задание и подсказку', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    const unsupported = makeFakeSpeech(false);
    const first = render(
      <App
        storage={deps.storage}
        bank={deps.bank}
        pets={deps.pets}
        rng={createSeededRng(2026)}
        speech={unsupported}
      />,
    );
    await startGame(user);
    const unsupportedBubble = screen.getByTestId('need-bubble');
    expect(unsupportedBubble.tagName).not.toBe('BUTTON');
    expect(unsupportedBubble).not.toHaveAttribute('aria-label');
    expect(unsupportedBubble).not.toHaveTextContent('Нажми, чтобы прослушать');
    expect(unsupportedBubble).not.toHaveTextContent('🔊');
    expect(unsupportedBubble).toHaveTextContent('Я хочу кушать!');
    expect(screen.queryByRole('button', { name: /Нажми, чтобы прослушать/ })).not.toBeInTheDocument();
    // Без озвучки облачко неинтерактивно: после онбординга фокус уходит на действие.
    expect(getActionButton('feed')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Покормить' }));
    await pickShownFood(user, pet, true);
    const card = screen.getByTestId('task-card');
    expect(
      within(card).queryByRole('button', { name: /Прослушать задание/ }),
    ).not.toBeInTheDocument();
    await answerTask(user, 'да');
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');
    expect(unsupported.speak).not.toHaveBeenCalled();
    first.unmount();

    const supported = makeFakeSpeech(true);
    render(
      <App
        storage={memoryStorage()}
        bank={deps.bank}
        pets={deps.pets}
        rng={createSeededRng(2026)}
        speech={supported}
      />,
    );
    await startGame(user);
    const supportedBubble = screen.getByTestId('need-bubble');
    expect(supportedBubble.tagName).toBe('BUTTON');
    expect(screen.getByRole('button', { name: /Нажми, чтобы прослушать/ })).toBe(supportedBubble);

    await user.click(screen.getByRole('button', { name: 'Покормить' }));
    await pickShownFood(user, pet, true);
    const spokenCard = screen.getByTestId('task-card');
    const task = findTask(deps.bank, spokenCard.dataset.taskId ?? '');
    expect(
      within(spokenCard).getByRole('button', { name: /Прослушать задание/ }),
    ).toBeInTheDocument();
    expect(supported.speak).toHaveBeenCalledWith(task.speech ?? task.prompt);

    await answerTask(user, 'нет');
    await user.click(screen.getByRole('button', { name: 'Объясни' }));
    expect(supported.speak).toHaveBeenLastCalledWith(`${task.hint.rule} ${task.hint.example}`);
    expect(supported.speak).toHaveBeenCalledTimes(2);
  });

  it('смена питомца требует подтверждения и сохраняет звёзды', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    render(<App {...deps} />);
    await startGame(user);
    await user.click(screen.getByRole('button', { name: 'Покормить' }));
    await pickShownFood(user, pet, true);
    await answerTask(user, 'да');
    await finishReaction(user);
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');

    await user.click(screen.getByRole('button', { name: 'Сменить питомца' }));
    const dialog = screen.getByRole('dialog', { name: 'Сменить питомца?' });
    expect(
      within(dialog).getByText(
        'Звёздочки и история заданий сохранятся. Если задание открыто, оно закроется.',
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Остаться' }));

    expect(screen.queryByRole('dialog', { name: 'Сменить питомца?' })).not.toBeInTheDocument();
    expect(screen.getByText('Барсик')).toBeInTheDocument();
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');

    await user.click(screen.getByRole('button', { name: 'Сменить питомца' }));
    const secondDialog = screen.getByRole('dialog', { name: 'Сменить питомца?' });
    await user.click(within(secondDialog).getByRole('button', { name: 'Сменить' }));

    expect(screen.getByRole('heading', { name: 'Кого выберем?' })).toBeInTheDocument();
    expect(screen.queryByTestId('stars')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Сменить питомца?' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Шарик/ }));
    expect(screen.queryByRole('heading', { name: /Знакомься/ })).not.toBeInTheDocument();
    expect(screen.getByTestId('need-bubble')).toHaveTextContent('Я хочу кушать!');
    expect(screen.getByTestId('need-bubble')).toHaveAttribute('data-need', 'feed');
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '1');
    expect(screen.getByText('Шарик')).toBeInTheDocument();
  });

  it('настройки: взрослая проверка, отключение озвучки и полный сброс прогресса', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    render(<App {...deps} />);
    await startGame(user);
    await user.click(screen.getByRole('button', { name: 'Покормить' }));
    await pickShownFood(user, pet, true);
    expect(
      within(screen.getByTestId('task-card')).getByRole('button', {
        name: /Прослушать задание/,
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const settingsDialog = screen.getByRole('dialog', { name: 'Настройки' });
    const answerInput = within(settingsDialog).getByLabelText('Ответ примера');
    await user.type(answerInput, '41');
    await user.click(within(settingsDialog).getByRole('button', { name: 'Войти' }));
    expect(within(settingsDialog).getByRole('alert')).toHaveTextContent(
      'Неверно. Попробуйте ещё раз.',
    );
    expect(within(settingsDialog).queryByRole('checkbox')).not.toBeInTheDocument();

    await user.clear(answerInput);
    await user.type(answerInput, '42');
    await user.click(within(settingsDialog).getByRole('button', { name: 'Войти' }));

    const voiceCheckbox = within(settingsDialog).getByRole('checkbox', {
      name: 'Озвучивать задания и подсказки',
    });
    expect(voiceCheckbox).toBeChecked();
    expect(
      within(settingsDialog).getByRole('button', { name: 'Сбросить прогресс' }),
    ).toBeInTheDocument();

    await user.click(voiceCheckbox);
    expect(voiceCheckbox).not.toBeChecked();
    expect(deps.speech.cancel).toHaveBeenCalled();
    expect(
      within(screen.getByTestId('task-card')).queryByRole('button', {
        name: /Прослушать задание/,
      }),
    ).not.toBeInTheDocument();
    const mutedBubble = screen.getByTestId('need-bubble');
    expect(mutedBubble.tagName).not.toBe('BUTTON');
    expect(mutedBubble).not.toHaveAttribute('aria-label');
    expect(mutedBubble).not.toHaveTextContent('Нажми, чтобы прослушать');
    expect(screen.queryByRole('button', { name: /Нажми, чтобы прослушать/ })).not.toBeInTheDocument();
    expect(mutedBubble).toHaveTextContent('Я хочу кушать!');

    await user.click(
      within(settingsDialog).getByRole('button', { name: 'Сбросить прогресс' }),
    );
    expect(
      within(settingsDialog).getByRole('heading', {
        name: 'Сбросить звёзды, выбранного питомца и историю заданий?',
      }),
    ).toBeInTheDocument();
    await user.click(within(settingsDialog).getByRole('button', { name: 'Да, сбросить' }));

    expect(screen.queryByRole('dialog', { name: 'Настройки' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Кого выберем?' })).toBeInTheDocument();
    expect(screen.queryByTestId('stars')).not.toBeInTheDocument();

    const saved = JSON.parse(deps.storage?.getItem(STORAGE_KEY) ?? 'null') as {
      version: number;
      state: Record<string, unknown>;
    };
    expect(saved.version).toBe(1);
    expect(saved.state).toMatchObject({
      stars: 0,
      selectedPetId: null,
      activeNeed: null,
      phase: 'idle',
      onboardingSeen: false,
      voiceEnabled: false,
    });

    await user.click(screen.getByRole('button', { name: /Барсик/ }));
    expect(screen.getByRole('heading', { name: 'Знакомься, Барсик!' })).toBeInTheDocument();
  });

  it('за четыре действия подряд выдаются все четыре предмета', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    render(<App {...deps} />);
    await startGame(user);

    const subjects: string[] = [];
    for (let step = 1; step <= 4; step += 1) {
      const need = screen.getByTestId('need-bubble').dataset.need as ActionId;
      await user.click(getActionButton(need));
      if (need === 'feed') {
        await pickShownFood(user, pet, true);
      }
      const card = screen.getByTestId('task-card');
      subjects.push(card.dataset.subject ?? '');
      await answerTask(user, 'да');
      expect(screen.getByTestId('reaction-overlay')).toBeInTheDocument();
      expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', String(step));
      await finishReaction(user);
    }

    expect(subjects).toHaveLength(4);
    expect(new Set(subjects)).toEqual(new Set(['math', 'russian', 'world', 'logic']));
    expect(screen.getByTestId('stars')).toHaveAttribute('data-stars', '4');
  });

  it('ведёт фокус по шагам игры: облачко, карточка, помощь, подсказка, повтор, реакция и снова облачко', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    render(<App {...deps} />);

    await user.click(screen.getByRole('button', { name: /Барсик/ }));
    await user.click(screen.getByRole('button', { name: 'Начать' }));
    expect(screen.getByTestId('need-bubble')).toHaveFocus();

    await user.click(getActionButton('feed'));
    await pickShownFood(user, pet, true);
    expect(screen.getByTestId('task-card')).toHaveFocus();

    await answerTask(user, 'нет');
    expect(screen.getByTestId('task-wrong')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Объясни' }));
    expect(screen.getByTestId('hint-panel')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Понятно, попробовать снова' }));
    const optionGroup = screen.getByRole('group', { name: 'Варианты ответа' });
    expect(within(optionGroup).getAllByRole('button')[0]).toHaveFocus();

    await answerTask(user, 'да');
    const overlay = screen.getByTestId('reaction-overlay');
    expect(within(overlay).getByRole('button', { name: 'Дальше' })).toHaveFocus();

    await finishReaction(user);
    expect(screen.getByTestId('need-bubble')).toHaveFocus();
  });

  it('не выпускает фокус из выбора корма и возвращает его на облачко после «Назад»', async () => {
    const user = userEvent.setup();
    render(<App {...makeDeps()} />);
    await startGame(user);

    await user.click(getActionButton('feed'));
    const dialog = screen.getByRole('dialog', { name: 'Чем угостим Барсика?' });
    expect(dialog).toHaveFocus();

    const focusable = within(dialog).getAllByRole('button');
    expect(focusable).toHaveLength(5);
    await user.tab();
    expect(focusable[0]).toHaveFocus();
    for (let index = 1; index < focusable.length; index += 1) {
      await user.tab();
      expect(focusable[index]).toHaveFocus();
    }
    await user.tab();
    expect(focusable[0]).toHaveFocus();
    await user.tab({ shift: true });
    expect(focusable[focusable.length - 1]).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Назад' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('need-bubble')).toHaveFocus();
  });

  it('удерживает Tab внутри настроек и подтверждения смены питомца поверх открытой карточки задания', async () => {
    const deps = makeDeps();
    const pet = deps.pets[0]!;
    const user = userEvent.setup();
    render(<App {...deps} />);
    await startGame(user);
    await user.click(getActionButton('feed'));
    await pickShownFood(user, pet, true);
    const taskCard = screen.getByTestId('task-card');
    expect(taskCard).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const settings = screen.getByRole('dialog', { name: 'Настройки' });
    expect(settings).toHaveFocus();
    const gateInput = within(settings).getByLabelText('Ответ примера');
    const gateSubmit = within(settings).getByRole('button', { name: 'Войти' });
    const settingsClose = within(settings).getByRole('button', { name: 'Закрыть' });

    await user.tab();
    expect(gateInput).toHaveFocus();
    await user.tab();
    expect(gateSubmit).toHaveFocus();
    await user.tab();
    expect(settingsClose).toHaveFocus();
    await user.tab();
    expect(gateInput).toHaveFocus();
    await user.tab({ shift: true });
    expect(settingsClose).toHaveFocus();
    expect(taskCard.contains(document.activeElement)).toBe(false);

    await user.click(settingsClose);
    expect(screen.queryByRole('dialog', { name: 'Настройки' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Настройки' })).toHaveFocus();
    expect(screen.getByTestId('task-card')).toBeInTheDocument();

    // После закрытия настроек карточка снова удерживает Tab.
    const listenButton = within(taskCard).getByRole('button', { name: /Прослушать задание/ });
    await user.tab();
    expect(listenButton).toHaveFocus();
    await user.tab();
    expect(listenButton).not.toHaveFocus();
    expect(taskCard.contains(document.activeElement)).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Сменить питомца' }));
    const confirm = screen.getByRole('dialog', { name: 'Сменить питомца?' });
    expect(confirm).toHaveFocus();
    const stay = within(confirm).getByRole('button', { name: 'Остаться' });
    const change = within(confirm).getByRole('button', { name: 'Сменить' });

    await user.tab();
    expect(stay).toHaveFocus();
    await user.tab();
    expect(change).toHaveFocus();
    await user.tab();
    expect(stay).toHaveFocus();
    await user.tab({ shift: true });
    expect(change).toHaveFocus();
    expect(taskCard.contains(document.activeElement)).toBe(false);

    await user.click(stay);
    expect(screen.queryByRole('dialog', { name: 'Сменить питомца?' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сменить питомца' })).toHaveFocus();
    expect(screen.getByTestId('task-card')).toBeInTheDocument();
    await user.tab();
    expect(within(taskCard).getByRole('button', { name: /Прослушать задание/ })).toHaveFocus();
  });
});
