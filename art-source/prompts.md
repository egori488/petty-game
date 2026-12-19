# Иллюстрации питомцев: промпты, сервис и результаты

## Почему внешний бесплатный сервис

Встроенный инструмент генерации изображений в этой среде оказался недоступен: все пять доступных моделей провайдера `opencode` вернули ошибку (у `muse-image-2.0`, `seedream-5.5` и `grok-imagine-image-2.0` — «Your balance is empty»; у `gemini-nano-banana-3` и `gpt-image-2.5-sunburst` — «This model is not available in your country»), а моделей изображений у `opencode-go` нет. По решению пользователя (решение R9) иллюстрации сгенерированы через внешний бесплатный сервис **Pollinations** без регистрации, API-ключей и оплаты. Никаких заглушек и программных рисунков не использовано.

## Сервис, эндпоинт, параметры

- Эндпоинт: `GET https://image.pollinations.ai/prompt/<URL-encoded prompt>?width=1024&height=1024&seed=<seed>&model=flux&nologo=true`
- Авторизация: нет (анонимный бесплатный Classic API).
- Модель: `model=flux` в запросе; фактически Classic API использует одну модель и игнорирует выбор модели.
- Ответ: `image/jpeg`, **768×768** (бесплатный Classic API ограничивает площадь 768×768, параметры `width=1024`/`height=1024` обрезаются сервисом).
- Лимит: 1 изображение раз в 45 секунд на сеть. При превышении сервис отвечает `HTTP 402` с `error.code = "FREE_LIMIT"` и `Retry after Ns`; при перегрузке — `HTTP 503` с `error.code = "SERVICE_UNAVAILABLE"`. Повторные попытки выполнялись не чаще чем раз в 52 секунды (до 6 попыток на изображение); все 12 принятых файлов в итоге получены с `HTTP 200`.
- Логотип: бесплатный Classic API впечатывает в правый нижний угол каждого JPEG маленький логотип `pollinations.ai` (область примерно `x 600–760, y 734–758` в пространстве 768×768), параметр `nologo=true` на него не влияет. Чтобы итоговые иллюстрации не содержали водяных знаков, а персонаж не обрезался, в рабочей копии сырья (`art-source/_raw/pets/<petId>-<state>.png`) прямоугольник `x 592–768, y 728–761` (в пространстве 768×768) локально заполняется методом OpenCV `INPAINT_TELEA` (радиус 6) по окружающему фону. Нетронутые оригиналы с логотипом сохранены в `art-source/_raw/pets/originals/`, отклонённые варианты — в `art-source/_raw/pets/rejected/`. Каталог `art-source/_raw/` в `.gitignore` и в коммит не попадает.
- Вспомогательный скрипт генерации и журнал запросов лежат в `.superpowers/sdd/PETTY_PLAN/` (`gen_art.py`, `gen-art.log`) и в коммит не входят.

## Референсы и единый стиль серии

Pollinations Classic API не принимает локальные изображения-референсы, поэтому единый стиль серии обеспечивается:

1. единым шаблоном промпта (одинаковая стилевая часть для всех `idle`, одинаковая — для всех `happy`);
2. повтором описания питомца из таблицы Части I в обоих состояниях;
3. общими требованиями композиции: сидит в полный рост на небольшом бежевом коврике, смотрит на зрителя, однотонный светлый кремовый фон, квадратная композиция, персонаж целиком в кадре по центру, одинаковый ракурс и масштаб, без текста, логотипов, рамок, других животных и людей;
4. согласованными сидами: у каждого питомца свой диапазон (`cat` 100-е, `dog` 200-е, `rabbit` 300-е, `hamster` 400-е, `guinea-pig` 500-е, `rat` 4200-е), для `happy` — соседний сид; при перегенерации сид менялся, все использованные сиды уникальны и перечислены ниже.

Язык промптов — английский: русскоязычный промпт модель не поняла (попытка `rat-idle` с сидом 613 вернула изображение девочки с книгой вместо крысы). Шаблоны переведены с шаблонов брифа:

- `idle`: «Детская книжная иллюстрация в мягком современном мультяшном стиле… крупные добрые глаза, округлые формы, тёплые пастельные цвета, мягкий утренний свет… сидит в полный рост на небольшом кремовом коврике, смотрит в камеру, спокойная добрая улыбка… однотонный светлый кремовый фон… квадрат 1:1, персонаж целиком в кадре, по центру… без текста, надписей, логотипов, рамок, других животных и людей».
- `happy`: тот же персонаж, радостная улыбка, сияющие глаза, приподнятые ушки, маленькие сердечки и искорки вокруг, тот же коврик, фон, ракурс и масштаб.

### Шаблон `idle`

