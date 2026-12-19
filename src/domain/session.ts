import { isCorrectAnswer } from './answers';
import { buildFoodChoices } from './food';
import { FIRST_NEED, pickNextNeed } from './needs';
import { createQueues, drawNextTask, type Queues } from './queues';
import { shuffle, type Rng } from './rng';
import {
  PET_IDS,
  type ActionId,
  type AnswerValue,
  type PetDef,
  type PetId,
  type Task,
  type TaskBank,
} from './types';

export { FIRST_NEED };

export type GamePhase = 'idle' | 'choose-food' | 'task' | 'reaction';
export type TaskFeedback = 'none' | 'wrong' | 'hint';

export interface ChooseFoodState {
  choices: string[];
  feedback: { foodId: string; suitable: boolean } | null;
}

export interface GameState {
  selectedPetId: PetId | null;
  phase: GamePhase;
  activeNeed: ActionId | null;
  recentNeeds: ActionId[];
  stars: number;
  careCounts: Record<PetId, number>;
  queues: Queues;
  selectedAction: ActionId | null;
  chooseFood: ChooseFoodState | null;
  chosenFoodId: string | null;
  currentTaskId: string | null;
  displayOrder: number[];
  taskFeedback: TaskFeedback;
  wrongAttempts: number;
  onboardingSeen: boolean;
  voiceEnabled: boolean;
}

export interface GameContext {
  bank: TaskBank;
  tasksById: ReadonlyMap<string, Task>;
  petsById: Readonly<Record<PetId, PetDef>>;
  rng: Rng;
}

export type GameAction =
  | { type: 'SELECT_PET'; petId: PetId }
  | { type: 'CHANGE_PET' }
  | { type: 'SELECT_ACTION'; action: ActionId }
  | { type: 'CANCEL_FOOD' }
  | { type: 'PICK_FOOD'; foodId: string }
  | { type: 'SUBMIT_ANSWER'; answer: AnswerValue }
  | { type: 'SHOW_HINT' }
  | { type: 'RETRY_WITHOUT_HINT' }
  | { type: 'RETRY_AFTER_HINT' }
  | { type: 'FINISH_REACTION' }
  | { type: 'DISMISS_ONBOARDING' }
  | { type: 'SET_VOICE'; enabled: boolean }
  | { type: 'RESET_PROGRESS' };

function zeroCareCounts(): Record<PetId, number> {
  const counts = {} as Record<PetId, number>;
  for (const petId of PET_IDS) {
    counts[petId] = 0;
  }
  return counts;
}

export function createInitialState(): GameState {
  return {
    selectedPetId: null,
    phase: 'idle',
    activeNeed: null,
    recentNeeds: [],
    stars: 0,
    careCounts: zeroCareCounts(),
    queues: createQueues(),
    selectedAction: null,
    chooseFood: null,
    chosenFoodId: null,
    currentTaskId: null,
    displayOrder: [],
    taskFeedback: 'none',
    wrongAttempts: 0,
    onboardingSeen: false,
    voiceEnabled: true,
  };
}

export function makeDisplayOrder(task: Task, rng: Rng): number[] {
  if (task.format === 'numeric') {
    return [];
  }
  return shuffle(
    task.options.map((_, index) => index),
    rng,
  );
}

export function reshuffleDisplayOrder(current: readonly number[], rng: Rng): number[] {
  const next = shuffle(current, rng);
  if (current.length > 1 && next.every((value, index) => value === current[index])) {
    const first = next[0] as number;
    next[0] = next[1] as number;
    next[1] = first;
  }
  return next;
}

function isValidPetId(petId: PetId, ctx: GameContext): boolean {
  return (PET_IDS as readonly string[]).includes(petId) && ctx.petsById[petId] !== undefined;
}

function startTask(
  state: GameState,
  action: ActionId,
  ctx: GameContext,
): GameState {
  const draw = drawNextTask(state.queues, ctx.bank, ctx.rng);
  return {
    ...state,
    queues: draw.queues,
    phase: 'task',
    selectedAction: action,
    chooseFood: null,
    chosenFoodId: null,
    currentTaskId: draw.task.id,
    displayOrder: makeDisplayOrder(draw.task, ctx.rng),
    taskFeedback: 'none',
    wrongAttempts: 0,
  };
}

