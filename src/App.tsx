import { useMemo } from 'react';
import styles from './App.module.css';
import { GameScreen } from './components/GameScreen';
import { PetPicker } from './components/PetPicker';
import { PETS } from './data/pets';
import { TASKS_BY_SUBJECT } from './data/tasks';
import type { Rng } from './domain/rng';
import {
  SUBJECTS,
  type PetDef,
  type PetId,
  type Task,
  type TaskBank,
} from './domain/types';
import { useGame } from './hooks/useGame';
import { useSpeech } from './hooks/useSpeech';
import { createBrowserSpeech, type SpeechService } from './speech/speech';

type GameStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface AppProps {
  storage?: GameStorage | null;
  rng?: Rng;
  bank?: TaskBank;
  pets?: readonly PetDef[];
  speech?: SpeechService;
}

function resolveDefaultStorage(): GameStorage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function App({
  storage: storageProp,
  rng = Math.random,
  bank = TASKS_BY_SUBJECT,
  pets = PETS,
  speech: speechProp,
}: AppProps = {}) {
  const storage = useMemo<GameStorage | null>(
    () => (storageProp === undefined ? resolveDefaultStorage() : storageProp),
    [storageProp],
  );

  const tasksById = useMemo(() => {
    const map = new Map<string, Task>();
    for (const subject of SUBJECTS) {
      for (const task of bank[subject]) {
        map.set(task.id, task);
      }
    }
    return map;
  }, [bank]);

  const petsById = useMemo(() => {
    const record = {} as Record<PetId, PetDef>;
    for (const pet of pets) {
      record[pet.id] = pet;
    }
    return record;
  }, [pets]);

  const { state, dispatch } = useGame({ bank, tasksById, petsById, storage, rng });

  const speechService = useMemo(() => speechProp ?? createBrowserSpeech(), [speechProp]);
  const { supported: speechSupported, speak } = useSpeech(state.voiceEnabled, speechService);
  const canSpeak = speechSupported && state.voiceEnabled;

  const pet = state.selectedPetId !== null ? (petsById[state.selectedPetId] ?? null) : null;
  const task = state.currentTaskId !== null ? (tasksById.get(state.currentTaskId) ?? null) : null;

  return (
    <main className={styles.app}>
      <h1 className={styles.title}>Мой питомец</h1>
      {pet === null ? (
        <PetPicker pets={pets} onSelect={(petId) => dispatch({ type: 'SELECT_PET', petId })} />
      ) : (
        <GameScreen
          state={state}
          pet={pet}
          task={task}
          pets={pets}
          dispatch={dispatch}
          canSpeak={canSpeak}
          speak={speak}
        />
      )}
    </main>
  );
}
