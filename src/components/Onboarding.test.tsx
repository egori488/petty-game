import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Onboarding } from './Onboarding';

const STEP_TEXTS = [
  'Смотри на облачко: там знак и слова о том, чего хочет питомец',
  'Выбери такое же действие внизу',
  'Реши задание — и питомец всё сделает. Ошибаться не страшно: я объясню, как решать',
];

const STEP_ICONS = ['👀', '👆', '⭐'];

describe('Onboarding', () => {
  it('показывает модальный диалог с именем питомца, тремя шагами и кнопкой «Начать»', () => {
    render(<Onboarding petName="Барсик" onDone={vi.fn()} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'onboarding-title');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(dialog).toHaveFocus();
    expect(dialog).toHaveAccessibleName('Знакомься, Барсик!');

    const heading = within(dialog).getByRole('heading', { level: 2, name: 'Знакомься, Барсик!' });
    expect(heading).toHaveAttribute('id', 'onboarding-title');

    const steps = within(dialog).getAllByRole('listitem');
    expect(steps).toHaveLength(3);
    STEP_TEXTS.forEach((text, index) => {
      expect(within(steps[index]!).getByText(text)).toBeInTheDocument();
      expect(within(steps[index]!).getByText(STEP_ICONS[index]!)).toHaveAttribute(
        'aria-hidden',
        'true',
      );
    });

    const start = within(dialog).getByRole('button', { name: 'Начать' });
    expect(start).toHaveAttribute('type', 'button');
  });

  it('показывает имя любого переданного питомца', () => {
    render(<Onboarding petName="Снежок" onDone={vi.fn()} />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Знакомься, Снежок!' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Барсик/)).not.toBeInTheDocument();
  });

  it('кнопка «Начать» вызывает onDone один раз', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<Onboarding petName="Барсик" onDone={onDone} />);

    await user.click(screen.getByRole('button', { name: 'Начать' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('не выпускает фокус из модального окна клавишей Tab', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Позади окна</button>
        <Onboarding petName="Барсик" onDone={vi.fn()} />
      </>,
    );

    const start = screen.getByRole('button', { name: 'Начать' });
    await user.tab();
    expect(start).toHaveFocus();

    await user.tab();
    expect(start).toHaveFocus();

    await user.tab({ shift: true });
    expect(start).toHaveFocus();
  });
});
