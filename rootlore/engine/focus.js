'use strict';

/**
 * Выбор фокус-персоны по умолчанию для «Корнеслов».
 *
 * Фокусом становится самая «плодовитая» подтверждённая персона —
 * у неё больше всех потомков. Гипотезы (без источника) не выбираются,
 * пока есть хоть одна подтверждённая персона; если подтверждённых
 * нет вовсе, выбор идёт среди всех (чтобы холст не оставался пустым).
 * Тай-брейки: сначала год рождения (старший), затем — меньший id.
 * Обход потомков защищён множеством посещённых и не зацикливается.
 * @module engine/focus
 */

/**
 * Считает число потомков персоны (обход без зацикливания).
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {number} число потомков (без самой персоны)
 */
function descendantsCount(model, id) {
  const seen = new Set([id]);
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const child of model.children(current)) {
      if (!seen.has(child)) {
        seen.add(child);
        stack.push(child);
      }
    }
  }
  return seen.size - 1;
}

/**
 * Выбирает фокус по умолчанию: самого многодетного среди CONFIRMED.
 *
 * При равенстве числа потомков берётся старшая по году рождения
 * (неизвестный год — бесконечность, то есть худший вариант), затем —
 * меньший идентификатор. Функция детерминирована и необратимо не
 * зависит от порядка обхода персон.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @return {?string} идентификатор фокус-персоны или null
 */
export function pickFocus(model) {
  if (!model || !model.persons ||
      typeof model.persons.values !== 'function') {
    return null;
  }
  const all = Array.from(model.persons.values());
  if (all.length === 0) {
    return null;
  }
  const confirmed = all.filter((person) => person.status === 'CONFIRMED');
  const pool = confirmed.length > 0 ? confirmed : all;
  let best = null;
  let bestSize = -1;
  let bestYear = 0;
  for (const person of pool) {
    const size = descendantsCount(model, person.id);
    const year = person.birth && person.birth.y ? person.birth.y : Infinity;
    const betterSize = best === null || size > bestSize;
    const betterYear = size === bestSize && year < bestYear;
    const betterId = size === bestSize && year === bestYear && person.id <
      best.id;
    if (betterSize || betterYear || betterId) {
      best = person;
      bestSize = size;
      bestYear = year;
    }
  }
  return best ? best.id : null;
}
