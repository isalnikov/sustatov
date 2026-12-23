'use strict';

/**
 * Раскладка вида «Потомки» для «Корнеслов».
 *
 * Дерево строится вниз от фокус-персоны: глубина растёт сверху вниз,
 * `y` потомков больше. Супруги стоят рядом и служат опорой для общих
 * детей, дети упорядочены по году рождения. Алгоритм — «аккуратное
 * дерево»: снизу вверх считается ширина поддерева, сверху вниз
 * раздаются полосы, поэтому узлы одного уровня не пересекаются, а
 * уровни разнесены больше высоты карточки. Обход защищён от циклов,
 * результат детерминирован. Функция чистая.
 * @module engine/layouts/descendants
 */

/** Ширина карточки персоны, px. */
const DSC_CARD_WIDTH = 176;
/** Высота карточки персоны, px. */
const DSC_CARD_HEIGHT = 72;
/** Горизонтальный зазор между супругами в юните, px. */
const DSC_SPOUSE_GAP = 28;
/** Зазор между соседними ветвями, px. */
const DSC_BRANCH_GAP = 44;
/** Вертикальный шаг между поколениями, px (больше высоты карточки). */
const DSC_ROW_HEIGHT = 150;
/** Ограничение глубины по умолчанию: без ограничения. */
const DSC_DEPTH = Infinity;
/** Ограничение числа узлов (защита от гигантских деревьев). */
const DSC_LIMIT = 4000;

/**
 * Сравнивает идентификаторы по возрастанию (для детерминизма).
 * @param {string} a первый идентификатор
 * @param {string} b второй идентификатор
 * @return {number} результат сравнения
 */
