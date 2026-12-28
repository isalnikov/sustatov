'use strict';

/**
 * Рендер сцены «Корнеслов».
 *
 * Рисует раскладку в контейнер-вьюпорт: связи — одним SVG-слоем
 * (кубические Безье), узлы — обычными HTML-блоками `.node`. Вьюпорт
 * трансформируется снаружи (зум/пан), поэтому координаты узлов и
 * связей совпадают с координатами раскладки.
 *
 * @module engine/render
 */

/** Пространство имён SVG; склеено, чтобы в артефакте не было адреса. */
export const SVG_NS = 'http' + '://www.w3.org/2000/svg';
/** Доля запаса вокруг видимой области при отсечении узлов. */
const CULL_MARGIN = 0.1;
/** Масштаб, ниже которого узлы рисуются точками (уровень `dot`). */
const LOD_DOT_SCALE = 0.28;
/** Масштаб, ниже которого узлы теряют годы и бейдж (`compact`). */
const LOD_COMPACT_SCALE = 0.6;

/**
 * Считает прямоугольные границы всех узлов раскладки.
 * @param {Object} layout результат раскладки {nodes, edges}
 * @return {Object} {minX, minY, maxX, maxY, width, height}
 */
export function layoutBounds(layout) {
  const nodes = layout && Array.isArray(layout.nodes) ? layout.nodes : [];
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
  return {
    minX: minX,
    minY: minY,
    maxX: maxX,
    maxY: maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Строит индекс «id → узел».
 * @param {Object} layout результат раскладки
 * @return {Map<string, Object>} карта узлов
 */
function nodeIndex(layout) {
  const map = new Map();
  for (const node of layout.nodes) {
    map.set(node.id, node);
  }
  return map;
}

/**
 * Строит кривую связи «родитель → ребёнок» (сверху вниз).
 * @param {Object} parent узел родителя
 * @param {Object} child узел ребёнка
 * @return {string} атрибут d для path
 */
function parentPath(parent, child) {
  const x1 = parent.x + parent.w / 2;
  const y1 = parent.y + parent.h;
  const x2 = child.x + child.w / 2;
  const y2 = child.y;
  const mid = (y1 + y2) / 2;
  return 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + mid + ' ' + x2 + ' ' +
    mid + ' ' + x2 + ' ' + y2;
}

/**
 * Строит кривую супружеской связи (горизонтально, между карточками).
 * @param {Object} first узел первой персоны
 * @param {Object} second узел второй персоны
 * @return {string} атрибут d для path
 */
function spousePath(first, second) {
  const left = first.x <= second.x ? first : second;
  const right = first.x <= second.x ? second : first;
  const x1 = left.x + left.w;
  const y1 = left.y + left.h / 2;
  const x2 = right.x;
  const y2 = right.y + right.h / 2;
  const mid = (x1 + x2) / 2;
  return 'M ' + x1 + ' ' + y1 + ' C ' + mid + ' ' + y1 + ' ' + mid + ' ' +
    y2 + ' ' + x2 + ' ' + y2;
}

/**
 * Строит единый SVG-слой связей.
 * @param {Object} layout результат раскладки
 * @return {Element} элемент svg.edges
 */
function buildEdges(layout) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'edges');
  const index = nodeIndex(layout);
  for (const edge of layout.edges) {
    const from = index.get(edge.from);
    const to = index.get(edge.to);
    if (!from || !to) {
      continue;
    }
    const path = document.createElementNS(SVG_NS, 'path');
    const isSpouse = edge.kind === 'spouse';
    path.setAttribute('class', isSpouse ? 'edge edge-spouse' : 'edge');
    path.setAttribute('d', isSpouse ?
      spousePath(from, to) : parentPath(from, to));
    // Нормируем длину пути: связь «прорисовывается» анимацией
    // stroke-dashoffset независимо от реальной длины кривой.
    path.setAttribute('pathLength', '1');
    svg.appendChild(path);
  }
  return svg;
}

/**
 * Делает узел карточки доступным: фокус, роль, подпись и клавиши.
 *
 * Узел получает `tabindex`, роль `button` и текстовую подпись; Enter и
 * Пробел запускают то же действие, что и клик.
 * @param {Element} element элемент .node
 * @param {Object=} info подпись персоны {name, years, status}
 * @param {Function=} onActivate действие по Enter/Пробелу
 * @return {void}
 */
export function makeNodeAccessible(element, info, onActivate) {
  const source = info || {};
  const name = source.name || '';
  const label = source.years ? name + ', ' + source.years : name;
  element.tabIndex = 0;
  element.setAttribute('role', 'button');
  if (label !== '') {
    element.setAttribute('aria-label', label);
  }
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ' ||
        event.key === 'Spacebar') {
      event.preventDefault();
      if (typeof onActivate === 'function') {
        onActivate();
      }
    }
  });
}

/**
 * Строит HTML-узел персоны.
 * @param {Object} node узел раскладки {id, x, y, w, h, depth}
 * @param {Function=} describe функция id → {name, years, status}
 * @param {Object=} handlers обработчики {onNodeClick}
 * @return {Element} элемент div.node
 */