```text
Flat vector children's book illustration: one cute {desc}, sitting full body on a small beige mat, gentle smile, looking at viewer. Big kind eyes, rounded shapes, clean outlines, warm pastel colors, soft morning light. Plain light cream background everywhere. Square composition, centered, full character in frame, same angle and scale for the whole series. No text, no logo, no frame, no other animals, no people.
```

### Шаблон `happy`

```text
Flat vector children's book illustration: one cute {desc}, sitting full body on a small beige mat, big joyful open smile, sparkling happy eyes, ears perked up, tiny hearts and sparkles floating around, looking at viewer. Big kind eyes, rounded shapes, clean outlines, warm pastel colors, soft morning light. Plain light cream background everywhere. Square composition, centered, full character in frame, same angle and scale for the whole series. No text, no logo, no frame, no other animals, no people.
```

### Описания питомцев `{desc}`

| Питомец | `{desc}` |
|---|---|
| `cat` (Барсик) | `a fluffy ginger tabby cat with a white chest and bright green eyes` |
| `dog` (Шарик) | `a cheerful puppy dog with brown spots, a white chest, floppy ears and a blue collar` |
| `rabbit` (Снежок) | `a fluffy white rabbit with long ears and pink inner ears` |
| `hamster` (Хома) | `a golden hamster with chubby full cheeks, a white belly and a small pink nose` |
| `guinea-pig` (Плюша) | `a round chubby tricolor guinea pig with ginger, white and brown patches and small pink ears` |
| `rat` (Кроша) | `a cute pet fancy rat with light grey fur, pink ears, a long tail and big dark eyes` |

## Принятые иллюстрации (12 файлов)

Для каждого файла указан итоговый рабочий файл `art-source/_raw/pets/<файл>.png` (после локального удаления логотипа), сид, промпт и итог HTTP.

| Файл | Сид | Промпт | HTTP | Статус |
|---|---|---|---|---|
| `cat-idle.png` | 151 | шаблон `idle`, `cat` | 402 → 200 (2 попытки) | принят (5-я попытка, см. историю) |
| `cat-happy.png` | 152 | шаблон `happy`, `cat` | 200 | принят (2-я попытка) |
| `dog-idle.png` | 201 | шаблон `idle`, `dog` | 200 | принят с 1-й попытки |
| `dog-happy.png` | 203 | индивидуальный (см. ниже) | 200 | принят (2-я попытка) |
| `rabbit-idle.png` | 304 | индивидуальный (см. ниже) | 200 | принят (3-я попытка) |
| `rabbit-happy.png` | 302 | шаблон `happy`, `rabbit` | 200 | принят с 1-й попытки |
| `hamster-idle.png` | 401 | шаблон `idle`, `hamster` | 503 → 503 → 200 (3 попытки) | принят с 1-й удачной генерации |
| `hamster-happy.png` | 402 | шаблон `happy`, `hamster` | 200 | принят с 1-й попытки |
| `guinea-pig-idle.png` | 501 | шаблон `idle`, `guinea-pig` | 200 | принят с 1-й попытки |
| `guinea-pig-happy.png` | 505 | индивидуальный (см. ниже) | 402 → 200 (2 попытки) | принят (4-я попытка) |
| `rat-idle.png` | 4242 | индивидуальный (см. ниже) | 402 → 200 (2 попытки) | принят (8-я попытка) |
| `rat-happy.png` | 4245 | индивидуальный (см. ниже) | 402 → 503 → 200 (3 попытки) | принят (10-я попытка) |

### Итоговые индивидуальные промпты

`dog-happy` (сид 203):

```text
Flat vector children's book illustration: one cute cheerful puppy dog with brown patches, a white chest, floppy brown ears and a blue collar around its neck, sitting full body with space below the paws on a small beige mat, big joyful open smile with tongue, sparkling happy eyes, a few small hearts floating around, looking at viewer. Big kind eyes, rounded shapes, clean outlines, warm pastel colors, soft morning light. Plain light cream background everywhere. Square composition, centered, full character in frame, same angle and scale for the whole series. No text, no logo, no frame, no other animals, no people.
```

`rabbit-idle` (сид 304):

```text
Children's book cartoon illustration of a cute fluffy white rabbit with long upright ears and pink inner ears, big open dark eyes, gentle calm smile, sitting full body on a small beige mat, looking at viewer, plain solid light cream background, centered, full character in frame, same angle and scale for the whole series. No text, no logo, no frame, no other animals, no people.
```

`guinea-pig-happy` (сид 505):