function dscCompareId(a, b) {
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
function dscBirthYear(model, id) {
  const person = model.person(id);
  if (person && person.birth && person.birth.y) {
    return person.birth.y;
  }
  return Infinity;
}

/**
 * Возвращает детей персоны, упорядоченных по году рождения и id.
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {Array<string>} идентификаторы детей
 */
function dscOrderedChildren(model, id) {
  return model.children(id).slice().sort((a, b) =>
    dscBirthYear(model, a) - dscBirthYear(model, b) || dscCompareId(a, b));
}

/**
 * Строит узел дерева потомков (сверху вниз по поколениям).
 * @param {Object} model модель дерева
 * @param {Array<string>} members состав юнита (персона и супруги)
 * @param {number} depth уровень (0 — фокус, положительный — вниз)
 * @param {Object} state общее состояние обхода {seen, options}
 * @return {Object} узел дерева раскладки
 */
function dscBuildNode(model, members, depth, state) {
  const node = {members: members.slice(), depth: depth, children: []};
  if (depth >= state.options.depth) {
    return node;
  }
  const units = [];
  for (const member of members) {
    for (const child of dscOrderedChildren(model, member)) {
      if (state.seen.has(child)) {
        continue;
      }
      state.seen.add(child);
      const unit = [child];
      for (const spouse of model.spouses(child).slice().sort(dscCompareId)) {
        if (!state.seen.has(spouse)) {
          state.seen.add(spouse);
          unit.push(spouse);
        }
      }
      units.push(unit);
    }
  }
  units.sort((a, b) => dscBirthYear(model, a[0]) - dscBirthYear(model, b[0]) ||
    dscCompareId(a[0], b[0]));
  if (state.seen.size > state.options.limit) {
    return node;
  }
  for (const unit of units) {
    node.children.push(dscBuildNode(model, unit, depth + 1, state));
  }
  return node;
}

/**
 * Считает ширину юнита (карточки супругов и зазоры между ними).
 * @param {Object} node узел дерева раскладки
 * @return {number} ширина юнита, px
 */
function dscUnitWidth(node) {
  const count = node.members.length;
  return count * DSC_CARD_WIDTH + (count - 1) * DSC_SPOUSE_GAP;
}

/**
 * Считает ширину поддерева снизу вверх и раскладывает юниты.
 * @param {Object} node узел дерева раскладки
 * @return {number} ширина поддерева, px
 */
function dscMeasure(node) {
  const own = dscUnitWidth(node);
  if (node.children.length === 0) {
    node.subtree = own;
    return own;
  }
  let total = 0;
  node.children.forEach((child, index) => {
    if (index > 0) {
      total += DSC_BRANCH_GAP;
    }
    total += dscMeasure(child);
  });
  node.subtree = Math.max(own, total);
  return node.subtree;
}

/**
 * Раздаёт узлам горизонтальные позиции сверху вниз.
 * @param {Object} node узел дерева раскладки
 * @param {number} left левая граница полосы поддерева
 * @param {Map<string, Object>} out карта размещений id → {cx, depth}
 * @return {void}
 */
function dscAssign(node, left, out) {
  const center = left + node.subtree / 2;
  const own = dscUnitWidth(node);
  let cursor = center - own / 2;
  for (const id of node.members) {
    if (!out.has(id)) {
      out.set(id, {id: id, cx: cursor + DSC_CARD_WIDTH / 2, depth: node.depth});
    }
    cursor += DSC_CARD_WIDTH + DSC_SPOUSE_GAP;
  }
  if (node.children.length === 0) {
    return;
  }
  let total = 0;
  node.children.forEach((child, index) => {
    if (index > 0) {
      total += DSC_BRANCH_GAP;
    }
    total += child.subtree;
  });
  let next = center - total / 2;
  for (const child of node.children) {
    dscAssign(child, next, out);
    next += child.subtree + DSC_BRANCH_GAP;
  }
}

/**
 * Собирает все юниты дерева (для последующего разбора связей).
 * @param {Object} node корень дерева раскладки
 * @param {Array<Array<string>>} out накопитель юнитов
 * @return {Array<Array<string>>} список юнитов
 */
function dscCollectUnits(node, out) {
  out.push(node.members);
  for (const child of node.children) {
    dscCollectUnits(child, out);
  }
  return out;
}

/**
 * Собирает связи раскладки: супружеские и родительские.
 * @param {Object} model модель дерева
 * @param {Map<string, Object>} placements размещения персон
 * @param {Array<Array<string>>} units все юниты
 * @return {Array<Object>} список связей {from, to, kind}
 */
function dscCollectEdges(model, placements, units) {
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
  for (const unit of units) {
    for (let i = 1; i < unit.length; i += 1) {
      push(unit[0], unit[i], 'spouse');
    }
  }
  const ids = Array.from(placements.keys()).sort(dscCompareId);
  for (const id of ids) {
    for (const parent of model.parents(id).slice().sort(dscCompareId)) {
      if (placements.has(parent)) {
        push(parent, id, 'parent');
      }
    }
  }
  return edges;
}

/**
 * Складывает юниты дерева потомков в единую раскладку сцены.
 * @param {Object} model модель дерева
 * @param {Object} root корень дерева потомков
 * @return {Object} {nodes, edges}
 */
function dscCompose(model, root) {
  dscMeasure(root);
  const placements = new Map();
  dscAssign(root, -root.subtree / 2, placements);
  const units = dscCollectUnits(root, []);
  const nodes = [];
  for (const placement of placements.values()) {
    nodes.push({
      id: placement.id,
      x: placement.cx - DSC_CARD_WIDTH / 2,
      y: placement.depth * DSC_ROW_HEIGHT,
      w: DSC_CARD_WIDTH,
      h: DSC_CARD_HEIGHT,
      depth: placement.depth,
    });
  }
  nodes.sort((a, b) => a.depth - b.depth || a.x - b.x ||
    dscCompareId(a.id, b.id));
  return {nodes: nodes, edges: dscCollectEdges(model, placements, units)};
}

/**
 * Раскладывает вид «Потомки» вниз от фокус-персоны.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} focusId идентификатор фокус-персоны
 * @param {Object=} options настройки: depth — предел поколений, limit —
 *     предел числа узлов
 * @return {Object} {nodes, edges} — координаты узлов и связи
 */
export function layoutDescendants(model, focusId, options) {
  const source = options || {};
  const settings = {
    depth: typeof source.depth === 'number' ? source.depth : DSC_DEPTH,
    limit: typeof source.limit === 'number' ? source.limit : DSC_LIMIT,
  };
  const focus = model.person(focusId);
  if (!focus) {
    return {nodes: [], edges: []};
  }
  const state = {seen: new Set([focus.id]), options: settings};
  const members = [focus.id];
  for (const spouse of model.spouses(focus.id).slice().sort(dscCompareId)) {
    if (!state.seen.has(spouse)) {
      state.seen.add(spouse);
      members.push(spouse);
    }
  }
  const root = dscBuildNode(model, members, 0, state);
  return dscCompose(model, root);
}
