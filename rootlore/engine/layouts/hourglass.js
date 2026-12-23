'use strict';

/**
 * Раскладка вида «Часы» для «Корнеслов».
 *
 * Фокус-персона стоит в центре: предки поднимаются уровнями вверх
 * (глубина отрицательная, `y` меньше), потомки опускаются вниз
 * (глубина положительная, `y` больше). Каждое поколение занимает свою
 * горизонтальную полосу; внутри полосы карточки разнесены с зазором,
 * а полосы отстоят друг от друга на высоту больше карточки, поэтому
 * прямоугольники узлов не накладываются. Супруги стоят на полосе
 * персоны. Обход защищён от циклов множеством посещённых, результат
 * детерминирован. Функция чистая: работает только с моделью.
 * @module engine/layouts/hourglass
 */

/** Ширина карточки персоны, px. */
const HG_CARD_WIDTH = 176;
/** Высота карточки персоны, px. */
const HG_CARD_HEIGHT = 72;
/** Вертикальный шаг между поколениями, px (больше высоты карточки). */
const HG_ROW_HEIGHT = 150;
/** Горизонтальный зазор между карточками одной полосы, px. */
const HG_GAP = 40;
/** Ограничение глубины по умолчанию: без ограничения. */
const HG_DEPTH = Infinity;
/** Ограничение числа узлов по умолчанию (защита от гигантских деревьев). */
const HG_LIMIT = 4000;
/** Минимальная «разрядка» (множитель горизонтального зазора). */
const HG_MIN_SPREAD = 0.4;
/** Максимальная «разрядка». */
const HG_MAX_SPREAD = 3;
/** Минимальная «длина связей» (множитель вертикального шага). */
const HG_MIN_LINK = 0.5;
/** Максимальная «длина связей». */
const HG_MAX_LINK = 3;

/**
 * Приводит числовой параметр раскладки к допустимому диапазону.
 * @param {*} value значение из настроек
 * @param {number} fallback значение по умолчанию
 * @param {number} min нижняя граница
 * @param {number} max верхняя граница
 * @return {number} ограниченное число
 */
function hgNumber(value, fallback, min, max) {
  const number = typeof value === 'number' && Number.isFinite(value) ?
    value : fallback;
  return Math.max(min, Math.min(max, number));
}

/**
 * Сравнивает идентификаторы по возрастанию (для детерминизма).
 * @param {string} a первый идентификатор
 * @param {string} b второй идентификатор
 * @return {number} результат сравнения
 */
