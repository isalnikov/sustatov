'use strict';

import {ALIVE_AGE} from './alive.js';

/**
 * «Срез» — состояние дерева на заданный год.
 *
 * `aliveIn(model, year)` отбирает персон, живых в указанном году: год
 * рождения известен и не позже среза, а год смерти неизвестен или не
 * раньше среза. Персоны с пустой датой рождения в «Срез» не попадают
 * (Review Focus #5): иначе список засорили бы люди без дат.
 * `yearRange` отдаёт границы лет дерева для ползунка интерфейса.
 * @module engine/slice
 */

/**
 * Возвращает год рождения персоны (null, если он неизвестен).
 * @param {Object} person персона модели
 * @return {?number} год рождения или null
 */
function slBirthYear(person) {
  if (person && person.birth && person.birth.y) {
    return person.birth.y;
  }
  return null;
}

/**
 * Возвращает год смерти персоны (null, если он неизвестен).
 * @param {Object} person персона модели
 * @return {?number} год смерти или null
 */
function slDeathYear(person) {
  if (person && person.death && person.death.y) {
    return person.death.y;
  }
  return null;
}

/**
 * Отбирает персон, живых в заданном году.
 *
 * Порядок результата — порядок персон в модели, идентификаторы
 * уникальны. Границы включаются: родившийся ровно в год среза и
 * умерший ровно в год среза считаются живыми.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {number} year год среза
 * @return {Array<string>} идентификаторы живых на год персон
 */
export function aliveIn(model, year) {
  const ids = [];
  if (!model || !model.persons ||
      typeof model.persons.values !== 'function') {
    return ids;
  }
  const at = Number(year);
  if (!Number.isFinite(at)) {
    return ids;
  }
  for (const person of model.persons.values()) {
    // Публичный режим скрывает даты живых и выставляет флаг `alive`:
    // без известного года рождения такая персона всё равно жива.
    if (person.alive === true) {
      ids.push(person.id);
      continue;
    }
    const born = slBirthYear(person);
    if (born === null || born > at) {
      continue;
    }
    const died = slDeathYear(person);
    if (died !== null && died < at) {
      continue;
    }
    // Дата смерти неизвестна: считаем, что человек прожил не дольше
    // ALIVE_AGE лет (иначе люди XVIII века «жили» бы до наших дней).
    if (died === null && born + ALIVE_AGE < at) {
      continue;
    }
    ids.push(person.id);
  }
  return ids;
}

/**
 * Определяет границы лет дерева по датам рождения и смерти.
 *
 * Пустое дерево даёт нулевой диапазон — ползунок «Срез» просто не
 * покажет осмысленных значений.
 * @param {Object} model модель дерева
 * @return {Object} {min, max} — границы лет
 */
export function yearRange(model) {
  let min = Infinity;
  let max = -Infinity;
  if (model && model.persons &&
      typeof model.persons.values === 'function') {
    for (const person of model.persons.values()) {
      const born = slBirthYear(person);
      const died = slDeathYear(person);
      if (born !== null) {
        min = Math.min(min, born);
        max = Math.max(max, born);
      }
      if (died !== null) {
        min = Math.min(min, died);
        max = Math.max(max, died);
      }
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return {min: 0, max: 0};
  }
  return {min: min, max: max};
}
