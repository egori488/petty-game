import { useEffect, useMemo, useReducer, useRef, type Dispatch } from 'react';
import { loadState, saveState } from '../domain/persistence';
import type { Rng } from '../domain/rng';
import {
  createInitialState,
  reduceGame,
  type GameAction,
  type GameState,
} from '../domain/session';
import type { PetDef, PetId, Task, TaskBank } from '../domain/types';

export interface UseGameOptions {
  bank: TaskBank;
  tasksById: ReadonlyMap<string, Task>;
  petsById: Readonly<Record<PetId, PetDef>>;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  rng?: Rng;
}

export function useGame(options: UseGameOptions): {
  state: GameState;
  dispatch: Dispatch<GameAction>;
} {
  const { bank, tasksById, petsById, storage } = options;
  const rngRef = useRef(options.rng ?? Math.random);
  const ctx = useMemo(
    () => ({ bank, tasksById, petsById, rng: rngRef.current }),
    [bank, tasksById, petsById],
  );

  const init = () =>
    storage ? (loadState(storage, bank, petsById) ?? createInitialState()) : createInitialState();

  const [state, dispatch] = useReducer(
    (s: GameState, a: GameAction) => reduceGame(s, a, ctx),
    undefined,
    init,
  );

  useEffect(() => {
    if (storage) {
      saveState(storage, state);
    }
  }, [storage, state]);

  return { state, dispatch };
}
