# Корнеслов (RootLore) — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Собрать самодостаточный `rootlore/index.html` — движок визуализации родословной (стиль «Архивная классика») с 7 видами, поиском, карточкой персоны и загрузкой любого GEDCOM.

**Architecture:** Слои «данные → модель → раскладка → рендер → интерактив». Логика — отдельные ES-модули в `rootlore/engine/`; сборщик `rootlore/build.py` инлайнит модули, CSS и данные в один HTML.

**Tech Stack:** чистый JavaScript (ES2022), HTML5, CSS3, SVG/Canvas; тесты — `node --test`; линтер — ESLint + `eslint-config-google` (только dev); сборщик — Python 3 (stdlib).

**Spec:** `docs/rootlore-design.md`

## Global Constraints

- Код и **имена файлов/папок — английские**, **по одному слову**; **комментарии в коде — русские**; **тексты интерфейса — русские**.
- Артефакт `rootlore/index.html` — **один файл**, без внешних ссылок: запрещены `<script src`, `<link rel="stylesheet"`, `import ... from 'http`, любые `http://`/`https://` и сетевые запросы в рантайме.
- Зависимости — **только dev** (`eslint`, `eslint-config-google`), в артефакт не попадают; `node_modules/` в `.gitignore`.
- Тесты — `node --test` (без зависимостей). Линт — `npm run lint`; офлайн-фолбэк — `python3 rootlore/lint.py`.
- Статусы персон: `CONFIRMED` (есть архивный источник) / `HYPOTHESIS` (иначе). Отсутствующие данные не выдумываются.
- Русский текст — только кириллица (проверка `scripts/check_mixed_alphabet.py` должна быть чистой).
- Приватность: «Публичный режим» маскирует живых (нет даты/возраста/места).
- Стиль кода: 2 пробела, `'use strict'`, `const`/`let` (без `var`), JSDoc на русском.

## Review Focus

1. **GEDCOM с пустыми/битыми полями** (`без имени`, пустой `NAME`, нет `BIRT`) — дерево рисуется, персона видна как «—», без исключений.
2. **Циклы в родословной** (персона — собственный предок) — раскладки и расчёт родства **не зацикливаются**, результат детерминирован.
3. **Висячие/дублирующиеся ссылки** (`FAMS/FAMC/HUSB/WIFE/CHIL` на несуществующий xref) — валидатор предупреждает, загрузка не падает.
4. **Очень большое дерево** (~5000 персон) — интерфейс не «замерзает»: отсечение невидимых узлов и упрощение на мелком зуме.
5. **Нестандартные даты** (`ABT 1900`, `1900–1910`, `12 FEB 1866`, `?`) — парсятся либо безопасно игнорируются (персона без даты).

---

## Task 1: Каркас, сборка, данные, dev-инструменты

**Files:**
- Create: `rootlore/package.json`, `rootlore/.eslintrc.json`, `rootlore/lint.py`, `rootlore/build.py`, `rootlore/engine/main.js`, `rootlore/engine/theme.js`
- Create: `rootlore/data/tree.json` (копия `tree/tree_corrected.json`)
- Create: `rootlore/tests/build.test.mjs` (проверка артефакта)

**Interfaces:**
- Produces: `python3 rootlore/build.py` → `rootlore/index.html`; `npm run lint`, `npm run test`, `npm run build`.

- [ ] **Step 1: Создать скелет и данные**

`rootlore/engine/main.js` с `'use strict';` и функцией `boot()` (пока пишет в `#app` заголовок «Корнеслов»); `rootlore/data/tree.json` — копия `tree/tree_corrected.json`; папки `engine/layouts/`, `tests/`.

- [ ] **Step 2: Написать тест сборки (падающий)**

`rootlore/tests/build.test.mjs`: собрать `index.html` через `build.py`, прочитать файл и проверить: не содержит `'<script src'`, `'<link rel="stylesheet"'`, `'http://'`, `'https://'`; содержит `'window.__ROOTLORE__'` и число персон.

- [ ] **Step 3: Запустить тест — должен упасть**

Run: `node --test rootlore/tests/build.test.mjs`
Expected: FAIL (нет `index.html` / нет маркера).

- [ ] **Step 4: Реализовать `build.py` (инлайнер) и минимальный `index.html`**

`build.py`: читает `engine/*.js` (+ `engine/layouts/*.js`), `theme.js`, `data/tree.json`; пишет `rootlore/index.html` c `<style>`, `<script>window.__ROOTLORE__={persons:…,families:…}</script>`, `<script>` с модулями и вызовом `boot()`. Без внешних зависимостей.

