import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';

const TITLE = 'Сменить питомца?';
const MESSAGE = 'Звёздочки и история заданий сохранятся. Если задание открыто, оно закроется.';

function renderDialog(overrides: Partial<ConfirmDialogProps> = {}) {
  const props: ConfirmDialogProps = {
    title: TITLE,
    message: MESSAGE,
    confirmLabel: 'Сменить',
    cancelLabel: 'Остаться',
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<ConfirmDialog {...props} />) };
}

describe('ConfirmDialog', () => {
  it('показывает модальный диалог с заголовком, сообщением и фокусом на контейнере', () => {
    renderDialog();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'confirm-title');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(dialog).toHaveFocus();
    expect(dialog).toHaveAccessibleName(TITLE);

    const heading = within(dialog).getByRole('heading', { level: 2, name: TITLE });
    expect(heading).toHaveAttribute('id', 'confirm-title');
    expect(within(dialog).getByText(MESSAGE)).toBeInTheDocument();
  });

  it('показывает ровно две кнопки с переданными подписями и type="button"', () => {
    renderDialog();

    const dialog = screen.getByRole('dialog');
    const buttons = within(dialog).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons.map((button) => button.textContent)).toEqual(['Остаться', 'Сменить']);
    for (const button of buttons) {
      expect(button).toHaveAttribute('type', 'button');
    }
  });

  it('«Сменить» вызывает onConfirm один раз и не вызывает onCancel', async () => {
    const user = userEvent.setup();
    const { props } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Сменить' }));

    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it('«Остаться» вызывает onCancel один раз и не вызывает onConfirm', async () => {
    const user = userEvent.setup();
    const { props } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Остаться' }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });

  it('берёт заголовок, сообщение и подписи кнопок из пропсов', () => {
    const { props, rerender } = renderDialog();

    rerender(
      <ConfirmDialog
        {...props}
        title="Сбросить прогресс?"
        message="Все звёздочки исчезнут."
        confirmLabel="Сбросить"
        cancelLabel="Назад"
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleName('Сбросить прогресс?');
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'Сбросить прогресс?' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Все звёздочки исчезнут.')).toBeInTheDocument();
    expect(within(dialog).queryByText(TITLE)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(MESSAGE)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Сбросить' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Назад' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Сменить' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Остаться' })).not.toBeInTheDocument();
  });
});
