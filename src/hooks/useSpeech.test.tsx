import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSpeech } from './useSpeech';

function makeService(supported = true) {
  return {
    supported,
    speak: vi.fn((_text: string) => undefined),
    cancel: vi.fn(() => undefined),
  };
}

describe('useSpeech', () => {
  it('при enabled и supported передаёт текст в сервис и сохраняет ссылки speak/stop', () => {
    const service = makeService(true);
    const { result, rerender } = renderHook(() => useSpeech(true, service));

    expect(result.current.supported).toBe(true);
    result.current.speak('текст');
    expect(service.speak).toHaveBeenCalledTimes(1);
    expect(service.speak).toHaveBeenCalledWith('текст');

    const speakRef = result.current.speak;
    const stopRef = result.current.stop;
    rerender();
    expect(result.current.speak).toBe(speakRef);
    expect(result.current.stop).toBe(stopRef);
  });

  it('при enabled=false не говорит, отключает озвучку при переключении, stop отменяет', () => {
    const service = makeService(true);
    const { result, rerender } = renderHook(({ enabled }) => useSpeech(enabled, service), {
      initialProps: { enabled: true },
    });
    expect(service.cancel).not.toHaveBeenCalled();

    rerender({ enabled: false });
    expect(service.cancel).toHaveBeenCalledTimes(1);

    result.current.speak('текст');
    expect(service.speak).not.toHaveBeenCalled();

    result.current.stop();
    expect(service.cancel).toHaveBeenCalledTimes(2);
  });

  it('при supported=false безопасно говорит и сообщает supported=false', () => {
    const service = makeService(false);
    const { result } = renderHook(() => useSpeech(true, service));

    expect(result.current.supported).toBe(false);
    expect(() => result.current.speak('текст')).not.toThrow();
    expect(service.speak).not.toHaveBeenCalled();
  });

  it('при размонтировании вызывает cancel', () => {
    const service = makeService(true);
    const { unmount } = renderHook(() => useSpeech(true, service));
    expect(service.cancel).not.toHaveBeenCalled();

    unmount();
    expect(service.cancel).toHaveBeenCalledTimes(1);
  });
});
