import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACTIONS } from '../domain/types';
import { makePet } from '../test/fixtures';
import { ACTION_EMOJI } from '../ui/visuals';
import { ReactionOverlay, type ReactionOverlayProps } from './ReactionOverlay';

afterEach(() => {
  vi.useRealTimers();
});

function renderOverlay(overrides: Partial<ReactionOverlayProps> = {}) {
  const props: ReactionOverlayProps = {
    pet: makePet(),
    action: 'play',
    chosenFood: null,
    onFinish: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<ReactionOverlay {...props} />) };
}

describe('ReactionOverlay', () => {
  it('показывает оверлей с довольной иллюстрацией, эмодзи действия, фразой и кнопкой «Дальше»', () => {
    const pet = makePet();
    renderOverlay({ pet, action: 'play' });

    const overlay = screen.getByTestId('reaction-overlay');
    const img = within(overlay).getByAltText(`${pet.name} радуется`);
    expect(img).toHaveAttribute('src', pet.images.happy);
    expect(overlay).toContainElement(img);

    expect(within(overlay).getByText(ACTION_EMOJI.play)).toHaveAttribute('aria-hidden', 'true');
    expect(within(overlay).getByText(pet.donePhrases.play)).toBeInTheDocument();

    const next = within(overlay).getByRole('button', { name: 'Дальше' });
    expect(next).toHaveAttribute('type', 'button');
    expect(next).toHaveFocus();
  });

  it.each(ACTIONS)(
    'без корма для действия %s показывает donePhrases и эмодзи действия, не показывая чужие фразы',
    (action) => {
      const pet = makePet();
      renderOverlay({ pet, action, chosenFood: null });

      const overlay = screen.getByTestId('reaction-overlay');
      expect(within(overlay).getByText(pet.donePhrases[action])).toBeInTheDocument();
      expect(within(overlay).getByText(ACTION_EMOJI[action])).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      expect(within(overlay).getByAltText(`${pet.name} радуется`)).toHaveAttribute(
        'src',
        pet.images.happy,
      );

      for (const other of ACTIONS.filter((item) => item !== action)) {
        expect(within(overlay).queryByText(pet.donePhrases[other])).not.toBeInTheDocument();
      }
    },
  );

  it('для кормления с выбранным кормом показывает реакцию и эмодзи корма', () => {
    const pet = makePet();
    const chosenFood = pet.foods[0]!;
    renderOverlay({ pet, action: 'feed', chosenFood });

    const overlay = screen.getByTestId('reaction-overlay');
    expect(within(overlay).getByText(chosenFood.reaction)).toBeInTheDocument();
    expect(within(overlay).queryByText(pet.donePhrases.feed)).not.toBeInTheDocument();
    expect(within(overlay).getByText(chosenFood.emoji)).toHaveAttribute('aria-hidden', 'true');
    expect(within(overlay).queryByText(ACTION_EMOJI.feed)).not.toBeInTheDocument();
  });

  it('для действия, отличного от кормления, игнорирует chosenFood', () => {
    const pet = makePet();
    const chosenFood = pet.foods[0]!;
    renderOverlay({ pet, action: 'water', chosenFood });

    const overlay = screen.getByTestId('reaction-overlay');
    expect(within(overlay).getByText(pet.donePhrases.water)).toBeInTheDocument();
    expect(within(overlay).queryByText(chosenFood.reaction)).not.toBeInTheDocument();
    expect(within(overlay).getByText(ACTION_EMOJI.water)).toHaveAttribute('aria-hidden', 'true');
    expect(within(overlay).queryByText(chosenFood.emoji)).not.toBeInTheDocument();
  });

  it('кнопка «Дальше» вызывает onFinish один раз, и таймер не вызывает его повторно', () => {
    vi.useFakeTimers();
    const { props } = renderOverlay();

    fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
    expect(props.onFinish).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
    act(() => {
      vi.advanceTimersByTime(2800);
    });
    expect(props.onFinish).toHaveBeenCalledTimes(1);
  });

  it('через 2800 мс автоматически вызывает onFinish ровно один раз', () => {
    vi.useFakeTimers();
    const { props } = renderOverlay();

    act(() => {
      vi.advanceTimersByTime(2799);
    });
    expect(props.onFinish).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(props.onFinish).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(props.onFinish).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Дальше' }));
    expect(props.onFinish).toHaveBeenCalledTimes(1);
  });

  it('не перезапускает таймер при ререндере с новым колбэком onFinish', () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    const pet = makePet();
    const { rerender } = render(
      <ReactionOverlay pet={pet} action="play" chosenFood={null} onFinish={first} />,
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    rerender(<ReactionOverlay pet={pet} action="play" chosenFood={null} onFinish={second} />);

    act(() => {
      vi.advanceTimersByTime(799);
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('размонтирование до истечения таймера отменяет автоматический вызов onFinish', () => {
    vi.useFakeTimers();
    const { props, unmount } = renderOverlay();

    act(() => {
      vi.advanceTimersByTime(2799);
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(props.onFinish).not.toHaveBeenCalled();
  });
});
