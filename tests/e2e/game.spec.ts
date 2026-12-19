import { expect, test, type Locator, type Page } from '@playwright/test';
import { PETS, PETS_BY_ID } from '../../src/data/pets';
import { TASKS_BY_ID } from '../../src/data/tasks';
import {
  SUBJECTS,
  type ActionId,
  type FoodOption,
  type PetId,
  type Subject,
  type Task,
} from '../../src/domain/types';

type AnswerMode = 'correct' | 'wrong';

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
] as const;

const MIN_TAP_PX = 56;
// Допуск на субпиксельное округление getBoundingClientRect: кнопка высотой
// ровно 56 px может вернуть 55.99998 px.
const SUBPIXEL_EPSILON_PX = 0.5;

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

function requireValue<T>(value: T | null | undefined, message: string): T {
  expect(value, message).not.toBeNull();
  expect(value, message).not.toBeUndefined();
  if (value === null || value === undefined) {
    throw new Error(message);
  }
  return value;
}

async function readCurrentTask(page: Page): Promise<Task> {
  const taskCard = page.getByTestId('task-card');
  await expect(taskCard).toBeVisible();
  const taskId = await taskCard.getAttribute('data-task-id');
  expect(taskId, 'У карточки задания должен быть data-task-id').not.toBeNull();
  const task = taskId === null ? undefined : TASKS_BY_ID.get(taskId);
  expect(task, `Задание ${String(taskId)} должно существовать в банке`).toBeDefined();
  if (task === undefined) {
    throw new Error(`Задание ${String(taskId)} не найдено в банке`);
  }
  return task;
}

async function clickOption(taskCard: Locator, label: string | undefined, what: string): Promise<void> {
  const text = requireValue(label, `Не найден вариант ответа: ${what}`);
  await taskCard.getByRole('button', { name: text, exact: true }).click();
}

/**
 * Отвечает на текущее задание, читая его из реального банка по data-task-id.
 * Все кнопки ищутся внутри карточки задания.
 */
async function answerTask(page: Page, mode: AnswerMode): Promise<Task> {
  const taskCard = page.getByTestId('task-card');
  const task = await readCurrentTask(page);

  if (task.format === 'choice') {
    const label =
      mode === 'correct'
        ? task.correctAnswer
        : task.options.find((option) => option !== task.correctAnswer);
    await clickOption(taskCard, label, `${task.id} (${mode})`);
  } else if (task.format === 'multi') {
    if (mode === 'correct') {
      for (const label of task.correctAnswers) {
        await clickOption(taskCard, label, `${task.id} (верный набор)`);
      }
    } else {
      const label = task.options.find((option) => !task.correctAnswers.includes(option));
      await clickOption(taskCard, label, `${task.id} (неверный вариант)`);
    }
  } else {
    const digits =
      mode === 'correct'
        ? String(task.correctAnswer)
        : task.correctAnswer === 0
          ? '1'
          : task.correctAnswer === 1
            ? '0'
            : '0';
    for (const digit of digits) {
      await taskCard.getByRole('button', { name: digit, exact: true }).click();
    }
  }

  await taskCard.getByRole('button', { name: 'Ответить', exact: true }).click();
  return task;
}

/**
 * Находит среди показанных в FoodPicker кормов первый подходящий/неподходящий
 * для питомца, нажимает его и возвращает FoodOption.
 */
async function pickShownFood(
  page: Page,
  petId: PetId,
  suitable: boolean,
): Promise<FoodOption> {
  const foodDialog = page.getByRole('dialog', { name: /Чем угостим/ });
  await expect(foodDialog).toBeVisible();
  const shownIds = await foodDialog
    .locator('[data-food-id]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-food-id') ?? ''));
  expect(shownIds).toHaveLength(4);

  const pet = PETS_BY_ID[petId];
  const option = shownIds
    .map((id) => pet.foods.find((food) => food.id === id))
    .find((food): food is FoodOption => food !== undefined && food.suitable === suitable);
  const found = requireValue(
    option,
    `Среди показанных кормов нет ${suitable ? 'подходящего' : 'неподходящего'} для ${petId}`,
  );

  await foodDialog.locator(`[data-food-id="${found.id}"]`).click();
  return found;
}

