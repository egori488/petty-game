import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBrowserSpeech } from './speech';

class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  pitch = 1;
  voice: SpeechSynthesisVoice | null = null;

  constructor(text = '') {
    this.text = text;
  }
}

function makeVoice(lang: string): SpeechSynthesisVoice {
  return { lang } as SpeechSynthesisVoice;
}

function setup(voiceLangs: string[] = []) {
  const utterances: FakeUtterance[] = [];
  const voices = voiceLangs.map(makeVoice);
  const Utterance = class extends FakeUtterance {
    constructor(text = '') {
      super(text);
      utterances.push(this);
    }
  } as unknown as new (text?: string) => SpeechSynthesisUtterance;
  const synth = {
    speak: vi.fn((_utterance: SpeechSynthesisUtterance) => undefined),
    cancel: vi.fn(() => undefined),
    getVoices: vi.fn(() => voices),
  };
  const service = createBrowserSpeech({ synth, Utterance });
  return { synth, utterances, voices, service };
}

describe('createBrowserSpeech', () => {
  beforeEach(() => {
    vi.stubGlobal('speechSynthesis', undefined);
    vi.stubGlobal('SpeechSynthesisUtterance', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('не поддерживается без глобальных API и не бросает исключений', () => {
    const service = createBrowserSpeech();

    expect(service.supported).toBe(false);
    expect(() => service.speak('привет')).not.toThrow();
    expect(() => service.cancel()).not.toThrow();
  });

  it('озвучивает текст: cancel до speak, один utterance с русскими параметрами и русским голосом', () => {
    const { synth, utterances, voices, service } = setup(['en-US', 'RU-ru', 'ru-RU']);

    expect(service.supported).toBe(true);
    service.speak('Привет');

    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(utterances).toHaveLength(1);
    const utterance = utterances[0]!;
    expect(utterance.text).toBe('Привет');
    expect(utterance.lang).toBe('ru-RU');
    expect(utterance.rate).toBeGreaterThanOrEqual(0.8);
    expect(utterance.rate).toBeLessThanOrEqual(1.1);
    expect(utterance.pitch).toBeGreaterThanOrEqual(0.9);
    expect(utterance.pitch).toBeLessThanOrEqual(1.2);
    expect(utterance.voice).toBe(voices[1]);
    expect(synth.getVoices).toHaveBeenCalledTimes(1);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.speak).toHaveBeenCalledWith(utterance);
    expect(synth.cancel.mock.invocationCallOrder[0]!).toBeLessThan(
      synth.speak.mock.invocationCallOrder[0]!,
    );
  });

  it('если русского голоса нет, оставляет voice без изменений и всё равно говорит', () => {
    const { synth, utterances, service } = setup(['en-US', 'de-DE']);

    service.speak('Привет');

    expect(utterances).toHaveLength(1);
    const utterance = utterances[0]!;
    expect(utterance.voice).toBeNull();
    expect(synth.speak).toHaveBeenCalledWith(utterance);
  });

  it('игнорирует пустой текст и отменяет предыдущее высказывание перед новым', () => {
    const { synth, utterances, service } = setup();

    service.speak('   ');
    expect(synth.cancel).not.toHaveBeenCalled();
    expect(synth.speak).not.toHaveBeenCalled();
    expect(utterances).toHaveLength(0);

    service.speak('Первое');
    service.speak('Второе');

    expect(synth.cancel).toHaveBeenCalledTimes(2);
    expect(utterances.map((u) => u.text)).toEqual(['Первое', 'Второе']);
    expect(synth.speak).toHaveBeenCalledTimes(2);
    expect(synth.cancel.mock.invocationCallOrder[0]!).toBeLessThan(
      synth.speak.mock.invocationCallOrder[0]!,
    );
    expect(synth.speak.mock.invocationCallOrder[0]!).toBeLessThan(
      synth.cancel.mock.invocationCallOrder[1]!,
    );
    expect(synth.cancel.mock.invocationCallOrder[1]!).toBeLessThan(
      synth.speak.mock.invocationCallOrder[1]!,
    );
  });

  it('не пробрасывает исключения из getVoices и speak', () => {
    const { synth, service } = setup();

    synth.getVoices.mockImplementationOnce(() => {
      throw new Error('voices unavailable');
    });
    expect(() => service.speak('Привет')).not.toThrow();

    synth.speak.mockImplementationOnce(() => {
      throw new Error('speak failed');
    });
    expect(() => service.speak('Привет')).not.toThrow();
  });

  it('cancel вызывает synth.cancel и молча переживает исключение', () => {
    const { synth, service } = setup();

    service.cancel();
    expect(synth.cancel).toHaveBeenCalledTimes(1);

    synth.cancel.mockImplementationOnce(() => {
      throw new Error('cancel failed');
    });
    expect(() => service.cancel()).not.toThrow();
    expect(synth.cancel).toHaveBeenCalledTimes(2);
  });
});