```text
Children's book illustration of a happy guinea pig (cavy): a plump round guinea pig with a big round body, no tail, small folded pink ears, pink nose, tricolor fur with ginger orange, white and dark brown patches, sitting full body on a beige mat, big joyful smile, a few small hearts floating around, plain solid light cream background, centered, full character in frame, same angle and scale for the whole series. No text, no logo, no frame, no circle, no plants, no other animals, no people.
```

`rat-idle` (сид 4242):

```text
Grey rat, dark gray fur, pink ears and long pink tail, black eyes, sitting upright on a cream mat, calm smile, looking at viewer, storybook illustration, solid light cream background, full body centered, no text, no logo, no frame, no other animals, no people.
```

`rat-happy` (сид 4245):

```text
Grey rat, dark gray fur, pink ears and long pink tail, black eyes, sitting upright on a cream mat, big happy smile, joyful, a few small hearts floating around, looking at viewer, storybook illustration, solid light cream background, full body centered, no text, no logo, no frame, no other animals, no people.
```

## История попыток и перегенераций

Все отклонённые варианты сохранены в `art-source/_raw/pets/rejected/<файл>-seed<сид>.png` и `…-original.jpg` (не коммитятся).

- **`cat-idle`**: сид 101 (первый вариант шаблона) — слишком фотореалистичный плюшевый кот, без мультяшного стиля; отклонён. Сид 101 (второй вариант шаблона, «Flat 2D… small round cream mat») — тёмно-зелёный фон с кремовым кругом; отклонён. Сид 131 — зелёный фон, грустноватая мордочка; отклонён. Сид 141 — дефект лица (один глаз «замазан»); отклонён. Сид 151 — принят.
- **`cat-happy`**: сид 102 (первый вариант шаблона со словами «The same character as the idle illustration») — на картинке два кота; отклонён. Сид 152 — принят.
- **`dog-happy`**: сид 202 (шаблон `happy`) — пропал синий ошейник, лапы упираются в нижний край кадра; отклонён. Сид 203 — принят (синий ошейник на месте, персонаж целиком в кадре).
- **`rabbit-idle`**: сид 301 (шаблон `idle`) — кролик в профиль, смотрит вправо, а не в камеру; отклонён. Сид 303 (промпт с «facing forward, looking straight at viewer with big dark eyes») — кролик с закрытыми глазами, слишком похож на `happy`; отклонён. Сид 304 — принят (смотрит в камеру, глаза открыты).
- **`guinea-pig-happy`**: сид 502 (шаблон `happy`) — зверёк больше похож на хомяка, в розово-бирюзовом блестящем круге на сером фоне; отклонён. Сид 503 — белый хомякоподобный зверёк в тёмно-коричневом круге; отклонён. Сид 504 — бело-серо-коричневый хомякоподобный зверёк с зелёными листьями вокруг, без трёхцветного окраса; отклонён. Сид 505 — принят (круглая бело-рыжая морская свинка с розовыми ушками, без круга и растений; коричневого пятна, которое есть в таблице Части I и у `guinea-pig-idle`, нет — см. ограничения ниже).
- **`rat-idle`**: сид 601 (шаблон `idle`) — белый пушистый зверёк с красными глазами; отклонён. Сид 603 — бело-розовая мышь с красными глазами; отклонён. Сид 605 — розовое «лысое» создание; отклонён. Сид 607 — белый котёнок с янтарными глазами; отклонён. Сид 609 — белый пушистый зверёк на розовом коврике; отклонён. Сид 611 (вариант «studio photograph») — бело-розовая крыса с красными глазами; отклонён. Сид 613 (русскоязычный промпт) — модель нарисовала девочку с книгой; отклонён. Сид 4242 — принят (светло-серая крыса, розовые ушки, тёмные глаза, длинный розовый хвост, кремовый фон).
- **`rat-happy`**: сид 602 (шаблон `happy`) — белый котёнок на сером круге; отклонён. Сид 604 — бело-розовый пушистый «комок» с тёмным пятном на животе; отклонён. Сид 606 — бело-розовый зверёк с двумя хвостами и дефектом глаза; отклонён. Сид 608 — белый котёнок на розовом коврике; отклонён. Сид 610 — белый котёнок с деформированными розовыми лапами; отклонён. Сид 612 — белый зверёк в розовом круге; отклонён. Сид 614 — милая бело-розовая мышь с тёмными глазами, но белая, а не серая; отклонён. Сид 4243 — серая «шиншилла» с пушистым хвостом на розовом круге; отклонён. Сид 4244 — серый котёнок без улыбки, с дефектными лапами; отклонён. Сид 4245 — принят (светло-серый крысёныш, большие тёмные глаза, розовые ушки, улыбка, сердечки).

## Визуальная проверка принятых иллюстраций

Каждый из 12 принятых файлов открыт и проверен вручную (полный кадр и увеличенные фрагменты):

