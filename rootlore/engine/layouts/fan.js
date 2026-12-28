'use strict';

/**
 * Вид «Веер предков» для «Корнеслова».
 *
 * Настоящая веерная диаграмма: фокус-персона — половина круга в центре
 * внизу, предки — кольцевые сектора полукруга `[0,180]°` (поколение —
 * своё кольцо). Отец занимает правую половину слота, мать — левую.
 * Раскладка возвращает геометрию секторов (`a0`,`a1`,`r0`,`r1`), а
 * `renderFan` рисует их одним SVG: сектора-пути и подписи вдоль дуги.
 * Обход защищён от циклов.
 * @module engine/layouts/fan
 */

import {SVG_NS} from '../render.js';

/** Ширина одного кольца (поколения), px. */
const FAN_RING = 64;
/** Число поколений предков по умолчанию. */
const FAN_GENERATIONS = 5;
/** Ограничение числа узлов (защита от гигантских деревьев). */
const FAN_LIMIT = 4000;

/**
 * Сравнивает идентификаторы по возрастанию (для детерминизма).
 * @param {string} a первый идентификатор
 * @param {string} b второй идентификатор
 * @return {number} результат сравнения
 */
function fanCompareId(a, b) {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/**
 * Вес пола для порядка родителей (отец идёт первым и садится
 * в правую половину слота: угол 0° — крайняя правая точка дуги).
 * @param {string} sex пол персоны
 * @return {number} вес: 0 — мужской, 1 — женский, 2 — иной
 */
function fanSexRank(sex) {
  if (sex === 'M') {
    return 0;
  }
  if (sex === 'F') {
    return 1;
  }
  return 2;
}

/**
 * Возвращает родителей персоны в порядке «отец, мать».
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {Array<string>} идентификаторы родителей
 */
function fanParents(model, id) {
  const ids = model.parents(id).slice();
  ids.sort((a, b) => {
    const left = model.person(a);
    const right = model.person(b);
    const rankA = left ? fanSexRank(left.sex) : 2;
    const rankB = right ? fanSexRank(right.sex) : 2;
    return rankA - rankB || fanCompareId(a, b);
  });
  return ids;
}

/**
 * Обходит предков в глубину, назначая каждому угловой слот.
 *
 * Слот задаётся долей полукруга `[start, end]`; персона садится в
 * середину, отец забирает правую половину, мать — левую. Повторно
 * встреченная персона (цикл) ветвь обрывает.
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @param {number} gen номер поколения (0 — фокус)
 * @param {number} maxGen предел поколений
 * @param {number} start левая граница слота (доля)
 * @param {number} end правая граница слота (доля)
 * @param {Object} state общее состояние обхода {seen, out}
 * @return {void}
 */
function fanWalk(model, id, gen, maxGen, start, end, state) {
  if (!id || gen > maxGen || state.seen.has(id) ||
      state.out.length >= FAN_LIMIT) {
    return;
  }
  state.seen.add(id);
  state.out.push({id: id, gen: gen, a0: 180 * start, a1: 180 * end});
  if (gen >= maxGen) {
    return;
  }
  const parents = fanParents(model, id);
  const mid = (start + end) / 2;
  if (parents.length > 0) {
    fanWalk(model, parents[0], gen + 1, maxGen, start, mid, state);
  }
  if (parents.length > 1) {
    fanWalk(model, parents[1], gen + 1, maxGen, mid, end, state);
  }
}

/**
 * Считает число персон в веере: сама персона и её предки до
 * `FAN_GENERATIONS` поколений (без повторений).
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {number} число персон в веере
 */
function fanCount(model, id) {
  const seen = new Set();
  const stack = [[id, 0]];
  while (stack.length > 0 && seen.size < FAN_LIMIT) {
    const pair = stack.pop();
    const current = pair[0];
    const gen = pair[1];
    if (!current || gen > FAN_GENERATIONS || seen.has(current)) {
      continue;
    }
    seen.add(current);
    for (const parent of model.parents(current)) {
      stack.push([parent, gen + 1]);
    }
  }
  return seen.size;
}

/**
 * Выбирает фокус для вида «Веер»: персону с самым большим числом
 * предков в пределах `FAN_GENERATIONS`. Нужен, когда фокус по
 * умолчанию (самый многопотомственный) — почти корень рода и веер из
 * него вырождается в одну-две карточки.
 *
 * При равенстве берётся старшая по году рождения, затем меньший id.
 * @param {Object} model модель дерева
 * @return {?string} идентификатор персоны или null
 */
export function pickFanFocus(model) {
  if (!model || !model.persons ||
      typeof model.persons.values !== 'function') {
    return null;
  }
  let best = null;
  let bestCount = -1;
  let bestYear = 0;
  for (const person of model.persons.values()) {
    const count = fanCount(model, person.id);
    const year = person.birth && person.birth.y ? person.birth.y : Infinity;
    const better = best === null || count > bestCount ||
      (count === bestCount && year < bestYear) ||
      (count === bestCount && year === bestYear && person.id < best.id);
    if (better) {
      best = person;
      bestCount = count;
      bestYear = year;
    }
  }
  return best ? best.id : null;
}

/**
 * Точка в координатах веера: угол в градусах (0 — вправо, 90 — вверх,
 * 180 — влево), радиус в px. Экранная ось Y направлена вниз.
 * @param {number} radius радиус, px
 * @param {number} deg угол, градусы
 * @return {Array<number>} пара [x, y]
 */
function fanPoint(radius, deg) {
  const rad = deg * Math.PI / 180;
  return [radius * Math.cos(rad), -radius * Math.sin(rad)];
}

/**
 * Прямоугольные границы сектора (для обзора, миникарты и отсечения).
 * @param {number} a0 начальный угол, градусы
 * @param {number} a1 конечный угол, градусы
 * @param {number} r0 внутренний радиус, px
 * @param {number} r1 внешний радиус, px
 * @return {Object} {x, y, w, h}
 */
function fanBox(a0, a1, r0, r1) {
  const pts = [fanPoint(r0, a0), fanPoint(r1, a0),
    fanPoint(r0, a1), fanPoint(r1, a1), fanPoint(r1, (a0 + a1) / 2)];
  if (r0 === 0) {
    pts.push([0, 0]);
  } else {
    pts.push(fanPoint(r0, (a0 + a1) / 2));
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return {x: minX, y: minY, w: maxX - minX, h: maxY - minY};
}

/**
 * Раскладывает вид «Веер»: предки фокус-персоны секторами полукруга.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} focusId идентификатор фокус-персоны
 * @param {Object=} options настройки: generations — число поколений
 *     предков (по умолчанию 5)
 * @return {Object} {nodes, edges}: узел — сектор с полями
 *     {id, depth, gen, a0, a1, r0, r1, x, y, w, h}
 */
export function layoutFan(model, focusId, options) {
  const source = options || {};
  const maxGen = typeof source.generations === 'number' ?
    source.generations : FAN_GENERATIONS;
  const focus = model.person(focusId);
  if (!focus) {
    return {nodes: [], edges: []};
  }
  const state = {seen: new Set(), out: []};
  fanWalk(model, focus.id, 0, maxGen, 0, 1, state);
  const nodes = [];
  for (const item of state.out) {
    const r0 = item.gen * FAN_RING;
    const r1 = (item.gen + 1) * FAN_RING;
    const box = fanBox(item.a0, item.a1, r0, r1);
    nodes.push({
      id: item.id,
      depth: -item.gen,
      gen: item.gen,
      a0: item.a0,
      a1: item.a1,
      r0: r0,
      r1: r1,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
    });
  }
  nodes.sort((a, b) => a.depth - b.depth || a.a0 - b.a0 ||
    fanCompareId(a.id, b.id));
  return {nodes: nodes, edges: []};
}

/**
 * Округляет координату до одного знака (компактный путь).
 * @param {number} value число
 * @return {string} строка числа
 */
function fanNum(value) {
  return String(Math.round(value * 10) / 10);
}

/**
 * Строит SVG-путь сектора.
 * @param {Object} node сектор раскладки
 * @return {string} атрибут `d`
 */
function fanSectorPath(node) {
  const p1 = fanPoint(node.r1, node.a0);
  const p2 = fanPoint(node.r1, node.a1);
  if (node.r0 <= 0.001) {
    return 'M 0 0 L ' + fanNum(p1[0]) + ' ' + fanNum(p1[1]) +
      ' A ' + node.r1 + ' ' + node.r1 + ' 0 0 0 ' +
      fanNum(p2[0]) + ' ' + fanNum(p2[1]) + ' Z';
  }
  const p3 = fanPoint(node.r0, node.a1);
  const p4 = fanPoint(node.r0, node.a0);
  return 'M ' + fanNum(p4[0]) + ' ' + fanNum(p4[1]) +
    ' L ' + fanNum(p1[0]) + ' ' + fanNum(p1[1]) +
    ' A ' + node.r1 + ' ' + node.r1 + ' 0 0 0 ' +
    fanNum(p2[0]) + ' ' + fanNum(p2[1]) +
    ' L ' + fanNum(p3[0]) + ' ' + fanNum(p3[1]) +
    ' A ' + node.r0 + ' ' + node.r0 + ' 0 0 1 ' +
    fanNum(p4[0]) + ' ' + fanNum(p4[1]) + ' Z';
}

/**
 * Подбирает угол поворота подписи вдоль дуги (чтобы текст читался).
 * @param {number} mid средний угол сектора, градусы
 * @return {number} угол поворота текста, градусы
 */
function fanLabelAngle(mid) {
  let angle = (270 - mid + 360) % 360;
  if (angle > 90 && angle <= 270) {
    angle -= 180;
  } else if (angle > 270) {
    angle -= 360;
  }
  return angle;
}

/**
 * Короткая подпись сектора: имя, обрезанное под ширину поколения.
 * @param {string} name полное имя персоны
 * @param {number} gen номер поколения
 * @return {string} подпись
 */
function fanShortLabel(name, gen) {
  const limit = gen <= 1 ? 18 : gen === 2 ? 13 : gen === 3 ? 10 :
    gen === 4 ? 7 : 5;
  const text = String(name || '').trim();
  if (text.length <= limit) {
    return text;
  }
  return text.slice(0, limit - 1) + '…';
}

/**
 * Рисует веер: одним SVG (сектора-пути и подписи вдоль дуги).
 * Сектор несёт класс `node` и `data-id` — на нём работают выбор,
 * фильтры и отсечение, как у обычных узлов.
 * @param {Element} container контейнер-вьюпорт
 * @param {Object} layout результат layoutFan
 * @param {Object} theme токены темы (не используется: цвета в CSS)
 * @param {Object} handlers {onNodeClick(id)}
 * @param {Function=} describe(id) → {name, years, status}
 * @return {Object} {minX, minY, maxX, maxY, width, height}
 */
export function renderFan(container, layout, theme, handlers, describe) {
  const nodes = layout && Array.isArray(layout.nodes) ? layout.nodes : [];
  if (container) {
    container.textContent = '';
  }
  if (nodes.length === 0) {
    return {minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0};
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + node.w);
    maxY = Math.max(maxY, node.y + node.h);
  }
  const width = Math.max(maxX - minX, 1);
  const height = Math.max(maxY - minY, 1);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'fan-layer');
  svg.setAttribute('width', fanNum(width));
  svg.setAttribute('height', fanNum(height));
  svg.setAttribute('viewBox', fanNum(minX) + ' ' + fanNum(minY) + ' ' +
    fanNum(width) + ' ' + fanNum(height));
  svg.style.left = fanNum(minX) + 'px';
  svg.style.top = fanNum(minY) + 'px';
  for (const node of nodes) {
    const info = describe ? describe(node.id) : {};
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', fanSectorPath(node));
    path.setAttribute('class', 'fan-node node');
    path.setAttribute('data-id', node.id);
    path.setAttribute('data-gen', String(node.gen));
    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    const label = fanShortLabel(info.name || node.id, node.gen);
    path.setAttribute('aria-label', (info.name || node.id) +
        (info.years ? ', ' + info.years : ''));
    /**
     * Открывает персону сектора (клик и клавиатура).
     * @return {void}
     */
    const activate = () => {
      if (handlers && typeof handlers.onNodeClick === 'function') {
        handlers.onNodeClick(node.id);
      }
    };
    path.addEventListener('click', activate);
    path.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate();
      }
    });
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = info.name || node.id;
    path.appendChild(title);
    svg.appendChild(path);
    const mid = (node.a0 + node.a1) / 2;
    const rm = node.gen === 0 ? node.r1 * 0.45 : (node.r0 + node.r1) / 2;
    const pos = fanPoint(rm, mid);
    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('class', 'fan-label');
    text.setAttribute('x', fanNum(pos[0]));
    text.setAttribute('y', fanNum(pos[1]));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('data-gen', String(node.gen));
    text.setAttribute('transform', 'rotate(' +
        fanNum(node.gen === 0 ? 0 : fanLabelAngle(mid)) + ' ' +
        fanNum(pos[0]) + ' ' + fanNum(pos[1]) + ')');
    text.textContent = label;
    svg.appendChild(text);
  }
  if (container) {
    container.appendChild(svg);
  }
  return {minX: minX, minY: minY, maxX: maxX, maxY: maxY,
    width: width, height: height};
}
