import { useRef } from 'react';
import type { FoodOption, PetDef } from '../domain/types';
import { useDialogFocus } from '../hooks/useDialogFocus';
import styles from './FoodPicker.module.css';

export interface FoodPickerProps {
  pet: PetDef;
  choices: readonly FoodOption[];
  feedback: { foodId: string; suitable: boolean } | null;
  onPick: (foodId: string) => void;
  onCancel: () => void;
}

const ACCUSATIVE_NAMES: Readonly<Record<string, string>> = {
  Барсик: 'Барсика',
  Шарик: 'Шарика',
  Снежок: 'Снежка',
  Хома: 'Хому',
  Плюша: 'Плюшу',
  Кроша: 'Крошу',
};

function accusativePetName(name: string): string {
  return ACCUSATIVE_NAMES[name] ?? name;
}

export function FoodPicker({
  pet,
  choices,
  feedback,
  onPick,
  onCancel,
}: FoodPickerProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);

  const feedbackFood = feedback
    ? (pet.foods.find((food) => food.id === feedback.foodId) ?? null)
    : null;

  return (
    <div className={styles.backdrop}>
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="food-title"
        tabIndex={-1}
      >
        <h2 id="food-title" className={styles.title}>
          Чем угостим {accusativePetName(pet.name)}?
        </h2>

        <ul className={styles.choices}>
          {choices.map((food) => {
            const isRejected =
              feedback !== null && !feedback.suitable && feedback.foodId === food.id;

            return (
              <li key={food.id} className={styles.choiceItem}>
                <button
                  type="button"
                  className={isRejected ? `${styles.choice} ${styles.rejected}` : styles.choice}
                  data-food-id={food.id}
                  data-rejected={isRejected ? 'true' : undefined}
                  onClick={() => onPick(food.id)}
                >
                  <span className={styles.emoji} aria-hidden="true">
                    {food.emoji}
                  </span>
                  <span className={styles.label}>{food.label}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {feedbackFood && (
          <p className={styles.feedback} role="status" data-testid="food-feedback">
            {feedbackFood.reaction}
          </p>
        )}

        <button type="button" className={styles.cancel} onClick={onCancel}>
          Назад
        </button>
      </div>
    </div>
  );
}
