import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import styles from './SettingsDialog.module.css';

export interface SettingsDialogProps {
  voiceEnabled: boolean;
  onToggleVoice: (enabled: boolean) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

type SettingsStage = 'gate' | 'settings' | 'confirm-reset';

const GATE_ERROR = 'Неверно. Попробуйте ещё раз.';
const CORRECT_ANSWER = '42';

export function SettingsDialog({
  voiceEnabled,
  onToggleVoice,
  onResetProgress,
  onClose,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);
  const [stage, setStage] = useState<SettingsStage>('gate');
  const [answer, setAnswer] = useState('');
  const [gateError, setGateError] = useState('');

  useEffect(() => {
    dialogRef.current?.focus();
  }, [stage]);

  const handleGateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (answer.trim() === CORRECT_ANSWER) {
      setGateError('');
      setStage('settings');
      return;
    }
    setGateError(GATE_ERROR);
  };

  return (
    <div className={styles.backdrop}>
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        tabIndex={-1}
      >
        {stage === 'gate' && (
          <>
            <h2 id="settings-title" className={styles.title}>
              Настройки
            </h2>
            <form className={styles.form} onSubmit={handleGateSubmit}>
              <label htmlFor="gate-answer" className={styles.question}>
                Сколько будет 6 × 7?
              </label>
              <input
                id="gate-answer"
                className={styles.input}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                aria-label="Ответ примера"
                aria-invalid={gateError ? true : undefined}
                aria-describedby={gateError ? 'gate-error' : undefined}
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
              />
              {gateError && (
                <p id="gate-error" className={styles.error} role="alert">
                  {gateError}
                </p>
              )}
              <div className={styles.actions}>
                <button type="submit" className={`${styles.button} ${styles.primary}`}>
                  Войти
                </button>
                <button
                  type="button"
                  className={`${styles.button} ${styles.secondary}`}
                  onClick={onClose}
                >
                  Закрыть
                </button>
              </div>
            </form>
          </>
        )}

        {stage === 'settings' && (
          <>
            <h2 id="settings-title" className={styles.title}>
              Настройки
            </h2>
            <label className={styles.toggle}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={voiceEnabled}
                onChange={(event) => onToggleVoice(event.target.checked)}
              />
              <span className={styles.toggleLabel}>Озвучивать задания и подсказки</span>
            </label>
            <div className={styles.actions}>
              <button
                type="button"
                className={`${styles.button} ${styles.danger}`}
                onClick={() => setStage('confirm-reset')}
              >
                Сбросить прогресс
              </button>
              <button
                type="button"
                className={`${styles.button} ${styles.secondary}`}
                onClick={onClose}
              >
                Закрыть
              </button>
            </div>
          </>
        )}

        {stage === 'confirm-reset' && (
          <>
            <h2 id="settings-title" className={styles.title}>
              Сбросить звёзды, выбранного питомца и историю заданий?
            </h2>
            <div className={styles.actions}>
              <button
                type="button"
                className={`${styles.button} ${styles.secondary}`}
                onClick={() => setStage('settings')}
              >
                Отмена
              </button>
              <button
                type="button"
                className={`${styles.button} ${styles.dangerSolid}`}
                onClick={() => onResetProgress()}
              >
                Да, сбросить
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