export function reduceGame(state: GameState, action: GameAction, ctx: GameContext): GameState {
  switch (action.type) {
    case 'SELECT_PET': {
      if (state.selectedPetId !== null || !isValidPetId(action.petId, ctx)) {
        return state;
      }
      return {
        ...state,
        selectedPetId: action.petId,
        activeNeed: FIRST_NEED,
        recentNeeds: [FIRST_NEED],
        phase: 'idle',
        selectedAction: null,
        chooseFood: null,
        chosenFoodId: null,
        currentTaskId: null,
        displayOrder: [],
        taskFeedback: 'none',
        wrongAttempts: 0,
      };
    }

    case 'CHANGE_PET': {
      return {
        ...state,
        selectedPetId: null,
        activeNeed: null,
        recentNeeds: [],
        phase: 'idle',
        selectedAction: null,
        chooseFood: null,
        chosenFoodId: null,
        currentTaskId: null,
        displayOrder: [],
        taskFeedback: 'none',
        wrongAttempts: 0,
      };
    }

    case 'SELECT_ACTION': {
      if (state.phase !== 'idle' || state.selectedPetId === null || state.activeNeed === null) {
        return state;
      }
      if (action.action !== state.activeNeed) {
        return state;
      }
      if (action.action === 'feed') {
        const pet = ctx.petsById[state.selectedPetId];
        if (pet === undefined) {
          return state;
        }
        const choices = buildFoodChoices(pet, ctx.rng).map((food) => food.id);
        return {
          ...state,
          phase: 'choose-food',
          selectedAction: 'feed',
          chooseFood: { choices, feedback: null },
          chosenFoodId: null,
          currentTaskId: null,
          displayOrder: [],
          taskFeedback: 'none',
          wrongAttempts: 0,
        };
      }
      return startTask(state, action.action, ctx);
    }

    case 'CANCEL_FOOD': {
      if (state.phase !== 'choose-food') {
        return state;
      }
      return {
        ...state,
        phase: 'idle',
        selectedAction: null,
        chooseFood: null,
      };
    }

    case 'PICK_FOOD': {
      if (state.phase !== 'choose-food' || state.chooseFood === null || state.selectedPetId === null) {
        return state;
      }
      if (!state.chooseFood.choices.includes(action.foodId)) {
        return state;
      }
      const pet = ctx.petsById[state.selectedPetId];
      const food = pet?.foods.find((item) => item.id === action.foodId);
      if (food === undefined) {
        return state;
      }
      if (!food.suitable) {
        return {
          ...state,
          chooseFood: {
            ...state.chooseFood,
            feedback: { foodId: action.foodId, suitable: false },
          },
        };
      }
      const draw = drawNextTask(state.queues, ctx.bank, ctx.rng);
      return {
        ...state,
        queues: draw.queues,
        phase: 'task',
        chooseFood: null,
        chosenFoodId: action.foodId,
        currentTaskId: draw.task.id,
        displayOrder: makeDisplayOrder(draw.task, ctx.rng),
        taskFeedback: 'none',
        wrongAttempts: 0,
      };
    }

    case 'SUBMIT_ANSWER': {
      if (
        state.phase !== 'task' ||
        state.selectedPetId === null ||
        state.currentTaskId === null ||
        state.taskFeedback !== 'none'
      ) {
        return state;
      }
      const task = ctx.tasksById.get(state.currentTaskId);
      if (task === undefined) {
        return state;
      }
      if (!isCorrectAnswer(task, action.answer)) {
        return {
          ...state,
          taskFeedback: 'wrong',
          wrongAttempts: state.wrongAttempts + 1,
        };
      }
      const petId = state.selectedPetId;
      return {
        ...state,
        phase: 'reaction',
        stars: state.stars + 1,
        careCounts: {
          ...state.careCounts,
          [petId]: state.careCounts[petId] + 1,
        },
        currentTaskId: null,
        displayOrder: [],
        taskFeedback: 'none',
        wrongAttempts: 0,
      };
    }

    case 'SHOW_HINT': {
      if (state.phase !== 'task' || state.taskFeedback !== 'wrong') {
        return state;
      }
      return { ...state, taskFeedback: 'hint' };
    }

    case 'RETRY_WITHOUT_HINT': {
      if (state.taskFeedback !== 'wrong') {
        return state;
      }
      return {
        ...state,
        taskFeedback: 'none',
        displayOrder: reshuffleDisplayOrder(state.displayOrder, ctx.rng),
      };
    }

    case 'RETRY_AFTER_HINT': {
      if (state.taskFeedback !== 'hint') {
        return state;
      }
      return {
        ...state,
        taskFeedback: 'none',
        displayOrder: reshuffleDisplayOrder(state.displayOrder, ctx.rng),
      };
    }

    case 'FINISH_REACTION': {
      if (state.phase !== 'reaction') {
        return state;
      }
      const nextNeed = pickNextNeed(state.recentNeeds, ctx.rng);
      return {
        ...state,
        activeNeed: nextNeed,
        recentNeeds: [...state.recentNeeds, nextNeed].slice(-4),
        phase: 'idle',
        selectedAction: null,
        chosenFoodId: null,
        chooseFood: null,
        currentTaskId: null,
        displayOrder: [],
        taskFeedback: 'none',
        wrongAttempts: 0,
      };
    }

    case 'DISMISS_ONBOARDING': {
      return { ...state, onboardingSeen: true };
    }

    case 'SET_VOICE': {
      return { ...state, voiceEnabled: action.enabled };
    }

    case 'RESET_PROGRESS': {
      return { ...createInitialState(), voiceEnabled: state.voiceEnabled };
    }
  }
}