- [ ] **Step 5: Запустить тест — должен пройти**

Run: `node --test rootlore/tests/build.test.mjs`
Expected: PASS.

- [ ] **Step 6: dev-инструменты**

`package.json` (`"type":"module"`; `devDependencies`: `eslint@^8`, `eslint-config-google@^0.14`; scripts: `lint`, `test`, `build`), `.eslintrc.json` (`extends:["google"]`, `env:{browser,node}`, `parserOptions:{ecmaVersion:2022,sourceType:"module"}`), `lint.py` (офлайн: `node --check` по каждому модулю + запрет `var`).

- [ ] **Step 7: Линт и проверка алфавита**

Run: `npm install && npm run lint` и `python3 scripts/check_mixed_alphabet.py`
Expected: без ошибок линта; чекер — OK.

- [ ] **Step 8: Commit**

```bash
git add rootlore .gitignore
git commit -m "feat(rootlore): каркас, сборщик, данные, dev-инструменты"
```

---

## Task 2: GEDCOM — парсер и валидатор

**Files:**
- Create: `rootlore/engine/gedcom.js`, `rootlore/tests/gedcom.test.js`

**Interfaces:**
- Produces: `parseGedcom(text) → {persons, families, warnings, errors}`; `validateGedcom(parsed) → {ok, errors, warnings}`; `persons: [{xref, name, given, surname, marnm, sex, birthRaw, deathRaw, note, fams[], famc[]}]`; `families: [{xref, husb, wife, children[], marryRaw}]`.

- [ ] **Step 1: Тесты (падающие)**

`rootlore/tests/gedcom.test.js`:
- `parses HEAD/TRLR and counts INDI/FAM` (валидный небольшой GEDCOM: 2 персоны, 1 семья → `persons.length===2`);
- `reads NAME/GIVN/SURN/_MARNM` (пара: муж + жена с девичьей);
- `joins NOTE with CONC` (разбитая на строки заметка склеивается);
- `detects cp1251` (байты cp1251 → корректная кириллица);
- `rejects garbage` (`validateGedcom` на «hello» → `ok=false`, есть `errors`);
- `warns on dangling refs` (`FAMS @I999@` → `warnings` непусты, `ok=true`);
- `tolerates empty name` (персона без `NAME` → `name===''`, без исключений).

- [ ] **Step 2: Запустить — упадут**

Run: `node --test rootlore/tests/gedcom.test.js` — Expected: FAIL (`parseGedcom is not a function`).

- [ ] **Step 3: Реализовать `gedcom.js`**

Разбор строк `уровень тег значение`, записи `0 @X@ INDI|FAM`; сопоставление `2 CONC`/`2 CONT`; декодирование CP1251 при `1 CHAR ANSI`/эвристике (через `TextDecoder('windows-1251')`); ссылки нормализуются удалением `@`. Валидатор: `HEAD`+`TRLR`, ≥1 `INDI`; висячие ссылки → `warnings`.

- [ ] **Step 4: Запустить — пройдут**

Run: `node --test rootlore/tests/gedcom.test.js` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add rootlore/engine/gedcom.js rootlore/tests/gedcom.test.js
git commit -m "feat(rootlore): парсер и валидатор GEDCOM"
```

---

## Task 3: Нормализация, модель, даты

**Files:**
- Create: `rootlore/engine/dataset.js`, `rootlore/engine/model.js`, `rootlore/engine/dates.js`, `rootlore/tests/model.test.js`, `rootlore/tests/dates.test.js`

**Interfaces:**
- Consumes: `parseGedcom` (Task 2).
- Produces: `normalize(parsed) → Model`; `Model = {persons:Map, families:Map, person(id), parents(id), children(id), spouses(id), generation(id), search(query)}`; `parseDate(raw) → {y,m,d} | null`; статус персоны — `CONFIRMED` если `source` непуст, иначе `HYPOTHESIS`.

- [ ] **Step 1: Тесты дат (падающие)**

`dates.test.js`: `'12 FEB 1866'→{1866,2,12}`, `'1900'→{1900}`, `'12.02.1866'→{1866,2,12}`, `'1900–1910'→{1900}`, `'ABT 1900'→{1900}`, `'?'→null`, `''→null`.

- [ ] **Step 2: Тесты модели (падающие)**

`model.test.js`: `parents/children/spouses` на фикстуре; `БЕЗ цикла` — персона-свой-предок не даёт бесконечности (проходит за разумное время, `generation` конечна); `search('Григорий')` находит; `status` — `CONFIRMED` при источнике и `HYPOTHESIS` без (Review Focus #5 — пустые даты).

- [ ] **Step 3: Запустить — упадут**

Run: `node --test rootlore/tests/dates.test.js rootlore/tests/model.test.js` — Expected: FAIL.

- [ ] **Step 4: Реализовать `dates.js`, `dataset.js`, `model.js`**

`normalize` строит индексы (Map) из `persons/families`; `model` — обходы с защитой от циклов (множество посещённых); `search` — нормализованное сравнение подстроки.

- [ ] **Step 5: Запустить — пройдут**

Run: `node --test rootlore/tests/dates.test.js rootlore/tests/model.test.js` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add rootlore/engine/dates.js rootlore/engine/dataset.js rootlore/engine/model.js rootlore/tests/dates.test.js rootlore/tests/model.test.js
git commit -m "feat(rootlore): нормализация, модель, парсер дат"
```

