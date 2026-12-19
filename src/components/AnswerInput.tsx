import { useState } from 'react';
import type { AnswerValue, Task } from '../domain/types';
import { NumericKeypad } from './NumericKeypad';
import styles from './AnswerInput.module.css';

export interface AnswerInputProps {
  task: Task;
  displayOrder: number[];
  onSubmit: (answer: AnswerValue) => void;
}

function orderOptions(options: readonly string[], displayOrder: readonly number[]): string[] {
  if (displayOrder.length === 0) {
    return [...options];
  }
  const ordered: string[] = [];
  for (const index of displayOrder) {
    const option = options[index];
    if (option !== undefined && !ordered.includes(option)) {
      ordered.push(option);
    }
  }
  for (const option of options) {
    if (!ordered.includes(option)) {
      ordered.push(option);
    }
  }
  return ordered;
}

export function AnswerInput({ task, displayOrder, onSubmit }: AnswerInputProps) {
  const [choice, setChoice] = useState<string | null>(null);
  const [multi, setMulti] = useState<string[]>([]);
  const [numeric, setNumeric] = useState('');

  const hasDraft =
    task.format === 'choice'
      ? choice !== null
      : task.format === 'multi'
        ? multi.length > 0
        : numeric.length > 0;

  const toggleMulti = (label: string) => {
    setMulti((current) =>
      current.includes(label) ? current.filter((item) => item !== label) : [...current, label],
    );
  };

  const handleSubmit = () => {
    switch (task.format) {
      case 'choice':
        if (choice !== null) {
          onSubmit(choice);
        }
        break;
      case 'multi':
        if (multi.length > 0) {
          onSubmit(multi);
        }
        break;
      case 'numeric':
        if (numeric.length > 0) {
          onSubmit(Number(numeric));
        }
        break;
    }
  };

  let body = null;
  if (task.format === 'choice') {
    const ordered = orderOptions(task.options, displayOrder);
    body = (
      <div className={styles.options} role="group" aria-label="Варианты ответа">
        {ordered.map((label) => (
          <button
            key={label}
            type="button"
            className={styles.option}
            aria-pressed={choice === label}
            onClick={() => setChoice(label)}
          >
            {label}
          </button>
        ))}
      </div>
    );
  } else if (task.format === 'multi') {
    const ordered = orderOptions(task.options, displayOrder);
    body = (
      <div className={styles.options} role="group" aria-label="Варианты ответа">
        {ordered.map((label) => (
          <button
            key={label}
            type="button"
            className={styles.option}
            aria-pressed={multi.includes(label)}
            onClick={() => toggleMulti(label)}
          >
            {label}
          </button>
        ))}
      </div>
    );
  } else {
    body = (
      <div className={styles.numeric}>
        <output aria-live="polite" data-testid="numeric-display" className={styles.display}>
          {numeric || '—'}
        </output>
        <NumericKeypad value={numeric} maxDigits={task.maxDigits} onChange={setNumeric} />
      </div>
    );
  }

  return (
    <div className={styles.input} data-testid="answer-input">
      {body}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.submit}
          disabled={!hasDraft}
          onClick={handleSubmit}
        >
          Ответить
        </button>
      </div>
    </div>
  );
}
