import { SUBJECTS, type Subject, type Task, type TaskBank } from './types';
import { shuffle, type Rng } from './rng';

export interface Queues {
  subjectBag: Subject[];
  subjectLast: Subject | null;
  taskBags: Record<Subject, string[]>;
  taskLast: Record<Subject, string | null>;
}

export function createQueues(): Queues {
  return {
    subjectBag: [],
    subjectLast: null,
    taskBags: { math: [], russian: [], world: [], logic: [] },
    taskLast: { math: null, russian: null, world: null, logic: null },
  };
}

function avoidRepeatAtEnd<T>(bag: T[], last: T | null): void {
  if (bag.length > 1 && bag[bag.length - 1] === last) {
    const first = bag[0] as T;
    const lastItem = bag[bag.length - 1] as T;
    bag[0] = lastItem;
    bag[bag.length - 1] = first;
  }
}

export function drawNextTask(
  queues: Queues,
  bank: TaskBank,
  rng: Rng,
): { task: Task; queues: Queues; subject: Subject } {
  const newQueues: Queues = {
    subjectBag: [...queues.subjectBag],
    subjectLast: queues.subjectLast,
    taskBags: {
      math: [...queues.taskBags.math],
      russian: [...queues.taskBags.russian],
      world: [...queues.taskBags.world],
      logic: [...queues.taskBags.logic],
    },
    taskLast: { ...queues.taskLast },
  };

  if (newQueues.subjectBag.length === 0) {
    newQueues.subjectBag = shuffle(SUBJECTS, rng);
  }
  avoidRepeatAtEnd(newQueues.subjectBag, newQueues.subjectLast);
  const subject = newQueues.subjectBag.pop();
  if (subject === undefined) {
    throw new Error('Subject bag is empty');
  }

  let taskBag = newQueues.taskBags[subject];
  if (taskBag.length === 0) {
    const ids = bank[subject].map((task) => task.id);
    if (ids.length === 0) {
      throw new Error(`Task bank is empty for subject "${subject}"`);
    }
    taskBag = shuffle(ids, rng);
    newQueues.taskBags[subject] = taskBag;
  }
  avoidRepeatAtEnd(taskBag, newQueues.taskLast[subject]);
  const taskId = taskBag.pop();
  if (taskId === undefined) {
    throw new Error(`Task bag is empty for subject "${subject}"`);
  }

  const task = bank[subject].find((item) => item.id === taskId);
  if (task === undefined) {
    throw new Error(`Task "${taskId}" not found in bank for subject "${subject}"`);
  }

  newQueues.subjectLast = subject;
  newQueues.taskLast[subject] = taskId;

  return { task, queues: newQueues, subject };
}