- все персонажи целиком в кадре, по центру, лишних конечностей/глаз/хвостов нет;
- нет текста, водяных знаков и рамок (логотип сервиса удалён локально, см. выше; проверены увеличенные фрагменты правого нижнего угла всех 12 файлов);
- вид в целом узнаваем и соответствует таблице Части I, но окрас и детали совпадают с ней не полностью (см. «Известные ограничения» ниже): рыжий полосатый кот с белой грудкой и зелёными глазами (у `cat-idle` фон светло-зелёный, а не кремовый; у `cat-happy` фон зелёный); пёс с коричневыми пятнами, белой грудкой и синим ошейником (при этом `dog-idle` и `dog-happy` — визуально разные собаки одной масти: в `dog-idle` пятна светло-коричневые и уши висячие, в `dog-happy` — тёмно-коричневые пятна и стоячие уши); белый пушистый кролик с длинными ушами и розовыми внутренними ушками; золотистый хомяк с полными щёчками, белым брюшком и розовым носом; круглая морская свинка с розовыми ушками (`guinea-pig-idle` — бело-чёрно-рыжая с коричневым оттенком, `guinea-pig-happy` — бело-рыжая, без коричневого пятна, то есть окрас в паре не совпадает); светло-серая крыска с розовыми ушками, длинным хвостиком и крупными тёмными глазами (в `rat-happy` шёрстка вышла очень светлой, бело-серой, а хвост короче и пушистее, чем у `rat-idle`, — модель устойчиво рисует белых крыс в «радостных» промптах);
- `idle` и `happy` различимы: у `happy` радостная улыбка/закрытые от удовольствия глаза или открытая улыбка, сердечки/искорки, у `idle` — спокойная мордочка.

Известные ограничения бесплатной модели (не дефекты кадрирования, зафиксированы честно; остаточный риск принят по R9/R10, иллюстрации по этому пункту не перегенерировались):

- единый стиль серии — «мягкая мультяшная плюшевая иллюстрация», но внутри пары `idle`/`happy` модель без референсов иногда меняет манеру (например, `cat-idle` более объёмный, `cat-happy` более рисованный); `dog-idle` и `dog-happy` выглядят как разные собаки одной масти (светло-коричневые пятна и висячие уши против тёмно-коричневых пятен и стоячих ушей, при общих белой грудке и синем ошейнике);
- фон у части кадров не чисто кремовый: `cat-idle` — со светло-зелёным фоном, `cat-happy` — с зелёным, `rabbit-idle` и `guinea-pig-happy` — бежево-розоватые, `rat-happy` — розовато-кремовый; модель не полностью следует указанию цвета фона;
- `guinea-pig-happy` вышел бело-рыжим, без коричневого пятна, и отличается по окрасу от `guinea-pig-idle` (бело-чёрно-рыжего); в `rat-happy` шёрстка очень светлая, бело-серая, а хвост короче и пушистее, чем у `rat-idle`;
- у `rabbit-happy` и `guinea-pig-happy` радость выражена мягкой улыбкой, а не широкой открытой улыбкой.

## Подготовка WebP

`python scripts/optimize-art.py` (Python 3.14, Pillow 13.0.0): для каждого `<petId>` из `cat, dog, rabbit, hamster, guinea-pig, rat` и состояния `idle`, `happy` берёт первый существующий файл `art-source/_raw/pets/<petId>-<state>.{png,jpg,jpeg,webp}`, приводит к RGB, кадрирует по центру `ImageOps.fit(..., (1024, 1024), Image.Resampling.LANCZOS)` и сохраняет в `public/images/pets/<petId>/<state>.webp` с `quality=85, method=6`. Если исходников нет — завершается с кодом 1 и списком недостающих файлов (проверено до генерации).

Результат прогона (12 файлов, все 1024×1024 WebP, больше 10 КБ):

| Файл | Размер, байт |
|---|---|
| `public/images/pets/cat/idle.webp` | 30 650 |
| `public/images/pets/cat/happy.webp` | 25 954 |
| `public/images/pets/dog/idle.webp` | 28 972 |
| `public/images/pets/dog/happy.webp` | 26 762 |
| `public/images/pets/rabbit/idle.webp` | 15 870 |
| `public/images/pets/rabbit/happy.webp` | 17 444 |
| `public/images/pets/hamster/idle.webp` | 23 138 |
| `public/images/pets/hamster/happy.webp` | 24 582 |
| `public/images/pets/guinea-pig/idle.webp` | 24 324 |
| `public/images/pets/guinea-pig/happy.webp` | 25 204 |
| `public/images/pets/rat/idle.webp` | 21 212 |
| `public/images/pets/rat/happy.webp` | 24 496 |
