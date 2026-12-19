import {
  PET_IDS,
  SUBJECTS,
  type ActionId,
  type ChoiceTask,
  type MultiTask,
  type NumericTask,
  type PetDef,
  type PetId,
  type Subject,
  type Task,
  type TaskBank,
} from '../domain/types';

const DEFAULT_NEED_PHRASES: Record<ActionId, string> = {
  feed: 'Я хочу кушать!',
  water: 'Я хочу пить!',
  play: 'Давай поиграем!',
  pet: 'Погладь меня, пожалуйста!',
  toilet: 'Мне пора в туалет!',
  sleep: 'Я хочу спать!',
  groom: 'Почисти меня, пожалуйста!',
  walk: 'Хочу погулять и размяться!',
};

const DEFAULT_DONE_PHRASES: Record<ActionId, string> = {
  feed: 'Как вкусно! Спасибо!',
  water: 'Какая свежая вода! Спасибо!',
  play: 'Как весело мы поиграли!',
  pet: 'Мне очень приятно!',
  toilet: 'Спасибо, что помог мне!',
  sleep: 'Я сладко поспал!',
  groom: 'Я теперь чистый и пушистый!',
  walk: 'Я хорошо прогулялся и размялся!',
};

export function makeChoiceTask(overrides: Partial<ChoiceTask> = {}): ChoiceTask {
  return {
    id: 'math-001',
    subject: 'math',
    topic: 'Сложение и вычитание',
    format: 'choice',
    prompt: 'Сколько будет 4 + 5?',
    options: ['8', '9', '10', '7'],
    correctAnswer: '9',
    hint: {
      rule: 'Сложи число 4 и число 5 по частям.',
      example: 'Например, 3 + 3 = 6: к трём прибавляем ещё три.',
    },
    ...overrides,
  };
}

export function makeNumericTask(overrides: Partial<NumericTask> = {}): NumericTask {
  return {
    id: 'math-002',
    subject: 'math',
    topic: 'Задачи',
    format: 'numeric',
    prompt: 'У белочки 6 орехов, а у ёжика на 2 ореха меньше. Сколько орехов у ёжика?',
    correctAnswer: 4,
    maxDigits: 1,
    hint: {
      rule: '«На 2 меньше» значит, что нужно вычесть 2.',
      example: 'Например, если у Пети 5 конфет, а у Маши на 2 меньше, то 5 − 2 = 3.',
    },
    ...overrides,
  };
}

export function makeMultiTask(overrides: Partial<MultiTask> = {}): MultiTask {
  return {
    id: 'russian-001',
    subject: 'russian',
    topic: 'Звуки и буквы',
    format: 'multi',
    prompt: 'Отметь все слова, которые начинаются с гласного звука.',
    options: ['аист', 'дом', 'утка', 'лес'],
    correctAnswers: ['аист', 'утка'],
    hint: {
      rule: 'Гласные звуки можно пропеть; в начале слова они произносятся без преграды.',
      example: 'Например, слова «осы» и «арбуз» начинаются с гласных звуков.',
    },
    ...overrides,
  };
}

export function makePet(overrides: Partial<PetDef> = {}): PetDef {
  return {
    id: 'cat',
    name: 'Барсик',
    species: 'Кот',
    images: {
      idle: '/images/pets/cat/idle.webp',
      happy: '/images/pets/cat/happy.webp',
    },
    imageAlt: 'Рыжий полосатый кот Барсик',
    foods: [
      { id: 'fish', label: 'Рыба', emoji: '🐟', suitable: true, reaction: 'Мур! Рыбка — объедение!' },
      { id: 'chicken', label: 'Курица', emoji: '🍗', suitable: true, reaction: 'Мур! Курочка очень вкусная!' },
      { id: 'cat-food', label: 'Кошачий корм', emoji: '🥫', suitable: true, reaction: 'Мур! Любимый корм — то, что нужно!' },
      { id: 'chocolate', label: 'Шоколад', emoji: '🍫', suitable: false, reaction: 'Ой, шоколад мне нельзя. Давай выберем другое угощение!' },
      { id: 'onion', label: 'Лук', emoji: '🧅', suitable: false, reaction: 'Ой, лук мне нельзя. Давай выберем другое угощение!' },
      { id: 'candy', label: 'Конфета', emoji: '🍬', suitable: false, reaction: 'Ой, конфета мне нельзя. Давай выберем другое угощение!' },
    ],
    needPhrases: { ...DEFAULT_NEED_PHRASES },
    donePhrases: { ...DEFAULT_DONE_PHRASES },
    ...overrides,
  };
}

const PET_SPECS: Record<PetId, { name: string; species: string; imageAlt: string }> = {
  cat: { name: 'Барсик', species: 'Кот', imageAlt: 'Рыжий полосатый кот Барсик' },
  dog: { name: 'Шарик', species: 'Пёс', imageAlt: 'Весёлый пёс Шарик' },
  rabbit: { name: 'Снежок', species: 'Кролик', imageAlt: 'Белый пушистый кролик Снежок' },
  hamster: { name: 'Хома', species: 'Хомяк', imageAlt: 'Золотистый хомяк Хома' },
  'guinea-pig': { name: 'Плюша', species: 'Морская свинка', imageAlt: 'Трёхцветная морская свинка Плюша' },
  rat: { name: 'Кроша', species: 'Крыска', imageAlt: 'Милая декоративная крыска Кроша' },
};

export function makeSixPets(): PetDef[] {
  return PET_IDS.map((id) => {
    const spec = PET_SPECS[id];
    return makePet({
      id,
      name: spec.name,
      species: spec.species,
      images: {
        idle: `/images/pets/${id}/idle.webp`,
        happy: `/images/pets/${id}/happy.webp`,
      },
      imageAlt: spec.imageAlt,
    });
  });
}

const BANK_TOPICS: Record<Subject, string> = {
  math: 'Сложение и вычитание',
  russian: 'Звуки и буквы',
  world: 'Живая природа',
  logic: 'Закономерности',
};

export function makeBank(taskCountPerSubject = 2): TaskBank {
  const bank = {} as Record<Subject, Task[]>;
  for (const subject of SUBJECTS) {
    const tasks: Task[] = [];
    for (let i = 0; i < taskCountPerSubject; i++) {
      tasks.push({
        id: `${subject}-${String(i + 1).padStart(3, '0')}`,
        subject,
        topic: BANK_TOPICS[subject],
        format: 'choice',
        prompt: `Задание ${subject} ${i + 1}. Выбери «да».`,
        options: ['да', 'нет'],
        correctAnswer: 'да',
        hint: {
          rule: 'Прочитай задание внимательно и выбери один подходящий вариант.',
          example: 'Например, в задании «Выбери согласный звук» подходит «м», потому что он не поётся.',
        },
      });
    }
    bank[subject] = tasks;
  }
  return bank;
}
