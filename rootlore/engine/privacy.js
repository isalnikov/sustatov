'use strict';

/**
 * Публичный режим «Корнеслов»: маскировка данных живых персон.
 *
 * `applyPrivacy(model, on)` возвращает модель-копию, в которой у живых
 * персон скрыты даты и места, но сохранены имя, пол и статус. Исходная
 * модель не меняется. «Живой» — персона без разобранной даты смерти и
 * без непустой «сырой» строки смерти.
 * @module engine/privacy
 */

import {createModel} from './model.js';

/**
 * Поля-места, которые очищаются, если присутствуют у персоны.
 * @type {Array<string>}
 */
const PLACE_FIELDS = ['place', 'places', 'birthPlace', 'deathPlace'];

/**
 * Проверяет, что персона жива (нет корректной даты смерти).
 * @param {Object} person персона модели
 * @return {boolean} true, если персона жива
 */
function isAlive(person) {
  if (person.death) {
    return false;
  }
  const raw = person.deathRaw;
  return !(raw !== null && raw !== undefined && String(raw).trim() !== '');
}

/**
 * Возвращает маскированную копию персоны.
 *
 * Очищаются даты (разобранные и «сырые») и места; добавляются флаги
 * `alive` и `masked`. Имя, пол и статус остаются нетронутыми.
 * @param {Object} person персона модели
 * @return {Object} копия с маскировкой
 */
function maskPerson(person) {
  const copy = Object.assign({}, person);
  copy.birth = null;
  copy.death = null;
  copy.birthRaw = '';
  copy.deathRaw = '';
  for (const field of PLACE_FIELDS) {
    if (field in copy) {
      copy[field] = '';
    }
  }
  // Массивы связей копируем: пометки на маскированной персоне не должны
  // задевать исходную модель (raw).
  copy.parents = Array.isArray(person.parents) ? person.parents.slice() : [];
  copy.fams = Array.isArray(person.fams) ? person.fams.slice() : [];
  copy.famc = Array.isArray(person.famc) ? person.famc.slice() : [];
  copy.alive = true;
  copy.masked = true;
  return copy;
}

/**
 * Включает или выключает маскировку живых персон.
 *
 * При `on=false` (или отсутствии модели) возвращается исходная модель,
 * при `on=true` — новая модель с маскировкой. Живые персоны получают
 * копии, умершие остаются как есть; связи родства пересобираются.
 * @param {Object} model модель дерева
 * @param {boolean} on включить маскировку
 * @return {Object} модель (маскированная копия либо исходная)
 */
export function applyPrivacy(model, on) {
  if (!on || !model || !model.persons) {
    return model;
  }
  const persons = new Map();
  for (const [id, person] of model.persons) {
    persons.set(id, isAlive(person) ? maskPerson(person) : person);
  }
  return createModel(persons, model.families);
}
