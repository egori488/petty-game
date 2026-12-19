import { useEffect, useId, useRef } from 'react';
import type { Task } from '../domain/types';
import styles from './HintPanel.module.css';

export interface HintPanelProps {
  task: Task;
  canSpeak: boolean;
  speak: (text: string) => void;
  onRetry: () => void;
}

export function HintPanel({ task, canSpeak, speak, onRetry }: HintPanelProps) {
  const headingId = useId();
  const { rule, example } = task.hint;
  const speechText = `${rule} ${example}`;

  const speakRef = useRef(speak);
  useEffect(() => {
    speakRef.current = speak;
  });

  const spokenKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!canSpeak) {
      spokenKeyRef.current = null;
      return;
    }
    const key = `${task.id}\n${speechText}`;
    if (spokenKeyRef.current === key) {
      return;
    }
    spokenKeyRef.current = key;
    speakRef.current(speechText);
  }, [task.id, canSpeak, speechText]);

  return (
    <section
      className={styles.panel}
      role="region"
      aria-labelledby={headingId}
      data-testid="hint-panel"
      tabIndex={-1}
    >
      <h3 id={headingId} className={styles.title}>
        Как решать
      </h3>
      <p className={styles.rule}>{rule}</p>
      <p className={styles.example}>{example}</p>
      <div className={styles.actions}>
        {canSpeak && (
          <button
            type="button"
            className={styles.listen}
            onClick={() => speak(speechText)}
          >
            <span aria-hidden="true">🔊</span> Прослушать подсказку
          </button>
        )}
        <button type="button" className={styles.retry} onClick={onRetry}>
          Понятно, попробовать снова
        </button>
      </div>
    </section>
  );
}