interface CompletedAction {
  need: ActionId;
  task: Task;
  subject: Subject;
}

/**
 * Полный шаг «потребность → действие → (корм) → задание → ответ → реакция → Дальше».
 * Для режима wrong останавливается на предложении помощи.
 */
async function completeCurrentAction(
  page: Page,
  petId: PetId,
  mode: AnswerMode = 'correct',
): Promise<CompletedAction> {
  const bubble = page.getByTestId('need-bubble');
  await expect(bubble).toBeVisible();
  const need = requireValue(await bubble.getAttribute('data-need'), 'У облачка нет data-need');
  const actionButton = page.locator(`[data-action="${need}"]`);
  await expect(actionButton).toBeVisible();
  await actionButton.click();

  if (need === 'feed') {
    await pickShownFood(page, petId, true);
  }

  const taskCard = page.getByTestId('task-card');
  await expect(taskCard).toBeVisible();
  const subject = requireValue(await taskCard.getAttribute('data-subject'), 'У карточки нет data-subject');
  const task = await answerTask(page, mode);

  if (mode === 'correct') {
    const overlay = page.getByTestId('reaction-overlay');
    await expect(overlay).toBeVisible();
    await overlay.getByRole('button', { name: 'Дальше', exact: true }).click();
    await expect(overlay).toBeHidden();
    await expect(page.locator('[data-action]')).toHaveCount(8);
  } else {
    await expect(taskCard.getByText('Почти! Это не совсем то.')).toBeVisible();
  }

  return { need: need as ActionId, task, subject: subject as Subject };
}

async function startGame(page: Page, petName = 'Барсик'): Promise<void> {
  await page.goto('/');
  const petButton = page.getByRole('button', { name: new RegExp(petName) });
  await expect(petButton).toBeVisible();
  await petButton.click();
  const onboarding = page.getByRole('dialog', { name: `Знакомься, ${petName}!` });
  await expect(onboarding).toBeVisible();
  await onboarding.getByRole('button', { name: 'Начать', exact: true }).click();
  await expect(onboarding).toBeHidden();
  await expect(page.getByTestId('need-bubble')).toBeVisible();
}

async function expectAnswerControlsPresent(taskCard: Locator, task: Task): Promise<void> {
  const submit = taskCard.getByRole('button', { name: 'Ответить', exact: true });
  await expect(submit).toBeVisible();
  await expect(submit).toBeDisabled();
  if (task.format === 'choice' || task.format === 'multi') {
    await expect(taskCard.getByRole('group', { name: 'Варианты ответа' })).toBeVisible();
    for (const option of task.options) {
      const button = taskCard.getByRole('button', { name: option, exact: true });
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute('aria-pressed', 'false');
    }
  } else {
    await expect(taskCard.getByTestId('numeric-display')).toHaveText('—');
    await expect(taskCard.getByRole('group', { name: 'Экранная клавиатура' })).toBeVisible();
    for (const digit of DIGITS) {
      await expect(taskCard.getByRole('button', { name: digit, exact: true })).toBeVisible();
    }
  }
}

async function expectAnswerControlsAbsent(taskCard: Locator, task: Task): Promise<void> {
  await expect(taskCard.getByRole('button', { name: 'Ответить', exact: true })).toHaveCount(0);
  await expect(taskCard.getByRole('group', { name: 'Варианты ответа' })).toHaveCount(0);
  await expect(taskCard.getByRole('group', { name: 'Экранная клавиатура' })).toHaveCount(0);
  await expect(taskCard.getByTestId('numeric-display')).toHaveCount(0);
  if (task.format === 'choice' || task.format === 'multi') {
    for (const option of task.options) {
      await expect(taskCard.getByRole('button', { name: option, exact: true })).toHaveCount(0);
    }
  } else {
    for (const digit of DIGITS) {
      await expect(taskCard.getByRole('button', { name: digit, exact: true })).toHaveCount(0);
    }
  }
}

