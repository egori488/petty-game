import { useRef, useState } from 'react';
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
});
