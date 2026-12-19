import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  SUBJECTS,
  type PetDef,
  type Subject,
  type Task,
} from '../domain/types';
import {
  makeChoiceTask,
  makeMultiTask,
  makeNumericTask,
  makeSixPets,
} from '../test/fixtures';
import { TOPICS_BY_SUBJECT } from './topics';
import {
  EXPECTED_PER_SUBJECT,
  EXPECTED_PER_TOPIC,
  EXPECTED_TOTAL,
  FORMAT_QUOTAS,
  validateBank,
  validatePets,
  validateSubjectTasks,
  validateTask,
  type ValidationIssue,
} from './validateContent';

const CHOICE_HINT = {
  rule: 'Прочитай условие и сравни варианты.',
  example: 'Например, в похожем задании верным был вариант В.',
};

const NUMERIC_HINT = {
  rule: 'Прибавь к числу единицу.',
  example: 'Например, если к двум прибавить один, получится три.',
};

const MULTI_HINT = {
  rule: 'Внимательно прочитай условие и выбери подходящие варианты.',
  example: 'Например, в другом задании подошли вариант Б и вариант Г.',
};

function makeValidTasks(subject: Subject): Task[] {
  const tasks: Task[] = [];
  const quotas = FORMAT_QUOTAS[subject];
  const topics = TOPICS_BY_SUBJECT[subject];
  let numericIndex = 0;

  for (let i = 0; i < EXPECTED_PER_SUBJECT; i++) {
    const id = `${subject}-${String(i + 1).padStart(3, '0')}`;
    const topic = topics[Math.floor(i / EXPECTED_PER_TOPIC)];
    if (topic === undefined) {
      throw new Error(`Нет темы для индекса ${i}`);
    }
    const prompt = `Задание по предмету ${subject} номер ${i + 1}. Выбери подходящий ответ.`;

    if (i < quotas.choice) {
      tasks.push({
        id,
        subject,
        topic,
        format: 'choice',
        prompt,
        options: ['вариант А', 'вариант Б', 'вариант В', 'вариант Г'],
        correctAnswer: 'вариант Б',
        hint: { ...CHOICE_HINT },
      });
    } else if (i < quotas.choice + quotas.numeric) {
      tasks.push({
        id,
        subject,
        topic,
        format: 'numeric',
        prompt,
        correctAnswer: (numericIndex % 9) + 1,
        maxDigits: 1,
        hint: { ...NUMERIC_HINT },
      });
      numericIndex++;
    } else {
      tasks.push({
        id,
        subject,
        topic,
        format: 'multi',
        prompt,
        options: ['вариант А', 'вариант Б', 'вариант В', 'вариант Г'],
        correctAnswers: ['вариант А', 'вариант В'],
        hint: { ...MULTI_HINT },
      });
    }
  }

  return tasks;
}

function taskCodes(task: Task): string[] {
  return validateTask(task).map((issue) => issue.code);
}

function issueCodes(issues: readonly ValidationIssue[]): string[] {
  return issues.map((issue) => issue.code);
}

describe('константы контента', () => {
  it('задаёт темы, квоты и ожидаемые размеры', () => {
    for (const subject of SUBJECTS) {
      expect(TOPICS_BY_SUBJECT[subject]).toHaveLength(5);
      expect(new Set(TOPICS_BY_SUBJECT[subject]).size).toBe(5);
    }
    expect(EXPECTED_PER_TOPIC).toBe(12);
    expect(EXPECTED_PER_SUBJECT).toBe(60);
    expect(EXPECTED_TOTAL).toBe(240);
    expect(FORMAT_QUOTAS.math).toEqual({ choice: 24, numeric: 24, multi: 12 });
    expect(FORMAT_QUOTAS.russian).toEqual({ choice: 28, numeric: 16, multi: 16 });
    expect(FORMAT_QUOTAS.world).toEqual({ choice: 36, numeric: 8, multi: 16 });
    expect(FORMAT_QUOTAS.logic).toEqual({ choice: 28, numeric: 20, multi: 12 });
  });
});

