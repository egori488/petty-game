import { useEffect, useRef } from 'react';
import type { TaskFeedback } from '../domain/session';
import { SUBJECT_LABELS, type AnswerValue, type Task } from '../domain/types';
import { AnswerInput } from './AnswerInput';
import { HintPanel } from './HintPanel';
import styles from './TaskCard.module.css';

export interface TaskCardProps {
  task: Task;
  displayOrder: number[];
  feedback: TaskFeedback;
  wrongAttempts: number;
  canSpeak: boolean;
  speak: (text: string) => void;
  onSubmit: (answer: AnswerValue) => void;
  onShowHint: () => void;
  onRetryWithoutHint: () => void;
  onRetryAfterHint: () => void;
}

export function TaskCard({
  task,
  displayOrder,
  feedback,
  wrongAttempts,
  canSpeak,
  speak,
  onSubmit,
  onShowHint,
  onRetryWithoutHint,
  onRetryAfterHint,
}: TaskCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const speechText = task.speech ?? task.prompt;

  const speakRef = useRef(speak);
  useEffect(() => {
    speakRef.current = speak;
  });

  useEffect(() => {
    cardRef.current?.focus();
  }, [task.id]);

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
    <div
      ref={cardRef}
      className={styles.card}
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-prompt"
      data-testid="task-card"
      data-task-id={task.id}
      data-subject={task.subject}
      tabIndex={-1}
    >
      <header className={styles.header}>
        <span className={styles.badge}>{SUBJECT_LABELS[task.subject]}</span>
        <span className={styles.topic}>{task.topic}</span>
        {canSpeak && (
          <button type="button" className={styles.listen} onClick={() => speak(speechText)}>
            <span aria-hidden="true">🔊</span> Прослушать задание
          </button>
        )}
      </header>

      <h2 id="task-prompt" className={styles.prompt}>
        {task.prompt}
      </h2>

      {feedback === 'none' && (
        <AnswerInput
          key={`${task.id}:${wrongAttempts}:${feedback}`}
          task={task}
          displayOrder={displayOrder}
          onSubmit={onSubmit}
        />
      )}

      {feedback === 'wrong' && (
        <div className={styles.wrong}>
          <div className={styles.wrongMessage} role="status">
            <p className={styles.wrongTitle}>Почти! Это не совсем то.</p>
            <p className={styles.wrongQuestion}>Хочешь, объясню, как решать?</p>
          </div>
          <div className={styles.wrongActions}>
            <button type="button" className={styles.primaryButton} onClick={onShowHint}>
              Объясни
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onRetryWithoutHint}
            >
              Попробую сам
            </button>
          </div>
        </div>
      )}

      {feedback === 'hint' && (
        <HintPanel task={task} canSpeak={canSpeak} speak={speak} onRetry={onRetryAfterHint} />
      )}
    </div>
  );
}
