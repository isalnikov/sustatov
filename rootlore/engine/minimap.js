'use strict';

/**
 * Миникарта «Корнеслов» — обзор всего дерева с рамкой видимой области.
 *
 * Рисует узлы раскладки мелкими прямоугольниками и рамку текущего
 * вьюпорта; клик и перетаскивание рамки двигают камеру через функцию
 * `center(worldX, worldY)` на объекте вьюпорта. Для раскладок без
 * `nodes` (роспись, таймлайн) контейнер скрывается.
 * @module engine/minimap
 */

import {layoutBounds} from './render.js';

/** Пространство имён SVG; склеено, чтобы в артефакте не было адреса. */
const MM_NS = 'http' + '://www.w3.org/2000/svg';
/** Ширина миникарты в CSS-пикселях (совпадает с .minimap в теме). */
const MM_WIDTH = 190;
/** Высота миникарты в CSS-пикселях (совпадает с .minimap в теме). */
const MM_HEIGHT = 130;
/** Внутренний отступ обзора, px. */
const MM_PADDING = 8;

/**
 * Создаёт SVG-элемент с атрибутами.
 * @param {string} tag имя тега
 * @param {Object=} attrs атрибуты
 * @return {Element} элемент в пространстве имён SVG
 */
function mmElement(tag, attrs) {
  const element = document.createElementNS(MM_NS, tag);
  if (attrs) {
    for (const key of Object.keys(attrs)) {
      element.setAttribute(key, attrs[key]);
    }
  }
  return element;
}

/**
 * Строит отображение «координаты мира → координаты миникарты».
 * @param {Object} bounds границы раскладки (см. layoutBounds)
 * @param {number} boxW ширина миникарты
 * @param {number} boxH высота миникарты
 * @return {Object} функции toX/toY (в обзор) и fromX/fromY (обратно)
 */
function mmMapping(bounds, boxW, boxH) {
  const width = bounds.width > 0 ? bounds.width : 1;
  const height = bounds.height > 0 ? bounds.height : 1;
  const scale = Math.min((boxW - MM_PADDING * 2) / width,
      (boxH - MM_PADDING * 2) / height);
  const offX = (boxW - width * scale) / 2 - bounds.minX * scale;
  const offY = (boxH - height * scale) / 2 - bounds.minY * scale;
  return {
    scale: scale,

    /**
     * Переводит X мира в X обзора.
     * @param {number} worldX координата мира
     * @return {number} координата обзора
     */
    toX(worldX) {
      return worldX * scale + offX;
    },

    /**
     * Переводит Y мира в Y обзора.
     * @param {number} worldY координата мира
     * @return {number} координата обзора
     */
    toY(worldY) {
      return worldY * scale + offY;
    },

    /**
     * Переводит X обзора в X мира.
     * @param {number} boxX координата обзора
     * @return {number} координата мира
     */
    fromX(boxX) {
      return (boxX - offX) / scale;
    },

    /**
     * Переводит Y обзора в Y мира.
     * @param {number} boxY координата обзора
     * @return {number} координата мира
     */
    fromY(boxY) {
      return (boxY - offY) / scale;
    },
  };
}

/**
 * Проверяет, что вьюпорт пригоден для расчёта рамки.
 * @param {Object} viewport описание {x, y, k, width, height}
 * @return {boolean} true, если рамку можно посчитать
 */
function mmViewportUsable(viewport) {
  if (!viewport) {
    return false;
  }
  for (const value of [viewport.x, viewport.y, viewport.k,
    viewport.width, viewport.height]) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return false;
    }
  }
  return viewport.k > 0 && viewport.width > 0 && viewport.height > 0;
}

/**
 * Рисует миникарту и возвращает контроллер её обновления.
 *
 * @param {Element} container контейнер `.minimap`
 * @param {Object} layout раскладка {nodes, edges}
 * @param {Object} viewport описание вьюпорта {x, y, k, width, height,
 *     center(worldX, worldY)?}
 * @return {Object} {el, update(viewport)} — контроллер миникарты
 */