async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const metrics = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  expect(
    metrics.scrollWidth,
    `${label}: documentElement.scrollWidth (${metrics.scrollWidth}) больше window.innerWidth (${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
  expect(
    metrics.bodyScrollWidth,
    `${label}: body.scrollWidth (${metrics.bodyScrollWidth}) больше window.innerWidth (${metrics.innerWidth})`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function describeButton(button: Locator, index: number): Promise<string> {
  const label = await button.getAttribute('aria-label');
  if (label !== null && label.trim() !== '') {
    return label.trim();
  }
  const text = (await button.innerText()).replace(/\s+/g, ' ').trim();
  return text === '' ? `кнопка №${index + 1}` : text;
}

/**
 * Дожидается окончания конечных анимаций внутри элемента (например, входа
 * диалога с scale(0.98 → 1)), чтобы измерять размеры кнопок в конечном кадре.
 */
async function waitForFiniteAnimations(locator: Locator): Promise<void> {
  await locator.evaluate(async (element) => {
    const animations = element.getAnimations({ subtree: true }).filter((animation) => {
      const timing = animation.effect?.getComputedTiming();
      return timing !== undefined && timing.iterations !== Infinity;
    });
    await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
  });
}

async function expectLargeTapTargets(
  page: Page,
  buttons: Locator,
  label: string,
): Promise<void> {
  const count = await buttons.count();
  expect(count, `${label}: не найдено ни одной кнопки`).toBeGreaterThan(0);
  const viewport = page.viewportSize();
  expect(viewport, `${label}: не задан размер окна`).not.toBeNull();
  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index);
    await expect(button, `${label}: кнопка №${index + 1} не видна`).toBeVisible();
    const box = await button.boundingBox();
    const name = await describeButton(button, index);
    expect(box, `${label}: у кнопки «${name}» нет размеров`).not.toBeNull();
    if (box === null || viewport === null) {
      continue;
    }
    expect(
      box.height,
      `${label}: высота кнопки «${name}» — ${box.height}px, нужно не меньше ${MIN_TAP_PX}px`,
    ).toBeGreaterThanOrEqual(MIN_TAP_PX - SUBPIXEL_EPSILON_PX);
    expect(
      box.width,
      `${label}: ширина кнопки «${name}» — ${box.width}px, нужно не меньше ${MIN_TAP_PX}px`,
    ).toBeGreaterThanOrEqual(MIN_TAP_PX - SUBPIXEL_EPSILON_PX);
    expect(box.x, `${label}: кнопка «${name}» выходит за левый край окна`).toBeGreaterThanOrEqual(0);
    expect(
      box.x + box.width,
      `${label}: кнопка «${name}» выходит за правый край окна (${box.x + box.width} > ${viewport.width})`,
    ).toBeLessThanOrEqual(viewport.width);
  }
}

test.describe('Мой питомец: игровые сценарии', () => {
  test('полный цикл с реальным контентом: питомец, корм, ошибка, подсказка и звезда', async ({
    page,
  }) => {
    const pet = PETS_BY_ID.cat;

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Мой питомец' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Кого выберем?' })).toBeVisible();
    const petCards = page.locator('[data-pet-id]');
    await expect(petCards).toHaveCount(PETS.length);
    expect(PETS).toHaveLength(6);
    for (const candidate of PETS) {
      const card = page.locator(`[data-pet-id="${candidate.id}"]`);
      await expect(card).toBeVisible();
      await expect(card).toContainText(candidate.name);
      await expect(card).toContainText(candidate.species);
      await expect(card.getByRole('img')).toHaveAttribute('alt', candidate.imageAlt);
    }

    // Выбор Барсика и онбординг.
    await page.locator('[data-pet-id="cat"]').click();
    const onboarding = page.getByRole('dialog', { name: 'Знакомься, Барсик!' });
    await expect(onboarding).toBeVisible();
    await expect(onboarding.getByRole('button', { name: 'Начать', exact: true })).toBeVisible();
    await onboarding.getByRole('button', { name: 'Начать', exact: true }).click();
    await expect(onboarding).toBeHidden();

    // Первая потребность — покормить.
    const bubble = page.getByTestId('need-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute('data-need', 'feed');
    await expect(bubble).toContainText('Я хочу кушать!');
    await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '0');
    await expect(page.locator('[data-action]')).toHaveCount(8);

    // Неверное действие: задание не открывается, появляется подсказка-статус.
    await page.locator('[data-action="play"]').click();
    await expect(page.getByTestId('task-card')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText(
      'Питомец хочет другого. Посмотри на облачко!',
    );
    await expect(page.getByTestId('pet-stage')).toHaveAttribute('data-need', 'feed');

    // Покормить → выбор корма.
    await page.locator('[data-action="feed"]').click();
    const foodDialog = page.getByRole('dialog', { name: /Чем угостим/ });
    await expect(foodDialog).toBeVisible();
    await expect(foodDialog.locator('[data-food-id]')).toHaveCount(4);
    await expect(page.getByTestId('task-card')).toHaveCount(0);

    // Неподходящий корм: объяснение реакции, задание не вытянуто.
    const unsuitable = await pickShownFood(page, 'cat', false);
    expect(unsuitable.suitable).toBe(false);
    const foodFeedback = page.getByTestId('food-feedback');
    await expect(foodFeedback).toBeVisible();
    await expect(foodFeedback).toHaveText(unsuitable.reaction);
    await expect(page.getByTestId('task-card')).toHaveCount(0);
    await expect(foodDialog).toBeVisible();

    // Подходящий корм открывает карточку задания.
    const suitable = await pickShownFood(page, 'cat', true);
    expect(suitable.suitable).toBe(true);
    await expect(foodDialog).toBeHidden();
    const taskCard = page.getByTestId('task-card');
    await expect(taskCard).toBeVisible();
    await expect(taskCard).toHaveAttribute('role', 'dialog');
    await expect(taskCard).toHaveAttribute('aria-modal', 'true');
    await expect(taskCard).toBeFocused();

    const task = await readCurrentTask(page);
    await expect(taskCard).toHaveAttribute('data-task-id', task.id);
    await expect(taskCard.getByRole('heading', { level: 2, name: task.prompt })).toBeVisible();
    await expectAnswerControlsPresent(taskCard, task);

    // Неверный ответ: предложение помощи, поле ответа отсутствует.
    await answerTask(page, 'wrong');
    await expect(taskCard).toHaveAttribute('data-task-id', task.id);
    await expect(taskCard.getByText('Почти! Это не совсем то.')).toBeVisible();
    await expect(taskCard.getByText('Хочешь, объясню, как решать?')).toBeVisible();
    await expectAnswerControlsAbsent(taskCard, task);
    await expect(taskCard.getByRole('button', { name: 'Объясни', exact: true })).toBeVisible();
    await expect(
      taskCard.getByRole('button', { name: 'Попробую сам', exact: true }),
    ).toBeVisible();

    // «Объясни»: правило и пример без поля ответа.
    await taskCard.getByRole('button', { name: 'Объясни', exact: true }).click();
    const hintRegion = taskCard.getByRole('region', { name: 'Как решать' });
    await expect(hintRegion).toBeVisible();
    await expect(hintRegion.getByRole('heading', { name: 'Как решать', exact: true })).toBeVisible();
    await expect(hintRegion.getByText(task.hint.rule, { exact: true })).toBeVisible();
    await expect(hintRegion.getByText(task.hint.example, { exact: true })).toBeVisible();
    await expect(hintRegion.getByText(task.hint.example, { exact: true })).toContainText('Например,');
    await expectAnswerControlsAbsent(taskCard, task);

    // «Понятно, попробовать снова»: та же задача, поле ответа вернулось.
    await taskCard.getByRole('button', { name: 'Понятно, попробовать снова', exact: true }).click();
    await expect(taskCard).toHaveAttribute('data-task-id', task.id);
    await expect(taskCard.getByRole('region', { name: 'Как решать' })).toHaveCount(0);
    await expectAnswerControlsPresent(taskCard, task);

    // Верный ответ: реакция и ровно одна звезда.
    await answerTask(page, 'correct');
    const overlay = page.getByTestId('reaction-overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByRole('img')).toHaveAttribute('alt', `${pet.name} радуется`);
    await overlay.getByRole('button', { name: 'Дальше', exact: true }).click();
    await expect(overlay).toBeHidden();
    await expect(taskCard).toHaveCount(0);
    await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '1');

    // Снова доступны действия и новая потребность.
    const actions = page.locator('[data-action]');
    await expect(actions).toHaveCount(8);
    for (let index = 0; index < 8; index += 1) {
      await expect(actions.nth(index)).toBeVisible();
    }
    await expect(bubble).toBeVisible();
    const nextNeed = requireValue(await bubble.getAttribute('data-need'), 'У облачка нет data-need');
    expect(nextNeed).not.toBe('feed');
    await expect(bubble).toContainText(pet.needPhrases[nextNeed as ActionId]);
    await expect(bubble).not.toContainText(pet.needPhrases.feed);
    await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '1');
  });

  test('четыре предмета подряд и сохранение прогресса после перезагрузки', async ({ page }) => {
    await startGame(page, 'Барсик');

    const subjects: Subject[] = [];
    for (let step = 1; step <= 4; step += 1) {
      const completed = await completeCurrentAction(page, 'cat', 'correct');
      expect(completed.subject).toBe(completed.task.subject);
      subjects.push(completed.subject);
      expect(SUBJECTS).toContain(completed.subject);
      await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', String(step));
    }

    expect(new Set(subjects).size).toBe(4);
    expect([...subjects].sort()).toEqual([...SUBJECTS].sort());
    await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '4');

    // Прогресс записан в localStorage под ключом petty-game/v1.
    const stored = await page.evaluate(() => window.localStorage.getItem('petty-game/v1'));
    expect(stored).not.toBeNull();
    const parsed = JSON.parse(stored ?? '{}') as {
      version?: number;
      state?: { stars?: number; selectedPetId?: string };
    };
    expect(parsed.version).toBe(1);
    expect(parsed.state?.stars).toBe(4);
    expect(parsed.state?.selectedPetId).toBe('cat');

    // Перезагрузка: тот же питомец, 4 звезды, онбординг не показан, облачко доступно.
    await page.reload();
    await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '4');
    await expect(page.locator('[data-pet-id]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Кого выберем?' })).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Начать', exact: true })).toHaveCount(0);
    await expect(page.getByText('Знакомься, Барсик!')).toHaveCount(0);
    await expect(page.getByText('Барсик', { exact: true })).toBeVisible();
    await expect(page.getByText('Кот', { exact: true })).toBeVisible();

    const bubble = page.getByTestId('need-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toHaveAttribute(
      'data-need',
      /^(feed|water|play|pet|toilet|sleep|groom|walk)$/,
    );
    await expect(page.locator('[data-action]')).toHaveCount(8);
  });
});

test.describe('Доступность и reduced motion', () => {
  test('анимации отключены при prefers-reduced-motion, а игра проходится с клавиатуры с видимым фокусом', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    // Выбор питомца с клавиатуры: Tab → Enter.
    await page.keyboard.press('Tab');
    const firstPet = page.locator('[data-pet-id]').first();
    await expect(firstPet).toBeFocused();
    await page.keyboard.press('Enter');

    // Онбординг получает фокус, а Tab не выпускает фокус из модального окна.
    const onboarding = page.getByRole('dialog', { name: 'Знакомься, Барсик!' });
    await expect(onboarding).toBeVisible();
    await expect(onboarding).toBeFocused();
    expect(await onboarding.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');

    const startButton = onboarding.getByRole('button', { name: 'Начать', exact: true });
    await page.keyboard.press('Tab');
    await expect(startButton).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(startButton).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(startButton).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(onboarding).toBeHidden();

    // После онбординга фокус возвращается на облачко с первой потребностью.
    const bubble = page.getByTestId('need-bubble');
    await expect(bubble).toBeFocused();

    // Анимация питомца отключена.
    const petImage = page.getByTestId('pet-stage').locator('img');
    await expect(petImage).toBeVisible();
    expect(await petImage.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');

    // Настройки: диалог в фокусе, Tab не выходит наружу, закрытие возвращает фокус.
    const settingsButton = page.getByRole('button', { name: 'Настройки', exact: true });
    await settingsButton.click();
    const settingsDialog = page.getByRole('dialog', { name: 'Настройки' });
    await expect(settingsDialog).toBeVisible();
    await expect(settingsDialog).toBeFocused();
    for (let index = 0; index < 4; index += 1) {
      await page.keyboard.press('Tab');
      const focusInside = await settingsDialog.evaluate(
        (dialog) => dialog.contains(document.activeElement),
      );
      expect(focusInside, `Фокус вышел из диалога настроек на шаге Tab №${index + 1}`).toBe(true);
    }
    await settingsDialog.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await expect(settingsDialog).toBeHidden();
    await expect(settingsButton).toBeFocused();

    // Неверное действие: роль status объявляет подсказку, тряска отключена.
    await page.locator('[data-action="play"]').click();
    const status = page.getByRole('status');
    await expect(status).toHaveText('Питомец хочет другого. Посмотри на облачко!');
    const nudgingPlay = page.locator('[data-action="play"]');
    await expect(nudgingPlay).toHaveAttribute('data-nudging', 'true');
    expect(await nudgingPlay.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    expect(await bubble.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    expect(await status.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');

    // Кормление: диалог выбора корма в фокусе и удерживает Tab.
    await page.locator('[data-action="feed"]').click();
    const foodDialog = page.getByRole('dialog', { name: /Чем угостим/ });
    await expect(foodDialog).toBeVisible();
    await expect(foodDialog).toBeFocused();
    expect(await foodDialog.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    await page.keyboard.press('Tab');
    const foodFocusInside = await foodDialog.evaluate((dialog) =>
      dialog.contains(document.activeElement),
    );
    expect(foodFocusInside).toBe(true);
    await pickShownFood(page, 'cat', true);

    // Карточка задания получает фокус; после ошибки, подсказки и повтора фокус
    // остаётся внутри неё и переходит на нужный элемент.
    const taskCard = page.getByTestId('task-card');
    await expect(taskCard).toBeVisible();
    await expect(taskCard).toBeFocused();

    await answerTask(page, 'wrong');
    await expect(taskCard.getByTestId('task-wrong')).toBeFocused();
    await expect(taskCard.getByRole('status')).toContainText('Почти! Это не совсем то.');

    // Tab и Shift+Tab не выпускают фокус из карточки задания, а циклически
    // переходят по её доступным кнопкам.
    const cardButtons = taskCard.locator('button:not([disabled]):visible');
    const cardButtonCount = await cardButtons.count();
    expect(cardButtonCount).toBeGreaterThan(0);
    await page.keyboard.press('Tab');
    await expect(cardButtons.first()).toBeFocused();
    for (let index = 1; index < cardButtonCount; index += 1) {
      await page.keyboard.press('Tab');
      await expect(cardButtons.nth(index)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(cardButtons.first()).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(cardButtons.nth(cardButtonCount - 1)).toBeFocused();

    await taskCard.getByRole('button', { name: 'Объясни', exact: true }).click();
    await expect(taskCard.getByTestId('hint-panel')).toBeFocused();

    await taskCard.getByRole('button', { name: 'Понятно, попробовать снова', exact: true }).click();
    await expect(
      taskCard.locator('[data-testid="answer-input"] [role="group"] button:not([disabled])').first(),
    ).toBeFocused();

    // Верный ответ: фокус на «Дальше», после него — снова на облачке.
    await answerTask(page, 'correct');
    const overlay = page.getByTestId('reaction-overlay');
    await expect(overlay).toBeVisible();
    const nextButton = overlay.getByRole('button', { name: 'Дальше', exact: true });
    await expect(nextButton).toBeFocused();
    await nextButton.click();
    await expect(overlay).toBeHidden();
    await expect(bubble).toBeFocused();
    await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '1');
  });
});

test.describe('Адаптивность', () => {
  for (const viewport of VIEWPORTS) {
    const size = `${viewport.width}×${viewport.height}`;

    test(`нет горизонтальной прокрутки и крупные цели на ${size}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/');

      // Онбординг.
      const petButton = page.getByRole('button', { name: /Барсик/ });
      await expect(petButton).toBeVisible();
      await petButton.click();
      const onboarding = page.getByRole('dialog', { name: 'Знакомься, Барсик!' });
      await expect(onboarding).toBeVisible();
      await waitForFiniteAnimations(onboarding);
      await expectNoHorizontalOverflow(page, `онбординг ${size}`);
      await expectLargeTapTargets(
        page,
        onboarding.locator('button:visible'),
        `кнопки онбординга на ${size}`,
      );
      await onboarding.getByRole('button', { name: 'Начать', exact: true }).click();
      await expect(onboarding).toBeHidden();

      const bubble = page.getByTestId('need-bubble');
      await expect(bubble).toBeVisible();

      // Экран ожидания.
      await expectNoHorizontalOverflow(page, `экран ожидания ${size}`);
      await expect(page.locator('[data-action]')).toHaveCount(8);
      await expectLargeTapTargets(
        page,
        page.locator('[data-action]'),
        `кнопки действий на ${size}`,
      );

      // Выбор корма.
      const need = requireValue(
        await bubble.getAttribute('data-need'),
        'У облачка нет data-need',
      ) as ActionId;
      await page.locator(`[data-action="${need}"]`).click();
      const foodDialog = page.getByRole('dialog', { name: /Чем угостим/ });
      await expect(foodDialog).toBeVisible();
      await waitForFiniteAnimations(foodDialog);
      await expectNoHorizontalOverflow(page, `выбор корма ${size}`);
      await expectLargeTapTargets(
        page,
        foodDialog.locator('button:visible'),
        `кнопки выбора корма на ${size}`,
      );

      // Карточка задания.
      if (need === 'feed') {
        await pickShownFood(page, 'cat', true);
      }
      const taskCard = page.getByTestId('task-card');
      await expect(taskCard).toBeVisible();
      await waitForFiniteAnimations(taskCard);
      await expectNoHorizontalOverflow(page, `карточка задания ${size}`);
      await expectLargeTapTargets(
        page,
        taskCard.locator('button:visible'),
        `кнопки карточки задания на ${size}`,
      );

      // Реакция питомца.
      await answerTask(page, 'correct');
      const overlay = page.getByTestId('reaction-overlay');
      await expect(overlay).toBeVisible();
      await waitForFiniteAnimations(overlay);
      await expectNoHorizontalOverflow(page, `реакция питомца ${size}`);
      await expectLargeTapTargets(
        page,
        overlay.locator('button:visible'),
        `кнопки реакции на ${size}`,
      );
      await overlay.getByRole('button', { name: 'Дальше', exact: true }).click();
      await expect(overlay).toBeHidden();
      await expect(page.locator('[data-action]')).toHaveCount(8);

      // Настройки.
      await page.getByRole('button', { name: 'Настройки', exact: true }).click();
      const settingsDialog = page.getByRole('dialog', { name: 'Настройки' });
      await expect(settingsDialog).toBeVisible();
      await waitForFiniteAnimations(settingsDialog);
      await expectNoHorizontalOverflow(page, `настройки ${size}`);
      await expectLargeTapTargets(
        page,
        settingsDialog.locator('button:visible'),
        `кнопки настроек на ${size}`,
      );
      await settingsDialog.getByRole('button', { name: 'Закрыть', exact: true }).click();
      await expect(settingsDialog).toBeHidden();
    });
  }
});