describe('валидный контент', () => {
  it('принимает валидные choice/numeric/multi из фикстур', () => {
    expect(validateTask(makeChoiceTask())).toEqual([]);
    expect(validateTask(makeNumericTask())).toEqual([]);
    expect(validateTask(makeMultiTask())).toEqual([]);
  });

  it('принимает 60 сгенерированных заданий каждого предмета', () => {
    for (const subject of SUBJECTS) {
      expect(validateSubjectTasks(subject, makeValidTasks(subject))).toEqual([]);
    }
  });

  it('принимает банк из 240 заданий', () => {
    const bank = SUBJECTS.flatMap((subject) => makeValidTasks(subject));
    expect(bank).toHaveLength(EXPECTED_TOTAL);
    expect(validateBank(bank)).toEqual([]);
  });
});

describe('validateTask: общие поля', () => {
  it('ловит id не по шаблону', () => {
    expect(taskCodes(makeChoiceTask({ id: 'MATH-1' }))).toContain('TASK_ID_FORMAT');
    expect(taskCodes(makeChoiceTask({ id: 'math-01' }))).toContain('TASK_ID_FORMAT');
  });

  it('ловит неизвестную тему', () => {
    expect(taskCodes(makeChoiceTask({ topic: 'Несуществующая тема' }))).toContain('TASK_TOPIC_UNKNOWN');
  });

  it('ловит пустой и длинный prompt', () => {
    expect(taskCodes(makeChoiceTask({ prompt: '' }))).toContain('TASK_PROMPT_EMPTY');
    expect(taskCodes(makeChoiceTask({ prompt: '   ' }))).toContain('TASK_PROMPT_EMPTY');
    expect(taskCodes(makeChoiceTask({ prompt: 'а'.repeat(221) }))).toContain('TASK_PROMPT_TOO_LONG');
  });

  it('ловит пустой и длинный hint', () => {
    const empty = taskCodes(makeChoiceTask({ hint: { rule: '', example: '' } }));
    expect(empty).toContain('TASK_HINT_RULE_LENGTH');
    expect(empty).toContain('TASK_HINT_EXAMPLE_LENGTH');
    expect(empty).toContain('HINT_EXAMPLE_PREFIX');

    expect(
      taskCodes(
        makeChoiceTask({
          hint: { rule: 'коротко', example: 'Например, в похожем задании верным был вариант В.' },
        }),
      ),
    ).toContain('TASK_HINT_RULE_LENGTH');

    expect(
      taskCodes(
        makeChoiceTask({
          hint: { rule: 'а'.repeat(221), example: 'Например, в похожем задании верным был вариант В.' },
        }),
      ),
    ).toContain('TASK_HINT_RULE_LENGTH');

    expect(
      taskCodes(
        makeChoiceTask({
          hint: { rule: 'Прочитай условие и сравни варианты.', example: `Например, ${'а'.repeat(260)}` },
        }),
      ),
    ).toContain('TASK_HINT_EXAMPLE_LENGTH');
  });

  it('требует, чтобы пример начинался с «Например,»', () => {
    expect(
      taskCodes(
        makeChoiceTask({
          hint: {
            rule: 'Прочитай условие и сравни варианты.',
            example: 'В похожем задании верным был вариант В.',
          },
        }),
      ),
    ).toContain('HINT_EXAMPLE_PREFIX');
  });

  it('ловит пустой и длинный speech, но не требует его', () => {
    const codes = taskCodes(makeChoiceTask());
    expect(codes).not.toContain('TASK_SPEECH_EMPTY');
    expect(taskCodes(makeChoiceTask({ speech: '   ' }))).toContain('TASK_SPEECH_EMPTY');
    expect(taskCodes(makeChoiceTask({ speech: 'а'.repeat(261) }))).toContain('TASK_SPEECH_TOO_LONG');
  });
});

