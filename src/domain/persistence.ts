import type { Queues } from './queues';
import type {
  ChooseFoodState,
  GamePhase,
  GameState,
  TaskFeedback,
} from './session';
import {
  ACTIONS,
  PET_IDS,
  SUBJECTS,
  type ActionId,
  type PetDef,
  type PetId,
  type Subject,
  type Task,
  type TaskBank,
} from './types';

export const STORAGE_KEY = 'petty-game/v1';
export const STORAGE_VERSION = 1;

export function serializeState(state: GameState): string {
  return JSON.stringify({ version: STORAGE_VERSION, state });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item: unknown) => isString(item));
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPetId(value: unknown): value is PetId {
  return isString(value) && (PET_IDS as readonly string[]).includes(value);
}

function isActionId(value: unknown): value is ActionId {
  return isString(value) && (ACTIONS as readonly string[]).includes(value);
}

function isSubject(value: unknown): value is Subject {
  return isString(value) && (SUBJECTS as readonly string[]).includes(value);
}

function isPhase(value: unknown): value is GamePhase {
  return (
    value === 'idle' ||
    value === 'choose-food' ||
    value === 'task' ||
    value === 'reaction'
  );
}

function isTaskFeedback(value: unknown): value is TaskFeedback {
  return value === 'none' || value === 'wrong' || value === 'hint';
}

function parseQueues(
  value: unknown,
  tasksBySubject: Readonly<Record<Subject, ReadonlyMap<string, Task>>>,
): Queues | null {
  if (!isRecord(value)) {
    return null;
  }

  const rawSubjectBag = value.subjectBag;
  if (!Array.isArray(rawSubjectBag) || rawSubjectBag.length > SUBJECTS.length) {
    return null;
  }
  const subjectBag: Subject[] = [];
  const seenSubjects = new Set<Subject>();
  for (const item of rawSubjectBag) {
    if (!isSubject(item) || seenSubjects.has(item)) {
      return null;
    }
    seenSubjects.add(item);
    subjectBag.push(item);
  }

  const rawSubjectLast = value.subjectLast;
  let subjectLast: Subject | null;
  if (rawSubjectLast === null) {
    subjectLast = null;
  } else if (isSubject(rawSubjectLast)) {
    subjectLast = rawSubjectLast;
  } else {
    return null;
  }

  const rawTaskBags = value.taskBags;
  if (!isRecord(rawTaskBags)) {
    return null;
  }
  const taskBags = {} as Record<Subject, string[]>;
  for (const subject of SUBJECTS) {
    const rawBag = rawTaskBags[subject];
    if (!Array.isArray(rawBag)) {
      return null;
    }
    const validIds = tasksBySubject[subject];
    const seenIds = new Set<string>();
    const bag: string[] = [];
    for (const item of rawBag) {
      if (!isString(item) || seenIds.has(item) || !validIds.has(item)) {
        return null;
      }
      seenIds.add(item);
      bag.push(item);
    }
    taskBags[subject] = bag;
  }

  const rawTaskLast = value.taskLast;
  if (!isRecord(rawTaskLast)) {
    return null;
  }
  const taskLast = {} as Record<Subject, string | null>;
  for (const subject of SUBJECTS) {
    const rawLast = rawTaskLast[subject];
    if (rawLast === null) {
      taskLast[subject] = null;
    } else if (isString(rawLast) && tasksBySubject[subject].has(rawLast)) {
      taskLast[subject] = rawLast;
    } else {
      return null;
    }
  }

  return { subjectBag, subjectLast, taskBags, taskLast };
}

function isPetFood(pet: PetDef, foodId: string): boolean {
  return pet.foods.some((food) => food.id === foodId);
}

function isSuitablePetFood(pet: PetDef, foodId: string): boolean {
  return pet.foods.some((food) => food.id === foodId && food.suitable);
}

