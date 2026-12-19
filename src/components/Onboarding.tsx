import { useRef } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import styles from './Onboarding.module.css';

export interface OnboardingProps {
  petName: string;
  onDone: () => void;
}

const STEPS = [
  {
    icon: '👀',
    text: 'Смотри на облачко: там знак и слова о том, чего хочет питомец',
  },
  {
    icon: '👆',
    text: 'Выбери такое же действие внизу',
  },
  {
    icon: '⭐',
    text: 'Реши задание — и питомец всё сделает. Ошибаться не страшно: я объясню, как решать',
  },
] as const;

export function Onboarding({ petName, onDone }: OnboardingProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);

  return (
    <div className={styles.backdrop}>
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        tabIndex={-1}
      >
        <h2 id="onboarding-title" className={styles.title}>
          Знакомься, {petName}!
        </h2>

        <ol className={styles.steps}>
          {STEPS.map((step) => (
            <li key={step.icon} className={styles.step}>
              <span className={styles.icon} aria-hidden="true">
                {step.icon}
              </span>
              <span className={styles.text}>{step.text}</span>
            </li>
          ))}
        </ol>

        <button type="button" className={styles.start} onClick={onDone}>
          Начать
        </button>
      </div>
    </div>
  );
}
