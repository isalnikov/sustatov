'use strict';

/**
 * Раскладка вида «Роспись» (поколенная роспись) для «Корнеслов».
 *
 * Вид отдаёт не сцену, а список строк `{id, num, depth}` — текст
 * поколенной росписи вниз от фокус-персоны. Нумерация — по системе
 * Регентов: фокус получает номер «1», ребёнок — номер родителя плюс
 * свой порядковый индекс среди братьев и сестёр (`1`, `11`, `12`,
 * `111` и так далее). Двузначный индекс отделяется дефисом
 * (`1-10`), иначе номера могли бы совпасть; так уникальность
 * гарантирована для любого числа детей. Обход защищён от циклов.
 * Строки упорядочены по поколениям и году рождения. `renderRegister`
 * рисует строки карточками `.node` (кликабельными и участвующими в
 * фильтрации). Раскладка — чистая функция.
 * @module engine/layouts/register
 */

import {makeNodeAccessible} from '../render.js';

/** Высота строки росписи, px. */
const REG_ROW_HEIGHT = 72;
/** Ширина строки росписи, px. */
const REG_WIDTH = 360;
/** Горизонтальный отступ вложенного поколения, px. */
const REG_INDENT = 28;
/** Вертикальный зазор между строками, px. */
const REG_GAP = 10;
/** Ограничение глубины по умолчанию: без ограничения. */
const REG_DEPTH = Infinity;
/** Ограничение числа строк (защита от гигантских росписей). */
const REG_LIMIT = 4000;

/**
 * Сравнивает идентификаторы по возрастанию (для детерминизма).
 * @param {string} a первый идентификатор
 * @param {string} b второй идентификатор
 * @return {number} результат сравнения
 */
function regCompareId(a, b) {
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
function regBirthYear(model, id) {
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
function regOrderedChildren(model, id) {
  return model.children(id).slice().sort((a, b) =>
    regBirthYear(model, a) - regBirthYear(model, b) || regCompareId(a, b));
}

/**
 * Создаёт элемент с классом и текстом (локальный хелпер рендера).
 * @param {string} tag имя тега
 * @param {string=} className класс (CSS)
 * @param {string=} text текст содержимого
 * @return {Element} готовый элемент
 */
function regEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined && text !== null) {
    node.textContent = text;
  }
  return node;
}

/**
 * Строит поколенную роспись потомков фокус-персоны.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} focusId идентификатор фокус-персоны
 * @param {Object=} options настройки: depth — предел поколений, limit —
 *     предел числа строк
 * @return {Object} {rows: [{id, num, depth}]}
 */
export function layoutRegister(model, focusId, options) {
  const source = options || {};
  const limit = typeof source.limit === 'number' ? source.limit : REG_LIMIT;
  const maxDepth = typeof source.depth === 'number' ?
    source.depth : REG_DEPTH;
  const focus = model.person(focusId);
  if (!focus) {
    return {rows: []};
  }
  const rows = [];
  const seen = new Set([focus.id]);
  // Суффикс ребёнка: порядковый индекс (1..N). Двузначный индекс
  // отделяем дефисом — тогда «1-10» (десятый ребёнок фокуса) не
  // спутается с «110» (номер через ветви), и номера уникальны.
  const suffixOf = (index) => {
    const ord = index + 1;
    return ord < 10 ? String(ord) : '-' + ord;
  };
  const walk = (id, num, depth) => {
    if (rows.length >= limit) {
      return;
    }
    rows.push({id: id, num: num, depth: depth});
    if (depth >= maxDepth) {
      return;
    }
    const children = regOrderedChildren(model, id);
    children.forEach((child, index) => {
      if (rows.length >= limit || seen.has(child)) {
        return;
      }
      seen.add(child);
      walk(child, num + suffixOf(index), depth + 1);
    });
  };
  walk(focus.id, '1', 0);
  rows.sort((a, b) => a.depth - b.depth ||
    regBirthYear(model, a.id) - regBirthYear(model, b.id) ||
    regCompareId(a.id, b.id));
  return {rows: rows};
}

/**
 * Рисует роспись карточками `.node` в контейнере-вьюпорте.
 *
 * Каждая строка — кликабельная карточка с номером и годами; вложенные
 * поколения смещаются вправо. Возвращаются границы сцены для
 * «уместить всё» и центрирования.
 * @param {Element} container контейнер `.viewport`
 * @param {Object} layout результат layoutRegister
 * @param {Object} theme токены темы (не используется, для единого API)
 * @param {Object=} handlers обработчики {onNodeClick}
 * @param {Function=} describe функция id → {name, years}
 * @return {Object} границы сцены
 */
export function renderRegister(container, layout, theme, handlers, describe) {
  const rows = layout && Array.isArray(layout.rows) ? layout.rows : [];
  const step = REG_ROW_HEIGHT + REG_GAP;
  let maxX = 0;
  let maxY = 0;
  if (container) {
    container.textContent = '';
  }
  rows.forEach((row, index) => {
    const info = describe ? describe(row.id) : {};
    const left = row.depth * REG_INDENT;
    const top = index * step;
    const node = regEl('div', 'node');
    node.dataset.id = row.id;
    node.style.left = left + 'px';
    node.style.top = top + 'px';
    node.style.width = REG_WIDTH + 'px';
    node.style.height = REG_ROW_HEIGHT + 'px';
    node.appendChild(regEl('div', 'node-name',
        row.num + '. ' + (info.name || row.id)));
    if (info.years) {
      node.appendChild(regEl('div', 'node-years', info.years));
    }
    const confirmed = info.status === 'CONFIRMED';
    node.appendChild(regEl('span', 'node-badge' +
        (confirmed ? ' is-ok' : ''), confirmed ? '✓' : '?'));
    /**
     * Открывает персону строки (клик и клавиатура).
     * @return {void}
     */
    const activate = () => {
      if (handlers && typeof handlers.onNodeClick === 'function') {
        handlers.onNodeClick(row.id);
      }
    };
    node.addEventListener('click', activate);
    makeNodeAccessible(node, {name: row.num + '. ' + (info.name || row.id),
      years: info.years}, activate);
    if (container) {
      container.appendChild(node);
    }
    maxX = Math.max(maxX, left + REG_WIDTH);
    maxY = Math.max(maxY, top + REG_ROW_HEIGHT);
  });
  return {minX: 0, minY: 0, maxX: maxX, maxY: maxY,
    width: maxX, height: maxY};
}
