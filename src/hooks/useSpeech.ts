import { useCallback, useEffect, useMemo } from 'react';
import { createBrowserSpeech, type SpeechService } from '../speech/speech';

export function useSpeech(
  enabled: boolean,
  service?: SpeechService,
): { supported: boolean; speak: (text: string) => void; stop: () => void } {
  const svc = useMemo(() => service ?? createBrowserSpeech(), [service]);

  const speak = useCallback(
    (text: string) => {
      if (enabled && svc.supported) {
        svc.speak(text);
      }
    },
    [enabled, svc],
  );

  const stop = useCallback(() => {
    svc.cancel();
  }, [svc]);

  useEffect(() => {
    if (!enabled) {
      svc.cancel();
    }
  }, [enabled, svc]);

  useEffect(() => () => svc.cancel(), [svc]);

  return { supported: svc.supported, speak, stop };
}
