'use strict';

/**
 * Раскладка вида «Веер» для «Корнеслов».
 *
 * Показывает только предков: фокус-персона стоит внизу по центру,
 * поколения предков ложатся концентрическими дугами полукруга — угол
 * каждой карточки лежит в пределах `[0,180]°`, подписи идут вдоль
 * дуги. Отец всегда занимает правую половину слота, мать — левую,
 * поэтому раскладка детерминирована. Радиус кольца подбирается так,
 * что соседние карточки любого поколения отстоят не меньше диагонали
 * карточки — этого достаточно, чтобы прямоугольники не накладывались
 * при любой ориентации. Обход защищён от циклов.
 * @module engine/layouts/fan
 */

/** Ширина карточки, px. */
const FAN_CARD_WIDTH = 176;
/** Высота карточки, px (хватает на две строки имени и годы). */
const FAN_CARD_HEIGHT = 72;
/** Число поколений предков по умолчанию. */
const FAN_GENERATIONS = 5;
/** Минимальный шаг между кольцами (радиус поколения), px. */
const FAN_MIN_RING = 210;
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
 * Возвращает вес пола для порядка родителей (отец идёт первым и садится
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
 * Подбирает радиус кольца, при котором карточки не накладываются.
 *
 * Хорда между соседними слотами самого глубокого поколения должна
 * быть не меньше диагонали карточки (достаточное условие отсутствия
 * наложения двух прямоугольников любой ориентации).
 * @param {number} deepest номер самого глубокого размещённого поколения
 * @return {number} радиус кольца, px
 */
function fanRing(deepest) {
  const diagonal = Math.sqrt(FAN_CARD_WIDTH * FAN_CARD_WIDTH +
    FAN_CARD_HEIGHT * FAN_CARD_HEIGHT);
  const gens = deepest > 0 ? deepest : 1;
  const factor = gens * Math.PI / Math.pow(2, gens);
  const need = factor > 0 ? diagonal / factor : FAN_MIN_RING;
  return Math.max(FAN_MIN_RING, need * 1.15);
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
  state.out.push({id: id, gen: gen, angle: 180 * (start + end) / 2});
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
 * Раскладывает вид «Веер»: предки фокус-персоны по полукругу.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} focusId идентификатор фокус-персоны
 * @param {Object=} options настройки: generations — число поколений
 *     предков (по умолчанию 5)
 * @return {Object} {nodes, edges} — координаты узлов и связи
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
  let deepest = 0;
  for (const item of state.out) {
    if (item.gen > deepest) {
      deepest = item.gen;
    }
  }
  const ring = fanRing(deepest);
  const nodes = [];
  const places = new Map();
  for (const item of state.out) {
    let cx = 0;
    let cy = 0;
    if (item.gen > 0) {
      const radius = item.gen * ring;
      const angle = item.angle * Math.PI / 180;
      cx = radius * Math.cos(angle);
      cy = -radius * Math.sin(angle);
    }
    const node = {
      id: item.id,
      x: cx - FAN_CARD_WIDTH / 2,
      y: cy - FAN_CARD_HEIGHT / 2,
      w: FAN_CARD_WIDTH,
      h: FAN_CARD_HEIGHT,
      depth: -item.gen,
    };
    nodes.push(node);
    places.set(item.id, node);
  }
  const edges = [];
  const seenEdge = new Set();
  for (const item of state.out) {
    for (const parent of fanParents(model, item.id)) {
      if (places.has(parent)) {
        const key = parent + '|' + item.id;
        if (!seenEdge.has(key)) {
          seenEdge.add(key);
          edges.push({from: parent, to: item.id, kind: 'parent'});
        }
      }
    }
  }
  nodes.sort((a, b) => a.depth - b.depth || a.x - b.x ||
    fanCompareId(a.id, b.id));
  return {nodes: nodes, edges: edges};
}
