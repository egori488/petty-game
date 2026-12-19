export const SUBJECTS = ['math', 'russian', 'world', 'logic'] as const;
export type Subject = (typeof SUBJECTS)[number];

export const ACTIONS = ['feed', 'water', 'play', 'pet', 'toilet', 'sleep', 'groom', 'walk'] as const;
export type ActionId = (typeof ACTIONS)[number];
export type NeedId = ActionId;

export const PET_IDS = ['cat', 'dog', 'rabbit', 'hamster', 'guinea-pig', 'rat'] as const;
export type PetId = (typeof PET_IDS)[number];

export const SUBJECT_LABELS: Record<Subject, string> = {
  math: 'Математика',
  russian: 'Русский язык',
  world: 'Окружающий мир',
  logic: 'Логика',
};

export const ACTION_LABELS: Record<ActionId, string> = {
  feed: 'Покормить',
  water: 'Напоить',
  play: 'Поиграть',
  pet: 'Погладить',
  toilet: 'В туалет',
  sleep: 'Уложить спать',
  groom: 'Почистить',
  walk: 'Погулять',
};

export interface Hint {
  rule: string;
  example: string;
}

export interface TaskBase {
  id: string;
  subject: Subject;
  topic: string;
  prompt: string;
  speech?: string;
  hint: Hint;
}

export interface ChoiceTask extends TaskBase {
  format: 'choice';
  options: string[];
  correctAnswer: string;
}

export interface NumericTask extends TaskBase {
  format: 'numeric';
  correctAnswer: number;
  maxDigits: 1 | 2;
}

export interface MultiTask extends TaskBase {
  format: 'multi';
  options: string[];
  correctAnswers: string[];
}

export type Task = ChoiceTask | NumericTask | MultiTask;
export type AnswerValue = string | number | string[];
export type TaskBank = Record<Subject, readonly Task[]>;

export interface FoodOption {
  id: string;
  label: string;
  emoji: string;
  suitable: boolean;
  reaction: string;
}

export interface PetDef {
  id: PetId;
  name: string;
  species: string;
  images: {
    idle: string;
    happy: string;
  };
  imageAlt: string;
  foods: FoodOption[];
  needPhrases: Record<ActionId, string>;
  donePhrases: Record<ActionId, string>;
}
