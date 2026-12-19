import { ACTIONS, ACTION_LABELS, type ActionId } from '../domain/types';
import { ACTION_EMOJI } from '../ui/visuals';
import styles from './ActionBar.module.css';

export interface ActionBarProps {
  disabled?: boolean;
  nudgeAction?: ActionId | null;
  onAction: (action: ActionId) => void;
}

export function ActionBar({
  disabled = false,
  nudgeAction = null,
  onAction,
}: ActionBarProps) {
  return (
    <div className={styles.bar} role="group" aria-label="Действия">
      {ACTIONS.map((action) => {
        const isNudging = nudgeAction === action;

        return (
          <button
            key={action}
            type="button"
            className={isNudging ? `${styles.action} ${styles.nudging}` : styles.action}
            data-action={action}
            data-nudging={isNudging ? 'true' : undefined}
            aria-label={ACTION_LABELS[action]}
            disabled={disabled}
            onClick={() => onAction(action)}
          >
            <span className={styles.emoji} aria-hidden="true">
              {ACTION_EMOJI[action]}
            </span>
            <span className={styles.label}>{ACTION_LABELS[action]}</span>
          </button>
        );
      })}
    </div>
  );
}
