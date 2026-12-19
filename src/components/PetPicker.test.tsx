import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeSixPets } from '../test/fixtures';
import { PetPicker } from './PetPicker';

describe('PetPicker', () => {
  it('показывает заголовок и по кнопке на каждого питомца с иллюстрацией, именем и видом', () => {
    const pets = makeSixPets();
    render(<PetPicker pets={pets} onSelect={vi.fn()} />);

    const section = screen.getByRole('region', { name: 'Кого выберем?' });
    expect(section).toHaveAttribute('aria-labelledby', 'pet-picker-title');

    const heading = screen.getByRole('heading', { level: 2, name: 'Кого выберем?' });
    expect(heading).toHaveAttribute('id', 'pet-picker-title');

    const buttons = section.querySelectorAll<HTMLButtonElement>('button[data-pet-id]');
    expect(buttons).toHaveLength(pets.length);

    for (const pet of pets) {
      const button = section.querySelector<HTMLButtonElement>(
        `button[data-pet-id="${pet.id}"]`,
      );
      expect(button).not.toBeNull();
      if (!button) {
        continue;
      }

      expect(button).toHaveAttribute('type', 'button');
      expect(button).toHaveAccessibleName(new RegExp(pet.name));
      expect(button).toHaveAccessibleName(new RegExp(pet.species));
      expect(within(button).getByText(pet.name)).toBeInTheDocument();
      expect(within(button).getByText(pet.species)).toBeInTheDocument();

      const img = within(button).getByAltText(pet.imageAlt);
      expect(img).toHaveAttribute('src', pet.images.idle);
      expect(img).toHaveAttribute('width');
      expect(img).toHaveAttribute('height');
      expect(img).toHaveAttribute('decoding', 'async');
    }
  });

  it('вызывает onSelect с id питомца один раз при клике по карточке', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<PetPicker pets={makeSixPets()} onSelect={onSelect} />);

    await user.click(screen.getByRole('button', { name: /Снежок/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('rabbit');

    onSelect.mockClear();
    await user.click(screen.getByRole('button', { name: /Хома/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('hamster');
  });

  it('карточки доступны с клавиатуры и выбираются клавишей Enter', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<PetPicker pets={makeSixPets()} onSelect={onSelect} />);

    await user.tab();
    expect(screen.getByRole('button', { name: /Барсик/ })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('cat');
  });
});
