import { useEffect, useRef } from 'react';
import type { ActionId, FoodOption, PetDef } from '../domain/types';
import { ACTION_EMOJI } from '../ui/visuals';
import styles from './ReactionOverlay.module.css';

export const REACTION_DURATION_MS = 2800;

export interface ReactionOverlayProps {
  pet: PetDef;
  action: ActionId;
  chosenFood: FoodOption | null;
  onFinish: () => void;
}

export function ReactionOverlay({
  pet,
  action,
  chosenFood,
  onFinish,
}: ReactionOverlayProps) {
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });

  const finishedRef = useRef(false);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    nextRef.current?.focus();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (finishedRef.current) {
        return;
      }
      finishedRef.current = true;
      onFinishRef.current();
    }, REACTION_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, []);

  const handleFinish = () => {
    if (finishedRef.current) {
      return;
    }
    finishedRef.current = true;
    onFinishRef.current();
  };

  const food = action === 'feed' ? chosenFood : null;
  const emoji = food ? food.emoji : ACTION_EMOJI[action];
  const caption = food ? food.reaction : pet.donePhrases[action];

  return (
    <div className={styles.overlay} data-testid="reaction-overlay">
      <div className={styles.content}>
        <div className={styles.art}>
          <img
            className={styles.image}
            src={pet.images.happy}
            alt={`${pet.name} радуется`}
            width={320}
            height={320}
            decoding="async"
          />
          <span className={styles.emoji} aria-hidden="true">
            {emoji}
          </span>
        </div>

        <p className={styles.caption} aria-live="polite">
          {caption}
        </p>

        <button ref={nextRef} type="button" className={styles.next} onClick={handleFinish}>
          Дальше
        </button>
      </div>
    </div>
  );
}