function hgCompareId(a, b) {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/**
 * Возвращает год рождения персоны (бесконечность, если он неизвестен).
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {number} год рождения или Infinity
 */
function hgBirthYear(model, id) {
  const person = model.person(id);
  if (person && person.birth && person.birth.y) {
    return person.birth.y;
  }
  return Infinity;
}

/**
 * Сортирует идентификаторы по году рождения и id.
 * @param {Object} model модель дерева
 * @param {Array<string>} ids идентификаторы
 * @return {Array<string>} новый отсортированный список
 */
function hgOrderIds(model, ids) {
  return ids.slice().sort((a, b) =>
    hgBirthYear(model, a) - hgBirthYear(model, b) || hgCompareId(a, b));
}

/**
 * Собирает соседей одной полосы: родителей (вверх) или детей (вниз).
 *
 * Вместе с каждым родственником в полосу попадают его супруги, чтобы
 * пара стояла рядом. Повторно встреченные персоны (в том числе по
 * циклу) отбрасываются множеством `seen`.
 * @param {Object} model модель дерева
 * @param {Array<string>} frontier персоны предыдущей полосы
 * @param {boolean} up true — подниматься к предкам, false — к потомкам
 * @param {Set<string>} seen множество уже размещённых персон
 * @return {Array<string>} персоны новой полосы
 */
function hgNeighbors(model, frontier, up, seen) {
  const out = [];
  const add = (id) => {
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  };
  for (const id of frontier) {
    const list = up ? model.parents(id) : model.children(id);
    for (const relative of list.slice().sort(hgCompareId)) {
      add(relative);
      for (const spouse of model.spouses(relative).slice().sort(hgCompareId)) {
        add(spouse);
      }
    }
  }
  return out;
}

/**
 * Собирает полосы поколений от фокуса вверх и вниз.
 * @param {Object} model модель дерева
 * @param {string} focusId идентификатор фокус-персоны
 * @param {Object} options настройки {depth, limit}
 * @return {Array<Object>} полосы [{depth, ids}]
 */
function hgLevels(model, focusId, options) {
  const seen = new Set([focusId]);
  const center = [focusId];
  for (const spouse of model.spouses(focusId).slice().sort(hgCompareId)) {
    if (!seen.has(spouse)) {
      seen.add(spouse);
      center.push(spouse);
    }
  }
  const levels = [{depth: 0, ids: hgOrderIds(model, center)}];
  const grow = (up) => {
    let frontier = center;
    for (let depth = 1; depth <= options.depth; depth += 1) {
      if (seen.size > options.limit) {
        break;
      }
      const next = hgNeighbors(model, frontier, up, seen);
      if (next.length === 0) {
        break;
      }
      levels.push({depth: up ? -depth : depth, ids: hgOrderIds(model, next)});
      frontier = next;
    }
  };
  grow(true);
  grow(false);
  return levels;
}

/**
 * Собирает связи раскладки: родительские и супружеские.
 * @param {Object} model модель дерева
 * @param {Map<string, Object>} places размещения персон (id → узел)
 * @return {Array<Object>} список связей {from, to, kind}
 */
function hgEdges(model, places) {
  const edges = [];
  const seen = new Set();
  const push = (from, to, kind) => {
    const key = from + '|' + to + '|' + kind;
    if (from === to || seen.has(key)) {
      return;
    }
    seen.add(key);
    edges.push({from: from, to: to, kind: kind});
  };
  const ids = Array.from(places.keys()).sort(hgCompareId);
  for (const id of ids) {
    for (const parent of model.parents(id).slice().sort(hgCompareId)) {
      if (places.has(parent)) {
        push(parent, id, 'parent');
      }
    }
    for (const child of model.children(id).slice().sort(hgCompareId)) {
      if (places.has(child)) {
        push(id, child, 'parent');
      }
    }
    for (const spouse of model.spouses(id).slice().sort(hgCompareId)) {
      const inside = places.has(spouse) &&
        places.get(id).depth === places.get(spouse).depth;
      if (inside && hgCompareId(id, spouse) < 0) {
        push(id, spouse, 'spouse');
      }
    }
  }
  return edges;
}

/**
 * Раскладывает вид «Часы» вокруг фокус-персоны.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} focusId идентификатор фокус-персоны
 * @param {Object=} options настройки: depth — предел поколений, limit —
 *     предел числа узлов
 * @return {Object} {nodes, edges} — координаты узлов и связи
 */
export function layoutHourglass(model, focusId, options) {
  const source = options || {};
  const settings = {
    depth: typeof source.depth === 'number' ? source.depth : HG_DEPTH,
    limit: typeof source.limit === 'number' ? source.limit : HG_LIMIT,
    gap: HG_GAP * hgNumber(source.spread, 1, HG_MIN_SPREAD, HG_MAX_SPREAD),
    row: HG_ROW_HEIGHT *
      hgNumber(source.linkLength, 1, HG_MIN_LINK, HG_MAX_LINK),
  };
  const focus = model.person(focusId);
  if (!focus) {
    return {nodes: [], edges: []};
  }
  const levels = hgLevels(model, focus.id, settings);
  const nodes = [];
  const places = new Map();
  for (const level of levels) {
    const count = level.ids.length;
    const total = count * HG_CARD_WIDTH +
      Math.max(0, count - 1) * settings.gap;
    let cursor = -total / 2;
    for (const id of level.ids) {
      const node = {
        id: id,
        x: cursor,
        y: level.depth * settings.row,
        w: HG_CARD_WIDTH,
        h: HG_CARD_HEIGHT,
        depth: level.depth,
      };
      cursor += HG_CARD_WIDTH + settings.gap;
      places.set(id, node);
      nodes.push(node);
    }
  }
  nodes.sort((a, b) => a.depth - b.depth || a.x - b.x ||
    hgCompareId(a.id, b.id));
  return {nodes: nodes, edges: hgEdges(model, places)};
}
