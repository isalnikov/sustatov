'use strict';

/**
 * Статистика дерева «Корнеслов».
 *
 * `computeStats(model)` собирает счётчики: число персон и семей, а
 * также распределения по поколениям, статусам, фамилиям и местам.
 * Все значения — конечные неотрицательные числа; пустая строка
 * (например, без фамилии или без места) считается отдельным ключом,
 * кроме мест: пустые места в счётчик не попадают.
 * @module engine/stats
 */

/** Поля персоны, откуда берутся места (как в engine/privacy.js). */
const stPlaceFields = ['place', 'places', 'birthPlace', 'deathPlace'];

/**
 * Увеличивает счётчик по ключу (пустой ключ остаётся пустой строкой).
 * @param {Object} bucket счётчик «ключ → число»
 * @param {*} key ключ (приводится к строке)
 * @return {void}
 */
function stBump(bucket, key) {
  const name = key === null || key === undefined ? '' : String(key);
  bucket[name] = (bucket[name] || 0) + 1;
}

/**
 * Собирает непустые места персоны из известных полей.
 * @param {Object} person персона модели
 * @return {Array<string>} список мест
 */
function stPlaces(person) {
  const out = [];
  for (const field of stPlaceFields) {
    const value = person[field];
    if (Array.isArray(value)) {
      for (const item of value) {
        const text = String(item === null || item === undefined ? '' :
          item).trim();
        if (text !== '') {
          out.push(text);
        }
      }
    } else if (value !== null && value !== undefined) {
      const text = String(value).trim();
      if (text !== '') {
        out.push(text);
      }
    }
  }
  return out;
}

/**
 * Считает статистику по модели дерева.
 *
 * Сумма значений `byStatus`, `bySurname` и `byGeneration` равна числу
 * персон. `byPlace` включает только непустые места, поэтому его сумма
 * может быть меньше числа персон. `generation` для каждой персоны
 * берётся из модели и всегда конечна.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @return {Object} счётчики и распределения
 */
export function computeStats(model) {
  const stats = {
    persons: 0,
    families: 0,
    byGeneration: {},
    byStatus: {},
    bySurname: {},
    byPlace: {},
  };
  if (!model || !model.persons) {
    return stats;
  }
  const generations = typeof model.generation === 'function';
  for (const person of model.persons.values()) {
    stats.persons += 1;
    const gen = generations ? model.generation(person.id) : 0;
    stBump(stats.byGeneration, Number.isFinite(gen) ? gen : 0);
    stBump(stats.byStatus, person.status || '');
    stBump(stats.bySurname, String(person.surname || '').trim());
    for (const place of stPlaces(person)) {
      stBump(stats.byPlace, place);
    }
  }
  if (model.families && typeof model.families.size === 'number') {
    stats.families = model.families.size;
  }
  return stats;
}
