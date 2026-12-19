import {
  ACTIONS,
  PET_IDS,
  SUBJECTS,
  type PetDef,
  type Subject,
  type Task,
} from '../domain/types';
import { TOPICS_BY_SUBJECT } from './topics';

export const EXPECTED_PER_TOPIC = 12;
export const EXPECTED_PER_SUBJECT = 60;
export const EXPECTED_TOTAL = 240;

export const FORMAT_QUOTAS: Record<Subject, { choice: number; numeric: number; multi: number }> = {
  math: { choice: 24, numeric: 24, multi: 12 },
  russian: { choice: 28, numeric: 16, multi: 16 },
  world: { choice: 36, numeric: 8, multi: 16 },
  logic: { choice: 28, numeric: 20, multi: 12 },
};

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
}

const HINT_META_PHRASE =
  /(правильн[\p{L}\p{N}]*\s+ответ|верн[\p{L}\p{N}]*\s+ответ|ответ\s*[:—–-])/iu;
const HINT_POINTS_TO_OPTION =
  /(выбери|выберите|нажми|нажмите|отметь|отметьте)\s+(перв|втор|трет|четв|последн)/iu;
const EXAMPLE_PREFIX = /^например\s*,/iu;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[—–]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makeIssue(code: string, path: string, message: string): ValidationIssue {
  return { code, path, message };
}

function containsNumericToken(hint: string, value: string): boolean {
  return new RegExp(`(^|\\D)${escapeRegExp(value)}(\\D|$)`).test(hint);
}

function collectAnswerLeaks(task: Task): string[] {
  const answers =
    task.format === 'numeric'
      ? [String(task.correctAnswer)]
      : task.format === 'choice'
        ? [task.correctAnswer]
        : task.correctAnswers;
  const hint = normalize(`${task.hint.rule} ${task.hint.example}`);
  const leaks: string[] = [];

  for (const answer of answers) {
    const label = normalize(answer);
    if (label.length === 0) {
      continue;
    }
    if (/^\d+$/.test(label)) {
      if (containsNumericToken(hint, label)) {
        leaks.push(answer);
      }
      continue;
    }
    const significant = label.replace(/[^\p{L}\p{N}]/gu, '');
    if (significant.length >= 4 && hint.includes(label)) {
      leaks.push(answer);
    }
  }

  return leaks;
}

function validateOptions(
  options: readonly string[],
  base: string,
  prefix: 'CHOICE' | 'MULTI',
  issues: ValidationIssue[],
): void {
  options.forEach((option, index) => {
    const length = option.trim().length;
    if (length < 1 || length > 60) {
      issues.push(
        makeIssue(
          `${prefix}_OPTIONS_LABEL_LENGTH`,
          `${base}.options[${index}]`,
          'Вариант ответа должен содержать от 1 до 60 символов.',
        ),
      );
    }
  });

  const seen = new Set<string>();
  options.forEach((option, index) => {
    const normalized = normalize(option);
    if (seen.has(normalized)) {
      issues.push(
        makeIssue(
          `${prefix}_OPTIONS_DUPLICATE`,
          `${base}.options[${index}]`,
          `Вариант «${option}» повторяется.`,
        ),
      );
    } else {
      seen.add(normalized);
    }
  });
}

