import { StrictMode, useRef, useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useDialogFocus } from './useDialogFocus';

function TestDialog({ onClose }: { onClose?: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Проверка" tabIndex={-1}>
      <button type="button">Первый</button>
      <button type="button" disabled>
        Недоступный
      </button>
      <button type="button">Последний</button>
      {onClose && (
        <button type="button" onClick={onClose}>
          Закрыть
        </button>
      )}
    </div>
  );
}

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Открыть
      </button>
      <button type="button">Снаружи</button>
      {open && <TestDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

function TopDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Верхний" tabIndex={-1}>
      <button type="button">Верх первый</button>
      <button type="button">Верх второй</button>
      <button type="button" onClick={onClose}>
        Верх закрыть
      </button>
    </div>
  );
}

function StackedDialogs() {
  const [topOpen, setTopOpen] = useState(false);
  return (
    <div>
      <TestDialog />
      <button type="button" onClick={() => setTopOpen(true)}>
        Открыть верхний
      </button>
      {topOpen && <TopDialog onClose={() => setTopOpen(false)} />}
    </div>
  );
}

describe('useDialogFocus', () => {
  it('фокусирует диалог при открытии и удерживает фокус внутри него Tab и Shift+Tab', async () => {
    const user = userEvent.setup();
    render(<TestDialog />);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveFocus();

    const first = screen.getByRole('button', { name: 'Первый' });
    const last = screen.getByRole('button', { name: 'Последний' });
    const disabled = screen.getByRole('button', { name: 'Недоступный' });

    await user.tab();
    expect(first).toHaveFocus();

    await user.tab();
    expect(last).toHaveFocus();
    expect(disabled).not.toHaveFocus();

    // С последнего элемента фокус переходит на первый, а не наружу.
    await user.tab();
    expect(first).toHaveFocus();

    // С первого элемента Shift+Tab возвращает фокус на последний.
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
  });

  it('возвращает фокус на элемент, который был активен до открытия диалога', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const openButton = screen.getByRole('button', { name: 'Открыть' });
    await user.click(openButton);
    expect(screen.getByRole('dialog')).toHaveFocus();

    await user.tab();
    expect(screen.getByRole('button', { name: 'Первый' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(openButton).toHaveFocus();
  });

  it('если фокус оказался вне диалога, Tab возвращает его на первый элемент диалога', async () => {
    const user = userEvent.setup();
    render(<TestDialog />);

    const outside = document.createElement('button');
    outside.type = 'button';
    outside.textContent = 'Снаружи';
    document.body.appendChild(outside);

    try {
      outside.focus();
      expect(outside).toHaveFocus();

      await user.tab();
      expect(screen.getByRole('button', { name: 'Первый' })).toHaveFocus();

      outside.focus();
      await user.tab({ shift: true });
      expect(screen.getByRole('button', { name: 'Последний' })).toHaveFocus();
    } finally {
      outside.remove();
    }
  });

  it('в стопке диалогов удерживает Tab и Shift+Tab в верхнем, а после его закрытия — снова в нижнем', async () => {
    const user = userEvent.setup();
    render(<StackedDialogs />);

    const lower = screen.getByRole('dialog', { name: 'Проверка' });
    expect(lower).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Открыть верхний' }));
    const top = screen.getByRole('dialog', { name: 'Верхний' });
    expect(top).toHaveFocus();

    const topFirst = screen.getByRole('button', { name: 'Верх первый' });
    const topSecond = screen.getByRole('button', { name: 'Верх второй' });
    const topClose = screen.getByRole('button', { name: 'Верх закрыть' });
    const lowerFirst = screen.getByRole('button', { name: 'Первый' });
    const lowerLast = screen.getByRole('button', { name: 'Последний' });

    await user.tab();
    expect(topFirst).toHaveFocus();
    await user.tab();
    expect(topSecond).toHaveFocus();
    await user.tab();
    expect(topClose).toHaveFocus();
    await user.tab();
    expect(topFirst).toHaveFocus();
    expect(lower).not.toHaveFocus();

    await user.tab({ shift: true });
    expect(topClose).toHaveFocus();
    await user.tab({ shift: true });
    expect(topSecond).toHaveFocus();
    expect(lowerFirst).not.toHaveFocus();

    await user.click(topClose);
    expect(screen.queryByRole('dialog', { name: 'Верхний' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Открыть верхний' })).toHaveFocus();

    // Фокус оказался вне нижнего диалога — Tab возвращает его на первый элемент.
    await user.tab();
    expect(lowerFirst).toHaveFocus();
    await user.tab();
    expect(lowerLast).toHaveFocus();
    await user.tab();
    expect(lowerFirst).toHaveFocus();
    await user.tab({ shift: true });
    expect(lowerLast).toHaveFocus();
  });

  it('в StrictMode не оставляет просроченных диалогов в стопке: верхний и нижний перехватывают Tab по очереди', async () => {
    const user = userEvent.setup();
    render(
      <StrictMode>
        <StackedDialogs />
      </StrictMode>,
    );

    const lowerFirst = screen.getByRole('button', { name: 'Первый' });
    const lowerLast = screen.getByRole('button', { name: 'Последний' });

    await user.tab();
    expect(lowerFirst).toHaveFocus();
    await user.tab({ shift: true });
    expect(lowerLast).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Открыть верхний' }));
    const topFirst = screen.getByRole('button', { name: 'Верх первый' });
    const topSecond = screen.getByRole('button', { name: 'Верх второй' });
    const topClose = screen.getByRole('button', { name: 'Верх закрыть' });

    await user.tab();
    expect(topFirst).toHaveFocus();
    await user.tab();
    expect(topSecond).toHaveFocus();
    await user.tab();
    expect(topClose).toHaveFocus();
    await user.tab();
    expect(topFirst).toHaveFocus();
    await user.tab({ shift: true });
    expect(topClose).toHaveFocus();

    await user.click(topClose);
    expect(screen.queryByRole('dialog', { name: 'Верхний' })).not.toBeInTheDocument();
    await user.tab();
    expect(lowerFirst).toHaveFocus();
    await user.tab();
    expect(lowerLast).toHaveFocus();
  });
});
