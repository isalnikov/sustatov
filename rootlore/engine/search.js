'use strict';

import {aliveLivingSet} from './alive.js';

/**
 * Поиск и фильтры «Корнеслов».
 *
 * `find` — тонкая обёртка над `Model.search` (принимает модель, не
 * строку), `filterPersons` — отбор персон по периоду жизни, статусу
 * подтверждения и признаку «живой». Фильтры не трогают раскладку:
 * интерфейс лишь приглушает несовпавшие узлы.
 * @module engine/search
 */

/**
 * Текущий год (для «живых»: их жизнь считается до сегодняшнего дня).
 * @return {number} текущий год
 */
function currentYear() {
  return new Date().getFullYear();
}

/**
 * Год рождения персоны (минус бесконечность, если неизвестен).
 *
 * Имя `lifeStart` (не `birthYear`): сборщик склеивает модули в один
 * скрипт, поэтому верхнеуровневые имена обязаны быть уникальными.
 * @param {Object} person персона модели
 * @return {number} год рождения или -Infinity
 */
function lifeStart(person) {
  if (person.birth && person.birth.y) {
    return person.birth.y;
  }
  return -Infinity;
}

/**
 * Год смерти персоны (текущий год, если персона жива).
 * @param {Object} person персона модели
 * @return {number} год смерти или текущий год
 */
function lifeEnd(person) {
  if (person.death && person.death.y) {
    return person.death.y;
  }
  return currentYear();
}

/**
 * Проверяет совпадение по статусу подтверждения.
 * @param {Object} person персона модели
 * @param {?string} status 'CONFIRMED' | 'HYPOTHESIS' | 'all' | пусто
 * @return {boolean} true, если персона проходит фильтр
 */
function matchStatus(person, status) {
  if (!status || status === 'all') {
    return true;
  }
  return person.status === status;
}

/**
 * Проверяет признак «только живые».
 *
 * «Живой» — нет даты смерти и разумный возраст (см. engine/alive.js).
 * @param {Object} person персона модели
 * @param {?boolean} aliveOnly требовать только живых
 * @param {Set<string>} living множество идентификаторов живых
 * @return {boolean} true, если персона проходит фильтр
 */
function matchAlive(person, aliveOnly, living) {
  if (!aliveOnly) {
    return true;
  }
  return living.has(person.id);
}

/**
 * Проверяет пересечение периода жизни персоны с заданным диапазоном.
 *
 * Живая персона (или персона без известной даты смерти) считается
 * живущей до текущего года; неизвестный год рождения — от минус
 * бесконечности. Границы диапазона могут отсутствовать.
 * @param {Object} person персона модели
 * @param {?Array<number>} years диапазон [от, до]
 * @return {boolean} true, если периоды пересекаются
 */
function matchYears(person, years) {
  if (!Array.isArray(years) || years.length !== 2) {
    return true;
  }
  const from = typeof years[0] === 'number' ? years[0] : -Infinity;
  const to = typeof years[1] === 'number' ? years[1] : Infinity;
  const born = lifeStart(person);
  const died = lifeEnd(person);
  return born <= to && died >= from;
}

/**
 * Ищет персоны по подстроке имени (обёртка над `Model.search`).
 * @param {Object} model модель дерева
 * @param {?string} query строка поиска
 * @return {Array<string>} идентификаторы найденных персон
 */
export function find(model, query) {
  if (!model || typeof model.search !== 'function') {
    return [];
  }
  return model.search(query);
}

/**
 * Отбирает персоны по периоду жизни, статусу и признаку «живой».
 *
 * Условия складываются: персона проходит фильтр, только если
 * удовлетворяет всем заданным. Отсутствующие настройки фильтрами не
 * считаются, поэтому `filterPersons(model, {})` отдаёт всех персон.
 * Порядок результата — порядок персон в модели.
 * @param {Object} model модель дерева
 * @param {Object=} options настройки {years:[a,b], status, aliveOnly}
 * @return {Array<string>} идентификаторы отобранных персон
 */
export function filterPersons(model, options) {
  const ids = [];
  if (!model || !model.persons || typeof model.persons.values !== 'function') {
    return ids;
  }
  const settings = options || {};
  const living = settings.aliveOnly ? aliveLivingSet(model) : new Set();
  for (const person of model.persons.values()) {
    if (matchStatus(person, settings.status) &&
        matchAlive(person, settings.aliveOnly, living) &&
        matchYears(person, settings.years)) {
      ids.push(person.id);
    }
  }
  return ids;
}
