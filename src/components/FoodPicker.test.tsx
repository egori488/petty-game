import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makePet } from '../test/fixtures';
import { FoodPicker, type FoodPickerProps } from './FoodPicker';

function renderPicker(overrides: Partial<FoodPickerProps> = {}) {
  const pet = overrides.pet ?? makePet();
  const props: FoodPickerProps = {
    pet,
    choices: pet.foods.slice(0, 4),
    feedback: null,
    onPick: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<FoodPicker {...props} />) };
}

describe('FoodPicker', () => {
  it('показывает модальный диалог с заголовком «Чем угостим Барсика?» и фокусирует его', () => {
    renderPicker();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'food-title');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(dialog).toHaveFocus();
    expect(dialog).toHaveAccessibleName('Чем угостим Барсика?');

    const heading = within(dialog).getByRole('heading', {
      level: 2,
      name: 'Чем угостим Барсика?',
    });
    expect(heading).toHaveAttribute('id', 'food-title');
  });

  it.each([
    ['Барсик', 'Барсика'],
    ['Шарик', 'Шарика'],
    ['Снежок', 'Снежка'],
    ['Хома', 'Хому'],
    ['Плюша', 'Плюшу'],
    ['Кроша', 'Крошу'],
  ])('склоняет имя «%s» в заголовке: «Чем угостим %s?»', (name, expected) => {
    renderPicker({ pet: makePet({ name }) });

    expect(
      screen.getByRole('heading', { level: 2, name: `Чем угостим ${expected}?` }),
    ).toBeInTheDocument();
  });

  it('для незнакомого имени использует его в заголовке без изменений', () => {
    renderPicker({ pet: makePet({ name: 'Рекс' }) });

    expect(
      screen.getByRole('heading', { level: 2, name: 'Чем угостим Рекс?' }),
    ).toBeInTheDocument();
  });

  it('показывает 4 карточки корма с эмодзи и подписью и вызывает onPick при клике', async () => {
    const user = userEvent.setup();
    const pet = makePet();
    const choices = pet.foods.slice(0, 4);
    const { props } = renderPicker({ pet, choices });

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByRole('button')).toHaveLength(choices.length + 1);

    const buttons = choices.map((food) => screen.getByRole('button', { name: food.label }));
    choices.forEach((food, index) => {
      const button = buttons[index]!;
      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAttribute('data-food-id', food.id);
      expect(button).not.toHaveAttribute('data-rejected');
      expect(within(button).getByText(food.emoji)).toHaveAttribute('aria-hidden', 'true');
      expect(within(button).getByText(food.label)).toBeInTheDocument();
    });

    await user.click(buttons[1]!);
    expect(props.onPick).toHaveBeenCalledTimes(1);
    expect(props.onPick).toHaveBeenCalledWith(choices[1]!.id);
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it('при неподходящем корме показывает role="status" с реакцией корма и помечает его карточку', () => {
    const pet = makePet();
    const choices = pet.foods.slice(0, 4);
    const unsuitable = choices.find((food) => !food.suitable)!;
    const { props, rerender } = renderPicker({ pet, choices });

    expect(screen.queryByTestId('food-feedback')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    rerender(
      <FoodPicker
        {...props}
        feedback={{ foodId: unsuitable.id, suitable: unsuitable.suitable }}
      />,
    );

    const feedback = screen.getByRole('status');
    expect(feedback).toBe(screen.getByTestId('food-feedback'));
    expect(feedback).toHaveTextContent(unsuitable.reaction);
    expect(within(screen.getByRole('dialog')).getByRole('status')).toBe(feedback);

    expect(screen.getByRole('button', { name: unsuitable.label })).toHaveAttribute(
      'data-rejected',
      'true',
    );
    for (const food of choices.filter((item) => item.id !== unsuitable.id)) {
      expect(screen.getByRole('button', { name: food.label })).not.toHaveAttribute(
        'data-rejected',
      );
    }
  });

  it('обновляет сообщение и отмечает другую карточку при смене неподходящего корма', () => {
    const pet = makePet();
    const choices = [
      pet.foods.find((food) => food.id === 'fish')!,
      pet.foods.find((food) => food.id === 'chocolate')!,
      pet.foods.find((food) => food.id === 'onion')!,
      pet.foods.find((food) => food.id === 'candy')!,
    ];
    const chocolate = choices[1]!;
    const onion = choices[2]!;
    const { props, rerender } = renderPicker({ pet, choices });

    rerender(
      <FoodPicker
        {...props}
        feedback={{ foodId: chocolate.id, suitable: chocolate.suitable }}
      />,
    );
    expect(screen.getByTestId('food-feedback')).toHaveTextContent(chocolate.reaction);
    expect(screen.getByRole('button', { name: chocolate.label })).toHaveAttribute(
      'data-rejected',
      'true',
    );

    rerender(
      <FoodPicker {...props} feedback={{ foodId: onion.id, suitable: onion.suitable }} />,
    );
    expect(screen.getByTestId('food-feedback')).toHaveTextContent(onion.reaction);
    expect(screen.getByTestId('food-feedback')).not.toHaveTextContent(chocolate.reaction);
    expect(screen.getByRole('button', { name: onion.label })).toHaveAttribute(
      'data-rejected',
      'true',
    );
    expect(screen.getByRole('button', { name: chocolate.label })).not.toHaveAttribute(
      'data-rejected',
    );
  });

  it('ищет корм для feedback в pet.foods и ничего не показывает, если корм не найден', () => {
    const pet = makePet();
    const { props, rerender } = renderPicker({ pet });

    rerender(
      <FoodPicker {...props} feedback={{ foodId: 'unknown-food', suitable: false }} />,
    );
    expect(screen.queryByTestId('food-feedback')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('кнопка «Назад» вызывает onCancel', async () => {
    const user = userEvent.setup();
    const { props } = renderPicker();

    const cancel = screen.getByRole('button', { name: 'Назад' });
    expect(cancel).toHaveAttribute('type', 'button');
    await user.click(cancel);

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onPick).not.toHaveBeenCalled();
  });
});