describe('validateTask: choice', () => {
  it('ловит неверное число вариантов', () => {
    expect(taskCodes(makeChoiceTask({ options: ['8', '9'] }))).toContain('CHOICE_OPTIONS_COUNT');
    expect(taskCodes(makeChoiceTask({ options: ['8', '9', '10', '7', '6'] }))).toContain('CHOICE_OPTIONS_COUNT');
  });

  it('ловит дубли вариантов', () => {
    expect(taskCodes(makeChoiceTask({ options: ['8', '9', '9', '7'] }))).toContain('CHOICE_OPTIONS_DUPLICATE');
  });

  it('ловит верный ответ не из вариантов', () => {
    expect(taskCodes(makeChoiceTask({ correctAnswer: '11' }))).toContain('CHOICE_CORRECT_NOT_FOUND');
  });

  it('ловит недопустимую длину варианта', () => {
    expect(taskCodes(makeChoiceTask({ options: ['', '9', '10', '7'] }))).toContain(
      'CHOICE_OPTIONS_LABEL_LENGTH',
    );
    expect(taskCodes(makeChoiceTask({ options: ['а'.repeat(61), '9', '10', '7'] }))).toContain(
      'CHOICE_OPTIONS_LABEL_LENGTH',
    );
  });
});

describe('validateTask: numeric', () => {
  it('ловит дробный ответ', () => {
    expect(taskCodes(makeNumericTask({ correctAnswer: 1.5 }))).toContain('NUMERIC_NOT_INTEGER');
  });

  it('ловит ответы вне диапазона 0..99', () => {
    const negative = taskCodes(makeNumericTask({ correctAnswer: -1, maxDigits: 2 }));
    expect(negative).toContain('NUMERIC_RANGE');
    expect(negative).not.toContain('NUMERIC_NOT_INTEGER');
    expect(taskCodes(makeNumericTask({ correctAnswer: 100, maxDigits: 2 }))).toContain('NUMERIC_RANGE');
  });

  it('ловит несоответствие maxDigits длине записи ответа', () => {
    expect(taskCodes(makeNumericTask({ correctAnswer: 10, maxDigits: 1 }))).toContain('NUMERIC_MAX_DIGITS');
    expect(taskCodes(makeNumericTask({ correctAnswer: 10, maxDigits: 2 }))).not.toContain(
      'NUMERIC_MAX_DIGITS',
    );
  });

  it('ловит maxDigits вне допустимых значений', () => {
    expect(taskCodes(makeNumericTask({ correctAnswer: 4, maxDigits: 3 as 1 | 2 }))).toContain(
      'NUMERIC_MAX_DIGITS',
    );
  });
});

describe('validateTask: multi', () => {
  it('ловит неверное число вариантов', () => {
    expect(
      taskCodes(
        makeMultiTask({ options: ['аист', 'дом', 'утка'], correctAnswers: ['аист', 'утка'] }),
      ),
    ).toContain('MULTI_OPTIONS_COUNT');
    expect(
      taskCodes(
        makeMultiTask({
          options: ['аист', 'дом', 'утка', 'лес', 'сон', 'мак'],
          correctAnswers: ['аист', 'утка'],
        }),
      ),
    ).toContain('MULTI_OPTIONS_COUNT');
  });

  it('ловит дубли вариантов и недопустимую длину варианта', () => {
    expect(
      taskCodes(
        makeMultiTask({ options: ['аист', 'дом', 'утка', 'утка'], correctAnswers: ['аист', 'утка'] }),
      ),
    ).toContain('MULTI_OPTIONS_DUPLICATE');
    expect(
      taskCodes(
        makeMultiTask({ options: ['', 'дом', 'утка', 'лес'], correctAnswers: ['дом', 'утка'] }),
      ),
    ).toContain('MULTI_OPTIONS_LABEL_LENGTH');
  });

  it('ловит недостаточное число верных ответов', () => {
    expect(taskCodes(makeMultiTask({ correctAnswers: [] }))).toContain('MULTI_CORRECT_COUNT');
    expect(taskCodes(makeMultiTask({ correctAnswers: ['аист'] }))).toContain('MULTI_CORRECT_COUNT');
  });

  it('ловит все верные варианты', () => {
    expect(
      taskCodes(makeMultiTask({ correctAnswers: ['аист', 'дом', 'утка', 'лес'] })),
    ).toContain('MULTI_ALL_CORRECT');
  });

  it('ловит верный ответ не из вариантов и дубль среди верных', () => {
    expect(taskCodes(makeMultiTask({ correctAnswers: ['аист', 'слон'] }))).toContain(
      'MULTI_CORRECT_NOT_FOUND',
    );
    expect(taskCodes(makeMultiTask({ correctAnswers: ['аист', 'аист', 'утка'] }))).toContain(
      'MULTI_CORRECT_DUPLICATE',
    );
  });
});

