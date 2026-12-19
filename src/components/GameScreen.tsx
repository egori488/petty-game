import { useEffect, useRef, useState, type Dispatch } from 'react';
import type { GameAction, GameState } from '../domain/session';
import type { ActionId, FoodOption, PetDef, Task } from '../domain/types';
import { ActionBar } from './ActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { FoodPicker } from './FoodPicker';
import styles from './GameScreen.module.css';
import { Onboarding } from './Onboarding';
import { PetStage } from './PetStage';
import { ReactionOverlay } from './ReactionOverlay';
import { SettingsDialog } from './SettingsDialog';
import { TaskCard } from './TaskCard';

export interface GameScreenProps {
  state: GameState;
  pet: PetDef;
  task: Task | null;
  pets: readonly PetDef[];
  dispatch: Dispatch<GameAction>;
  canSpeak: boolean;
  speak: (text: string) => void;
}

const NUDGE_DURATION_MS = 900;

interface NudgeState {
  action: ActionId | null;
  id: number;
}

export function GameScreen({
  state,
  pet,
  task,
  dispatch,
  canSpeak,
  speak,
}: GameScreenProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showPetConfirm, setShowPetConfirm] = useState(false);
  const [nudge, setNudge] = useState<NudgeState>({ action: null, id: 0 });
  const controlsRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const nudgeAction = nudge.action;
  // When a pet is selected, the state machine always keeps an active need.
  const activeNeed = state.activeNeed ?? 'feed';

  useEffect(() => {
    if (nudge.action === null) {
      return;
    }
    const timer = window.setTimeout(() => {
      setNudge((current) => ({ ...current, action: null }));
    }, NUDGE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [nudge]);

  // Stage and action bar are keyed by nudge.id, so a repeated click on the
  // same wrong action remounts them and replays the shake animation. Restore
  // focus to the clicked action so keyboard play is not interrupted.
  useEffect(() => {
    if (nudge.action === null || document.activeElement !== document.body) {
      return;
    }
    const button = controlsRef.current?.querySelector<HTMLButtonElement>(
      `button[data-action="${nudge.action}"]`,
    );
    button?.focus();
  }, [nudge]);

  // Когда закрывается онбординг, заканчивается реакция или отменяется выбор
  // корма, сфокусированная кнопка исчезает из DOM. Если фокус потерялся,
  // возвращаем его на облачко с потребностью, чтобы играть можно было с клавиатуры.
  const previousPhaseRef = useRef(state.phase);
  const previousOnboardingSeenRef = useRef(state.onboardingSeen);
  useEffect(() => {
    const phase = state.phase;
    const onboardingSeen = state.onboardingSeen;
    const previousPhase = previousPhaseRef.current;
    const previousOnboardingSeen = previousOnboardingSeenRef.current;
    previousPhaseRef.current = phase;
    previousOnboardingSeenRef.current = onboardingSeen;

    const becameIdle = phase === 'idle' && previousPhase !== 'idle';
    const onboardingJustClosed = onboardingSeen && !previousOnboardingSeen;
    if (!becameIdle && !onboardingJustClosed) {
      return;
    }
    if (document.activeElement !== document.body) {
      return;
    }
    const bubble = stageRef.current?.querySelector<HTMLElement>('[data-testid="need-bubble"]');
    if (bubble instanceof HTMLButtonElement) {
      bubble.focus();
      return;
    }
    // Без озвучки облачко неинтерактивно, поэтому фокус переходит на первое действие.
    controlsRef.current?.querySelector<HTMLButtonElement>('button[data-action]')?.focus();
  }, [state.phase, state.onboardingSeen]);

  const clearNudge = () => {
    setNudge((current) => (current.action === null ? current : { ...current, action: null }));
  };

  const handleAction = (action: ActionId) => {
    if (action !== activeNeed) {
      setNudge((current) => ({ action, id: current.id + 1 }));
      if (canSpeak) {
        speak(pet.needPhrases[activeNeed]);
      }
      return;
    }
    clearNudge();
    dispatch({ type: 'SELECT_ACTION', action });
  };

  const handleSpeakNeed = () => {
    if (canSpeak) {
      speak(pet.needPhrases[activeNeed]);
    }
  };

  const foodChoices: FoodOption[] = state.chooseFood
    ? state.chooseFood.choices
        .map((id) => pet.foods.find((food) => food.id === id))
        .filter((food): food is FoodOption => food !== undefined)
    : [];
  const chosenFood = state.chosenFoodId
    ? (pet.foods.find((food) => food.id === state.chosenFoodId) ?? null)
    : null;

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <div className={styles.petInfo}>
          <div
            className={styles.stars}
            data-testid="stars"
            data-stars={state.stars}
            aria-label={`Звёздочки: ${state.stars}`}
          >
            ★ {state.stars}
          </div>
          <div className={styles.petTitle}>
            <span className={styles.petName}>{pet.name}</span>
            <span className={styles.petSpecies}>{pet.species}</span>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.headerButton}
            onClick={() => setShowPetConfirm(true)}
          >
            Сменить питомца
          </button>
          <button
            type="button"
            className={styles.headerButton}
            onClick={() => setShowSettings(true)}
          >
            Настройки
          </button>
        </div>
      </header>

      <div className={styles.stageArea} ref={stageRef}>
        <PetStage
          key={`stage-${nudge.id}`}
          pet={pet}
          need={activeNeed}
          isNudging={nudgeAction !== null}
          canSpeak={canSpeak}
          onSpeakNeed={handleSpeakNeed}
        />
        {state.phase === 'reaction' && state.activeNeed !== null && (
          <ReactionOverlay
            pet={pet}
            action={state.activeNeed}
            chosenFood={chosenFood}
            onFinish={() => dispatch({ type: 'FINISH_REACTION' })}
          />
        )}
      </div>

      <div className={styles.controls} ref={controlsRef}>
        {state.phase === 'idle' && (
          <>
            <ActionBar
              key={`actions-${nudge.id}`}
              nudgeAction={nudgeAction}
              onAction={handleAction}
            />
            {nudgeAction !== null && (
              <p className={styles.nudgeMessage} role="status">
                Питомец хочет другого. Посмотри на облачко!
              </p>
            )}
          </>
        )}

        {state.phase === 'choose-food' && state.chooseFood && (
          <FoodPicker
            pet={pet}
            choices={foodChoices}
            feedback={state.chooseFood.feedback}
            onPick={(foodId) => dispatch({ type: 'PICK_FOOD', foodId })}
            onCancel={() => dispatch({ type: 'CANCEL_FOOD' })}
          />
        )}

        {state.phase === 'task' && task && (
          <TaskCard
            task={task}
            displayOrder={state.displayOrder}
            feedback={state.taskFeedback}
            wrongAttempts={state.wrongAttempts}
            canSpeak={canSpeak}
            speak={speak}
            onSubmit={(answer) => dispatch({ type: 'SUBMIT_ANSWER', answer })}
            onShowHint={() => dispatch({ type: 'SHOW_HINT' })}
            onRetryWithoutHint={() => dispatch({ type: 'RETRY_WITHOUT_HINT' })}
            onRetryAfterHint={() => dispatch({ type: 'RETRY_AFTER_HINT' })}
          />
        )}
      </div>

      {!state.onboardingSeen && (
        <Onboarding petName={pet.name} onDone={() => dispatch({ type: 'DISMISS_ONBOARDING' })} />
      )}

      {showPetConfirm && (
        <ConfirmDialog
          title="Сменить питомца?"
          message="Звёздочки и история заданий сохранятся. Если задание открыто, оно закроется."
          confirmLabel="Сменить"
          cancelLabel="Остаться"
          onConfirm={() => {
            setShowPetConfirm(false);
            dispatch({ type: 'CHANGE_PET' });
          }}
          onCancel={() => setShowPetConfirm(false)}
        />
      )}

      {showSettings && (
        <SettingsDialog
          voiceEnabled={state.voiceEnabled}
          onToggleVoice={(enabled) => dispatch({ type: 'SET_VOICE', enabled })}
          onResetProgress={() => {
            dispatch({ type: 'RESET_PROGRESS' });
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
