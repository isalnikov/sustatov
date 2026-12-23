'use strict';

/**
 * Раскладка вида «Родословная» для «Корнеслов».
 *
 * Фокус-персона ставится в центр: предки уходят уровнями вверх,
 * потомки — вниз, супруги стоят рядом с персоной, дети — под парой
 * и упорядочены по году рождения. Функция чистая: работает только с
 * моделью и возвращает координаты, никакого DOM.
 *
 * Алгоритм — «аккуратное дерево» (tidy tree): снизу вверх считаем
 * ширину поддерева (юнита), сверху вниз раздаём полосы. Полосы узлов
 * одного уровня не пересекаются, а уровни разнесены по вертикали
 * больше высоты карточки, поэтому прямоугольники узлов не накладываются.
 *
 * Дерево предков и дерево потомков строятся отдельно и оба
 * центрируются на фокусе; пересечений между ними нет, так как они
 * занимают разные уровни.
 * @module engine/layouts/ancestry
 */

/** Ширина карточки персоны, px. */
const CARD_WIDTH = 176;
/** Высота карточки персоны, px (хватает на две строки имени и годы). */
const CARD_HEIGHT = 72;
/** Горизонтальный зазор между супругами в юните, px. */
const SPOUSE_GAP = 28;
/** Зазор между соседними ветвями, px. */
const BRANCH_GAP = 44;
/** Вертикальный шаг между поколениями, px (больше высоты карточки). */
const ROW_HEIGHT = 150;
/** Ограничение глубины по умолчанию: без ограничения. */
const DEFAULT_DEPTH = Infinity;
/** Ограничение числа узлов по умолчанию (защита от гигантских деревьев). */
const DEFAULT_LIMIT = 4000;
/** Минимальная «разрядка» (множитель горизонтальных зазоров). */
const MIN_SPREAD = 0.4;
/** Максимальная «разрядка». */
const MAX_SPREAD = 3;
/** Минимальная «длина связей» (множитель вертикального шага). */
const MIN_LINK = 0.5;
/** Максимальная «длина связей». */
const MAX_LINK = 3;
/** Базовое расстояние между кольцами в радиальном режиме, px. */
const RADIAL_STEP = 260;

/**
 * Приводит числовой параметр раскладки к допустимому диапазону.
 * @param {*} value значение из настроек
 * @param {number} fallback значение по умолчанию
 * @param {number} min нижняя граница
 * @param {number} max верхняя граница
 * @return {number} ограниченное число
 */