describe('validateTask: утечки и мета-фразы в подсказке', () => {
  it('ловит «правильный ответ» и «верный ответ»', () => {
    expect(
      taskCodes(
        makeChoiceTask({
          hint: {
            rule: 'Правильный ответ — 9.',
            example: 'Например, в похожем задании верным был вариант В.',
          },
        }),
      ),
    ).toContain('HINT_META_PHRASE');

    expect(
      taskCodes(
        makeMultiTask({
          hint: {
            rule: 'Внимательно прочитай условие и выбери подходящие варианты.',
            example: 'Например, верный ответ здесь не подсказываем.',
          },
        }),
      ),
    ).toContain('HINT_META_PHRASE');
  });

  it('ловит указание на вариант', () => {
    expect(
      taskCodes(
        makeChoiceTask({
          hint: {
            rule: 'Выбери второй вариант.',
            example: 'Например, в похожем задании верным был вариант В.',
          },
        }),
      ),
    ).toContain('HINT_POINTS_TO_OPTION');
  });

  it('ловит правильное слово из 4+ букв в правиле и в примере', () => {
    const base = makeChoiceTask({
      options: ['морковь', 'свёкла', 'лук', 'капуста'],
      correctAnswer: 'морковь',
    });

    expect(
      taskCodes({
        ...base,
        hint: {
          rule: 'Вспомни, что морковь растёт на грядке.',
          example: 'Например, в похожем задании верным был вариант В.',
        },
      }),
    ).toContain('HINT_LEAKS_ANSWER');

    expect(
      taskCodes({
        ...base,
        hint: {
          rule: 'Прочитай условие и сравни варианты.',
          example: 'Например, МОРКОВЬ — полезный овощ.',
        },
      }),
    ).toContain('HINT_LEAKS_ANSWER');
  });

  it('ловит числовой ответ отдельным числом, но не внутри 17 или 70', () => {
    const leak = makeNumericTask({
      correctAnswer: 7,
      maxDigits: 1,
      hint: {
        rule: 'Прибавь к числу единицу и получи 7.',
        example: 'Например, если к двум прибавить один, получится три.',
      },
    });
    expect(taskCodes(leak)).toContain('HINT_LEAKS_ANSWER');

    const ok = makeNumericTask({
      correctAnswer: 7,
      maxDigits: 1,
      hint: {
        rule: 'Сравни числа 17 и 70.',
        example: 'Например, числа 17 и 70 больше семи.',
      },
    });
    expect(taskCodes(ok)).not.toContain('HINT_LEAKS_ANSWER');
  });

  it('проверяет числовую метку choice как отдельный числовой токен', () => {
    const leak = makeChoiceTask({
      options: ['6', '7', '8', '9'],
      correctAnswer: '7',
      hint: {
        rule: 'Прибавь к числу единицу и получи 7.',
        example: 'Например, в похожем задании верным был вариант В.',
      },
    });
    expect(taskCodes(leak)).toContain('HINT_LEAKS_ANSWER');

    const ok = makeChoiceTask({
      options: ['6', '7', '8', '9'],
      correctAnswer: '7',
      hint: {
        rule: 'Сравни числа 17 и 70.',
        example: 'Например, в похожем задании верным был вариант В.',
      },
    });
    expect(taskCodes(ok)).not.toContain('HINT_LEAKS_ANSWER');
  });

  it('проверяет словесную метку choice по нормализованной подсказке (регистр и ё)', () => {
    const leak = makeChoiceTask({
      options: ['Свёкла', 'Морковь', 'Лук', 'Капуста'],
      correctAnswer: 'Морковь',
      hint: {
        rule: 'Вспомни, что морковь растёт на грядке.',
        example: 'Например, в похожем задании верным был вариант В.',
      },
    });
    expect(taskCodes(leak)).toContain('HINT_LEAKS_ANSWER');
  });

  it('ловит утечку любого верного варианта multi', () => {
    const task = makeMultiTask({
      options: ['аист', 'дом', 'утка', 'лес'],
      correctAnswers: ['аист', 'утка'],
      hint: {
        rule: 'Гласные звуки можно пропеть; в начале слова они произносятся без преграды.',
        example: 'Например, утка и осы начинаются с гласных звуков.',
      },
    });
    expect(taskCodes(task)).toContain('HINT_LEAKS_ANSWER');
  });

  it('ловит числовую метку multi как отдельный числовой токен', () => {
    const task = makeMultiTask({
      options: ['7', '8', '9', '10'],
      correctAnswers: ['7', '9'],
      hint: {
        rule: 'Сравни числа 17 и 9.',
        example: 'Например, числа 17 и 70 больше семи.',
      },
    });
    expect(taskCodes(task)).toContain('HINT_LEAKS_ANSWER');
  });

  it('не считает утечкой короткую букву «и» в правиле про ЖИ-ШИ', () => {
    const task = makeChoiceTask({
      subject: 'russian',
      id: 'russian-001',
      topic: 'Орфограммы',
      prompt: 'Вставь пропущенную букву: ж…ра',
      options: ['и', 'ы', 'е', 'а'],
      correctAnswer: 'и',
      hint: {
        rule: 'В сочетаниях ЖИ и ШИ после Ж и Ш пишется буква И.',
        example: 'Например, в словах «жизнь» и «машина» после Ж и Ш пишем И.',
      },
    });
    expect(validateTask(task)).toEqual([]);
  });
});

