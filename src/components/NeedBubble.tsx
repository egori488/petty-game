import type { ActionId, PetDef } from '../domain/types';
import { ACTION_EMOJI } from '../ui/visuals';
import styles from './NeedBubble.module.css';

export interface NeedBubbleProps {
  need: ActionId;
  pet: PetDef;
  isNudging?: boolean;
  onSpeak: () => void;
}

export function NeedBubble({
  need,
  pet,
  isNudging = false,
  onSpeak,
}: NeedBubbleProps) {
  const phrase = pet.needPhrases[need];

  return (
    <button
      type="button"
      className={isNudging ? `${styles.bubble} ${styles.nudging}` : styles.bubble}
      data-testid="need-bubble"
      data-need={need}
      data-nudging={isNudging ? 'true' : undefined}
      aria-label={`${phrase} Нажми, чтобы прослушать.`}
      onClick={onSpeak}
    >
      <span className={styles.emoji} aria-hidden="true">
        {ACTION_EMOJI[need]}
      </span>
      <span className={styles.phrase}>{phrase}</span>
      <span className={styles.hint} aria-hidden="true">
        🔊
      </span>
    </button>
  );
}
