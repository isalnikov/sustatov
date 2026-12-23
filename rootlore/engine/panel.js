'use strict';

/**
 * Панель (карточка) персоны «Корнеслов».
 *
 * `openPanel` перерисовывает переданный контейнер содержимым карточки:
 * имя, годы, бейдж статуса, примечание, источник и родство (родители,
 * супруги, дети — кликабельные ссылки). Кнопка «в фокус» вызывает
 * `onFocus`, кнопка «связь с…» — `onLink`.
 * @module engine/panel
 */

import {t} from './labels.js';

/**
 * Создаёт элемент с классом и текстом.
 * @param {string} tag имя тега
 * @param {string=} className класс (CSS)
 * @param {string=} text текст содержимого
 * @return {Element} готовый элемент
 */
function make(tag, className, text) {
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
 * Собирает строку годов жизни персоны.
 *
 * У живых персон в публичном режиме годы скрыты — вместо них подпись
 * «жив (данные скрыты)».
 * @param {Object} person персона модели
 * @return {string} годы жизни или подпись
 */
function years(person) {
  if (person.masked) {
    return t('aliveHidden');
  }
  const birth = person.birth && person.birth.y ? person.birth.y : '';
  const death = person.death && person.death.y ? person.death.y : '';
  if (birth && death) {
    return birth + '–' + death;
  }
  if (birth) {
    return birth + '–';
  }
  if (death) {
    return '–' + death;
  }
  return t('datesUnknown');
}

/**
 * Строит бейдж статуса подтверждения.
 * @param {Object} person персона модели
 * @return {Element} элемент .panel-badge
 */
function badge(person) {
  const confirmed = person.status === 'CONFIRMED';
  return make('span', 'panel-badge ' + (confirmed ? 'is-ok' : 'is-hyp'),
      confirmed ? t('badgeConfirmed') : t('badgeHypothesis'));
}

/**
 * Строит текстовый раздел карточки (заголовок + текст).
 * @param {string} title заголовок раздела
 * @param {string} text содержимое
 * @return {Element} элемент .panel-section
 */
function section(title, text) {
  const box = make('section', 'panel-section');
  box.appendChild(make('h3', 'panel-heading', title));
  box.appendChild(make('p', 'panel-text', text));
  return box;
}

/**
 * Строит раздел родства со ссылками на персон.
 *
 * Ссылки — обычные кнопки внутри списка; клик отдаёт идентификатор в
 * `onFocus`. При отсутствии родственников показывается прочерк.
 * @param {string} title заголовок раздела («Родители» и т. п.)
 * @param {Array<string>} ids идентификаторы родственников
 * @param {Object} model модель дерева
 * @param {Function=} onFocus обработчик перехода к персоне
 * @return {Element} элемент .panel-section
 */
function relatives(title, ids, model, onFocus) {
  const box = make('section', 'panel-section');
  box.appendChild(make('h3', 'panel-heading', title));
  const list = make('ul', 'panel-links');
  if (ids.length === 0) {
    list.appendChild(make('li', 'panel-empty', t('empty')));
  }
  for (const id of ids) {
    const person = model.person(id);
    const item = make('li', 'panel-link-item');
    const link = make('button', 'panel-link',
        person ? person.name || person.id : id);
    link.type = 'button';
    link.addEventListener('click', () => {
      if (typeof onFocus === 'function') {
        onFocus(id);
      }
    });
    item.appendChild(link);
    list.appendChild(item);
  }
  box.appendChild(list);
  return box;
}

/**
 * Строит блок кнопок карточки: «в фокус» и «связь с…».
 * @param {string} id идентификатор персоны
 * @param {Function=} onFocus обработчик перехода к персоне
 * @param {Function=} onLink обработчик выбора персоны как A в «Связи»
 * @return {Element} элемент .panel-actions
 */
function actions(id, onFocus, onLink) {
  const box = make('div', 'panel-actions');
  const focus = make('button', 'button is-active', t('focus'));
  focus.type = 'button';
  focus.addEventListener('click', () => {
    if (typeof onFocus === 'function') {
      onFocus(id);
    }
  });
  const link = make('button', 'button', t('link'));
  link.type = 'button';
  link.title = t('linkHint');
  link.addEventListener('click', () => {
    if (typeof onLink === 'function') {
      onLink(id);
    }
  });
  box.appendChild(focus);
  box.appendChild(link);
  return box;
}

/**
 * Рисует карточку персоны в контейнере панели.
 *
 * Заглушка (подсказка) показывается, если персона не найдена.
 * @param {Element} el контейнер панели
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @param {Object=} handlers обработчики {onFocus, onLink}
 * @return {void}
 */
export function openPanel(el, model, id, handlers) {
  if (!el) {
    return;
  }
  const hooks = handlers || {};
  const person = model && typeof model.person === 'function' ?
    model.person(id) : null;
  el.textContent = '';
  if (!person) {
    el.appendChild(make('h2', 'panel-title', t('panelTitle')));
    el.appendChild(make('p', 'panel-note', t('panelHint')));
    return;
  }
  el.appendChild(make('h2', 'panel-title', person.name || person.id));
  el.appendChild(make('p', 'panel-sub', years(person)));
  el.appendChild(badge(person));
  // В публичном режиме примечания и источники живых персон скрываем.
  if (person.note && !person.masked) {
    el.appendChild(section(t('note'), person.note));
  }
  if (person.source && !person.masked) {
    el.appendChild(section(t('source'), person.source));
  }
  el.appendChild(relatives(t('parents'), model.parents(person.id), model,
      hooks.onFocus));
  el.appendChild(relatives(t('spouses'), model.spouses(person.id), model,
      hooks.onFocus));
  el.appendChild(relatives(t('children'), model.children(person.id), model,
      hooks.onFocus));
  el.appendChild(actions(person.id, hooks.onFocus, hooks.onLink));
}
