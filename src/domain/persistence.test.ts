import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  STORAGE_VERSION,
  loadState,
  parseStoredState,
  saveState,
  serializeState,
} from './persistence';
import { createInitialState, reduceGame, type GameContext, type GameState } from './session';
import { createSeededRng } from './rng';
import {
  PET_IDS,
  SUBJECTS,
  type ActionId,
  type PetDef,
  type PetId,
  type Subject,
  type Task,
  type TaskBank,
} from './types';
import { PETS_BY_ID } from '../data/pets';
import {
  makeBank,
  makeMultiTask,
  makeNumericTask,
  makeSixPets,
} from '../test/fixtures';

const bank = makeBank(3);
const PETS = PETS_BY_ID;

interface MemoryStorage extends Pick<Storage, 'getItem' | 'setItem'> {
  data: Map<string, string>;
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
  };
}

function makeContext(taskBank: TaskBank, seed = 42): GameContext {
  return {
    bank: taskBank,
    tasksById: new Map(Object.values(taskBank).flat().map((task) => [task.id, task])),
    petsById: PETS,
    rng: createSeededRng(seed),
  };
}

function makeStateAtTask(): GameState {
  const ctx = makeContext(makeBank(3), 42);
  let state = createInitialState();
  state = reduceGame(state, { type: 'SELECT_PET', petId: 'cat' }, ctx);
  state = reduceGame(state, { type: 'SELECT_ACTION', action: 'feed' }, ctx);
  state = reduceGame(state, { type: 'PICK_FOOD', foodId: 'fish' }, ctx);
  if (state.phase !== 'task') {
    throw new Error('Ожидалась фаза задания после выбора подходящего корма');
  }
  return state;
}

function findFoodInChoices(state: GameState, suitable: boolean): string {
  const chooseFoodState = state.chooseFood;
  if (chooseFoodState === null) {
    throw new Error('Ожидалось состояние выбора корма');
  }
  const id = chooseFoodState.choices.find((foodId) =>
    PETS.cat.foods.some((food) => food.id === foodId && food.suitable === suitable),
  );
  if (id === undefined) {
    throw new Error('Ожидался корм в вариантах');
  }
  return id;
}

function createFlow(taskBank: TaskBank = bank, seed = 42) {
  const ctx = makeContext(taskBank, seed);
  const initial = createInitialState();
  const withPet = (petId: PetId = 'cat'): GameState =>
    reduceGame(initial, { type: 'SELECT_PET', petId }, ctx);
  const chooseFood = (): GameState =>
    reduceGame(withPet(), { type: 'SELECT_ACTION', action: 'feed' }, ctx);
  const toTask = (action: ActionId = 'feed'): GameState => {
    let state = withPet();
    if (action !== 'feed') {
      state = { ...state, activeNeed: action, recentNeeds: [action] };
    }
    state = reduceGame(state, { type: 'SELECT_ACTION', action }, ctx);
    if (state.phase === 'choose-food') {
      state = reduceGame(
        state,
        { type: 'PICK_FOOD', foodId: findFoodInChoices(state, true) },
        ctx,
      );
    }
    return state;
  };
  const toReaction = (action: ActionId = 'feed'): GameState => {
    let state = toTask(action);
    const task = state.currentTaskId === null ? undefined : ctx.tasksById.get(state.currentTaskId);
    if (task === undefined) {
      throw new Error('Ожидалось текущее задание');
    }
    const answer = task.format === 'choice' ? task.correctAnswer : '';
    state = reduceGame(state, { type: 'SUBMIT_ANSWER', answer }, ctx);
    return state;
  };
  return { ctx, initial, withPet, chooseFood, toTask, toReaction };
}

function makeFormatBank(kind: 'numeric' | 'multi', count = 2): TaskBank {
  const result = {} as Record<Subject, Task[]>;
  for (const subject of SUBJECTS) {
    result[subject] = Array.from({ length: count }, (_, index) => {
      const id = `${subject}-${String(index + 1).padStart(3, '0')}`;
      return kind === 'numeric'
        ? makeNumericTask({ id, subject })
        : makeMultiTask({ id, subject });
    });
  }
  return result;
}

function rawState(base: GameState, mutate: (raw: any) => void): any {
  const envelope: any = JSON.parse(serializeState(base));
  mutate(envelope.state);
  return envelope;
}

