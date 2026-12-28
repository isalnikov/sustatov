'use strict';

/**
 * Реестр видов «Корнеслов».
 *
 * Вид — это запись `{id, title, layout, render}`: русское название,
 * чистая функция раскладки и функция рендера. Порядок регистрации
 * задаёт порядок вкладок в интерфейсе.
 * @module engine/views
 */

import {layoutAncestry} from './layouts/ancestry.js';
import {layoutHourglass} from './layouts/hourglass.js';
import {layoutFan, renderFan} from './layouts/fan.js';
import {layoutDescendants} from './layouts/descendants.js';
import {layoutRegister, renderRegister} from './layouts/register.js';
import {layoutTimeline, renderTimeline} from './layouts/timeline.js';
import {layoutPath} from './layouts/path.js';
import {describe} from './kinship.js';
import {renderScene} from './render.js';

/**
 * Раскладка вида «Связь»: путь родства между выбранной парой персон.
 *
 * Пары нет — сцена пуста, а подпись сообщает, что родство не найдено.
 * @param {Object} model модель дерева
 * @param {string} focusId идентификатор фокуса (не используется)
 * @param {Object=} options настройки {pair: {a, b}}
 * @return {Object} {nodes, edges, path, text}
 */
function layoutKinship(model, focusId, options) {
  const pair = options && options.pair ? options.pair : {};
  const relation = describe(model, pair.a, pair.b);
  const scene = layoutPath(model, relation.path);
  return {
    nodes: scene.nodes,
    edges: scene.edges,
    path: relation.path,
    text: relation.text,
  };
}

/**
 * Реестр видов с методами register/get/list.
 * @type {Object}
 */
export const views = {
  items: new Map(),

  /**
   * Регистрирует (или заменяет) вид по идентификатору.
   * @param {string} id идентификатор вида
   * @param {Object} view описание вида {title, layout, render}
   * @return {Object} сохранённая запись вида
   */
  register(id, view) {
    const entry = Object.assign({id: id}, view);
    this.items.set(id, entry);
    return entry;
  },

  /**
   * Возвращает вид по идентификатору.
   * @param {string} id идентификатор вида
   * @return {?Object} запись вида или null
   */
  get(id) {
    return this.items.get(id) || null;
  },

  /**
   * Возвращает все виды в порядке регистрации.
   * @return {Array<Object>} список видов
   */
  list() {
    return Array.from(this.items.values());
  },
};

// Все виды реализованы. Порядок регистрации задаёт порядок вкладок.
views.register('ancestry', {
  title: 'Родословная',
  layout: layoutAncestry,
  render: renderScene,
});
views.register('hourglass', {
  title: 'Часы',
  layout: layoutHourglass,
  render: renderScene,
});
views.register('fan', {
  title: 'Веер',
  layout: layoutFan,
  render: renderFan,
  fit: true,
});
views.register('descendants', {
  title: 'Потомки',
  layout: layoutDescendants,
  render: renderScene,
});
views.register('register', {
  title: 'Роспись',
  layout: layoutRegister,
  render: renderRegister,
});
// «Таймлайн» не зависит от фокус-персоны: обёртка отбрасывает его,
// сохраняя общую сигнатуру раскладки (model, focusId, options).
views.register('timeline', {
  title: 'Таймлайн',
  layout: (model, focusId, options) => layoutTimeline(model, options),
  render: renderTimeline,
});
views.register('kinship', {
  title: 'Связь',
  layout: layoutKinship,
  render: renderScene,
});
