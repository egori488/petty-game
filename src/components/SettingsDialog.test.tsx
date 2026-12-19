import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SettingsDialog, type SettingsDialogProps } from './SettingsDialog';

const GATE_QUESTION = 'Сколько будет 6 × 7?';
const GATE_ERROR = 'Неверно. Попробуйте ещё раз.';
const VOICE_LABEL = 'Озвучивать задания и подсказки';
const RESET_LABEL = 'Сбросить прогресс';
const RESET_QUESTION = 'Сбросить звёзды, выбранного питомца и историю заданий?';

function makeProps(overrides: Partial<SettingsDialogProps> = {}): SettingsDialogProps {
  return {
    voiceEnabled: true,
    onToggleVoice: vi.fn(),
    onResetProgress: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
}

function renderSettings(overrides: Partial<SettingsDialogProps> = {}) {
  const props = makeProps(overrides);
  return { props, ...render(<SettingsDialog {...props} />) };
}

function getGateInput() {
  return screen.getByRole('textbox', { name: 'Ответ примера' });
}

async function passGate(user: ReturnType<typeof userEvent.setup>, answer = '42') {
  await user.type(getGateInput(), `${answer}{Enter}`);
}

describe('SettingsDialog', () => {
  it('при открытии показывает взрослую проверку без переключателя озвучки и кнопки сброса', () => {
    renderSettings();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'settings-title');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(dialog).toHaveFocus();
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'Настройки' }),
    ).toHaveAttribute('id', 'settings-title');

    const question = within(dialog).getByText(GATE_QUESTION);
    expect(question.tagName).toBe('LABEL');
    expect(question).toHaveAttribute('for', 'gate-answer');

    const input = getGateInput();
    expect(input).toHaveAttribute('id', 'gate-answer');
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveAttribute('inputmode', 'numeric');
    expect(input).toHaveAttribute('autocomplete', 'off');
    expect(input).toHaveValue('');

    const enter = within(dialog).getByRole('button', { name: 'Войти' });
    expect(enter).toHaveAttribute('type', 'submit');
    const close = within(dialog).getByRole('button', { name: 'Закрыть' });
    expect(close).toHaveAttribute('type', 'button');

    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(dialog).queryByText(VOICE_LABEL)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: RESET_LABEL })).not.toBeInTheDocument();
  });

  it('на ответ 41 показывает ошибку и не открывает настройки, а верный ответ 42 с Enter открывает их', async () => {
    const user = userEvent.setup();
    renderSettings();

    const input = getGateInput();
    await user.type(input, '41');
    await user.click(screen.getByRole('button', { name: 'Войти' }));

    expect(screen.getByRole('alert')).toHaveTextContent(GATE_ERROR);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText(VOICE_LABEL)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: RESET_LABEL })).not.toBeInTheDocument();
    expect(screen.getByText(GATE_QUESTION)).toBeInTheDocument();
    expect(input).toHaveValue('41');

    await user.clear(input);
    await user.type(input, '42{Enter}');

    const dialog = screen.getByRole('dialog');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(GATE_QUESTION)).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Ответ примера' })).not.toBeInTheDocument();

    const checkbox = within(dialog).getByRole('checkbox', { name: VOICE_LABEL });
    expect(checkbox).toBeChecked();
    expect(within(dialog).getByRole('button', { name: RESET_LABEL })).toHaveAttribute(
      'type',
      'button',
    );
    expect(within(dialog).getByRole('button', { name: 'Закрыть' })).toHaveAttribute(
      'type',
      'button',
    );
    expect(dialog).toHaveFocus();
  });

  it('принимает ответ 42 с пробелами вокруг по нажатию «Войти»', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.type(getGateInput(), ' 42 ');
    await user.click(screen.getByRole('button', { name: 'Войти' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: VOICE_LABEL })).toBeChecked();
    expect(screen.getByRole('button', { name: RESET_LABEL })).toBeInTheDocument();
  });

  it('вызывает onToggleVoice(false), если озвучка включена, и отражает новое значение от родителя', async () => {
    const user = userEvent.setup();
    const { props, rerender } = renderSettings({ voiceEnabled: true });
    await passGate(user);

    const checkbox = screen.getByRole('checkbox', { name: VOICE_LABEL });
    expect(checkbox).toBeChecked();

    await user.click(checkbox);

    expect(props.onToggleVoice).toHaveBeenCalledTimes(1);
    expect(props.onToggleVoice).toHaveBeenCalledWith(false);
    expect(props.onToggleVoice).not.toHaveBeenCalledWith(true);

    rerender(<SettingsDialog {...props} voiceEnabled={false} />);
    expect(screen.getByRole('checkbox', { name: VOICE_LABEL })).not.toBeChecked();
  });

  it('вызывает onToggleVoice(true), если озвучка выключена', async () => {
    const user = userEvent.setup();
    const { props } = renderSettings({ voiceEnabled: false });
    await passGate(user);

    const checkbox = screen.getByRole('checkbox', { name: VOICE_LABEL });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);

    expect(props.onToggleVoice).toHaveBeenCalledTimes(1);
    expect(props.onToggleVoice).toHaveBeenCalledWith(true);
    expect(props.onToggleVoice).not.toHaveBeenCalledWith(false);
  });

  it('«Сбросить прогресс» показывает подтверждение, а «Отмена» возвращает настройки без сброса', async () => {
    const user = userEvent.setup();
    const { props } = renderSettings();
    await passGate(user);

    await user.click(screen.getByRole('button', { name: RESET_LABEL }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(
      within(dialog).getByRole('heading', { level: 2, name: RESET_QUESTION }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(RESET_QUESTION)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Да, сбросить' })).toHaveAttribute(
      'type',
      'button',
    );
    expect(within(dialog).getByRole('button', { name: 'Отмена' })).toHaveAttribute(
      'type',
      'button',
    );
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: RESET_LABEL })).not.toBeInTheDocument();
    expect(props.onResetProgress).not.toHaveBeenCalled();
    expect(dialog).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));

    expect(props.onResetProgress).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(screen.queryByText(RESET_QUESTION)).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: VOICE_LABEL })).toBeChecked();
    expect(screen.getByRole('button', { name: RESET_LABEL })).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveFocus();
  });

  it('«Да, сбросить» вызывает onResetProgress один раз', async () => {
    const user = userEvent.setup();
    const { props } = renderSettings();
    await passGate(user);

    await user.click(screen.getByRole('button', { name: RESET_LABEL }));
    await user.click(screen.getByRole('button', { name: 'Да, сбросить' }));

    expect(props.onResetProgress).toHaveBeenCalledTimes(1);
    expect(props.onToggleVoice).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('«Закрыть» на проверке вызывает onClose один раз', async () => {
    const user = userEvent.setup();
    const { props } = renderSettings();

    await user.click(screen.getByRole('button', { name: 'Закрыть' }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onResetProgress).not.toHaveBeenCalled();
    expect(props.onToggleVoice).not.toHaveBeenCalled();
  });

  it('«Закрыть» в настройках вызывает onClose один раз', async () => {
    const user = userEvent.setup();
    const { props } = renderSettings();
    await passGate(user);

    await user.click(screen.getByRole('button', { name: 'Закрыть' }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onResetProgress).not.toHaveBeenCalled();
    expect(props.onToggleVoice).not.toHaveBeenCalled();
  });

  it('после неверного ответа и повторного открытия снова показывает проверку', async () => {
    const user = userEvent.setup();
    const first = renderSettings();

    await user.type(getGateInput(), '41');
    await user.click(screen.getByRole('button', { name: 'Войти' }));
    expect(screen.getByRole('alert')).toHaveTextContent(GATE_ERROR);
    first.unmount();

    render(<SettingsDialog {...makeProps()} />);

    expect(screen.getByText(GATE_QUESTION)).toBeInTheDocument();
    expect(getGateInput()).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: RESET_LABEL })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveFocus();
  });

  it('после успешного входа и повторного открытия снова показывает проверку', async () => {
    const user = userEvent.setup();
    const first = renderSettings();
    await passGate(user);
    expect(screen.getByRole('checkbox', { name: VOICE_LABEL })).toBeInTheDocument();
    first.unmount();

    render(<SettingsDialog {...makeProps()} />);

    expect(screen.getByText(GATE_QUESTION)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
