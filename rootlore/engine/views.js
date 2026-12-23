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
import {renderScene} from './render.js';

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

// «Родословная» реализована; остальные виды регистрируются
// заглушками (только название) и наполняются в следующих задачах.
views.register('ancestry', {
  title: 'Родословная',
  layout: layoutAncestry,
  render: renderScene,
});
views.register('hourglass', {title: 'Часы'});
views.register('fan', {title: 'Веер'});
views.register('descendants', {title: 'Потомки'});
views.register('register', {title: 'Роспись'});
views.register('timeline', {title: 'Таймлайн'});
views.register('kinship', {title: 'Связь'});