---

## Task 4: Тема, рендер, виды, «Родословная», каркас интерфейса

**Files:**
- Create: `rootlore/engine/render.js`, `rootlore/engine/views.js`, `rootlore/engine/layouts/ancestry.js`, `rootlore/tests/layouts.test.js`
- Modify: `rootlore/engine/theme.js`, `rootlore/engine/main.js`

**Interfaces:**
- Consumes: `Model` (Task 3).
- Produces: `layoutAncestry(model, focusId, options) → {nodes:[{id,x,y,w,h,depth}], edges:[{from,to,kind}]}` (чистая функция); `renderScene(container, layout, theme, handlers)`; `views.register(id, {title, layout, render})`; тема — CSS-переменные из спека §2.

- [ ] **Step 1: Тест раскладки (падающий)**

`layouts.test.js`: на фикстуре 3 поколений — `layoutAncestry` возвращает ожидаемое число узлов; **узлы не накладываются** (pairwise-проверка прямоугольников); **детерминирована** (два вызова → одинаковый результат); **границы конечны** (все координаты — числа, не `NaN`).

- [ ] **Step 2: Запустить — упадёт**

Run: `node --test rootlore/tests/layouts.test.js` — Expected: FAIL.

- [ ] **Step 3: Реализовать тему, рендер, реестр видов, `layoutAncestry`**

`theme.js` — токены (палитра/типографика) как JS-объект + CSS-переменные; `render.js` — создание SVG-слоя связей (один `<svg>`) и HTML-узлов; `views.js` — реестр; `layoutAncestry` — уровни по поколениям, супруги рядом, дети под парой, порядок по рождению.

- [ ] **Step 4: Каркас интерфейса в `main.js`**

Шапка (логотип, поиск, кнопки «Открыть GEDCOM», «Публичный режим», тема), полоса вкладок, холст, панель персоны (заглушка), зум/пан на `requestAnimationFrame` + инерция.

- [ ] **Step 5: Запустить тест — пройдёт**

Run: `node --test rootlore/tests/layouts.test.js` — Expected: PASS.

- [ ] **Step 6: Сборка и браузерный смоук**

Run: `npm run build`, затем открыть `rootlore/index.html` в браузере.
Expected: 0 ошибок консоли; видны узлы «Родословной» для фокуса по умолчанию; зум/пан работают.

- [ ] **Step 7: Commit**

```bash
git add rootlore/engine rootlore/tests/layouts.test.js
git commit -m "feat(rootlore): тема, рендер, вид «Родословная», каркас"
```

---

## Task 5: Панель персоны, поиск, фильтры, подписи

**Files:**
- Create: `rootlore/engine/panel.js`, `rootlore/engine/search.js`, `rootlore/engine/labels.js`, `rootlore/tests/search.test.js`
- Modify: `rootlore/engine/main.js`

**Interfaces:**
- Consumes: `Model` (Task 3), `views` (Task 4).
- Produces: `openPanel(model, id)`; `filterPersons(model, {years:[a,b], status, aliveOnly}) → id[]`; `labels.ru` — словарь подписей.

- [ ] **Step 1: Тесты поиска/фильтров (падающие)**

`search.test.js`: поиск по части фамилии и по годам; фильтр `status:'CONFIRMED'` даёт только персон с источником; фильтр `years:[1900,1950]` по пересечению периода жизни; пустой запрос → пустой результат (без ошибок).

