import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ACTIONS, ACTION_LABELS } from '../domain/types';
import { makePet } from '../test/fixtures';
import { ACTION_EMOJI } from '../ui/visuals';
import { ActionBar } from './ActionBar';
import { NeedBubble } from './NeedBubble';
import { PetStage } from './PetStage';

describe('NeedBubble', () => {
  const pet = makePet();

  it.each(ACTIONS)(
    'для действия %s показывает фразу потребности, скрытый от скринридеров эмодзи и data-need',
    (need) => {
      render(<NeedBubble need={need} pet={pet} onSpeak={vi.fn()} />);

      const bubble = screen.getByTestId('need-bubble');
      expect(bubble.tagName).toBe('BUTTON');
      expect(bubble).toHaveAttribute('type', 'button');
      expect(bubble).toHaveAttribute('data-need', need);
      expect(bubble).not.toHaveAttribute('data-nudging');
      expect(within(bubble).getByText(pet.needPhrases[need])).toBeInTheDocument();

      const emoji = within(bubble).getByText(ACTION_EMOJI[need]);
      expect(emoji).toHaveAttribute('aria-hidden', 'true');

      expect(bubble).toHaveAccessibleName(`${pet.needPhrases[need]} Нажми, чтобы прослушать.`);
    },
  );

  it('вызывает onSpeak при клике по облачку', async () => {
    const user = userEvent.setup();
    const onSpeak = vi.fn();
    render(<NeedBubble need="water" pet={pet} onSpeak={onSpeak} />);

    await user.click(screen.getByTestId('need-bubble'));
    expect(onSpeak).toHaveBeenCalledTimes(1);
  });

  it('canSpeak=false: показывает фразу и эмодзи, но не кнопку и не подсказку прослушивания', async () => {
    const user = userEvent.setup();
    const onSpeak = vi.fn();
    render(<NeedBubble need="water" pet={pet} canSpeak={false} onSpeak={onSpeak} />);

    const bubble = screen.getByTestId('need-bubble');
    expect(bubble.tagName).not.toBe('BUTTON');
    expect(bubble).not.toHaveAttribute('role');
    expect(bubble).not.toHaveAttribute('tabindex');
    expect(bubble).not.toHaveAttribute('aria-label');
    expect(bubble).toHaveAttribute('data-need', 'water');
    expect(bubble).not.toHaveAttribute('data-nudging');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(bubble).not.toHaveTextContent('🔊');
    expect(bubble).not.toHaveTextContent('Нажми, чтобы прослушать');
    expect(within(bubble).getByText(pet.needPhrases.water)).toBeInTheDocument();
    expect(within(bubble).getByText(ACTION_EMOJI.water)).toHaveAttribute('aria-hidden', 'true');

    await user.click(bubble);
    expect(onSpeak).not.toHaveBeenCalled();
  });

  it('canSpeak=false: при isNudging сохраняет data-nudging и класс тряски', () => {
    const { rerender } = render(
      <NeedBubble need="feed" pet={pet} canSpeak={false} onSpeak={vi.fn()} />,
    );
    const bubble = screen.getByTestId('need-bubble');
    const idleClass = bubble.className;
    expect(bubble).not.toHaveAttribute('data-nudging');

    rerender(<NeedBubble need="feed" pet={pet} canSpeak={false} isNudging onSpeak={vi.fn()} />);
    expect(bubble).toHaveAttribute('data-nudging', 'true');
    expect(bubble.className).not.toBe(idleClass);
    expect(bubble.className).not.toBe('');
    expect(within(bubble).getByText(pet.needPhrases.feed)).toBeInTheDocument();
  });

  it('при isNudging меняет класс и выставляет data-nudging="true"', () => {
    const { rerender } = render(<NeedBubble need="feed" pet={pet} onSpeak={vi.fn()} />);
    const bubble = screen.getByTestId('need-bubble');
    const idleClass = bubble.className;
    expect(bubble).not.toHaveAttribute('data-nudging');

    rerender(<NeedBubble need="feed" pet={pet} isNudging onSpeak={vi.fn()} />);
    expect(bubble).toHaveAttribute('data-nudging', 'true');
    expect(bubble.className).not.toBe(idleClass);
    expect(bubble.className).not.toBe('');

    rerender(<NeedBubble need="feed" pet={pet} isNudging={false} onSpeak={vi.fn()} />);
    expect(bubble).not.toHaveAttribute('data-nudging');
    expect(bubble.className).toBe(idleClass);
  });
});

