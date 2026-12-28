'use strict';

/**
 * Нормализация деревьев «Корнеслов».
 *
 * Приводит к единой модели две входные формы: встроенный датасет
 * `data/tree.json` (`{id, name, birth, parents, fams}`) и результат
 * разбора GEDCOM `parseGedcom` (`{xref, birthRaw, famc, ...}`).
 * Заодно разбирает стандартные слэши GEDCOM в имени: `Иван /Сустатов/`
 * даёт имя «Иван» и фамилию «Сустатов».
 * @module engine/dataset
 */

import {parseDate} from './dates.js';
import {createModel} from './model.js';

/**
 * Приводит значение-указатель к строке без символов '@'.
 * @param {*} value значение поля (id персоны или семьи)
 * @return {string} нормализованный идентификатор (пустой при отсутствии)
 */
function ref(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).replace(/@/g, '').trim();
}

/**
 * Приводит значение-список указателей к массиву строк.
 * @param {*} value массив идентификаторов или одиночное значение
 * @return {Array<string>} список нормализованных идентификаторов
 */
function refs(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const out = [];
  for (const item of value) {
    const id = ref(item);
    if (id !== '') {
      out.push(id);
    }
  }
  return out;
}

/**
 * Делит строку имени GEDCOM по слэшам.
 *
 * Всё до первого слэша — имя (возможно, с отчеством), содержимое между
 * первым и вторым слэшами — фамилия. Если слэшей нет, обе части пусты.
 * @param {string} name строка имени
 * @return {{given: string, surname: string}} имя и фамилия
 */
function splitName(name) {
  const text = String(name || '');
  const first = text.indexOf('/');
  if (first === -1) {
    return {given: '', surname: ''};
  }
  const second = text.indexOf('/', first + 1);
  const given = text.slice(0, first).trim();
  const surname = (second === -1 ?
    text.slice(first + 1) : text.slice(first + 1, second)).trim();
  return {given: given, surname: surname};
}

/**
 * Извлекает строку даты из «сырого» или ранее разобранного значения.
 * @param {*} raw значение поля вида birthRaw (GEDCOM)
 * @param {*} value значение готовой даты (датасет)
 * @return {string} строка даты (пустая, если данных нет)
 */
function dateText(raw, value) {
  if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
    return String(raw);
  }
  if (typeof value === 'string') {
    return value;
  }
  return '';
}

/**
 * Разбирает дату персоны, сохраняя уже готовый объект как есть.
 * @param {string} text строка даты
 * @param {*} value исходное значение даты
 * @return {?Object} разобранная дата или null
 */
function dateValue(text, value) {
  if (text !== '') {
    return parseDate(text);
  }
  if (value && typeof value === 'object') {
    return value;
  }
  return null;
}

/**
 * Нормализует одну персону к единому виду.
 * @param {Object} person персона из датасета или GEDCOM
 * @return {Object} нормализованная персона
 */
function normalizePerson(person) {
  const id = ref(person.id !== null && person.id !== undefined ?
    person.id : person.xref);
  const name = String(person.name || '');
  let given = String(person.given || '');
  let surname = String(person.surname || person.surn || '');
  if (name.indexOf('/') !== -1) {
    const parts = splitName(name);
    if (given === '') {
      given = parts.given;
    }
    if (surname === '') {
      surname = parts.surname;
    }
  }
  const source = String(person.source || '');
  const birthText = dateText(person.birthRaw, person.birth);
  const deathText = dateText(person.deathRaw, person.death);
  return {
    id: id,
    xref: ref(person.xref) || id,
    name: name || [given, surname].filter(Boolean).join(' '),
    given: given,
    surname: surname,
    marnm: String(person.marnm || ''),
    sex: String(person.sex || ''),
    birth: dateValue(birthText, person.birth),
    death: dateValue(deathText, person.death),
    dead: person.dead === true || deathText !== '',
    birthRaw: birthText,
    deathRaw: deathText,
    note: String(person.note || ''),
    source: source,
    status: source.trim() ? 'CONFIRMED' : 'HYPOTHESIS',
    parents: refs(person.parents),
    fams: refs(person.fams),
    famc: refs(person.famc),
  };
}

/**
 * Нормализует одну семью к единому виду.
 *
 * Короткие ключи (`h`, `w`, `ch`) — как в датасете, а `husb`, `wife`,
 * `children` оставлены как синонимы для совместимости с GEDCOM-полями.
 * @param {Object} family семья из датасета или GEDCOM
 * @return {Object} нормализованная семья
 */
function normalizeFamily(family) {
  const id = ref(family.id !== null && family.id !== undefined ?
    family.id : family.xref);
  const h = ref(family.h !== null && family.h !== undefined ?
    family.h : family.husb);
  const w = ref(family.w !== null && family.w !== undefined ?
    family.w : family.wife);
  const ch = refs(family.ch !== null && family.ch !== undefined ?
    family.ch : family.children);
  const marryText = dateText(family.marryRaw, family.mdate);
  return {
    id: id,
    xref: ref(family.xref) || id,
    h: h,
    w: w,
    ch: ch,
    husb: h,
    wife: w,
    children: ch,
    marry: parseDate(marryText),
    marryRaw: marryText,
  };
}

/**
 * Нормализует дерево и строит модель.
 *
 * Принимает как встроенный датасет, так и результат `parseGedcom`.
 * @param {Object} input объект с массивами persons и families
 * @return {Object} модель (см. engine/model.js)
 */
export function normalize(input) {
  const persons = new Map();
  const families = new Map();
  const rawPersons = input && Array.isArray(input.persons) ?
    input.persons : [];
  const rawFamilies = input && Array.isArray(input.families) ?
    input.families : [];
  for (const item of rawPersons) {
    const person = normalizePerson(item);
    if (person.id !== '') {
      persons.set(person.id, person);
    }
  }
  for (const item of rawFamilies) {
    const family = normalizeFamily(item);
    if (family.id !== '') {
      families.set(family.id, family);
    }
  }
  return createModel(persons, families);
}
