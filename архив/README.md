# Архив проекта «Сустатовы»

Здесь лежит всё **устаревшее и дублирующее**: старые визуализации, промежуточные
выгрузки, черновики и старый рабочий каталог. Текущая (свежая) версия проекта —
в корне репозитория (`древо/`, `документы/`, `источники/`).

> Дата реорганизации: **23.12.2026**. Перенос выполнен через `git mv` — история файлов сохранена.

## Состав

| Папка | Что внутри | Кол-во |
|---|---|---|
| `cursor/` | старый рабочий каталог (скрипты, схемы, черновики, старые GEDCOM/HTML/JSON) | 42 |
| `people/` | 88 JSON-карточек «исследовательского» дерева (X/C/S/SP-узлы) | 88 |
| `json/` | промежуточные JSON-выгрузки (`gedcom_clean/data/export`, `mpworld_tree`, `mpworld_persons`, `sustatov_data/research`, `maternal_tree_data`, `sustatov_tree_data`, `index.json`, …) | 11 |
| `визуализации/` | старые HTML-родословные (`tree.html`, `all_ds.html`, `new_tree.html`, `isusutov_new.html`, `sustatov_ds_tree.html`, `maternal_tree.html`, `sustatov.html`, `salnikonv.html`, `sustatov_tree.html`) | 9 |
| `скрипты/` | устаревшие генераторы (`generate.py`, `build_corrected.py`, `build_*_html.py`, `build_new_visualizations.py`, `build_all_ds.py`, `vgd_koshelikha_extract.py`) | 7 |
| `картинки/` | черновые изображения и текстовые «вырезки» (`image.png`, `1639*.jpg/webp`, `знамена_акт100.png`, `знамя_Сыреся_мурзы.png`, `страница_акт100.png`, скриншот) | 8 |
| `gedcom/` | старые GEDCOM (`MyHeritage_...ged`, `Древо_семьи_..._08.09.2026.ged`) | 2 |
| `дубли/` | точные дубликаты (`2615738.pdf` = `источники/edelevskiy-spisok-...pdf`) | 1 |
| `прочее/` | `sustatov.log`, `rodoslovnaya_salnikov.xlsx` | 2 |

## Что считается свежим (не в архиве)

- **`древо/`** — канон: `Древо_Сустатовы_ИСПРАВЛЕННЫЙ.ged` (208 персон),
  `Древо_Сустатовы_mpworld_23.12.2026.ged` (экспорт-источник, 209),
  `tree_corrected.json`, `build_from_export.py`, `presentation/`.
- **`документы/`** — исследовательские `.md` + OCR-текст Веселовского.
- **`источники/`** — PDF-первоисточники.
- `scripts/check_mixed_alphabet.py`, `AGENTS.md`, `README.md`.

## Как вернуть файл из архива

```bash
git mv архив/<путь> <новый путь>
```