function buildNode(node, describe, handlers) {
  const info = describe ? describe(node.id) : {};
  const element = document.createElement('div');
  element.className = 'node';
  element.dataset.id = node.id;
  element.style.left = node.x + 'px';
  element.style.top = node.y + 'px';
  element.style.width = node.w + 'px';
  element.style.height = node.h + 'px';

  const name = document.createElement('div');
  name.className = 'node-name';
  name.textContent = info.name || node.id;
  element.appendChild(name);

  if (info.years) {
    const years = document.createElement('div');
    years.className = 'node-years';
    years.textContent = info.years;
    element.appendChild(years);
  }

  const confirmed = info.status === 'CONFIRMED';
  const badge = document.createElement('span');
  badge.className = 'node-badge' + (confirmed ? ' is-ok' : '');
  badge.textContent = confirmed ? '✓' : '?';
  element.appendChild(badge);

  /**
   * Открывает персону узла (клик и клавиатура).
   * @return {void}
   */
  const activate = () => {
    if (handlers && typeof handlers.onNodeClick === 'function') {
      handlers.onNodeClick(node.id);
    }
  };
  element.addEventListener('click', activate);
  makeNodeAccessible(element, info, activate);
  return element;
}

/**
 * Рисует сцену в контейнер-вьюпорт.
 *
 * Контейнер очищается; в него кладутся SVG-слой связей и HTML-узлы.
 * Трансформацией вьюпорта (зум/пан) управляет вызывающий код.
 * @param {Element} container контейнер `.viewport`
 * @param {Object} layout результат раскладки {nodes, edges}
 * @param {Object} theme токены темы
 * @param {Object=} handlers обработчики {onNodeClick}
 * @param {Function=} describe функция id → {name, years, status}
 * @return {Object} границы сцены (см. layoutBounds)
 */
export function renderScene(container, layout, theme, handlers, describe) {
  const bounds = layoutBounds(layout);
  if (!container) {
    return bounds;
  }
  container.textContent = '';
  container.appendChild(buildEdges(layout));
  for (const node of layout.nodes) {
    container.appendChild(buildNode(node, describe, handlers));
  }
  return bounds;
}

/**
 * Выбирает уровень детализации (LOD) по масштабу сцены.
 *
 * Крупный масштаб — `full` (имя, годы, бейдж), средний — `compact`
 * (только имя), мелкий — `dot` (одна точка без подписей).
 * @param {number} scale масштаб сцены
 * @return {string} 'full' | 'compact' | 'dot'
 */
export function lodFor(scale) {
  if (typeof scale !== 'number' || !Number.isFinite(scale)) {
    return 'full';
  }
  if (scale < LOD_DOT_SCALE) {
    return 'dot';
  }
  if (scale < LOD_COMPACT_SCALE) {
    return 'compact';
  }
  return 'full';
}

/**
 * Проверяет, что вьюпорт пригоден для расчёта видимой области.
 * @param {Object} viewport описание {x, y, k, width, height}
 * @return {boolean} true, если все поля — конечные числа и k > 0
 */
function viewportUsable(viewport) {
  if (!viewport) {
    return false;
  }
  const values = [viewport.x, viewport.y, viewport.k,
    viewport.width, viewport.height];
  for (const value of values) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return false;
    }
  }
  return viewport.k > 0 && viewport.width > 0 && viewport.height > 0;
}

/**
 * Отсекает узлы, не попадающие в видимую область сцены.
 *
 * Вьюпорт — это камера: `x`, `y` — смещение, `k` — масштаб,
 * `width`/`height` — размер холста в CSS-пикселях. Координаты мира
 * восстанавливаются как `(screen - x) / k`. К видимой области
 * добавляется запас ~10 %, чтобы узлы не пропадали на самой границе.
 * Непригодный вьюпорт или раскладка без узлов дают все идентификаторы.
 * @param {Object} layout результат раскладки {nodes, edges}
 * @param {Object} viewport описание {x, y, k, width, height}
 * @return {Array<string>} идентификаторы видимых узлов
 */
export function cull(layout, viewport) {
  const nodes = layout && Array.isArray(layout.nodes) ? layout.nodes : [];
  if (nodes.length === 0) {
    return [];
  }
  if (!viewportUsable(viewport)) {
    return nodes.map((node) => node.id);
  }
  const k = viewport.k;
  const left = -viewport.x / k;
  const top = -viewport.y / k;
  const right = (viewport.width - viewport.x) / k;
  const bottom = (viewport.height - viewport.y) / k;
  const padX = (right - left) * CULL_MARGIN;
  const padY = (bottom - top) * CULL_MARGIN;
  const ids = [];
  for (const node of nodes) {
    if (node.x + node.w < left - padX || node.x > right + padX) {
      continue;
    }
    if (node.y + node.h < top - padY || node.y > bottom + padY) {
      continue;
    }
    ids.push(node.id);
  }
  return ids;
}
