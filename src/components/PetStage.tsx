import type { ActionId, PetDef } from '../domain/types';
import { NeedBubble } from './NeedBubble';
import styles from './PetStage.module.css';

export interface PetStageProps {
  pet: PetDef;
  need: ActionId;
  isNudging?: boolean;
  canSpeak?: boolean;
  onSpeakNeed: () => void;
}

export function PetStage({
  pet,
  need,
  isNudging = false,
  canSpeak = true,
  onSpeakNeed,
}: PetStageProps) {
  return (
    <div className={styles.stage} data-testid="pet-stage" data-need={need}>
      <div className={styles.room} aria-hidden="true">
        <div className={styles.wall} />
        <div className={styles.window} />
        <div className={styles.frame} />
        <div className={styles.floor} />
        <div className={styles.rug} />
      </div>

      <div className={styles.bubbleSlot}>
        <NeedBubble
          need={need}
          pet={pet}
          isNudging={isNudging}
          canSpeak={canSpeak}
          onSpeak={onSpeakNeed}
        />
      </div>

      <div className={styles.petWrap}>
        <img
          className={styles.pet}
          src={pet.images.idle}
          alt={pet.imageAlt}
          decoding="async"
        />
      </div>
    </div>
  );
}
