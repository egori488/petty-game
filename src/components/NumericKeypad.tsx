import styles from './NumericKeypad.module.css';

export interface NumericKeypadProps {
  value: string;
  maxDigits: 1 | 2;
  onChange: (next: string) => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function NumericKeypad({ value, maxDigits, onChange }: NumericKeypadProps) {
  const pressDigit = (digit: string) => {
    onChange(value.length < maxDigits ? value + digit : value);
  };

  return (
    <div className={styles.keypad} role="group" aria-label="Экранная клавиатура">
      {DIGITS.map((digit) => (
        <button
          key={digit}
          type="button"
          className={styles.key}
          onClick={() => pressDigit(digit)}
        >
          {digit}
        </button>
      ))}
      <button
        type="button"
        className={`${styles.key} ${styles.erase}`}
        disabled={value.length === 0}
        onClick={() => onChange(value.slice(0, -1))}
      >
        <span aria-hidden="true">⌫</span> Стереть
      </button>
      <button type="button" className={styles.key} onClick={() => pressDigit('0')}>
        0
      </button>
    </div>
  );
}