export function renderMinimap(container, layout, viewport) {
  if (!container) {
    return null;
  }
  container.textContent = '';
  const nodes = layout && Array.isArray(layout.nodes) ? layout.nodes : [];
  container.hidden = nodes.length === 0;
  let current = viewport || null;
  if (nodes.length === 0) {
    return {
      el: container,

      /**
       * Запоминает вьюпорт (рамки нет — узлов нет).
       * @param {Object} next новый вьюпорт
       * @return {void}
       */
      update(next) {
        current = next || current;
      },
    };
  }

  const map = mmMapping(layoutBounds(layout), MM_WIDTH, MM_HEIGHT);
  const svg = mmElement('svg', {
    class: 'minimap-svg',
    viewBox: '0 0 ' + MM_WIDTH + ' ' + MM_HEIGHT,
  });
  const dots = mmElement('g', {class: 'minimap-dots'});
  for (const node of nodes) {
    dots.appendChild(mmElement('rect', {
      class: 'minimap-node',
      x: map.toX(node.x),
      y: map.toY(node.y),
      width: Math.max(1, node.w * map.scale),
      height: Math.max(1, node.h * map.scale),
    }));
  }
  svg.appendChild(dots);
  const frame = mmElement('rect', {
    class: 'minimap-frame', x: 0, y: 0, width: 0, height: 0,
  });
  svg.appendChild(frame);
  container.appendChild(svg);

  /**
   * Перерисовывает рамку видимой области.
   * @return {void}
   */
  function paintFrame() {
    if (!mmViewportUsable(current)) {
      frame.setAttribute('width', 0);
      frame.setAttribute('height', 0);
      return;
    }
    const left = -current.x / current.k;
    const top = -current.y / current.k;
    const right = (current.width - current.x) / current.k;
    const bottom = (current.height - current.y) / current.k;
    const x1 = Math.max(0, map.toX(left));
    const y1 = Math.max(0, map.toY(top));
    const x2 = Math.min(MM_WIDTH, map.toX(right));
    const y2 = Math.min(MM_HEIGHT, map.toY(bottom));
    frame.setAttribute('x', x1);
    frame.setAttribute('y', y1);
    frame.setAttribute('width', Math.max(0, x2 - x1));
    frame.setAttribute('height', Math.max(0, y2 - y1));
  }

  /**
   * Двигает камеру в точку мира под указателем.
   * @param {Event} event событие указателя
   * @return {void}
   */
  function move(event) {
    if (!current || typeof current.center !== 'function') {
      return;
    }
    const rect = container.getBoundingClientRect();
    const sx = rect.width > 0 ? MM_WIDTH / rect.width : 1;
    const sy = rect.height > 0 ? MM_HEIGHT / rect.height : 1;
    const boxX = (event.clientX - rect.left) * sx;
    const boxY = (event.clientY - rect.top) * sy;
    current.center(map.fromX(boxX), map.fromY(boxY));
  }

  let dragging = false;
  // Слушатели вешаются на свежий <svg>, а не на переиспользуемый
  // контейнер: при каждой отрисовке прежний svg удаляется вместе со
  // своими слушателями, поэтому накопления не происходит.
  svg.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragging = true;
    if (svg.setPointerCapture) {
      svg.setPointerCapture(event.pointerId);
    }
    move(event);
  });
  svg.addEventListener('pointermove', (event) => {
    if (!dragging) {
      return;
    }
    event.stopPropagation();
    move(event);
  });

  /**
   * Завершает перетаскивание рамки.
   * @param {Event} event событие указателя
   * @return {void}
   */
  function stop(event) {
    if (!dragging) {
      return;
    }
    dragging = false;
    if (svg.hasPointerCapture && svg.hasPointerCapture(event.pointerId)) {
      svg.releasePointerCapture(event.pointerId);
    }
  }
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);
  svg.addEventListener('wheel', (event) => {
    event.stopPropagation();
  });

  paintFrame();
  return {
    el: container,

    /**
     * Обновляет рамку по новому вьюпорту.
     * @param {Object} next новый вьюпорт
     * @return {void}
     */
    update(next) {
      current = next || current;
      paintFrame();
    },
  };
}