- [ ] **Step 2: Запустить — упадут**

Run: `node --test rootlore/tests/search.test.js` — Expected: FAIL.

- [ ] **Step 3: Реализовать `search.js`, `panel.js`, `labels.js`**

`panel` показывает имя, годы, статус-бейдж, место, примечание, источник, родство (родители/супруги/дети) и кнопки «в фокус», «связь с…». `labels.ru` — все русские строки в одном месте.

- [ ] **Step 4: Запустить — пройдут**

Run: `node --test rootlore/tests/search.test.js` — Expected: PASS.

- [ ] **Step 5: Смоук в браузере**

Проверить: поиск находит «Сустатов Григорий Васильевич»; клик по узлу открывает панель.

- [ ] **Step 6: Commit**

```bash
git add rootlore/engine/panel.js rootlore/engine/search.js rootlore/engine/labels.js rootlore/tests/search.test.js rootlore/engine/main.js
git commit -m "feat(rootlore): панель персоны, поиск, фильтры"
```

---

## Task 6: Виды «Часы», «Веер», «Потомки», «Роспись», «Таймлайн»

**Files:**
- Create: `rootlore/engine/layouts/hourglass.js`, `rootlore/engine/layouts/fan.js`, `rootlore/engine/layouts/descendants.js`, `rootlore/engine/layouts/register.js`, `rootlore/engine/layouts/timeline.js`, `rootlore/tests/views.test.js`
- Modify: `rootlore/engine/views.js`

**Interfaces:**
- Produces: `layoutHourglass`, `layoutFan`, `layoutDescendants`, `layoutRegister(model, focusId, options) → {rows:[{id, num, depth}]}`, `layoutTimeline(model, options) → {points:[{id, x, year, kind}]}`; все — чистые функции.

- [ ] **Step 1: Тесты раскладок (падающие)**