describe('validateSubjectTasks', () => {
  it('ловит 59 заданий', () => {
    const tasks = makeValidTasks('math');
    tasks.pop();
    expect(issueCodes(validateSubjectTasks('math', tasks))).toContain('SUBJECT_COUNT');
  });

  it('ловит перекос по темам: 13 и 11 заданий', () => {
    const tasks = makeValidTasks('math');
    const topics = TOPICS_BY_SUBJECT.math;
    const index = tasks.findIndex((task) => task.topic === topics[1]);
    const moved = tasks[index];
    if (!moved) {
      throw new Error('Не найдено задание второй темы');
    }
    moved.topic = topics[0] ?? '';
    const codes = issueCodes(validateSubjectTasks('math', tasks));
    expect(codes).toContain('TOPIC_COUNT');
    expect(codes.filter((code) => code === 'TOPIC_COUNT')).toHaveLength(2);
    expect(codes).not.toContain('FORMAT_COUNT');
    expect(codes).not.toContain('SUBJECT_COUNT');
  });

  it('ловит неверные квоты форматов', () => {
    const tasks = makeValidTasks('math');
    const index = tasks.findIndex((task) => task.format === 'multi');
    const old = tasks[index];
    if (!old) {
      throw new Error('Не найдено задание multi');
    }
    tasks[index] = {
      id: old.id,
      subject: old.subject,
      topic: old.topic,
      prompt: old.prompt,
      format: 'choice',
      options: ['вариант А', 'вариант Б', 'вариант В', 'вариант Г'],
      correctAnswer: 'вариант Б',
      hint: { ...CHOICE_HINT },
    };
    const codes = issueCodes(validateSubjectTasks('math', tasks));
    expect(codes).toContain('FORMAT_COUNT');
    expect(codes.filter((code) => code === 'FORMAT_COUNT')).toHaveLength(2);
  });

  it('ловит дубли id внутри предмета', () => {
    const tasks = makeValidTasks('math');
    const first = tasks[0];
    const second = tasks[1];
    if (!first || !second) {
      throw new Error('Нет заданий');
    }
    second.id = first.id;
    expect(issueCodes(validateSubjectTasks('math', tasks))).toContain('SUBJECT_ID_DUPLICATE');
  });

  it('ловит дубли prompt внутри предмета с нормализацией: регистр, ё→е, пробелы', () => {
    const tasks = makeValidTasks('russian');
    const first = tasks[0];
    const second = tasks[1];
    if (!first || !second) {
      throw new Error('Нет заданий');
    }
    first.prompt = 'Съешь ещё булочку.';
    second.prompt = '  СЪЕШЬ   ЕЩЕ   БУЛОЧКУ.  ';
    expect(issueCodes(validateSubjectTasks('russian', tasks))).toContain('PROMPT_DUPLICATE');
  });
});