describe('ActionBar', () => {
  it('показывает группу из 8 кнопок в порядке ACTIONS с доступными именами и data-action', () => {
    render(<ActionBar onAction={vi.fn()} />);

    const group = screen.getByRole('group', { name: 'Действия' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons).toHaveLength(ACTIONS.length);

    ACTIONS.forEach((action, index) => {
      const button = buttons[index]!;
      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAttribute('data-action', action);
      expect(button).toHaveAccessibleName(ACTION_LABELS[action]);
      expect(within(button).getByText(ACTION_EMOJI[action])).toHaveAttribute('aria-hidden', 'true');
      expect(within(button).getByText(ACTION_LABELS[action])).toBeInTheDocument();
      expect(button).toBeEnabled();
      expect(button).not.toHaveAttribute('data-nudging');
    });
  });

  it('вызывает onAction с id действия при клике по каждой кнопке', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<ActionBar onAction={onAction} />);

    for (const action of ACTIONS) {
      await user.click(screen.getByRole('button', { name: ACTION_LABELS[action] }));
    }

    expect(onAction).toHaveBeenCalledTimes(ACTIONS.length);
    ACTIONS.forEach((action, index) => {
      expect(onAction.mock.calls[index]).toEqual([action]);
    });
  });

  it('disabled отключает все кнопки и не вызывает onAction', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(<ActionBar disabled onAction={onAction} />);

    const buttons = within(screen.getByRole('group', { name: 'Действия' })).getAllByRole(
      'button',
    );
    expect(buttons).toHaveLength(ACTIONS.length);
    for (const button of buttons) {
      expect(button).toBeDisabled();
    }

    await user.click(buttons[0]!);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('nudgeAction выставляет data-nudging="true" и меняет класс только нужной кнопке', () => {
    const { rerender } = render(<ActionBar nudgeAction="play" onAction={vi.fn()} />);

    const buttons = within(screen.getByRole('group', { name: 'Действия' })).getAllByRole(
      'button',
    );
    const idleClass = buttons[0]!.className;
    const nudgedButton = screen.getByRole('button', { name: ACTION_LABELS.play });
    expect(idleClass).not.toBe('');
    expect(nudgedButton.className).not.toBe(idleClass);

    for (const action of ACTIONS) {
      const button = screen.getByRole('button', { name: ACTION_LABELS[action] });
      if (action === 'play') {
        expect(button).toBe(nudgedButton);
        expect(button).toHaveAttribute('data-nudging', 'true');
      } else {
        expect(button).not.toHaveAttribute('data-nudging');
        expect(button.className).toBe(idleClass);
      }
    }

    rerender(<ActionBar nudgeAction="walk" onAction={vi.fn()} />);
    expect(screen.getByRole('button', { name: ACTION_LABELS.walk })).toHaveAttribute(
      'data-nudging',
      'true',
    );
    expect(screen.getByRole('button', { name: ACTION_LABELS.play })).not.toHaveAttribute(
      'data-nudging',
    );

    rerender(<ActionBar nudgeAction={null} onAction={vi.fn()} />);
    for (const button of buttons) {
      expect(button).not.toHaveAttribute('data-nudging');
    }
  });
});

describe('PetStage', () => {
  it('показывает сцену с data-need, иллюстрацией питомца и облачком внутри', () => {
    const pet = makePet();
    render(<PetStage pet={pet} need="sleep" onSpeakNeed={vi.fn()} />);

    const stage = screen.getByTestId('pet-stage');
    expect(stage).toHaveAttribute('data-need', 'sleep');

    const img = screen.getByAltText(pet.imageAlt);
    expect(img).toHaveAttribute('src', pet.images.idle);
    expect(stage).toContainElement(img);

    const bubble = screen.getByTestId('need-bubble');
    expect(stage).toContainElement(bubble);
    expect(bubble).toHaveAttribute('data-need', 'sleep');
    expect(within(bubble).getByText(pet.needPhrases.sleep)).toBeInTheDocument();
    expect(within(bubble).getByText(ACTION_EMOJI.sleep)).toHaveAttribute('aria-hidden', 'true');
  });

  it('передаёт onSpeakNeed в облачко', async () => {
    const user = userEvent.setup();
    const onSpeakNeed = vi.fn();
    const pet = makePet();
    render(<PetStage pet={pet} need="feed" onSpeakNeed={onSpeakNeed} />);

    await user.click(screen.getByTestId('need-bubble'));
    expect(onSpeakNeed).toHaveBeenCalledTimes(1);
  });

  it('canSpeak=false: передаёт в облачко неинтерактивный режим без подсказки прослушивания', () => {
    const pet = makePet();
    render(<PetStage pet={pet} need="feed" canSpeak={false} onSpeakNeed={vi.fn()} />);

    const bubble = screen.getByTestId('need-bubble');
    expect(bubble.tagName).not.toBe('BUTTON');
    expect(bubble).not.toHaveAttribute('aria-label');
    expect(screen.queryByRole('button', { name: /Нажми, чтобы прослушать/ })).not.toBeInTheDocument();
    expect(bubble).not.toHaveTextContent('🔊');
    expect(bubble).not.toHaveTextContent('Нажми, чтобы прослушать');
    expect(within(bubble).getByText(pet.needPhrases.feed)).toBeInTheDocument();
    expect(within(bubble).getByText(ACTION_EMOJI.feed)).toHaveAttribute('aria-hidden', 'true');
  });

  it('передаёт isNudging в облачко', () => {
    const pet = makePet();
    const { rerender } = render(<PetStage pet={pet} need="feed" onSpeakNeed={vi.fn()} />);
    const bubble = screen.getByTestId('need-bubble');
    const idleClass = bubble.className;
    expect(bubble).not.toHaveAttribute('data-nudging');

    rerender(<PetStage pet={pet} need="feed" isNudging onSpeakNeed={vi.fn()} />);
    expect(bubble).toHaveAttribute('data-nudging', 'true');
    expect(bubble.className).not.toBe(idleClass);
  });

  it('обновляет data-need и фразу облачка при смене потребности', () => {
    const pet = makePet();
    const { rerender } = render(<PetStage pet={pet} need="feed" onSpeakNeed={vi.fn()} />);

    rerender(<PetStage pet={pet} need="walk" onSpeakNeed={vi.fn()} />);
    expect(screen.getByTestId('pet-stage')).toHaveAttribute('data-need', 'walk');
    const bubble = screen.getByTestId('need-bubble');
    expect(bubble).toHaveAttribute('data-need', 'walk');
    expect(within(bubble).getByText(pet.needPhrases.walk)).toBeInTheDocument();
  });
});
