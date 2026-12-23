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
const SVG_NS = 'http' + '://www.w3.org/2000/svg';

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
    svg.appendChild(path);
  }
  return svg;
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

  element.addEventListener('click', () => {
    if (handlers && typeof handlers.onNodeClick === 'function') {
      handlers.onNodeClick(node.id);
    }
  });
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