function corrupt(base: GameState, mutate: (raw: any) => void): string {
  return JSON.stringify(rawState(base, mutate));
}

function expectRejected(
  base: GameState,
  mutate: (raw: any) => void,
  customBank: TaskBank = bank,
): void {
  expect(parseStoredState(corrupt(base, mutate), customBank, PETS)).toBeNull();
}

function expectAccepted(
  base: GameState,
  mutate: (raw: any) => void,
  customBank: TaskBank = bank,
): void {
  const envelope = rawState(base, mutate);
  const parsed = parseStoredState(JSON.stringify(envelope), customBank, PETS);
  expect(parsed).toEqual(envelope.state);
}

describe('persistence (Task 12)', () => {
  describe('1. Round-trip', () => {
    it('восстанавливает idle без питомца и с выбранным питомцем', () => {
      const flow = createFlow();
      for (const state of [createInitialState(), flow.withPet()]) {
        expect(parseStoredState(serializeState(state), bank, PETS)).toEqual(state);
      }
    });

    it('восстанавливает choose-food с feedback неподходящего корма', () => {
      const flow = createFlow();
      const base = flow.chooseFood();
      expect(parseStoredState(serializeState(base), bank, PETS)).toEqual(base);

      const unsuitableFoodId = findFoodInChoices(base, false);
      const rejected = reduceGame(
        base,
        { type: 'PICK_FOOD', foodId: unsuitableFoodId },
        flow.ctx,
      );
      expect(rejected.phase).toBe('choose-food');
      expect(rejected.chooseFood?.feedback).toEqual({
        foodId: unsuitableFoodId,
        suitable: false,
      });
      expect(parseStoredState(serializeState(rejected), bank, PETS)).toEqual(rejected);
    });

    it('восстанавливает task с displayOrder, wrong и hint', () => {
      const taskState = makeStateAtTask();
      expect(taskState.phase).toBe('task');
      expect(taskState.displayOrder.length).toBeGreaterThan(0);
      expect(parseStoredState(serializeState(taskState), bank, PETS)).toEqual(taskState);

      const flow = createFlow();
      const base = flow.toTask();
      expect(parseStoredState(serializeState(base), bank, PETS)).toEqual(base);

      const wrong = reduceGame(base, { type: 'SUBMIT_ANSWER', answer: 'нет' }, flow.ctx);
      expect(wrong.phase).toBe('task');
      expect(wrong.taskFeedback).toBe('wrong');
      expect(wrong.wrongAttempts).toBe(1);
      expect(parseStoredState(serializeState(wrong), bank, PETS)).toEqual(wrong);

      const hint = reduceGame(wrong, { type: 'SHOW_HINT' }, flow.ctx);
      expect(hint.taskFeedback).toBe('hint');
      expect(parseStoredState(serializeState(hint), bank, PETS)).toEqual(hint);
    });

    it('восстанавливает reaction', () => {
      const flow = createFlow();
      const reaction = flow.toReaction();
      expect(reaction.phase).toBe('reaction');
      expect(reaction.stars).toBe(1);
      expect(parseStoredState(serializeState(reaction), bank, PETS)).toEqual(reaction);
    });

    it('сериализует конверт с версией', () => {
      expect(STORAGE_KEY).toBe('petty-game/v1');
      expect(STORAGE_VERSION).toBe(1);
      const state = createInitialState();
      expect(JSON.parse(serializeState(state))).toEqual({ version: 1, state });
    });
  });

  describe('2. Конверт и повреждённые данные', () => {
    it('возвращает null для null и битого JSON', () => {
      expect(parseStoredState(null, bank, PETS)).toBeNull();
      expect(parseStoredState('', bank, PETS)).toBeNull();
      expect(parseStoredState('{', bank, PETS)).toBeNull();
      expect(parseStoredState('не json', bank, PETS)).toBeNull();
    });

    it('возвращает null для [] / {} / неверной версии / отсутствия state', () => {
      const state = createInitialState();
      for (const raw of ['[]', '{}', 'null', '"state"', '123']) {
        expect(parseStoredState(raw, bank, PETS)).toBeNull();
      }
      expect(parseStoredState(JSON.stringify({ version: 2, state }), bank, PETS)).toBeNull();
      expect(parseStoredState(JSON.stringify({ version: '1', state }), bank, PETS)).toBeNull();
      expect(parseStoredState(JSON.stringify({ state }), bank, PETS)).toBeNull();
      expect(parseStoredState(JSON.stringify({ version: 1 }), bank, PETS)).toBeNull();
      expect(parseStoredState(JSON.stringify({ version: 1, state: null }), bank, PETS)).toBeNull();
      expect(parseStoredState(JSON.stringify({ version: 1, state: [] }), bank, PETS)).toBeNull();
      expect(parseStoredState(JSON.stringify({ version: 1, state: 'x' }), bank, PETS)).toBeNull();
    });

    it('возвращает null при отсутствии любого обязательного поля state', () => {
      const state = createInitialState();
      for (const key of Object.keys(state)) {
        const raw = corrupt(state, (s) => {
          delete s[key];
        });
        expect(parseStoredState(raw, bank, PETS), key).toBeNull();
      }
    });
  });

  describe('3. Числа и идентификаторы', () => {
    it('отклоняет некорректные stars', () => {
      const state = createInitialState();
      for (const stars of [-1, 1.5, '1', null, true, [], {}]) {
        expectRejected(state, (s) => {
          s.stars = stars;
        });
      }
      expectAccepted(state, (s) => {
        s.stars = 12;
      });
    });

    it('отклоняет неизвестный selectedPetId и активную потребность', () => {
      const flow = createFlow();
      const withPet = flow.withPet();
      for (const petId of ['dragon', 'CAT', 123, '', {}]) {
        expectRejected(withPet, (s) => {
          s.selectedPetId = petId;
        });
      }
      for (const need of ['fly', 'Feed', 7, {}, []]) {
        expectRejected(withPet, (s) => {
          s.activeNeed = need;
        });
      }
      expectRejected(withPet, (s) => {
        s.activeNeed = null;
      });
      expectRejected(withPet, (s) => {
        s.recentNeeds = ['feed'];
        s.activeNeed = 'fly';
      });
    });

    it('отклоняет careCounts без питомца и с некорректными значениями', () => {
      const state = createInitialState();
      for (const petId of PET_IDS) {
        expectRejected(state, (s) => {
          delete s.careCounts[petId];
        });
      }
      for (const bad of [-1, 1.5, '0', null, true]) {
        expectRejected(state, (s) => {
          s.careCounts.cat = bad;
        });
      }
      expectRejected(state, (s) => {
        s.careCounts = [];
      });
      expectRejected(state, (s) => {
        s.careCounts = null;
      });
    });

    it('проверяет recentNeeds: длину 1–4, допустимые значения и конец на activeNeed', () => {
      const flow = createFlow();
      const withPet = flow.withPet();

      expectRejected(withPet, (s) => {
        s.activeNeed = 'walk';
        s.recentNeeds = ['feed', 'water', 'play', 'pet', 'walk'];
      });
      expectRejected(withPet, (s) => {
        s.recentNeeds = [];
      });
      expectRejected(withPet, (s) => {
        s.recentNeeds = ['water'];
      });
      expectRejected(withPet, (s) => {
        s.recentNeeds = ['fly', 'feed'];
      });
      expectRejected(withPet, (s) => {
        s.recentNeeds = 'feed';
      });
      expectRejected(withPet, (s) => {
        s.recentNeeds = [1];
      });

      expectAccepted(withPet, (s) => {
        s.activeNeed = 'pet';
        s.recentNeeds = ['feed', 'water', 'play', 'pet'];
      });
    });

    it('требует пустые поля при отсутствии питомца и корректные булевы флаги', () => {
      const state = createInitialState();
      expectRejected(state, (s) => {
        s.activeNeed = 'feed';
      });
      expectRejected(state, (s) => {
        s.recentNeeds = ['feed'];
      });
      expectRejected(state, (s) => {
        s.selectedAction = 'feed';
      });

      for (const field of ['onboardingSeen', 'voiceEnabled'] as const) {
        for (const bad of [0, 1, 'true', null, []]) {
          expectRejected(state, (s) => {
            s[field] = bad;
          });
        }
      }
    });

    it('отклоняет некорректные phase, taskFeedback и wrongAttempts', () => {
      const initial = createInitialState();
      for (const phase of ['sleeping', '', null, 1]) {
        expectRejected(initial, (s) => {
          s.phase = phase;
        });
      }

      const reaction = createFlow().toReaction();
      for (const feedback of ['oops', '', null, 1]) {
        expectRejected(reaction, (s) => {
          s.taskFeedback = feedback;
        });
      }
      for (const attempts of [-1, 1.5, '0', null]) {
        expectRejected(reaction, (s) => {
          s.wrongAttempts = attempts;
        });
      }
    });
  });

  describe('4. Очереди', () => {
    it('принимает пустые очереди и корректные непустые мешки', () => {
      const state = createInitialState();
      expect(parseStoredState(serializeState(state), bank, PETS)).toEqual(state);

      expectAccepted(state, (s) => {
        s.queues.subjectBag = ['math', 'logic'];
        s.queues.subjectLast = 'logic';
        s.queues.taskBags.math = ['math-001', 'math-002'];
        s.queues.taskBags.logic = ['logic-003'];
        s.queues.taskLast.math = 'math-003';
        s.queues.taskLast.logic = null;
      });

      expectAccepted(state, (s) => {
        s.queues.subjectBag = ['math', 'russian', 'world', 'logic'];
        s.queues.subjectLast = 'world';
      });
    });

    it('отклоняет некорректные предметы в subjectBag', () => {
      const state = createInitialState();
      for (const subjectBag of [
        ['art'],
        ['math', 'math'],
        ['math', 'russian', 'world', 'logic', 'math'],
        [1],
        'math',
        null,
        {},
      ]) {
        expectRejected(state, (s) => {
          s.queues.subjectBag = subjectBag;
        });
      }
    });

    it('отклоняет некорректный subjectLast и отсутствующие/неверные ключи очередей', () => {
      const state = createInitialState();
      for (const subjectLast of ['art', 'Math', 1, [], {}]) {
        expectRejected(state, (s) => {
          s.queues.subjectLast = subjectLast;
        });
      }
      expectRejected(state, (s) => {
        delete s.queues.subjectLast;
      });
      expectRejected(state, (s) => {
        delete s.queues.subjectBag;
      });
      expectRejected(state, (s) => {
        delete s.queues.taskBags;
      });
      expectRejected(state, (s) => {
        delete s.queues.taskLast;
      });
      expectRejected(state, (s) => {
        s.queues.taskBags = [];
      });
      expectRejected(state, (s) => {
        s.queues.taskLast = [];
      });

      for (const subject of SUBJECTS) {
        expectRejected(state, (s) => {
          delete s.queues.taskBags[subject];
        });
        expectRejected(state, (s) => {
          delete s.queues.taskLast[subject];
        });
        expectRejected(state, (s) => {
          s.queues.taskBags[subject] = 'x';
        });
        expectRejected(state, (s) => {
          s.queues.taskBags[subject] = null;
        });
        expectRejected(state, (s) => {
          s.queues.taskLast[subject] = 42;
        });
        expectRejected(state, (s) => {
          s.queues.taskLast[subject] = {};
        });
      }
    });

    it('отклоняет чужие, отсутствующие в банке и повторяющиеся id заданий', () => {
      const state = createInitialState();
      expectRejected(state, (s) => {
        s.queues.taskBags.math = ['russian-001'];
      });
      expectRejected(state, (s) => {
        s.queues.taskBags.math = ['math-999'];
      });
      expectRejected(state, (s) => {
        s.queues.taskBags.math = ['math-001', 'math-001'];
      });
      expectRejected(state, (s) => {
        s.queues.taskBags.math = [123];
      });

      for (const subject of SUBJECTS) {
        const other = subject === 'math' ? 'russian' : 'math';
        expectRejected(state, (s) => {
          s.queues.taskLast[subject] = `${other}-001`;
        });
        expectRejected(state, (s) => {
          s.queues.taskLast[subject] = `${subject}-999`;
        });
      }
    });
  });

  describe('5. Согласованность фаз', () => {
    const initial = createInitialState();
    const flow = createFlow();
    const idlePet = flow.withPet();
    const chooseFood = flow.chooseFood();
    const rejectedFoodId = findFoodInChoices(chooseFood, false);
    const rejectedFood = reduceGame(
      chooseFood,
      { type: 'PICK_FOOD', foodId: rejectedFoodId },
      flow.ctx,
    );
    const taskFeed = flow.toTask('feed');
    const taskWater = flow.toTask('water');
    const wrongTask = reduceGame(taskFeed, { type: 'SUBMIT_ANSWER', answer: 'нет' }, flow.ctx);
    const reactionFeed = flow.toReaction('feed');
    const reactionWater = flow.toReaction('water');

    it('idle: принимает валидные состояния с питомцем и без', () => {
      expectAccepted(initial, () => {});
      expectAccepted(idlePet, () => {});
    });

    it('idle: отклоняет нарушения при выбранном питомце', () => {
      expectRejected(idlePet, (s) => {
        s.selectedAction = 'feed';
      });
      expectRejected(idlePet, (s) => {
        s.currentTaskId = 'math-001';
      });
      expectRejected(idlePet, (s) => {
        s.chooseFood = { choices: ['fish', 'chicken', 'chocolate', 'candy'], feedback: null };
      });
      expectRejected(idlePet, (s) => {
        s.chosenFoodId = 'fish';
      });
      expectRejected(idlePet, (s) => {
        s.taskFeedback = 'wrong';
        s.wrongAttempts = 1;
      });
      expectRejected(idlePet, (s) => {
        s.taskFeedback = 'hint';
        s.wrongAttempts = 1;
      });
      expectRejected(idlePet, (s) => {
        s.wrongAttempts = 1;
      });
      expectRejected(idlePet, (s) => {
        s.displayOrder = [1, 0];
      });
      expectRejected(idlePet, (s) => {
        s.activeNeed = null;
      });
      expectRejected(idlePet, (s) => {
        s.recentNeeds = [];
      });
    });

    it('idle: без питомца требует пустую попытку и активную потребность null', () => {
      expectRejected(initial, (s) => {
        s.activeNeed = 'feed';
      });
      expectRejected(initial, (s) => {
        s.recentNeeds = ['feed'];
      });
      expectRejected(initial, (s) => {
        s.selectedAction = 'feed';
      });
      expectRejected(initial, (s) => {
        s.chooseFood = { choices: ['fish', 'chicken', 'chocolate', 'candy'], feedback: null };
      });
      expectRejected(initial, (s) => {
        s.chosenFoodId = 'fish';
      });
      expectRejected(initial, (s) => {
        s.currentTaskId = 'math-001';
      });
      expectRejected(initial, (s) => {
        s.displayOrder = [0, 1];
      });
      expectRejected(initial, (s) => {
        s.taskFeedback = 'wrong';
        s.wrongAttempts = 1;
      });
      expectRejected(initial, (s) => {
        s.wrongAttempts = 1;
      });
      for (const phase of ['choose-food', 'task', 'reaction']) {
        expectRejected(initial, (s) => {
          s.phase = phase;
        });
      }
    });

    it('choose-food: принимает валидный выбор корма и feedback неподходящего корма', () => {
      expectAccepted(chooseFood, () => {});
      expectAccepted(rejectedFood, () => {});
    });

    it('choose-food: отклоняет нарушения инвариантов', () => {
      expectRejected(chooseFood, (s) => {
        s.activeNeed = 'water';
        s.recentNeeds = ['water'];
      });
      expectRejected(chooseFood, (s) => {
        s.selectedAction = 'water';
      });
      expectRejected(chooseFood, (s) => {
        s.selectedAction = null;
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood = null;
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood = 'food';
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.choices = ['fish', 'chicken', 'chocolate'];
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.choices = ['fish', 'chicken', 'cat-food', 'chocolate', 'candy'];
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.choices = 'fish';
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.choices = ['fish', 'chicken', 'chocolate', 'meat'];
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.choices = ['fish', 'chicken', 'chocolate', 'pizza'];
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.choices = ['fish', 'chicken', 'chocolate', 42];
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.choices = ['fish', 'fish', 'chocolate', 'candy'];
      });

      const filler = PETS.cat.foods
        .map((food) => food.id)
        .find((foodId) => !rejectedFood.chooseFood!.choices.includes(foodId));
      expectRejected(rejectedFood, (s) => {
        s.chooseFood.feedback = { foodId: filler, suitable: false };
      });
      expectRejected(rejectedFood, (s) => {
        s.chooseFood.feedback = { foodId: rejectedFoodId, suitable: 'false' };
      });
      expectRejected(rejectedFood, (s) => {
        s.chooseFood.feedback = { foodId: rejectedFoodId };
      });
      expectRejected(rejectedFood, (s) => {
        s.chooseFood.feedback = 'bad';
      });
      expectRejected(rejectedFood, (s) => {
        s.chooseFood.feedback = { foodId: 123, suitable: false };
      });
      expectRejected(chooseFood, (s) => {
        s.chooseFood.feedback = { foodId: 'pizza', suitable: false };
      });

      expectRejected(chooseFood, (s) => {
        s.chosenFoodId = 'fish';
      });
      expectRejected(chooseFood, (s) => {
        s.currentTaskId = 'math-001';
      });
      expectRejected(chooseFood, (s) => {
        s.taskFeedback = 'wrong';
        s.wrongAttempts = 1;
      });
      expectRejected(chooseFood, (s) => {
        s.taskFeedback = 'hint';
        s.wrongAttempts = 1;
      });
      expectRejected(chooseFood, (s) => {
        s.wrongAttempts = 1;
      });
      expectRejected(chooseFood, (s) => {
        s.displayOrder = [1, 0];
      });
    });

    it('task: принимает choice, wrong/hint, feed и не-feed', () => {
      expectAccepted(taskFeed, () => {});
      expectAccepted(taskWater, () => {});
      expectAccepted(wrongTask, () => {});
      const hintTask = reduceGame(wrongTask, { type: 'SHOW_HINT' }, flow.ctx);
      expect(hintTask.taskFeedback).toBe('hint');
      expectAccepted(hintTask, () => {});
    });

    it('task: numeric требует [], choice/multi — перестановку', () => {
      const numericBank = makeFormatBank('numeric');
      const numericFlow = createFlow(numericBank, 7);
      const numericTask = numericFlow.toTask('water');
      expect(numericTask.displayOrder).toEqual([]);
      expectAccepted(numericTask, () => {}, numericBank);
      expectRejected(
        numericTask,
        (s) => {
          s.displayOrder = [0];
        },
        numericBank,
      );
      expectRejected(
        numericTask,
        (s) => {
          s.displayOrder = [1];
        },
        numericBank,
      );

      const multiBank = makeFormatBank('multi');
      const multiFlow = createFlow(multiBank, 7);
      const multiTask = multiFlow.toTask('water');
      expect(multiTask.displayOrder).toHaveLength(4);
      expectAccepted(multiTask, () => {}, multiBank);
      expectRejected(
        multiTask,
        (s) => {
          s.displayOrder = [0, 1, 2];
        },
        multiBank,
      );
      expectRejected(
        multiTask,
        (s) => {
          s.displayOrder = [0, 1, 2, 2];
        },
        multiBank,
      );
    });

    it('task: отклоняет нарушения действия, задания, displayOrder и корма', () => {
      expectRejected(taskWater, (s) => {
        s.selectedAction = 'play';
      });
      expectRejected(taskWater, (s) => {
        s.selectedAction = null;
      });
      expectRejected(taskWater, (s) => {
        s.selectedAction = 'feed';
      });
      expectRejected(taskFeed, (s) => {
        s.activeNeed = 'water';
      });

      expectRejected(taskFeed, (s) => {
        s.currentTaskId = 'math-999';
      });
      expectRejected(taskFeed, (s) => {
        s.currentTaskId = null;
      });
      expectRejected(taskFeed, (s) => {
        s.currentTaskId = 123;
      });
      expectRejected(taskFeed, (s) => {
        s.chooseFood = { choices: ['fish', 'chicken', 'chocolate', 'candy'], feedback: null };
      });

      for (const displayOrder of [
        [0],
        [0, 0],
        [0, 1, 2],
        [-1, 1],
        [0, 1.5],
        ['0', 1],
        'x',
        null,
      ]) {
        expectRejected(taskFeed, (s) => {
          s.displayOrder = displayOrder;
        });
      }

      expectRejected(taskFeed, (s) => {
        s.taskFeedback = 'hint';
        s.wrongAttempts = 0;
      });
      expectRejected(taskFeed, (s) => {
        s.taskFeedback = 'wrong';
        s.wrongAttempts = 0;
      });
      expectRejected(wrongTask, (s) => {
        s.taskFeedback = 'unknown';
      });
      for (const attempts of [-1, 1.5, '1', null]) {
        expectRejected(wrongTask, (s) => {
          s.wrongAttempts = attempts;
        });
      }

      expectRejected(taskFeed, (s) => {
        s.chosenFoodId = null;
      });
      expectRejected(taskFeed, (s) => {
        s.chosenFoodId = 'chocolate';
      });
      expectRejected(taskFeed, (s) => {
        s.chosenFoodId = 'pizza';
      });
      expectRejected(taskFeed, (s) => {
        s.chosenFoodId = 'meat';
      });
      expectRejected(taskFeed, (s) => {
        s.chosenFoodId = 123;
      });
      expectRejected(taskWater, (s) => {
        s.chosenFoodId = 'fish';
      });
      expectRejected(taskWater, (s) => {
        s.chosenFoodId = 'chocolate';
      });
    });

    it('reaction: принимает feed с подходящим кормом и не-feed с null', () => {
      expect(reactionFeed.phase).toBe('reaction');
      expect(reactionFeed.activeNeed).toBe('feed');
      expect(reactionFeed.chosenFoodId).not.toBeNull();
      expectAccepted(reactionFeed, () => {});

      expect(reactionWater.phase).toBe('reaction');
      expect(reactionWater.activeNeed).toBe('water');
      expect(reactionWater.chosenFoodId).toBeNull();
      expectAccepted(reactionWater, () => {});
    });

    it('reaction: отклоняет любые нарушения инвариантов', () => {
      expectRejected(reactionFeed, (s) => {
        s.currentTaskId = 'math-001';
      });
      expectRejected(reactionFeed, (s) => {
        s.displayOrder = [0, 1];
      });
      expectRejected(reactionFeed, (s) => {
        s.taskFeedback = 'wrong';
        s.wrongAttempts = 1;
      });
      expectRejected(reactionFeed, (s) => {
        s.taskFeedback = 'hint';
        s.wrongAttempts = 1;
      });
      expectRejected(reactionFeed, (s) => {
        s.wrongAttempts = 1;
      });
      expectRejected(reactionFeed, (s) => {
        s.selectedAction = 'water';
      });
      expectRejected(reactionFeed, (s) => {
        s.selectedAction = null;
      });
      expectRejected(reactionFeed, (s) => {
        s.chooseFood = { choices: ['fish', 'chicken', 'chocolate', 'candy'], feedback: null };
      });
      expectRejected(reactionFeed, (s) => {
        s.chosenFoodId = null;
      });
      expectRejected(reactionFeed, (s) => {
        s.chosenFoodId = 'chocolate';
      });
      expectRejected(reactionFeed, (s) => {
        s.chosenFoodId = 'pizza';
      });
      expectRejected(reactionFeed, (s) => {
        s.activeNeed = 'water';
        s.selectedAction = 'water';
        s.chosenFoodId = null;
      });

      expectRejected(reactionWater, (s) => {
        s.currentTaskId = 'math-001';
      });
      expectRejected(reactionWater, (s) => {
        s.displayOrder = [0, 1];
      });
      expectRejected(reactionWater, (s) => {
        s.taskFeedback = 'wrong';
        s.wrongAttempts = 1;
      });
      expectRejected(reactionWater, (s) => {
        s.wrongAttempts = 1;
      });
      expectRejected(reactionWater, (s) => {
        s.selectedAction = 'feed';
      });
      expectRejected(reactionWater, (s) => {
        s.selectedAction = null;
      });
      expectRejected(reactionWater, (s) => {
        s.chooseFood = { choices: ['fish', 'chicken', 'chocolate', 'candy'], feedback: null };
      });
      expectRejected(reactionWater, (s) => {
        s.chosenFoodId = 'fish';
      });
      expectRejected(reactionWater, (s) => {
        s.chosenFoodId = 'chocolate';
      });
    });
  });

  describe('6. Работа с хранилищем', () => {
    it('loadState с пустым хранилищем возвращает null', () => {
      expect(loadState(memoryStorage(), bank, PETS)).toBeNull();
    });

    it('saveState сохраняет сериализованное состояние, loadState возвращает его', () => {
      const storage = memoryStorage();
      const state = createFlow().toReaction('water');
      expect(saveState(storage, state)).toBe(true);
      expect(storage.data.get(STORAGE_KEY)).toBe(serializeState(state));
      expect(loadState(storage, bank, PETS)).toEqual(state);
    });

    it('loadState не падает при битых данных в хранилище', () => {
      const storage = memoryStorage({ [STORAGE_KEY]: '{broken' });
      expect(loadState(storage, bank, PETS)).toBeNull();
    });

    it('исключения хранилища перехватываются', () => {
      const throwingGet: Pick<Storage, 'getItem'> = {
        getItem() {
          throw new Error('storage blocked');
        },
      };
      const throwingSet: Pick<Storage, 'setItem'> = {
        setItem() {
          throw new Error('quota exceeded');
        },
      };

      expect(() => loadState(throwingGet, bank, PETS)).not.toThrow();
      expect(loadState(throwingGet, bank, PETS)).toBeNull();
      expect(() => saveState(throwingSet, createInitialState())).not.toThrow();
      expect(saveState(throwingSet, createInitialState())).toBe(false);
    });
  });

  describe('7. Перезагрузка на фазе реакции', () => {
    it('не начисляет звезду повторно и продолжает игру после FINISH_REACTION', () => {
      const flow = createFlow();
      const reaction = flow.toReaction('feed');
      expect(reaction.phase).toBe('reaction');
      expect(reaction.stars).toBe(1);

      const storage = memoryStorage();
      expect(saveState(storage, reaction)).toBe(true);
      const restored = loadState(storage, bank, PETS);
      expect(restored).toEqual(reaction);
      if (restored === null) {
        throw new Error('Ожидалось восстановленное состояние');
      }

      const duplicate = reduceGame(
        restored,
        { type: 'SUBMIT_ANSWER', answer: 'да' },
        flow.ctx,
      );
      expect(duplicate.phase).toBe('reaction');
      expect(duplicate.stars).toBe(1);

      const next = reduceGame(restored, { type: 'FINISH_REACTION' }, flow.ctx);
      expect(next.stars).toBe(1);
      expect(next.phase).toBe('idle');
      expect(next.activeNeed).not.toBeNull();
      expect(next.activeNeed).not.toBe('feed');
      expect(next.recentNeeds).toHaveLength(2);
      expect(next.recentNeeds[next.recentNeeds.length - 1]).toBe(next.activeNeed);
      expect(next.selectedAction).toBeNull();
      expect(next.chosenFoodId).toBeNull();
    });
  });

  describe('8. Изменение банка', () => {
    it('возвращает null, если текущее задание удалено из банка', () => {
      const flow = createFlow();
      const taskState = flow.toTask('feed');
      const currentId = taskState.currentTaskId;
      expect(currentId).not.toBeNull();

      const changed = {} as Record<Subject, Task[]>;
      for (const subject of SUBJECTS) {
        changed[subject] = bank[subject].filter((task) => task.id !== currentId);
      }

      expect(parseStoredState(serializeState(taskState), bank, PETS)).toEqual(taskState);
      expect(parseStoredState(serializeState(taskState), changed, PETS)).toBeNull();
    });
  });

  describe('Нормализация и переданные petsById', () => {
    it('возвращает новый объект без лишних полей из JSON', () => {
      const flow = createFlow();
      const chooseFoodState = flow.chooseFood();
      const rejected = reduceGame(
        chooseFoodState,
        { type: 'PICK_FOOD', foodId: findFoodInChoices(chooseFoodState, false) },
        flow.ctx,
      );
      const envelope = rawState(rejected, (s) => {
        s.extra = 'ignored';
        s.queues.extra = 'ignored';
        s.queues.taskBags.extra = 'ignored';
        s.queues.taskLast.extra = 'ignored';
        s.careCounts.extra = 99;
        s.chooseFood.extra = 'ignored';
        s.chooseFood.feedback.extra = true;
      });

      const parsed = parseStoredState(JSON.stringify(envelope), bank, PETS);
      expect(parsed).toEqual(rejected);
      if (parsed === null) {
        throw new Error('Ожидалось восстановленное состояние');
      }
      expect('extra' in parsed).toBe(false);
      expect('extra' in parsed.queues).toBe(false);
      expect('extra' in parsed.queues.taskBags).toBe(false);
      expect('extra' in parsed.queues.taskLast).toBe(false);
      expect('extra' in parsed.careCounts).toBe(false);
      expect('extra' in parsed.chooseFood!).toBe(false);
      expect('extra' in parsed.chooseFood!.feedback!).toBe(false);
    });

    it('работает с petsById из makeSixPets()', () => {
      const petsRecord = Object.fromEntries(
        makeSixPets().map((pet) => [pet.id, pet]),
      ) as Record<PetId, PetDef>;
      const state = createFlow().toReaction('feed');
      expect(parseStoredState(serializeState(state), bank, petsRecord)).toEqual(state);
      expect(parseStoredState(serializeState(createInitialState()), bank, petsRecord)).toEqual(
        createInitialState(),
      );
    });
  });
});