function ancNumber(value, fallback, min, max) {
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
function compareId(a, b) {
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
function birthYear(model, id) {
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
function orderedChildren(model, id) {
  const list = model.children(id).slice();
  list.sort((a, b) => birthYear(model, a) - birthYear(model, b) ||
    compareId(a, b));
  return list;
}

/**
 * Группирует идентификаторы в юниты «персона + супруг(и)».
 *
 * Супруги, попавшие в один список, объединяются в один юнит, чтобы
 * стоять рядом и служить опорой для общих детей. Порядок юнитов и
 * порядок внутри юнита детерминированы (по отсортированным id).
 * @param {Object} model модель дерева
 * @param {Array<string>} ids идентификаторы (уже отсортированные)
 * @return {Array<Array<string>>} список юнитов
 */
function groupUnits(model, ids) {
  const used = new Set();
  const units = [];
  for (const id of ids) {
    if (used.has(id)) {
      continue;
    }
    used.add(id);
    const members = [id];
    const partners = model.spouses(id).slice().sort(compareId);
    for (const partner of partners) {
      if (ids.indexOf(partner) !== -1 && !used.has(partner)) {
        used.add(partner);
        members.push(partner);
      }
    }
    units.push(members);
  }
  return units;
}

/**
 * Строит узел дерева предков (снизу вверх по поколениям).
 *
 * Ветвь обрывается на непосещённых ранее персонах, при достижении
 * предела глубины, при исчерпании бюджета узлов и при циклах.
 * @param {Object} model модель дерева
 * @param {Array<string>} members состав юнита (персона и супруги)
 * @param {number} depth уровень (0 — фокус, отрицательный — вверх)
 * @param {Object} state общее состояние обхода (seen, options)
 * @return {Object} узел дерева раскладки
 */
function ancestorNode(model, members, depth, state) {
  const node = {members: members.slice(), depth: depth, children: []};
  if (depth <= -state.options.depth) {
    return node;
  }
  const parents = [];
  for (const member of members) {
    for (const parent of model.parents(member)) {
      if (!state.seen.has(parent) && parents.indexOf(parent) === -1) {
        parents.push(parent);
      }
    }
  }
  parents.sort(compareId);
  for (const parent of parents) {
    state.seen.add(parent);
  }
  if (state.seen.size > state.options.limit) {
    return node;
  }
  for (const unit of groupUnits(model, parents)) {
    node.children.push(ancestorNode(model, unit, depth - 1, state));
  }
  return node;
}

/**
 * Строит узел дерева потомков (сверху вниз по поколениям).
 * @param {Object} model модель дерева
 * @param {Array<string>} members состав юнита (персона и супруги)
 * @param {number} depth уровень (0 — фокус, положительный — вниз)
 * @param {Object} state общее состояние обхода (seen, options)
 * @return {Object} узел дерева раскладки
 */
function descendantNode(model, members, depth, state) {
  const node = {members: members.slice(), depth: depth, children: []};
  if (depth >= state.options.depth) {
    return node;
  }
  const children = [];
  for (const member of members) {
    for (const child of orderedChildren(model, member)) {
      if (!state.seen.has(child) && children.indexOf(child) === -1) {
        children.push(child);
      }
    }
  }
  children.sort((a, b) => birthYear(model, a) - birthYear(model, b) ||
    compareId(a, b));
  const units = [];
  for (const child of children) {
    if (state.seen.has(child)) {
      continue;
    }
    state.seen.add(child);
    const unit = [child];
    for (const partner of model.spouses(child).slice().sort(compareId)) {
      if (!state.seen.has(partner)) {
        state.seen.add(partner);
        unit.push(partner);
      }
    }
    units.push(unit);
  }
  if (state.seen.size > state.options.limit) {
    return node;
  }
  for (const unit of units) {
    node.children.push(descendantNode(model, unit, depth + 1, state));
  }
  return node;
}

/**
 * Считает ширину юнита (карточки супругов и зазоры между ними).
 * @param {Object} node узел дерева раскладки
 * @param {Object} settings настройки раскладки (spouseGap)
 * @return {number} ширина юнита, px
 */
function unitWidth(node, settings) {
  const count = node.members.length;
  return count * CARD_WIDTH + (count - 1) * settings.spouseGap;
}

/**
 * Считает ширину поддерева снизу вверх и раскладывает юниты.
 * @param {Object} node узел дерева раскладки
 * @param {Object} settings настройки раскладки (branchGap)
 * @return {number} ширина поддерева, px
 */
function measure(node, settings) {
  const own = unitWidth(node, settings);
  if (node.children.length === 0) {
    node.subtree = own;
    return own;
  }
  let total = 0;
  node.children.forEach((child, index) => {
    if (index > 0) {
      total += settings.branchGap;
    }
    total += measure(child, settings);
  });
  node.subtree = Math.max(own, total);
  return node.subtree;
}

/**
 * Раздаёт узлам горизонтальные позиции сверху вниз.
 *
 * Дети центрируются под родительским юнитом, ветви не пересекаются.
 * В `out` попадает первое (устойчивое) размещение персоны, поэтому
 * общий фокус двух деревьев не дублируется.
 * @param {Object} node узел дерева раскладки
 * @param {number} left левая граница полосы поддерева
 * @param {Map<string, Object>} out карта размещений id → {cx, depth}
 * @param {Object} settings настройки раскладки (spouseGap, branchGap)
 * @return {void}
 */
function assign(node, left, out, settings) {
  const center = left + node.subtree / 2;
  const own = unitWidth(node, settings);
  let cursor = center - own / 2;
  for (const id of node.members) {
    if (!out.has(id)) {
      out.set(id, {id: id, cx: cursor + CARD_WIDTH / 2, depth: node.depth});
    }
    cursor += CARD_WIDTH + settings.spouseGap;
  }
  if (node.children.length === 0) {
    return;
  }
  let total = 0;
  node.children.forEach((child, index) => {
    if (index > 0) {
      total += settings.branchGap;
    }
    total += child.subtree;
  });
  let next = center - total / 2;
  for (const child of node.children) {
    assign(child, next, out, settings);
    next += child.subtree + settings.branchGap;
  }
}

/**
 * Собирает связи раскладки: супружеские и родительские.
 * @param {Object} model модель дерева
 * @param {Map<string, Object>} placements размещения персон
 * @param {Array<Array<string>>} units все юниты (для супружеских связей)
 * @return {Array<Object>} список связей {from, to, kind}
 */
function collectEdges(model, placements, units) {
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
  const ids = Array.from(placements.keys()).sort(compareId);
  for (const id of ids) {
    for (const parent of model.parents(id).slice().sort(compareId)) {
      if (placements.has(parent)) {
        push(parent, id, 'parent');
      }
    }
  }
  return edges;
}

/**
 * Собирает все юниты дерева (для последующего разбора связей).
 * @param {Object} node корень дерева раскладки
 * @param {Array<Array<string>>} out накопитель юнитов
 * @return {Array<Array<string>>} список юнитов
 */
function collectUnits(node, out) {
  out.push(node.members);
  for (const child of node.children) {
    collectUnits(child, out);
  }
  return out;
}

/**
 * Складывает предков и потомков в единую раскладку «иерархия».
 * @param {Object} model модель дерева
 * @param {Object} ancestorRoot корень дерева предков
 * @param {Object} descendantRoot корень дерева потомков
 * @param {Object} settings настройки раскладки
 * @return {Object} {nodes, edges}
 */
function compose(model, ancestorRoot, descendantRoot, settings) {
  measure(ancestorRoot, settings);
  measure(descendantRoot, settings);
  const placements = new Map();
  assign(ancestorRoot, -ancestorRoot.subtree / 2, placements, settings);
  assign(descendantRoot, -descendantRoot.subtree / 2, placements, settings);
  const units = collectUnits(ancestorRoot, collectUnits(descendantRoot, []));
  const nodes = [];
  for (const placement of placements.values()) {
    nodes.push({
      id: placement.id,
      x: placement.cx - CARD_WIDTH / 2,
      y: placement.depth * settings.rowHeight,
      w: CARD_WIDTH,
      h: CARD_HEIGHT,
      depth: placement.depth,
    });
  }
  nodes.sort((a, b) => a.depth - b.depth || a.x - b.x ||
    compareId(a.id, b.id));
  return {nodes: nodes, edges: collectEdges(model, placements, units)};
}

/**
 * Обходит дерево раскладки, собирая персон по уровням (поколениям).
 *
 * Повторно встреченные персоны (общий фокус двух деревьев, циклы)
 * попадают в уровень только один раз.
 * @param {Object} node узел дерева раскладки
 * @param {Map<number, Array<string>>} levels уровни «глубина → id»
 * @param {Set<string>} seen множество уже собранных персон
 * @return {Map<number, Array<string>>} карта уровней
 */
function collectLevels(node, levels, seen) {
  let list = levels.get(node.depth);
  if (!list) {
    list = [];
    levels.set(node.depth, list);
  }
  for (const id of node.members) {
    if (!seen.has(id)) {
      seen.add(id);
      list.push(id);
    }
  }
  for (const child of node.children) {
    collectLevels(child, levels, seen);
  }
  return levels;
}

/**
 * Складывает предков и потомков в радиальную раскладку «кольцами».
 *
 * Фокус и супруги стоят в центре, каждое поколение ложится на своё
 * кольцо: предки — по верхней полуокружности, потомки — по нижней,
 * угол распределяется по индексу внутри уровня. Координаты конечны и
 * детерминированы; наложения при высокой плотности не исключаются.
 * @param {Object} model модель дерева
 * @param {Object} ancestorRoot корень дерева предков
 * @param {Object} descendantRoot корень дерева потомков
 * @param {Object} settings настройки раскладки
 * @return {Object} {nodes, edges}
 */
function radialCompose(model, ancestorRoot, descendantRoot, settings) {
  const levels = new Map();
  const seen = new Set();
  collectLevels(ancestorRoot, levels, seen);
  collectLevels(descendantRoot, levels, seen);
  const placements = new Map();
  const depths = Array.from(levels.keys()).sort((a, b) => a - b);
  for (const depth of depths) {
    const ids = levels.get(depth).slice().sort((a, b) =>
      birthYear(model, a) - birthYear(model, b) || compareId(a, b));
    if (depth === 0) {
      const total = ids.length * CARD_WIDTH +
        Math.max(0, ids.length - 1) * settings.spouseGap;
      let cursor = -total / 2;
      for (const id of ids) {
        placements.set(id, {id: id, cx: cursor + CARD_WIDTH / 2, depth: depth});
        cursor += CARD_WIDTH + settings.spouseGap;
      }
      continue;
    }
    const radius = settings.ring * Math.abs(depth);
    const up = depth < 0;
    ids.forEach((id, index) => {
      const share = (index + 1) / (ids.length + 1);
      const angle = up ? -Math.PI + share * Math.PI : share * Math.PI;
      placements.set(id, {
        id: id,
        cx: radius * Math.cos(angle),
        cy: radius * Math.sin(angle),
        depth: depth,
      });
    });
  }
  const units = collectUnits(ancestorRoot, collectUnits(descendantRoot, []));
  const nodes = [];
  for (const placement of placements.values()) {
    const cy = placement.cy === undefined ? 0 : placement.cy;
    nodes.push({
      id: placement.id,
      x: placement.cx - CARD_WIDTH / 2,
      y: cy - CARD_HEIGHT / 2,
      w: CARD_WIDTH,
      h: CARD_HEIGHT,
      depth: placement.depth,
    });
  }
  nodes.sort((a, b) => a.depth - b.depth || a.x - b.x ||
    compareId(a.id, b.id));
  return {nodes: nodes, edges: collectEdges(model, placements, units)};
}

/**
 * Раскладывает вид «Родословная» вокруг фокус-персоны.
 *
 * Режим `hierarchy` (по умолчанию) — «аккуратное дерево»: предки
 * вверх, потомки вниз, узлы не накладываются. Режим `radial` — фокус
 * в центре, поколения кольцами; наложения при высокой плотности не
 * исключаются, но координаты конечны и детерминированы.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} focusId идентификатор фокус-персоны
 * @param {Object=} options настройки: depth — предел поколений,
 *     limit — предел числа узлов, mode — 'hierarchy' | 'radial',
 *     spread — множитель горизонтальных зазоров,
 *     linkLength — множитель вертикального шага
 * @return {Object} {nodes, edges} — координаты узлов и связи
 */
export function layoutAncestry(model, focusId, options) {
  const source = options || {};
  const spread = ancNumber(source.spread, 1, MIN_SPREAD, MAX_SPREAD);
  const linkLength = ancNumber(source.linkLength, 1, MIN_LINK, MAX_LINK);
  const settings = {
    depth: typeof source.depth === 'number' ? source.depth : DEFAULT_DEPTH,
    limit: typeof source.limit === 'number' ? source.limit : DEFAULT_LIMIT,
    mode: source.mode === 'radial' ? 'radial' : 'hierarchy',
    spouseGap: SPOUSE_GAP * spread,
    branchGap: BRANCH_GAP * spread,
    rowHeight: ROW_HEIGHT * linkLength,
    ring: RADIAL_STEP * linkLength,
  };
  const focus = model.person(focusId);
  if (!focus) {
    return {nodes: [], edges: []};
  }
  const state = {seen: new Set(), options: settings};
  state.seen.add(focus.id);
  const members = [focus.id];
  for (const spouse of model.spouses(focus.id).slice().sort(compareId)) {
    if (!state.seen.has(spouse)) {
      state.seen.add(spouse);
      members.push(spouse);
    }
  }
  const ancestorRoot = ancestorNode(model, members, 0, state);
  const descendantRoot = descendantNode(model, members, 0, state);
  if (settings.mode === 'radial') {
    return radialCompose(model, ancestorRoot, descendantRoot, settings);
  }
  return compose(model, ancestorRoot, descendantRoot, settings);
}