describe('validateBank', () => {
  it('ловит не 240 заданий', () => {
    const bank = SUBJECTS.flatMap((subject) => makeValidTasks(subject));
    bank.pop();
    expect(issueCodes(validateBank(bank))).toContain('BANK_COUNT');
  });

  it('ловит неверное число заданий по предмету при общем 240', () => {
    const bank = SUBJECTS.flatMap((subject) => makeValidTasks(subject));
    const mathTask = bank.find((task) => task.subject === 'math');
    if (!mathTask) {
      throw new Error('Нет задания math');
    }
    mathTask.subject = 'world';
    const codes = issueCodes(validateBank(bank));
    expect(codes).toContain('BANK_COUNT');
    expect(codes).toContain('SUBJECT_COUNT');
  });

  it('ловит дубль prompt между предметами', () => {
    const bank = SUBJECTS.flatMap((subject) => makeValidTasks(subject));
    const mathTask = bank.find((task) => task.subject === 'math');
    const worldTask = bank.find((task) => task.subject === 'world');
    if (!mathTask || !worldTask) {
      throw new Error('Нет заданий math/world');
    }
    worldTask.prompt = mathTask.prompt;
    const codes = issueCodes(validateBank(bank));
    expect(codes).toContain('BANK_PROMPT_DUPLICATE');
    expect(codes).not.toContain('PROMPT_DUPLICATE');
  });

  it('ловит дубль id между предметами', () => {
    const bank = SUBJECTS.flatMap((subject) => makeValidTasks(subject));
    const mathTask = bank.find((task) => task.subject === 'math');
    const worldTask = bank.find((task) => task.subject === 'world');
    if (!mathTask || !worldTask) {
      throw new Error('Нет заданий math/world');
    }
    worldTask.id = mathTask.id;
    expect(issueCodes(validateBank(bank))).toContain('BANK_ID_DUPLICATE');
  });

  it('включает ошибку отдельного задания в общий список', () => {
    const bank = SUBJECTS.flatMap((subject) => makeValidTasks(subject));
    const mathTask = bank.find((task) => task.subject === 'math');
    if (!mathTask) {
      throw new Error('Нет задания math');
    }
    mathTask.prompt = '';
    const issues = validateBank(bank);
    expect(issueCodes(issues)).toContain('TASK_PROMPT_EMPTY');
    expect(issues.some((issue) => issue.path.length > 0 && issue.message.length > 0)).toBe(true);
  });
});

