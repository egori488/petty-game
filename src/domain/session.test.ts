import { describe, expect, it } from 'vitest';
import {
  FIRST_NEED,
  createInitialState,
  makeDisplayOrder,
  reduceGame,
  reshuffleDisplayOrder,
  type GameAction,
  type GameContext,
  type GameState,
} from './session';
import { createSeededRng } from './rng';
import { createQueues } from './queues';
import {
  PET_IDS,
  SUBJECTS,
  type ActionId,
  type PetId,
  type Subject,
  type Task,
  type TaskBank,
} from './types';
import { PETS_BY_ID } from '../data/pets';
import { makeBank, makeChoiceTask, makeMultiTask, makeNumericTask } from '../test/fixtures';

function makeCtx(bank: TaskBank, seed = 42): GameContext {
  return {
    bank,
    tasksById: new Map(Object.values(bank).flat().map((task) => [task.id, task])),
    petsById: PETS_BY_ID,
    rng: createSeededRng(seed),
  };
}

function setup(seed = 42) {
  const bank = makeBank(3);
  const ctx = makeCtx(bank, seed);
  const initial = createInitialState();

  const withPet = (): GameState =>
    reduceGame(initial, { type: 'SELECT_PET', petId: 'cat' }, ctx);

  const toTask = (): GameState => {
    let state = withPet();
    state = reduceGame(state, { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    state = reduceGame(state, { type: 'PICK_FOOD', foodId: 'fish' }, ctx);
    return state;
  };

  return { bank, ctx, initial, withPet, toTask };
}

function getTask(ctx: GameContext, state: GameState): Task {
  const task = state.currentTaskId === null ? undefined : ctx.tasksById.get(state.currentTaskId);
  if (task === undefined) {
    throw new Error('Expected a current task');
  }
  return task;
}

function findSuitableFoodId(state: GameState): string {
  const chooseFood = state.chooseFood;
  if (chooseFood === null) {
    throw new Error('Expected chooseFood state');
  }
  const id = chooseFood.choices.find((foodId) =>
    PETS_BY_ID.cat.foods.some((food) => food.id === foodId && food.suitable),
  );
  if (id === undefined) {
    throw new Error('Expected a suitable food choice');
  }
  return id;
}

function makeNumericBank(count = 3): TaskBank {
  const bank = {} as Record<Subject, Task[]>;
  for (const subject of SUBJECTS) {
    bank[subject] = Array.from({ length: count }, (_, index) =>
      makeNumericTask({
        id: `${subject}-${String(index + 1).padStart(3, '0')}`,
        subject,
      }),
    );
  }
  return bank;
}

function finishOneCycle(state: GameState, ctx: GameContext): GameState {
  let next = state;
  const need = next.activeNeed;
  if (need === null) {
    throw new Error('Expected an active need');
  }
  next = reduceGame(next, { type: 'SELECT_ACTION', action: need }, ctx);
  if (next.phase === 'choose-food') {
    next = reduceGame(next, { type: 'PICK_FOOD', foodId: findSuitableFoodId(next) }, ctx);
  }
  const task = getTask(ctx, next);
  const answer = task.format === 'choice' ? task.correctAnswer : '';
  next = reduceGame(next, { type: 'SUBMIT_ANSWER', answer }, ctx);
  return reduceGame(next, { type: 'FINISH_REACTION' }, ctx);
}

describe('session (Task 11)', () => {
  it('1. createInitialState задаёт пустое стартовое состояние', () => {
    const state = createInitialState();
    expect(state.selectedPetId).toBeNull();
    expect(state.phase).toBe('idle');
    expect(state.activeNeed).toBeNull();
    expect(state.recentNeeds).toEqual([]);
    expect(state.stars).toBe(0);
    for (const petId of PET_IDS) {
      expect(state.careCounts[petId]).toBe(0);
    }
    expect(state.queues).toEqual(createQueues());
    expect(state.selectedAction).toBeNull();
    expect(state.chooseFood).toBeNull();
    expect(state.chosenFoodId).toBeNull();
    expect(state.currentTaskId).toBeNull();
    expect(state.displayOrder).toEqual([]);
    expect(state.taskFeedback).toBe('none');
    expect(state.wrongAttempts).toBe(0);
    expect(state.onboardingSeen).toBe(false);
    expect(state.voiceEnabled).toBe(true);
    expect(FIRST_NEED).toBe('feed');
  });

  it('2. SELECT_PET выбирает питомца и первую потребность, сохраняя прогресс', () => {
    const { ctx, initial, withPet } = setup();
    const cat = withPet();
    expect(cat.selectedPetId).toBe('cat');
    expect(cat.activeNeed).toBe('feed');
    expect(cat.recentNeeds).toEqual(['feed']);
    expect(cat.phase).toBe('idle');
    expect(cat.onboardingSeen).toBe(false);

    let state = reduceGame(cat, { type: 'DISMISS_ONBOARDING' }, ctx);
    state = reduceGame(state, { type: 'SET_VOICE', enabled: false }, ctx);
    state = reduceGame(state, { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    state = reduceGame(state, { type: 'PICK_FOOD', foodId: 'fish' }, ctx);
    state = reduceGame(state, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    state = reduceGame(state, { type: 'FINISH_REACTION' }, ctx);
    expect(state.stars).toBe(1);
    expect(state.careCounts.cat).toBe(1);
    const queuesBefore = structuredClone(state.queues);

    const changed = reduceGame(state, { type: 'CHANGE_PET' }, ctx);
    const reselected = reduceGame(changed, { type: 'SELECT_PET', petId: 'dog' }, ctx);

    expect(reselected.selectedPetId).toBe('dog');
    expect(reselected.activeNeed).toBe('feed');
    expect(reselected.recentNeeds).toEqual(['feed']);
    expect(reselected.phase).toBe('idle');
    expect(reselected.onboardingSeen).toBe(true);
    expect(reselected.voiceEnabled).toBe(false);
    expect(reselected.stars).toBe(1);
    expect(reselected.careCounts).toEqual(state.careCounts);
    expect(reselected.queues).toEqual(queuesBefore);

    // onboardingSeen не меняется при выборе питомца
    const selectedAgain = reduceGame(initial, { type: 'SELECT_PET', petId: 'cat' }, ctx);
    expect(selectedAgain.onboardingSeen).toBe(false);
  });

  it('3. SELECT_ACTION с действием не равным activeNeed возвращает то же состояние', () => {
    const { ctx, withPet } = setup();
    const state = withPet();
    const queuesBefore = structuredClone(state.queues);
    const next = reduceGame(state, { type: 'SELECT_ACTION', action: 'play' }, ctx);
    expect(next).toBe(state);
    expect(next.queues).toEqual(queuesBefore);
    expect(next.currentTaskId).toBeNull();
    expect(next.phase).toBe('idle');

    const playState: GameState = { ...state, activeNeed: 'play', recentNeeds: ['play'] };
    expect(reduceGame(playState, { type: 'SELECT_ACTION', action: 'water' }, ctx)).toBe(
      playState,
    );
  });

  it('4. SELECT_ACTION feed открывает выбор корма без вытягивания задания', () => {
    const { ctx, withPet } = setup();
    const state = withPet();
    const snapshot = structuredClone(state);
    const next = reduceGame(state, { type: 'SELECT_ACTION', action: 'feed' }, ctx);

    expect(next.phase).toBe('choose-food');
    expect(next.selectedAction).toBe('feed');
    expect(next.chooseFood).not.toBeNull();
    expect(next.chooseFood?.feedback).toBeNull();
    const choices = next.chooseFood?.choices ?? [];
    expect(choices).toHaveLength(4);
    expect(new Set(choices).size).toBe(4);
    const catFoods = PETS_BY_ID.cat.foods;
    const suitable = choices.filter((id) => catFoods.find((food) => food.id === id)?.suitable);
    const unsuitable = choices.filter((id) => {
      const food = catFoods.find((item) => item.id === id);
      return food !== undefined && !food.suitable;
    });
    expect(suitable).toHaveLength(2);
    expect(unsuitable).toHaveLength(2);
    expect(next.currentTaskId).toBeNull();
    expect(next.queues).toEqual(state.queues);
    expect(state).toEqual(snapshot);
  });

  it('5. PICK_FOOD неподходящего корма показывает отказ и не меняет фазу и мешки', () => {
    const { ctx, withPet } = setup();
    const choose = reduceGame(withPet(), { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    const snapshot = structuredClone(choose);
    expect(choose.chooseFood?.choices).toContain('chocolate');
    const next = reduceGame(choose, { type: 'PICK_FOOD', foodId: 'chocolate' }, ctx);

    expect(next.phase).toBe('choose-food');
    expect(next.chooseFood?.feedback).toEqual({ foodId: 'chocolate', suitable: false });
    expect(next.chooseFood?.choices).toEqual(choose.chooseFood?.choices);
    expect(next.chosenFoodId).toBeNull();
    expect(next.currentTaskId).toBeNull();
    expect(next.queues).toEqual(choose.queues);
    expect(choose).toEqual(snapshot);
  });

  it('6. PICK_FOOD подходящего корма вытягивает задание и переводит в task', () => {
    const { ctx, withPet } = setup();
    const choose = reduceGame(withPet(), { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    expect(choose.chooseFood?.choices).toContain('fish');
    const snapshot = structuredClone(choose);
    const next = reduceGame(choose, { type: 'PICK_FOOD', foodId: 'fish' }, ctx);

    expect(next.phase).toBe('task');
    expect(next.chosenFoodId).toBe('fish');
    expect(next.chooseFood).toBeNull();
    expect(next.selectedAction).toBe('feed');
    expect(next.currentTaskId).not.toBeNull();
    const task = getTask(ctx, next);
    expect(ctx.bank[task.subject].some((item) => item.id === task.id)).toBe(true);
    expect(task.format).not.toBe('numeric');
    if (task.format !== 'numeric') {
      expect([...next.displayOrder].sort((a, b) => a - b)).toEqual(
        task.options.map((_, index) => index),
      );
      expect(next.displayOrder).toHaveLength(task.options.length);
    }
    expect(next.taskFeedback).toBe('none');
    expect(next.wrongAttempts).toBe(0);
    expect(next.queues).not.toEqual(choose.queues);
    expect(choose).toEqual(snapshot);
  });

  it('7. CANCEL_FOOD из choose-food возвращает в idle, сохраняя потребность', () => {
    const { ctx, withPet } = setup();
    const choose = reduceGame(withPet(), { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    const snapshot = structuredClone(choose);
    const next = reduceGame(choose, { type: 'CANCEL_FOOD' }, ctx);

    expect(next.phase).toBe('idle');
    expect(next.selectedAction).toBeNull();
    expect(next.chooseFood).toBeNull();
    expect(next.activeNeed).toBe('feed');
    expect(next.recentNeeds).toEqual(['feed']);
    expect(next.chosenFoodId).toBeNull();
    expect(next.currentTaskId).toBeNull();
    expect(next.queues).toEqual(choose.queues);
    expect(choose).toEqual(snapshot);
  });

  it('8. Неверный SUBMIT_ANSWER переводит в wrong и игнорирует повтор', () => {
    const { ctx, toTask } = setup();
    const task = toTask();
    const snapshot = structuredClone(task);
    const wrong = reduceGame(task, { type: 'SUBMIT_ANSWER', answer: 'нет' }, ctx);

    expect(wrong.phase).toBe('task');
    expect(wrong.taskFeedback).toBe('wrong');
    expect(wrong.wrongAttempts).toBe(1);
    expect(wrong.stars).toBe(0);
    expect(wrong.careCounts.cat).toBe(0);
    expect(wrong.currentTaskId).toBe(task.currentTaskId);
    expect(wrong.displayOrder).toEqual(task.displayOrder);
    expect(wrong.queues).toEqual(task.queues);
    expect(wrong.chosenFoodId).toBe('fish');
    expect(task).toEqual(snapshot);

    const repeated = reduceGame(wrong, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    expect(repeated).toBe(wrong);
    expect(repeated.stars).toBe(0);
    expect(repeated.wrongAttempts).toBe(1);
    expect(repeated.taskFeedback).toBe('wrong');
  });

  it('9. SHOW_HINT и RETRY_AFTER_HINT: подсказка, игнор ответа, перемешивание', () => {
    const { ctx, toTask } = setup();
    const task = toTask();
    const wrong = reduceGame(task, { type: 'SUBMIT_ANSWER', answer: 'нет' }, ctx);

    const hint = reduceGame(wrong, { type: 'SHOW_HINT' }, ctx);
    expect(hint.taskFeedback).toBe('hint');
    expect(hint.phase).toBe('task');
    expect(hint.currentTaskId).toBe(task.currentTaskId);
    expect(hint.displayOrder).toEqual(wrong.displayOrder);
    expect(hint.wrongAttempts).toBe(1);
    expect(hint.queues).toEqual(wrong.queues);

    const answerInHint = reduceGame(hint, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    expect(answerInHint).toBe(hint);
    expect(answerInHint.stars).toBe(0);

    const retried = reduceGame(hint, { type: 'RETRY_AFTER_HINT' }, ctx);
    expect(retried.taskFeedback).toBe('none');
    expect(retried.currentTaskId).toBe(task.currentTaskId);
    expect(retried.wrongAttempts).toBe(1);
    expect(retried.phase).toBe('task');
    expect(retried.queues).toEqual(task.queues);
    expect([...retried.displayOrder].sort((a, b) => a - b)).toEqual(
      [...task.displayOrder].sort((a, b) => a - b),
    );
    if (task.displayOrder.length >= 2) {
      expect(retried.displayOrder).not.toEqual(task.displayOrder);
    }
  });

  it('10. RETRY_WITHOUT_HINT возвращает none из wrong и игнорируется в hint/none', () => {
    const { ctx, toTask } = setup();
    const task = toTask();
    const wrong = reduceGame(task, { type: 'SUBMIT_ANSWER', answer: 'нет' }, ctx);
    const retried = reduceGame(wrong, { type: 'RETRY_WITHOUT_HINT' }, ctx);

    expect(retried.taskFeedback).toBe('none');
    expect(retried.currentTaskId).toBe(task.currentTaskId);
    expect(retried.wrongAttempts).toBe(1);
    expect(retried.queues).toEqual(task.queues);
    if (task.displayOrder.length >= 2) {
      expect(retried.displayOrder).not.toEqual(task.displayOrder);
    }
    expect([...retried.displayOrder].sort((a, b) => a - b)).toEqual(
      [...task.displayOrder].sort((a, b) => a - b),
    );

    const hint = reduceGame(wrong, { type: 'SHOW_HINT' }, ctx);
    expect(reduceGame(hint, { type: 'RETRY_WITHOUT_HINT' }, ctx)).toBe(hint);
    expect(reduceGame(retried, { type: 'RETRY_WITHOUT_HINT' }, ctx)).toBe(retried);
  });

  it('11. Верный SUBMIT_ANSWER даёт реакцию и звезду; повтор и ранний FINISH_REACTION игнорируются', () => {
    const { ctx, toTask } = setup();
    const task = toTask();
    const snapshot = structuredClone(task);

    expect(reduceGame(task, { type: 'FINISH_REACTION' }, ctx)).toBe(task);

    const reaction = reduceGame(task, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    expect(reaction.phase).toBe('reaction');
    expect(reaction.stars).toBe(1);
    expect(reaction.careCounts.cat).toBe(1);
    expect(reaction.careCounts.dog).toBe(0);
    expect(reaction.currentTaskId).toBeNull();
    expect(reaction.displayOrder).toEqual([]);
    expect(reaction.taskFeedback).toBe('none');
    expect(reaction.wrongAttempts).toBe(0);
    expect(reaction.chosenFoodId).toBe('fish');
    expect(reaction.selectedAction).toBe('feed');
    expect(reaction.queues).toEqual(task.queues);
    expect(task).toEqual(snapshot);

    const repeated = reduceGame(reaction, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    expect(repeated).toBe(reaction);
    expect(repeated.stars).toBe(1);
    expect(repeated.careCounts.cat).toBe(1);
  });

  it('12. FINISH_REACTION выбирает новую потребность и сбрасывает попытку', () => {
    const { ctx, toTask } = setup();
    const task = toTask();
    const reaction = reduceGame(task, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    const snapshot = structuredClone(reaction);
    const next = reduceGame(reaction, { type: 'FINISH_REACTION' }, ctx);

    expect(next.phase).toBe('idle');
    expect(next.activeNeed).not.toBeNull();
    expect(next.activeNeed).not.toBe('feed');
    expect(next.recentNeeds[next.recentNeeds.length - 1]).toBe(next.activeNeed);
    expect(next.recentNeeds).toHaveLength(2);
    expect(next.recentNeeds.length).toBeLessThanOrEqual(4);
    expect(next.selectedAction).toBeNull();
    expect(next.chosenFoodId).toBeNull();
    expect(next.chooseFood).toBeNull();
    expect(next.currentTaskId).toBeNull();
    expect(next.displayOrder).toEqual([]);
    expect(next.taskFeedback).toBe('none');
    expect(next.wrongAttempts).toBe(0);
    expect(next.stars).toBe(1);
    expect(next.careCounts.cat).toBe(1);
    expect(next.queues).toEqual(reaction.queues);
    expect(reaction).toEqual(snapshot);

    const repeated = reduceGame(next, { type: 'FINISH_REACTION' }, ctx);
    expect(repeated).toBe(next);
    expect(repeated.stars).toBe(1);
  });

  it('12a. Серия циклов удерживает recentNeeds ≤ 4 и не повторяет последние 4 потребности', () => {
    const { ctx, withPet } = setup();
    let state = withPet();
    for (let cycle = 0; cycle < 8; cycle++) {
      const recentBefore = [...state.recentNeeds];
      state = finishOneCycle(state, ctx);
      expect(state.phase).toBe('idle');
      expect(state.recentNeeds.length).toBeLessThanOrEqual(4);
      expect(state.recentNeeds[state.recentNeeds.length - 1]).toBe(state.activeNeed);
      expect(recentBefore.slice(-4)).not.toContain(state.activeNeed);
      expect(state.stars).toBe(cycle + 1);
      expect(state.careCounts.cat).toBe(cycle + 1);
    }
  });

  it('13. Не-feed потребность сразу открывает задание без выбора корма', () => {
    const { ctx, withPet } = setup();
    const base = withPet();
    const playState: GameState = {
      ...base,
      activeNeed: 'play',
      recentNeeds: ['play'],
    };
    const next = reduceGame(playState, { type: 'SELECT_ACTION', action: 'play' }, ctx);

    expect(next.phase).toBe('task');
    expect(next.selectedAction).toBe('play');
    expect(next.chooseFood).toBeNull();
    expect(next.chosenFoodId).toBeNull();
    expect(next.currentTaskId).not.toBeNull();
    expect(next.taskFeedback).toBe('none');
    expect(next.wrongAttempts).toBe(0);
    expect(getTask(ctx, next)).toBeDefined();
    expect(next.queues).not.toEqual(base.queues);

    // После реакции новая потребность (не feed) тоже сразу открывает задание
    let feedState = base;
    feedState = reduceGame(feedState, { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    const suitableId = findSuitableFoodId(feedState);
    feedState = reduceGame(feedState, { type: 'PICK_FOOD', foodId: suitableId }, ctx);
    feedState = reduceGame(feedState, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    const afterReaction = reduceGame(feedState, { type: 'FINISH_REACTION' }, ctx);
    expect(afterReaction.activeNeed).not.toBe('feed');
    const need = afterReaction.activeNeed as ActionId;
    const opened = reduceGame(afterReaction, { type: 'SELECT_ACTION', action: need }, ctx);
    expect(opened.phase).toBe('task');
    expect(opened.chooseFood).toBeNull();
    expect(opened.chosenFoodId).toBeNull();
    expect(opened.selectedAction).toBe(need);
  });

  it('14. Числовая задача не перемешивается; choice с rng=0 меняет порядок после retry', () => {
    const numericBank = makeNumericBank();
    const ctx = makeCtx(numericBank, 42);
    let state = reduceGame(createInitialState(), { type: 'SELECT_PET', petId: 'cat' }, ctx);
    state = reduceGame(state, { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    const suitableId = findSuitableFoodId(state);
    state = reduceGame(state, { type: 'PICK_FOOD', foodId: suitableId }, ctx);
    expect(state.phase).toBe('task');

    const task = getTask(ctx, state);
    expect(task.format).toBe('numeric');
    expect(state.displayOrder).toEqual([]);
    expect(makeDisplayOrder(task, createSeededRng(42))).toEqual([]);
    expect(reshuffleDisplayOrder([], createSeededRng(42))).toEqual([]);

    const wrong = reduceGame(state, { type: 'SUBMIT_ANSWER', answer: 5 }, ctx);
    expect(wrong.taskFeedback).toBe('wrong');
    const retried = reduceGame(wrong, { type: 'RETRY_WITHOUT_HINT' }, ctx);
    expect(retried.taskFeedback).toBe('none');
    expect(retried.currentTaskId).toBe(state.currentTaskId);
    expect(retried.displayOrder).toEqual([]);

    const correct = reduceGame(retried, { type: 'SUBMIT_ANSWER', answer: 4 }, ctx);
    expect(correct.phase).toBe('reaction');
    expect(correct.stars).toBe(1);
    expect(correct.careCounts.cat).toBe(1);

    // Защита от одинаковой перестановки при rng, всегда возвращающем 0
    const choiceTask = makeChoiceTask();
    const zero = () => 0;
    const order = makeDisplayOrder(choiceTask, zero);
    expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
    const reshuffled = reshuffleDisplayOrder(order, zero);
    expect(reshuffled).not.toEqual(order);
    expect([...reshuffled].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);

    const multiTask = makeMultiTask();
    const multiOrder = makeDisplayOrder(multiTask, zero);
    expect([...multiOrder].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
    const multiReshuffled = reshuffleDisplayOrder(multiOrder, zero);
    expect(multiReshuffled).not.toEqual(multiOrder);
    expect([...multiReshuffled].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);

    // Перестановка с обычным rng тоже сохраняет набор индексов
    const seeded = reshuffleDisplayOrder(order, createSeededRng(7));
    expect([...seeded].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
  });

  it('15. SET_VOICE, DISMISS_ONBOARDING, CHANGE_PET и RESET_PROGRESS', () => {
    const { ctx, initial } = setup();

    let state = reduceGame(initial, { type: 'SELECT_PET', petId: 'cat' }, ctx);
    state = reduceGame(state, { type: 'DISMISS_ONBOARDING' }, ctx);
    expect(state.onboardingSeen).toBe(true);
    state = reduceGame(state, { type: 'SET_VOICE', enabled: false }, ctx);
    expect(state.voiceEnabled).toBe(false);
    expect(state.selectedPetId).toBe('cat');
    state = reduceGame(state, { type: 'SET_VOICE', enabled: true }, ctx);
    expect(state.voiceEnabled).toBe(true);
    state = reduceGame(state, { type: 'SET_VOICE', enabled: false }, ctx);

    state = reduceGame(state, { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    state = reduceGame(state, { type: 'PICK_FOOD', foodId: 'fish' }, ctx);
    state = reduceGame(state, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);
    state = reduceGame(state, { type: 'FINISH_REACTION' }, ctx);
    expect(state.stars).toBe(1);
    expect(state.careCounts.cat).toBe(1);
    expect(state.phase).toBe('idle');

    // CHANGE_PET из idle/реакции очищает выбор питомца, но сохраняет прогресс
    const changed = reduceGame(state, { type: 'CHANGE_PET' }, ctx);
    expect(changed.selectedPetId).toBeNull();
    expect(changed.activeNeed).toBeNull();
    expect(changed.recentNeeds).toEqual([]);
    expect(changed.phase).toBe('idle');
    expect(changed.selectedAction).toBeNull();
    expect(changed.chooseFood).toBeNull();
    expect(changed.chosenFoodId).toBeNull();
    expect(changed.currentTaskId).toBeNull();
    expect(changed.displayOrder).toEqual([]);
    expect(changed.taskFeedback).toBe('none');
    expect(changed.wrongAttempts).toBe(0);
    expect(changed.stars).toBe(1);
    expect(changed.careCounts).toEqual(state.careCounts);
    expect(changed.queues).toEqual(state.queues);
    expect(changed.onboardingSeen).toBe(true);
    expect(changed.voiceEnabled).toBe(false);

    // CHANGE_PET в фазе task отменяет задание, но оно остаётся израсходованным
    const taskSetup = setup();
    const taskState = taskSetup.toTask();
    expect(taskState.phase).toBe('task');
    const taskQueues = structuredClone(taskState.queues);
    const cancelled = reduceGame(taskState, { type: 'CHANGE_PET' }, taskSetup.ctx);
    expect(cancelled.phase).toBe('idle');
    expect(cancelled.selectedPetId).toBeNull();
    expect(cancelled.activeNeed).toBeNull();
    expect(cancelled.recentNeeds).toEqual([]);
    expect(cancelled.selectedAction).toBeNull();
    expect(cancelled.chooseFood).toBeNull();
    expect(cancelled.chosenFoodId).toBeNull();
    expect(cancelled.currentTaskId).toBeNull();
    expect(cancelled.displayOrder).toEqual([]);
    expect(cancelled.taskFeedback).toBe('none');
    expect(cancelled.wrongAttempts).toBe(0);
    expect(cancelled.queues).toEqual(taskQueues);
    expect(cancelled.queues).toEqual(taskState.queues);

    // RESET_PROGRESS возвращает начальное состояние, сохраняя voiceEnabled
    const resetFromFalse = reduceGame(state, { type: 'RESET_PROGRESS' }, ctx);
    expect(resetFromFalse).toEqual({ ...createInitialState(), voiceEnabled: false });
    expect(resetFromFalse.selectedPetId).toBeNull();
    expect(resetFromFalse.stars).toBe(0);
    expect(resetFromFalse.careCounts.cat).toBe(0);
    expect(resetFromFalse.onboardingSeen).toBe(false);
    expect(resetFromFalse.queues).toEqual(createQueues());
    expect(resetFromFalse.voiceEnabled).toBe(false);

    const voiceOn = reduceGame(state, { type: 'SET_VOICE', enabled: true }, ctx);
    const resetFromTrue = reduceGame(voiceOn, { type: 'RESET_PROGRESS' }, ctx);
    expect(resetFromTrue).toEqual(createInitialState());
    expect(resetFromTrue.voiceEnabled).toBe(true);

    // Исходное состояние не мутировано
    expect(state.stars).toBe(1);
    expect(taskState.phase).toBe('task');
  });

  it('16. Недопустимые для фазы переходы возвращают тот же объект состояния', () => {
    const { ctx, initial } = setup();
    const noPet = initial;
    const idle = reduceGame(initial, { type: 'SELECT_PET', petId: 'cat' }, ctx);
    const chooseFood = reduceGame(idle, { type: 'SELECT_ACTION', action: 'feed' }, ctx);
    const taskState = reduceGame(chooseFood, { type: 'PICK_FOOD', foodId: 'fish' }, ctx);
    const wrong = reduceGame(taskState, { type: 'SUBMIT_ANSWER', answer: 'нет' }, ctx);
    const hint = reduceGame(wrong, { type: 'SHOW_HINT' }, ctx);
    const reaction = reduceGame(taskState, { type: 'SUBMIT_ANSWER', answer: 'да' }, ctx);

    const same = (state: GameState, action: GameAction) => {
      expect(reduceGame(state, action, ctx)).toBe(state);
    };

    // PICK_FOOD не в choose-food и с неизвестным/недоступным кормом
    for (const state of [noPet, idle, taskState, wrong, hint, reaction]) {
      same(state, { type: 'PICK_FOOD', foodId: 'fish' });
    }
    same(chooseFood, { type: 'PICK_FOOD', foodId: 'unknown-food' });
    same(chooseFood, { type: 'PICK_FOOD', foodId: 'chicken' });

    // CANCEL_FOOD не в choose-food
    for (const state of [noPet, idle, taskState, wrong, hint, reaction]) {
      same(state, { type: 'CANCEL_FOOD' });
    }

    // SHOW_HINT не из wrong
    for (const state of [noPet, idle, chooseFood, taskState, hint, reaction]) {
      same(state, { type: 'SHOW_HINT' });
    }

    // FINISH_REACTION не из reaction
    for (const state of [noPet, idle, chooseFood, taskState, wrong, hint]) {
      same(state, { type: 'FINISH_REACTION' });
    }

    // SUBMIT_ANSWER в неподходящей фазе/обратной связи и без задания
    for (const state of [noPet, idle, chooseFood, wrong, hint, reaction]) {
      same(state, { type: 'SUBMIT_ANSWER', answer: 'да' });
    }
    const missingTask: GameState = { ...taskState, currentTaskId: 'missing-task' };
    same(missingTask, { type: 'SUBMIT_ANSWER', answer: 'да' });

    // RETRY_WITHOUT_HINT только из wrong
    for (const state of [noPet, idle, chooseFood, taskState, hint, reaction]) {
      same(state, { type: 'RETRY_WITHOUT_HINT' });
    }

    // RETRY_AFTER_HINT только из hint
    for (const state of [noPet, idle, chooseFood, taskState, wrong, reaction]) {
      same(state, { type: 'RETRY_AFTER_HINT' });
    }

    // SELECT_ACTION не в idle / без питомца / без потребности
    for (const state of [chooseFood, taskState, wrong, hint, reaction]) {
      same(state, { type: 'SELECT_ACTION', action: 'feed' });
    }
    same(noPet, { type: 'SELECT_ACTION', action: 'feed' });
    const noNeed: GameState = { ...idle, activeNeed: null };
    same(noNeed, { type: 'SELECT_ACTION', action: 'feed' });

    // SELECT_PET только когда питомец не выбран и id валиден
    same(idle, { type: 'SELECT_PET', petId: 'cat' });
    same(idle, { type: 'SELECT_PET', petId: 'dog' });
    same(noPet, { type: 'SELECT_PET', petId: 'dragon' as PetId });
  });
});
