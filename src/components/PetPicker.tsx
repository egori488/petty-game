import type { PetDef, PetId } from '../domain/types';
import styles from './PetPicker.module.css';

export interface PetPickerProps {
  pets: readonly PetDef[];
  onSelect: (petId: PetId) => void;
}

export function PetPicker({ pets, onSelect }: PetPickerProps) {
  return (
    <section className={styles.picker} aria-labelledby="pet-picker-title">
      <h2 id="pet-picker-title" className={styles.title}>
        Кого выберем?
      </h2>
      <ul className={styles.grid}>
        {pets.map((pet) => (
          <li key={pet.id} className={styles.item}>
            <button
              type="button"
              className={styles.card}
              data-pet-id={pet.id}
              onClick={() => onSelect(pet.id)}
            >
              <span className={styles.imageWrap}>
                <img
                  className={styles.image}
                  src={pet.images.idle}
                  alt={pet.imageAlt}
                  width={240}
                  height={240}
                  decoding="async"
                />
              </span>
              <span className={styles.name}>{pet.name}</span>
              <span className={styles.species}>{pet.species}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
