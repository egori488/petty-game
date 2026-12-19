export interface SpeechService {
  readonly supported: boolean;
  speak(text: string): void;
  cancel(): void;
}

export interface SpeechOptions {
  synth?: Pick<SpeechSynthesis, 'speak' | 'cancel' | 'getVoices'>;
  Utterance?: new (text?: string) => SpeechSynthesisUtterance;
  lang?: string;
}

const DEFAULT_LANG = 'ru-RU';
const SPEECH_RATE = 0.95;
const SPEECH_PITCH = 1.05;

function resolveDependencies(options: SpeechOptions): {
  synth?: NonNullable<SpeechOptions['synth']>;
  Utterance?: NonNullable<SpeechOptions['Utterance']>;
} {
  try {
    const synth = options.synth ?? globalThis.speechSynthesis;
    const Utterance = options.Utterance ?? globalThis.SpeechSynthesisUtterance;
    return { synth, Utterance };
  } catch {
    return {};
  }
}

export function createBrowserSpeech(options: SpeechOptions = {}): SpeechService {
  const { synth, Utterance } = resolveDependencies(options);
  const supported = Boolean(synth && Utterance);
  const lang = options.lang ?? DEFAULT_LANG;

  return {
    supported,
    speak(text: string): void {
      if (!supported || !synth || !Utterance || text.trim() === '') {
        return;
      }
      try {
        synth.cancel();
        const utterance = new Utterance(text);
        utterance.lang = lang;
        utterance.rate = SPEECH_RATE;
        utterance.pitch = SPEECH_PITCH;
        const voice = synth
          .getVoices()
          .find((candidate) => candidate.lang.toLowerCase().startsWith('ru'));
        if (voice) {
          utterance.voice = voice;
        }
        synth.speak(utterance);
      } catch {
        // Синтез речи не должен ломать игру.
      }
    },
    cancel(): void {
      try {
        synth?.cancel();
      } catch {
        // Синтез речи не должен ломать игру.
      }
    },
  };
}