export function parseStoredState(
  raw: string | null,
  bank: TaskBank,
  petsById: Readonly<Record<PetId, PetDef>>,
): GameState | null {
  if (!isString(raw)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(parsed) || parsed.version !== STORAGE_VERSION) {
    return null;
  }
  if (!isRecord(parsed.state)) {
    return null;
  }
  const rawState = parsed.state;

  let selectedPetId: PetId | null = null;
  let pet: PetDef | null = null;
  if (rawState.selectedPetId !== null) {
    const candidate = rawState.selectedPetId;
    if (!isPetId(candidate)) {
      return null;
    }
    const found: PetDef | undefined = petsById[candidate];
    if (found === undefined) {
      return null;
    }
    selectedPetId = candidate;
    pet = found;
  }

  const rawPhase = rawState.phase;
  if (!isPhase(rawPhase)) {
    return null;
  }
  const phase = rawPhase;

  let activeNeed: ActionId | null = null;
  if (rawState.activeNeed !== null) {
    const candidate = rawState.activeNeed;
    if (!isActionId(candidate)) {
      return null;
    }
    activeNeed = candidate;
  }

  const rawRecentNeeds = rawState.recentNeeds;
  if (!Array.isArray(rawRecentNeeds)) {
    return null;
  }
  const recentNeeds: ActionId[] = [];
  for (const item of rawRecentNeeds) {
    if (!isActionId(item)) {
      return null;
    }
    recentNeeds.push(item);
  }

  if (selectedPetId === null) {
    if (phase !== 'idle' || activeNeed !== null || recentNeeds.length !== 0) {
      return null;
    }
  } else {
    if (activeNeed === null) {
      return null;
    }
    if (recentNeeds.length < 1 || recentNeeds.length > 4) {
      return null;
    }
    if (recentNeeds[recentNeeds.length - 1] !== activeNeed) {
      return null;
    }
  }

  const rawStars = rawState.stars;
  if (!isNonNegativeInt(rawStars)) {
    return null;
  }
  const stars = rawStars;

  const rawCareCounts = rawState.careCounts;
  if (!isRecord(rawCareCounts)) {
    return null;
  }
  const careCounts = {} as Record<PetId, number>;
  for (const petId of PET_IDS) {
    const count = rawCareCounts[petId];
    if (!isNonNegativeInt(count)) {
      return null;
    }
    careCounts[petId] = count;
  }

  const tasksBySubject = {} as Record<Subject, Map<string, Task>>;
  const tasksById = new Map<string, Task>();
  for (const subject of SUBJECTS) {
    const tasks = bank[subject] as readonly Task[] | undefined;
    if (!Array.isArray(tasks)) {
      return null;
    }
    const map = new Map<string, Task>();
    for (const task of tasks) {
      map.set(task.id, task);
      tasksById.set(task.id, task);
    }
    tasksBySubject[subject] = map;
  }

  const queues = parseQueues(rawState.queues, tasksBySubject);
  if (queues === null) {
    return null;
  }

  let selectedAction: ActionId | null = null;
  if (rawState.selectedAction !== null) {
    const candidate = rawState.selectedAction;
    if (!isActionId(candidate)) {
      return null;
    }
    selectedAction = candidate;
  }

  let chooseFood: ChooseFoodState | null = null;
  if (rawState.chooseFood !== null) {
    const rawChooseFood = rawState.chooseFood;
    if (!isRecord(rawChooseFood)) {
      return null;
    }
    const rawChoices = rawChooseFood.choices;
    if (!isStringArray(rawChoices)) {
      return null;
    }
    const rawFeedback = rawChooseFood.feedback;
    let feedback: ChooseFoodState['feedback'] = null;
    if (rawFeedback !== null) {
      if (!isRecord(rawFeedback)) {
        return null;
      }
      const foodId = rawFeedback.foodId;
      const suitable = rawFeedback.suitable;
      if (!isString(foodId) || typeof suitable !== 'boolean') {
        return null;
      }
      feedback = { foodId, suitable };
    }
    chooseFood = { choices: [...rawChoices], feedback };
  }

  let chosenFoodId: string | null = null;
  if (rawState.chosenFoodId !== null) {
    const candidate = rawState.chosenFoodId;
    if (!isString(candidate)) {
      return null;
    }
    chosenFoodId = candidate;
  }

  let currentTaskId: string | null = null;
  if (rawState.currentTaskId !== null) {
    const candidate = rawState.currentTaskId;
    if (!isString(candidate)) {
      return null;
    }
    currentTaskId = candidate;
  }

  const rawDisplayOrder = rawState.displayOrder;
  if (!Array.isArray(rawDisplayOrder)) {
    return null;
  }
  const displayOrder: number[] = [];
  for (const item of rawDisplayOrder) {
    if (typeof item !== 'number' || !Number.isInteger(item)) {
      return null;
    }
    displayOrder.push(item);
  }

  const rawTaskFeedback = rawState.taskFeedback;
  if (!isTaskFeedback(rawTaskFeedback)) {
    return null;
  }
  const taskFeedback = rawTaskFeedback;

  const rawWrongAttempts = rawState.wrongAttempts;
  if (!isNonNegativeInt(rawWrongAttempts)) {
    return null;
  }
  const wrongAttempts = rawWrongAttempts;

  if ((taskFeedback === 'wrong' || taskFeedback === 'hint') && wrongAttempts === 0) {
    return null;
  }

  if (
    typeof rawState.onboardingSeen !== 'boolean' ||
    typeof rawState.voiceEnabled !== 'boolean'
  ) {
    return null;
  }
  const onboardingSeen = rawState.onboardingSeen;
  const voiceEnabled = rawState.voiceEnabled;

  switch (phase) {
    case 'idle': {
      if (
        selectedAction !== null ||
        currentTaskId !== null ||
        chooseFood !== null ||
        chosenFoodId !== null ||
        taskFeedback !== 'none' ||
        wrongAttempts !== 0 ||
        displayOrder.length !== 0
      ) {
        return null;
      }
      break;
    }

    case 'choose-food': {
      if (pet === null) {
        return null;
      }
      if (activeNeed !== 'feed' || selectedAction !== 'feed') {
        return null;
      }
      if (chooseFood === null || chooseFood.choices.length !== 4) {
        return null;
      }
      const seenChoices = new Set<string>();
      for (const foodId of chooseFood.choices) {
        if (seenChoices.has(foodId) || !isPetFood(pet, foodId)) {
          return null;
        }
        seenChoices.add(foodId);
      }
      if (
        chooseFood.feedback !== null &&
        !chooseFood.choices.includes(chooseFood.feedback.foodId)
      ) {
        return null;
      }
      if (
        chosenFoodId !== null ||
        currentTaskId !== null ||
        taskFeedback !== 'none' ||
        wrongAttempts !== 0 ||
        displayOrder.length !== 0
      ) {
        return null;
      }
      break;
    }

    case 'task': {
      if (pet === null) {
        return null;
      }
      if (currentTaskId === null) {
        return null;
      }
      const task = tasksById.get(currentTaskId);
      if (task === undefined) {
        return null;
      }
      if (selectedAction !== activeNeed) {
        return null;
      }
      if (chooseFood !== null) {
        return null;
      }
      if (activeNeed === 'feed') {
        if (chosenFoodId === null || !isSuitablePetFood(pet, chosenFoodId)) {
          return null;
        }
      } else if (chosenFoodId !== null) {
        return null;
      }
      if (task.format === 'numeric') {
        if (displayOrder.length !== 0) {
          return null;
        }
      } else {
        const optionCount = task.options.length;
        if (displayOrder.length !== optionCount) {
          return null;
        }
        const seenPositions = new Set<number>();
        for (const position of displayOrder) {
          if (
            position < 0 ||
            position >= optionCount ||
            seenPositions.has(position)
          ) {
            return null;
          }
          seenPositions.add(position);
        }
      }
      break;
    }

    case 'reaction': {
      if (pet === null) {
        return null;
      }
      if (
        currentTaskId !== null ||
        displayOrder.length !== 0 ||
        taskFeedback !== 'none' ||
        wrongAttempts !== 0 ||
        chooseFood !== null ||
        selectedAction !== activeNeed
      ) {
        return null;
      }
      if (activeNeed === 'feed') {
        if (chosenFoodId === null || !isSuitablePetFood(pet, chosenFoodId)) {
          return null;
        }
      } else if (chosenFoodId !== null) {
        return null;
      }
      break;
    }
  }

  return {
    selectedPetId,
    phase,
    activeNeed,
    recentNeeds,
    stars,
    careCounts,
    queues,
    selectedAction,
    chooseFood,
    chosenFoodId,
    currentTaskId,
    displayOrder,
    taskFeedback,
    wrongAttempts,
    onboardingSeen,
    voiceEnabled,
  };
}

export function loadState(
  storage: Pick<Storage, 'getItem'>,
  bank: TaskBank,
  petsById: Readonly<Record<PetId, PetDef>>,
): GameState | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return parseStoredState(raw, bank, petsById);
  } catch {
    return null;
  }
}

export function saveState(
  storage: Pick<Storage, 'setItem'>,
  state: GameState,
): boolean {
  try {
    storage.setItem(STORAGE_KEY, serializeState(state));
    return true;
  } catch {
    return false;
  }
}