`views.test.js`: «часы» — предки выше фокуса, потомки ниже (сравнение `y`); «веер» — сектор в пределах `[0,180]°`, без наложений; «потомки» — глубина растёт вниз; «роспись» — нумерация (система Регентов) начинается с 1 и уникальна; «таймлайн» — точки отсортированы по году, без `NaN`; **цикл** не приводит к бесконечности (Review Focus #2).

- [ ] **Step 2: Запустить — упадут**

Run: `node --test rootlore/tests/views.test.js` — Expected: FAIL.

- [ ] **Step 3: Реализовать раскладки**

Пятёрка чистых функций + регистрация в `views.js` (вкладки уже есть из Task 4).

- [ ] **Step 4: Запустить — пройдут**

Run: `node --test rootlore/tests/views.test.js` — Expected: PASS.

- [ ] **Step 5: Смоук: переключение всех видов**

Проверить в браузере каждый из 6 видов (кроме «Связи») без ошибок консоли.

- [ ] **Step 6: Commit**

```bash
git add rootlore/engine/layouts rootlore/engine/views.js rootlore/tests/views.test.js
git commit -m "feat(rootlore): виды «часы», «веер», «потомки», «роспись», «таймлайн»"
```

---

## Task 7: «Связь двух персон» (родство)

**Files:**
- Create: `rootlore/engine/kinship.js`, `rootlore/tests/kinship.test.js`, `rootlore/engine/layouts/path.js`
- Modify: `rootlore/engine/views.js`

**Interfaces:**
- Consumes: `Model` (Task 3).
- Produces: `findPath(model, aId, bId) → [ids]` (кратчайший, BFS по родителям/детям/супругам); `describe(model, aId, bId) → {path, text:"двоюродный брат"}`; `layoutPath(model, path) → {nodes, edges}`.

- [ ] **Step 1: Тесты (падающие)**

`kinship.test.js`: `находит путь родитель→ребёнок` (`text` содержит «сын/дочь»); `братья/сёстры`; `двоюродные` — через общего деда; `нет пути` (разные ветви) → `path=[]`, `text='родство не найдено'`; **цикл** не зацикливает поиск (Review Focus #2).

- [ ] **Step 2: Запустить — упадут**

Run: `node --test rootlore/tests/kinship.test.js` — Expected: FAIL.

- [ ] **Step 3: Реализовать `kinship.js` и вид**

BFS с посещёнными; построение текстовой степени по длинам ветвей вверх/вниз.

- [ ] **Step 4: Запустить — пройдут**

Run: `node --test rootlore/tests/kinship.test.js` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add rootlore/engine/kinship.js rootlore/engine/layouts/path.js rootlore/tests/kinship.test.js rootlore/engine/views.js
git commit -m "feat(rootlore): вид «Связь двух персон»"
```

---

## Task 8: «Публичный режим»

**Files:**
- Create: `rootlore/engine/privacy.js`, `rootlore/tests/privacy.test.js`
- Modify: `rootlore/engine/main.js`, `rootlore/engine/panel.js`

**Interfaces:**
- Produces: `applyPrivacy(model, on) → Model` (копия с маскировкой живых); «жив» определяется по отсутствию корректной даты смерти и году рождения < текущего−? (по правилу спека: нет `DEAT`).

- [ ] **Step 1: Тесты (падающие)**

`privacy.test.js`: при `on=true` у живых `birth`/`death`/`place` очищены, есть флаг `alive:true`; при `off` данные на месте; персоны с `DEAT` не маскируются; **пустые даты** не ломают маскировку (Review Focus #5).

- [ ] **Step 2: Запустить — упадут**

Run: `node --test rootlore/tests/privacy.test.js` — Expected: FAIL.

- [ ] **Step 3: Реализовать `privacy.js` и подключить**

Кнопка «Публичный режим» в шапке; маскировка до рендера; сохранение в hash.

- [ ] **Step 4: Запустить — пройдут**

Run: `node --test rootlore/tests/privacy.test.js` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add rootlore/engine/privacy.js rootlore/tests/privacy.test.js rootlore/engine/main.js rootlore/engine/panel.js
git commit -m "feat(rootlore): публичный режим (маскировка живых)"
```

---

## Task 9: Загрузка GEDCOM (файл + drag&drop, отчёт валидации)

**Files:**
- Create: `rootlore/engine/upload.js`, `rootlore/tests/upload.test.js`
- Modify: `rootlore/engine/main.js`, `rootlore/engine/labels.js`

**Interfaces:**
- Consumes: `parseGedcom`, `validateGedcom` (Task 2), `normalize` (Task 3).
- Produces: `loadGedcom(text) → {ok, model?, report:{persons, families, errors[], warnings[]}}`; `mountUpload(el, onLoad)`.

- [ ] **Step 1: Тесты (падающие)**

`upload.test.js`: валидный текст → `ok=true`, `model` построена, `report.persons>0`; мусор → `ok=false`, `errors` непусты, `model` отсутствует; **висячие ссылки** → `ok=true` и `warnings` непусты (Review Focus #3); кнопка «Наше дерево» возвращает встроенный набор.

- [ ] **Step 2: Запустить — упадут**

Run: `node --test rootlore/tests/upload.test.js` — Expected: FAIL.

- [ ] **Step 3: Реализовать `upload.js` и UI**

Поле файла + зона drag&drop; чтение файла с автоопределением кодировки; модалка-отчёт («✓ загружено: N персон, M семей» / список ошибок).

- [ ] **Step 4: Запустить — пройдут**

Run: `node --test rootlore/tests/upload.test.js` — Expected: PASS.

- [ ] **Step 5: Смоук: загрузка валидного и битого GEDCOM**

Проверить в браузере: валидный (`tree/export.ged`) отображается; битый (текст «hello») — отказ с отчётом.

- [ ] **Step 6: Commit**

```bash
git add rootlore/engine/upload.js rootlore/tests/upload.test.js rootlore/engine/main.js rootlore/engine/labels.js
git commit -m "feat(rootlore): загрузка GEDCOM с валидацией"
```

---

## Task 10: Миникарта, отсечение и упрощение, «Срез», статистика, режимы раскладки

**Files:**
- Create: `rootlore/engine/minimap.js`, `rootlore/engine/slice.js`, `rootlore/engine/stats.js`, `rootlore/tests/slice.test.js`, `rootlore/tests/stats.test.js`
- Modify: `rootlore/engine/render.js`, `rootlore/engine/main.js`, `rootlore/engine/layouts/ancestry.js`

**Interfaces:**
- Produces: `renderMinimap(svg, layout, viewport)`; `cull(layout, viewport) → visibleIds`; `lodFor(scale) → 'full'|'compact'|'dot'`; `aliveIn(model, year) → id[]`; `computeStats(model) → {persons, families, byGeneration, byStatus, bySurname, byPlace}`; режимы раскладки: `layoutAncestry(model, id, {mode:'hierarchy'|'radial', spread, linkLength})`.

- [ ] **Step 1: Тесты «Среза» и статистики (падающие)**

`slice.test.js`: `aliveIn(model, 1912)` включает родившихся до 1912 и умерших после; исключает умерших до и родившихся после; **пустые даты** не включаются (Review Focus #5).
`stats.test.js`: сумма `byStatus` = числу персон; `bySurname` считает пустые фамилии корректно; нет `NaN`.

- [ ] **Step 2: Запустить — упадут**

Run: `node --test rootlore/tests/slice.test.js rootlore/tests/stats.test.js` — Expected: FAIL.

- [ ] **Step 3: Реализовать модули и режимы**

Миникарта (обзор + рамка области), `cull`/`lodFor` в рендере, ползунок «Срез», панель статистики, переключатель Иерархия/Радиальная + регуляторы «разрядка»/«длина связей».

- [ ] **Step 4: Запустить — пройдут**

Run: `node --test rootlore/tests/slice.test.js rootlore/tests/stats.test.js` — Expected: PASS.

- [ ] **Step 5: Тест производительности (большое дерево)**

Сгенерировать ~5000 персон в тесте; `layoutAncestry` + `cull` завершаются < 2 с и без наложений; в браузере — плавный зум (Review Focus #4).

- [ ] **Step 6: Commit**

```bash
git add rootlore/engine rootlore/tests/slice.test.js rootlore/tests/stats.test.js
git commit -m "feat(rootlore): миникарта, culling/LOD, «Срез», статистика, режимы раскладки"
```

---

## Task 11: Полировка, тёмная тема, состояние в URL, доступность

**Files:**
- Modify: `rootlore/engine/theme.js`, `rootlore/engine/main.js`, `rootlore/engine/render.js`

**Interfaces:**
- Produces: `applyHash(state)` / `readHash() → {view, person, public, theme, filter}`; анимации (раскрытие узла, crossfade видов, `stroke-dashoffset`).

- [ ] **Step 1: Реализовать состояние в URL**

`#view=ancestry&person=I71&public=1&theme=dark` — при открытии ссылки состояние восстанавливается.

- [ ] **Step 2: Реализовать тёмную тему и анимации**

Переключатель темы; переходы 180–260 мс `ease-out`; анимация раскрытия/свёртки; `prefers-reduced-motion` — отключает анимации.

- [ ] **Step 3: Доступность**

Навигация с клавиатуры (`+/-`, стрелки, `Esc`, `/`), фокус-обводки, `aria-label` у кнопок и узлов.

- [ ] **Step 4: Смоук + скриншоты**

Проверить в браузере: все 7 видов, поиск, обе темы, публичный режим, состояние из URL; снять скриншоты ключевых экранов; 0 ошибок консоли.

- [ ] **Step 5: Commit**

```bash
git add rootlore/engine
git commit -m "feat(rootlore): тёмная тема, состояние в URL, анимации, доступность"
```

---

## Task 12: Скиллы и инструкции агентам, финальная проверка

**Files:**
- Create: `.cursor/skills/rootlore-engine/SKILL.md`, `.cursor/skills/rootlore-tests/SKILL.md`, `.cursor/skills/rootlore-gedcom/SKILL.md`, `.cursor/skills/rootlore-design/SKILL.md`
- Modify: `AGENTS.md`, `README.md`

**Interfaces:**
- Produces: правила для субагентов (структура, конвенции, сборка, тесты) и обновлённые README/AGENTS.

- [ ] **Step 1: Написать четыре скилла**

Содержимое — русское, имена — английские; каждый: когда применять, структура, примеры команд.

- [ ] **Step 2: Обновить `AGENTS.md` и `README.md`**

Раздел о `rootlore/`: структура, конвенции (англ. код / рус. комментарии / рус. интерфейс), сборка/тесты, «единственная свежая версия» для проекта.

- [ ] **Step 3: Финальная проверка**

Run: `npm run lint && npm run test && npm run build && python3 scripts/check_mixed_alphabet.py`
Expected: линт без ошибок; все тесты PASS; артефакт без внешних ссылок; чекер — OK.

- [ ] **Step 4: Браузерная приёмка**

Проверить чек-лист из спека (§1, критерии 1–5) и снять финальные скриншоты.

- [ ] **Step 5: Commit**

```bash
git add .cursor AGENTS.md README.md
git commit -m "docs(rootlore): скиллы для агентов и инструкции проекта"
```
