'use strict';

/**
 * Выбор фокус-персоны по умолчанию для «Корнеслов».
 *
 * Фокусом становится самая «плодовитая» подтверждённая персона —
 * у неё больше всех потомков. Предпочтение отдаётся персонам с
 * предками: у корня рода «Веер» и «Часы» выродились бы в одну карточку.
 * Гипотезы (без источника) не выбираются, пока есть хоть одна
 * подтверждённая персона; если подтверждённых нет вовсе, выбор идёт
 * среди всех (чтобы холст не оставался пустым).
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
 * Предпочтение отдаётся подтверждённым персонам, у которых есть хотя бы
 * один родитель: тогда «Веер» и «Часы» показывают осмысленную сцену, а
 * не одинокую карточку корня. Если таких нет, берутся все
 * подтверждённые, а при их отсутствии — вообще все персоны (чтобы холст
 * не оставался пустым).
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
  const rooted = confirmed.filter((person) =>
    model.parents(person.id).length > 0);
  let pool = all;
  if (rooted.length > 0) {
    pool = rooted;
  } else if (confirmed.length > 0) {
    pool = confirmed;
  }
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


/**
 * Считает число уникальных предков персоны (без неё самой).
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {number} число предков
 */
function ancestorsCount(model, id) {
  const seen = new Set([id]);
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const parent of model.parents(current)) {
      if (!seen.has(parent)) {
        seen.add(parent);
        stack.push(parent);
      }
    }
  }
  return seen.size - 1;
}

/**
 * Выбирает фокус для загруженного GEDCOM: самого младшего потомка в
 * самой глубокой ветви (лист с наибольшим числом предков).
 *
 * Нужен, чтобы школьное дерево (например, для Анны) открывалось на
 * ребёнке, а не на древнем корне рода. При равенстве предков берётся
 * более поздний год рождения, затем меньший id.
 * @param {Object} model модель дерева
 * @return {?string} идентификатор персоны или null
 */
export function pickUploadFocus(model) {
  if (!model || !model.persons ||
      typeof model.persons.values !== 'function') {
    return null;
  }
  let best = null;
  let bestAncestors = -1;
  let bestYear = -Infinity;
  for (const person of model.persons.values()) {
    if (model.children(person.id).length > 0) {
      continue;
    }
    const count = ancestorsCount(model, person.id);
    const year = person.birth && person.birth.y ? person.birth.y : -Infinity;
    const better = best === null || count > bestAncestors ||
      (count === bestAncestors && year > bestYear) ||
      (count === bestAncestors && year === bestYear &&
        person.id < best.id);
    if (better) {
      best = person;
      bestAncestors = count;
      bestYear = year;
    }
  }
  return best ? best.id : null;
}
