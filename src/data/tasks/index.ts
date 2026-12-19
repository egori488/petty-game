import type { Task, TaskBank } from '../../domain/types';
import { LOGIC_TASKS } from './logic';
import { MATH_TASKS } from './math';
import { RUSSIAN_TASKS } from './russian';
import { WORLD_TASKS } from './world';

export const ALL_TASKS: readonly Task[] = [
  ...MATH_TASKS,
  ...RUSSIAN_TASKS,
  ...WORLD_TASKS,
  ...LOGIC_TASKS,
];

export const TASKS_BY_SUBJECT: TaskBank = {
  math: MATH_TASKS,
  russian: RUSSIAN_TASKS,
  world: WORLD_TASKS,
  logic: LOGIC_TASKS,
};

export const TASKS_BY_ID: ReadonlyMap<string, Task> = new Map(ALL_TASKS.map(t => [t.id, t]));
