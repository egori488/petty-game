"""Конвертация сырых иллюстраций питомцев в WebP 1024×1024.

Для каждого питомца и состояния ищет первый существующий файл
art-source/_raw/pets/<petId>-<state>.{png,jpg,jpeg,webp}, приводит его
к RGB, кадрирует по центру до 1024×1024 и сохраняет в
public/images/pets/<petId>/<state>.webp (quality=85, method=6).
"""

from pathlib import Path
import sys

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "art-source" / "_raw" / "pets"
OUT_DIR = ROOT / "public" / "images" / "pets"

PET_IDS = ["cat", "dog", "rabbit", "hamster", "guinea-pig", "rat"]
STATES = ["idle", "happy"]
EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"]
SIZE = (1024, 1024)


def find_raw(pet_id: str, state: str) -> Path | None:
    for ext in EXTENSIONS:
        candidate = RAW_DIR / f"{pet_id}-{state}{ext}"
        if candidate.is_file():
            return candidate
    return None


def main() -> int:
    jobs: list[tuple[Path, Path]] = []
    missing: list[str] = []

    for pet_id in PET_IDS:
        for state in STATES:
            raw = find_raw(pet_id, state)
            if raw is None:
                missing.append(f"{pet_id}-{state}.{{{','.join(e.lstrip('.') for e in EXTENSIONS)}}}")
            else:
                jobs.append((raw, OUT_DIR / pet_id / f"{state}.webp"))

    if missing:
        print("Не найдены сырые иллюстрации:", file=sys.stderr)
        for item in missing:
            print(f"  - {RAW_DIR / item}", file=sys.stderr)
        return 1

    for raw, destination in jobs:
        destination.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(raw) as image:
            rgb = image.convert("RGB")
            fitted = ImageOps.fit(rgb, SIZE, Image.Resampling.LANCZOS)
            fitted.save(destination, format="WEBP", quality=85, method=6)
        print(f"{raw.relative_to(ROOT)} -> {destination.relative_to(ROOT)}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