describe('validatePets', () => {
  it('принимает шесть валидных питомцев', () => {
    expect(validatePets(makeSixPets())).toEqual([]);
  });

  it('ловит неверное количество питомцев', () => {
    expect(issueCodes(validatePets(makeSixPets().slice(0, 5)))).toContain('PET_COUNT');
  });

  it('ловит неизвестный и повторяющийся id', () => {
    const unknown = makeSixPets();
    const first = unknown[0];
    if (!first) {
      throw new Error('Нет питомцев');
    }
    first.id = 'unicorn' as PetDef['id'];
    expect(issueCodes(validatePets(unknown))).toContain('PET_UNKNOWN_ID');

    const duplicate = makeSixPets();
    const duplicateFirst = duplicate[0];
    const duplicateSecond = duplicate[1];
    if (!duplicateFirst || !duplicateSecond) {
      throw new Error('Нет питомцев');
    }
    duplicateSecond.id = duplicateFirst.id;
    expect(issueCodes(validatePets(duplicate))).toContain('PET_DUPLICATE_ID');
  });

  it('ловит неверный путь к картинке', () => {
    const idle = makeSixPets();
    const idlePet = idle[0];
    if (!idlePet) {
      throw new Error('Нет питомца');
    }
    idlePet.images.idle = '/images/pets/dog/idle.webp';
    expect(validatePets(idle).length).toBeGreaterThan(0);

    const happy = makeSixPets();
    const happyPet = happy[0];
    if (!happyPet) {
      throw new Error('Нет питомца');
    }
    happyPet.images.happy = '/images/pets/cat/happy.png';
    expect(validatePets(happy).length).toBeGreaterThan(0);
  });

  it('ловит пустые name, species и imageAlt', () => {
    const name = makeSixPets();
    const namePet = name[0];
    if (!namePet) {
      throw new Error('Нет питомца');
    }
    namePet.name = '   ';
    expect(validatePets(name).length).toBeGreaterThan(0);

    const species = makeSixPets();
    const speciesPet = species[0];
    if (!speciesPet) {
      throw new Error('Нет питомца');
    }
    speciesPet.species = '';
    expect(validatePets(species).length).toBeGreaterThan(0);

    const alt = makeSixPets();
    const altPet = alt[0];
    if (!altPet) {
      throw new Error('Нет питомца');
    }
    altPet.imageAlt = '';
    expect(validatePets(alt).length).toBeGreaterThan(0);
  });

  it('ловит отсутствующую или пустую фразу для каждого из 8 действий', () => {
    for (const action of ACTIONS) {
      const missingNeed = makeSixPets();
      const needPet = missingNeed[0];
      if (!needPet) {
        throw new Error('Нет питомца');
      }
      const needPhrases = { ...needPet.needPhrases } as Record<string, string>;
      delete needPhrases[action];
      needPet.needPhrases = needPhrases as unknown as PetDef['needPhrases'];
      expect(validatePets(missingNeed).length, `needPhrases.${action}`).toBeGreaterThan(0);

      const emptyDone = makeSixPets();
      const donePet = emptyDone[0];
      if (!donePet) {
        throw new Error('Нет питомца');
      }
      donePet.donePhrases[action] = '   ';
      expect(validatePets(emptyDone).length, `donePhrases.${action}`).toBeGreaterThan(0);
    }
  });

  it('ловит неверное количество кормов, подходящих и неподходящих', () => {
    const five = makeSixPets();
    const fivePet = five[0];
    if (!fivePet) {
      throw new Error('Нет питомца');
    }
    fivePet.foods = fivePet.foods.slice(0, 5);
    expect(validatePets(five).length).toBeGreaterThan(0);

    const wrongSplit = makeSixPets();
    const splitPet = wrongSplit[0];
    if (!splitPet) {
      throw new Error('Нет питомца');
    }
    const suitableIndex = splitPet.foods.findIndex((food) => food.suitable);
    const suitableFood = splitPet.foods[suitableIndex];
    if (!suitableFood) {
      throw new Error('Нет подходящего корма');
    }
    suitableFood.suitable = false;
    const splitCodes = issueCodes(validatePets(wrongSplit));
    expect(splitCodes).toContain('PET_FOODS_SUITABLE_COUNT');
    expect(splitCodes).toContain('PET_FOODS_UNSUITABLE_COUNT');
  });

  it('ловит дубли id и label кормов, включая нормализацию label', () => {
    const dupId = makeSixPets();
    const idPet = dupId[0];
    if (!idPet) {
      throw new Error('Нет питомца');
    }
    const firstFood = idPet.foods[0];
    const secondFood = idPet.foods[1];
    if (!firstFood || !secondFood) {
      throw new Error('Нет кормов');
    }
    secondFood.id = firstFood.id;
    expect(validatePets(dupId).length).toBeGreaterThan(0);

    const dupLabel = makeSixPets();
    const labelPet = dupLabel[0];
    if (!labelPet) {
      throw new Error('Нет питомца');
    }
    const labelSecond = labelPet.foods[1];
    if (!labelSecond) {
      throw new Error('Нет корма');
    }
    labelSecond.label = '  РЫБА  ';
    expect(validatePets(dupLabel).length).toBeGreaterThan(0);
  });

  it('ловит пустые и слишком длинные поля корма', () => {
    for (const field of ['label', 'emoji', 'reaction'] as const) {
      const pets = makeSixPets();
      const food = pets[0]?.foods[0];
      if (!food) {
        throw new Error('Нет корма');
      }
      food[field] = '';
      expect(validatePets(pets).length, field).toBeGreaterThan(0);
    }

    const longLabel = makeSixPets();
    const labelFood = longLabel[0]?.foods[0];
    if (!labelFood) {
      throw new Error('Нет корма');
    }
    labelFood.label = 'а'.repeat(81);
    expect(validatePets(longLabel).length).toBeGreaterThan(0);

    const longReaction = makeSixPets();
    const reactionFood = longReaction[0]?.foods[0];
    if (!reactionFood) {
      throw new Error('Нет корма');
    }
    reactionFood.reaction = 'а'.repeat(161);
    expect(validatePets(longReaction).length).toBeGreaterThan(0);
  });
});