export function validateTask(task: Task): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const base = task.id.length > 0 ? task.id : 'task';

  const idPattern = new RegExp(`^${task.subject}-\\d{3}$`);
  if (!idPattern.test(task.id)) {
    issues.push(
      makeIssue('TASK_ID_FORMAT', `${base}.id`, `id должен иметь вид «${task.subject}-NNN».`),
    );
  }

  const knownTopics = TOPICS_BY_SUBJECT[task.subject] as readonly string[];
  if (!knownTopics.includes(task.topic)) {
    issues.push(
      makeIssue(
        'TASK_TOPIC_UNKNOWN',
        `${base}.topic`,
        `Тема «${task.topic}» не входит в список тем предмета ${task.subject}.`,
      ),
    );
  }

  const promptLength = task.prompt.trim().length;
  if (promptLength < 5) {
    issues.push(
      makeIssue(
        'TASK_PROMPT_EMPTY',
        `${base}.prompt`,
        'Формулировка задания должна содержать от 5 до 220 символов.',
      ),
    );
  } else if (promptLength > 220) {
    issues.push(
      makeIssue(
        'TASK_PROMPT_TOO_LONG',
        `${base}.prompt`,
        'Формулировка задания длиннее 220 символов.',
      ),
    );
  }

  if (task.speech !== undefined) {
    const speechLength = task.speech.trim().length;
    if (speechLength < 1) {
      issues.push(
        makeIssue('TASK_SPEECH_EMPTY', `${base}.speech`, 'Поле speech не должно быть пустым.'),
      );
    } else if (speechLength > 260) {
      issues.push(
        makeIssue('TASK_SPEECH_TOO_LONG', `${base}.speech`, 'Поле speech длиннее 260 символов.'),
      );
    }
  }

  const ruleLength = task.hint.rule.trim().length;
  if (ruleLength < 10 || ruleLength > 220) {
    issues.push(
      makeIssue(
        'TASK_HINT_RULE_LENGTH',
        `${base}.hint.rule`,
        'Правило подсказки должно содержать от 10 до 220 символов.',
      ),
    );
  }

  const exampleLength = task.hint.example.trim().length;
  if (exampleLength < 10 || exampleLength > 260) {
    issues.push(
      makeIssue(
        'TASK_HINT_EXAMPLE_LENGTH',
        `${base}.hint.example`,
        'Пример подсказки должен содержать от 10 до 260 символов.',
      ),
    );
  }

  if (!EXAMPLE_PREFIX.test(task.hint.example.trim())) {
    issues.push(
      makeIssue(
        'HINT_EXAMPLE_PREFIX',
        `${base}.hint.example`,
        'Пример должен начинаться с «Например,».',
      ),
    );
  }

  const hintText = normalize(`${task.hint.rule} ${task.hint.example}`);
  if (HINT_META_PHRASE.test(hintText)) {
    issues.push(
      makeIssue(
        'HINT_META_PHRASE',
        `${base}.hint`,
        'Подсказка не должна содержать мета-фраз вроде «правильный ответ».',
      ),
    );
  }
  if (HINT_POINTS_TO_OPTION.test(hintText)) {
    issues.push(
      makeIssue(
        'HINT_POINTS_TO_OPTION',
        `${base}.hint`,
        'Подсказка не должна указывать на конкретный вариант.',
      ),
    );
  }
  for (const leak of collectAnswerLeaks(task)) {
    issues.push(
      makeIssue(
        'HINT_LEAKS_ANSWER',
        `${base}.hint`,
        `Подсказка содержит правильный ответ «${leak}».`,
      ),
    );
  }

  if (task.format === 'choice') {
    if (task.options.length < 3 || task.options.length > 4) {
      issues.push(
        makeIssue(
          'CHOICE_OPTIONS_COUNT',
          `${base}.options`,
          'В задании выбора должно быть от 3 до 4 вариантов.',
        ),
      );
    }
    validateOptions(task.options, base, 'CHOICE', issues);
    if (!task.options.includes(task.correctAnswer)) {
      issues.push(
        makeIssue(
          'CHOICE_CORRECT_NOT_FOUND',
          `${base}.correctAnswer`,
          'Верный ответ должен быть одним из вариантов.',
        ),
      );
    }
  } else if (task.format === 'numeric') {
    if (!Number.isInteger(task.correctAnswer)) {
      issues.push(
        makeIssue(
          'NUMERIC_NOT_INTEGER',
          `${base}.correctAnswer`,
          'Числовой ответ должен быть целым числом.',
        ),
      );
    }
    if (!(task.correctAnswer >= 0 && task.correctAnswer <= 99)) {
      issues.push(
        makeIssue(
          'NUMERIC_RANGE',
          `${base}.correctAnswer`,
          'Числовой ответ должен быть в пределах от 0 до 99.',
        ),
      );
    }
    const expectedDigits = String(task.correctAnswer).length;
    if (
      (task.maxDigits !== 1 && task.maxDigits !== 2) ||
      task.maxDigits !== expectedDigits
    ) {
      issues.push(
        makeIssue(
          'NUMERIC_MAX_DIGITS',
          `${base}.maxDigits`,
          'maxDigits должен быть 1 или 2 и совпадать с длиной записи ответа.',
        ),
      );
    }
  } else {
    if (task.options.length < 4 || task.options.length > 5) {
      issues.push(
        makeIssue(
          'MULTI_OPTIONS_COUNT',
          `${base}.options`,
          'В задании мультивыбора должно быть от 4 до 5 вариантов.',
        ),
      );
    }
    validateOptions(task.options, base, 'MULTI', issues);
    if (task.correctAnswers.length < 2) {
      issues.push(
        makeIssue(
          'MULTI_CORRECT_COUNT',
          `${base}.correctAnswers`,
          'В мультивыборе должно быть не меньше двух верных ответов.',
        ),
      );
    }
    if (
      task.options.length > 0 &&
      task.options.every((option) => task.correctAnswers.includes(option))
    ) {
      issues.push(
        makeIssue(
          'MULTI_ALL_CORRECT',
          `${base}.correctAnswers`,
          'Среди вариантов должен быть хотя бы один неверный.',
        ),
      );
    }
    const missing = task.correctAnswers.filter((answer) => !task.options.includes(answer));
    if (missing.length > 0) {
      issues.push(
        makeIssue(
          'MULTI_CORRECT_NOT_FOUND',
          `${base}.correctAnswers`,
          `Верные ответы отсутствуют среди вариантов: ${missing.map((item) => `«${item}»`).join(', ')}.`,
        ),
      );
    }
    const seenCorrect = new Set<string>();
    task.correctAnswers.forEach((answer, index) => {
      const normalized = normalize(answer);
      if (seenCorrect.has(normalized)) {
        issues.push(
          makeIssue(
            'MULTI_CORRECT_DUPLICATE',
            `${base}.correctAnswers[${index}]`,
            `Верный ответ «${answer}» повторяется.`,
          ),
        );
      } else {
        seenCorrect.add(normalized);
      }
    });
  }

  return issues;
}

export function validateSubjectTasks(subject: Subject, tasks: readonly Task[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const prefix = `tasks.${subject}`;

  tasks.forEach((task) => {
    issues.push(...validateTask(task));
  });

  if (tasks.length !== EXPECTED_PER_SUBJECT) {
    issues.push(
      makeIssue(
        'SUBJECT_COUNT',
        `${prefix}.count`,
        `Ожидается заданий по предмету ${subject}: ${EXPECTED_PER_SUBJECT}, найдено: ${tasks.length}.`,
      ),
    );
  }

  for (const topic of TOPICS_BY_SUBJECT[subject]) {
    const count = tasks.filter((task) => task.topic === topic).length;
    if (count !== EXPECTED_PER_TOPIC) {
      issues.push(
        makeIssue(
          'TOPIC_COUNT',
          `${prefix}.topics.${topic}`,
          `Ожидается заданий по теме «${topic}»: ${EXPECTED_PER_TOPIC}, найдено: ${count}.`,
        ),
      );
    }
  }

  const quotas = FORMAT_QUOTAS[subject];
  for (const format of ['choice', 'numeric', 'multi'] as const) {
    const count = tasks.filter((task) => task.format === format).length;
    if (count !== quotas[format]) {
      issues.push(
        makeIssue(
          'FORMAT_COUNT',
          `${prefix}.formats.${format}`,
          `Ожидается заданий формата ${format}: ${quotas[format]}, найдено: ${count}.`,
        ),
      );
    }
  }

  const seenIds = new Set<string>();
  tasks.forEach((task, index) => {
    if (seenIds.has(task.id)) {
      issues.push(
        makeIssue(
          'SUBJECT_ID_DUPLICATE',
          `${prefix}.id[${index}]`,
          `Повтор id «${task.id}» в предмете ${subject}.`,
        ),
      );
    } else {
      seenIds.add(task.id);
    }
  });

  const seenPrompts = new Set<string>();
  tasks.forEach((task, index) => {
    const normalized = normalize(task.prompt);
    if (seenPrompts.has(normalized)) {
      issues.push(
        makeIssue(
          'PROMPT_DUPLICATE',
          `${prefix}.prompt[${index}]`,
          `Повтор формулировки задания в предмете ${subject}.`,
        ),
      );
    } else {
      seenPrompts.add(normalized);
    }
  });

  return issues;
}

export function validateBank(tasks: readonly Task[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (tasks.length !== EXPECTED_TOTAL) {
    issues.push(
      makeIssue(
        'BANK_COUNT',
        'bank.count',
        `Ожидается заданий в банке: ${EXPECTED_TOTAL}, найдено: ${tasks.length}.`,
      ),
    );
  }

  for (const subject of SUBJECTS) {
    const subjectTasks = tasks.filter((task) => task.subject === subject);
    if (subjectTasks.length !== EXPECTED_PER_SUBJECT) {
      issues.push(
        makeIssue(
          'BANK_COUNT',
          `bank.${subject}.count`,
          `Ожидается заданий предмета ${subject} в банке: ${EXPECTED_PER_SUBJECT}, найдено: ${subjectTasks.length}.`,
        ),
      );
    }
    issues.push(...validateSubjectTasks(subject, subjectTasks));
  }

  const seenIds = new Set<string>();
  tasks.forEach((task, index) => {
    if (seenIds.has(task.id)) {
      issues.push(
        makeIssue(
          'BANK_ID_DUPLICATE',
          `bank.id[${index}]`,
          `Повтор id «${task.id}» в банке.`,
        ),
      );
    } else {
      seenIds.add(task.id);
    }
  });

  const seenPrompts = new Set<string>();
  tasks.forEach((task, index) => {
    const normalized = normalize(task.prompt);
    if (seenPrompts.has(normalized)) {
      issues.push(
        makeIssue(
          'BANK_PROMPT_DUPLICATE',
          `bank.prompt[${index}]`,
          'Повтор формулировки задания в банке.',
        ),
      );
    } else {
      seenPrompts.add(normalized);
    }
  });

  return issues;
}

export function validatePets(pets: readonly PetDef[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (pets.length !== PET_IDS.length) {
    issues.push(
      makeIssue(
        'PET_COUNT',
        'pets',
        `Ожидается питомцев: ${PET_IDS.length}, найдено: ${pets.length}.`,
      ),
    );
  }

  const knownIds = new Set<string>(PET_IDS);
  const seenPetIds = new Set<string>();

  pets.forEach((pet, index) => {
    const path = `pets[${index}]`;

    if (!knownIds.has(pet.id)) {
      issues.push(
        makeIssue('PET_UNKNOWN_ID', `${path}.id`, `Неизвестный id питомца: «${pet.id}».`),
      );
    }
    if (seenPetIds.has(pet.id)) {
      issues.push(
        makeIssue('PET_DUPLICATE_ID', `${path}.id`, `Повтор id питомца: «${pet.id}».`),
      );
    } else {
      seenPetIds.add(pet.id);
    }

    if (pet.name.trim().length === 0) {
      issues.push(
        makeIssue('PET_NAME_EMPTY', `${path}.name`, 'Имя питомца не должно быть пустым.'),
      );
    }
    if (pet.species.trim().length === 0) {
      issues.push(
        makeIssue('PET_SPECIES_EMPTY', `${path}.species`, 'Вид питомца не должен быть пустым.'),
      );
    }
    if (pet.imageAlt.trim().length === 0) {
      issues.push(
        makeIssue(
          'PET_IMAGE_ALT_EMPTY',
          `${path}.imageAlt`,
          'Описание картинки не должно быть пустым.',
        ),
      );
    }

    const expectedIdle = `/images/pets/${pet.id}/idle.webp`;
    const expectedHappy = `/images/pets/${pet.id}/happy.webp`;
    if (pet.images.idle !== expectedIdle) {
      issues.push(
        makeIssue('PET_IMAGE_PATH', `${path}.images.idle`, `Ожидается путь «${expectedIdle}».`),
      );
    }
    if (pet.images.happy !== expectedHappy) {
      issues.push(
        makeIssue('PET_IMAGE_PATH', `${path}.images.happy`, `Ожидается путь «${expectedHappy}».`),
      );
    }

    for (const action of ACTIONS) {
      const need = pet.needPhrases?.[action];
      if (typeof need !== 'string' || need.trim().length === 0) {
        issues.push(
          makeIssue(
            'PET_NEED_PHRASE_EMPTY',
            `${path}.needPhrases.${action}`,
            `Нет фразы потребности для действия ${action}.`,
          ),
        );
      }
      const done = pet.donePhrases?.[action];
      if (typeof done !== 'string' || done.trim().length === 0) {
        issues.push(
          makeIssue(
            'PET_DONE_PHRASE_EMPTY',
            `${path}.donePhrases.${action}`,
            `Нет фразы реакции для действия ${action}.`,
          ),
        );
      }
    }

    const foods = pet.foods ?? [];
    if (foods.length !== 6) {
      issues.push(
        makeIssue(
          'PET_FOODS_COUNT',
          `${path}.foods`,
          `Ожидается кормов: 6, найдено: ${foods.length}.`,
        ),
      );
    }
    const suitableCount = foods.filter((food) => food.suitable === true).length;
    const unsuitableCount = foods.filter((food) => food.suitable !== true).length;
    if (suitableCount !== 3) {
      issues.push(
        makeIssue(
          'PET_FOODS_SUITABLE_COUNT',
          `${path}.foods`,
          `Ожидается подходящих кормов: 3, найдено: ${suitableCount}.`,
        ),
      );
    }
    if (unsuitableCount !== 3) {
      issues.push(
        makeIssue(
          'PET_FOODS_UNSUITABLE_COUNT',
          `${path}.foods`,
          `Ожидается неподходящих кормов: 3, найдено: ${unsuitableCount}.`,
        ),
      );
    }

    const seenFoodIds = new Set<string>();
    const seenFoodLabels = new Set<string>();
    foods.forEach((food, foodIndex) => {
      const foodPath = `${path}.foods[${foodIndex}]`;

      if (typeof food.id !== 'string' || food.id.trim().length === 0) {
        issues.push(
          makeIssue('PET_FOOD_ID_EMPTY', `${foodPath}.id`, 'id корма не должен быть пустым.'),
        );
      } else if (seenFoodIds.has(food.id)) {
        issues.push(
          makeIssue(
            'PET_FOOD_ID_DUPLICATE',
            `${foodPath}.id`,
            `Повтор id корма: «${food.id}».`,
          ),
        );
      } else {
        seenFoodIds.add(food.id);
      }

      const labelLength = food.label.trim().length;
      if (labelLength < 1 || labelLength > 80) {
        issues.push(
          makeIssue(
            'PET_FOOD_LABEL_LENGTH',
            `${foodPath}.label`,
            'Название корма должно содержать от 1 до 80 символов.',
          ),
        );
      }
      const normalizedLabel = normalize(food.label);
      if (seenFoodLabels.has(normalizedLabel)) {
        issues.push(
          makeIssue(
            'PET_FOOD_LABEL_DUPLICATE',
            `${foodPath}.label`,
            `Название корма «${food.label}» повторяется.`,
          ),
        );
      } else {
        seenFoodLabels.add(normalizedLabel);
      }

      if (food.emoji.trim().length === 0) {
        issues.push(
          makeIssue('PET_FOOD_EMOJI_EMPTY', `${foodPath}.emoji`, 'Значок корма не должен быть пустым.'),
        );
      }

      const reactionLength = food.reaction.trim().length;
      if (reactionLength < 1 || reactionLength > 160) {
        issues.push(
          makeIssue(
            'PET_FOOD_REACTION_LENGTH',
            `${foodPath}.reaction`,
            'Реакция на корм должна содержать от 1 до 160 символов.',
          ),
        );
      }
    });
  });

  return issues;
}
