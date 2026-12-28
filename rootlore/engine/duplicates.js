'use strict';

/**
 * Поиск возможных дублей персон в загруженном дереве.
 *
 * «Корнеслов» не сливает дубли автоматически: он лишь предупреждает и
 * подсвечивает подозрительные пары, чтобы человек сам решил, один ли
 * это человек. Совпадением считаются:
 *   • одинаковая фамилия (с учётом родовых окончаний) и имя, а также
 *     совместимые отчество и дата рождения (равны или у одной пусты);
 *   • одинаковая дата рождения и имя при разных фамилиях — возможная
 *     смена фамилии.
 * @module engine/duplicates
 */

/**
 * Приводит строку к нижнему регистру и убирает лишние пробелы.
 * @param {*} value исходное значение
 * @return {string} нормализованный текст
 */
function dupNorm(value) {
  return String(value || '').toLowerCase().replace(/ё/g, 'е')
      .replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Отбрасывает родовое окончание фамилии (Сурков/Суркова → сурк).
 * @param {string} value фамилия
 * @return {string} основа фамилии
 */
function dupStem(value) {
  return dupNorm(value)
      .replace(/(ова|ева|ина|ына|ая|ов|ев|ин|ын|а|я)$/, '');
}

/**
 * Извлекает из персоны части для сравнения.
 * @param {Object} person персона модели
 * @return {Object} {first, rest, surname, birth}
 */
function dupFields(person) {
  const given = dupNorm(person.given || person.name);
  const tokens = given.split(' ').filter(Boolean);
  const surname = dupNorm(person.surname || person.surn || '');
  const birth = dupNorm(person.birthRaw ||
    (person.birth && person.birth.y ? String(person.birth.y) : ''));
  return {
    first: tokens[0] || '',
    rest: tokens.slice(1).join(' '),
    surname: surname,
    birth: birth,
  };
}

/**
 * Сравнивает две персоны как вероятные дубли.
 * @param {Object} left поля первой персоны
 * @param {Object} right поля второй персоны
 * @return {?string} причина совпадения или null
 */
function dupReason(left, right) {
  if (left.first === '' || left.first !== right.first) {
    return null;
  }
  const sameSurname = dupStem(left.surname) === dupStem(right.surname);
  if (sameSurname) {
    // полное ФИО (включая отчество) должно совпадать, если одной из дат нет
    if (left.rest === right.rest) {
      const bothEmpty = left.birth === '' && right.birth === '';
      const sameKnown = left.birth !== '' && left.birth === right.birth;
      const oneEmpty = (left.birth === '') !== (right.birth === '');
      if (bothEmpty || sameKnown || oneEmpty) {
        return 'name';
      }
    }
    // оба отчества известны и равны, дата рождения совпала или у одной пуста
    const samePatronymic = left.rest !== '' && left.rest === right.rest;
    if (samePatronymic && left.birth !== '' &&
        (left.birth === right.birth || right.birth === '')) {
      return 'name';
    }
  }
  if (left.birth !== '' && left.birth === right.birth && !sameSurname) {
    return 'birth';
  }
  return null;
}

/**
 * Находит пары возможных дублей среди персон.
 *
 * Возвращает список пар: `{ids: [id1, id2], names: [name1, name2],
 * reason}`; причина — `'name'` (совпали имя и фамилия) или `'birth'`
 * (совпали имя и дата рождения при разных фамилиях — возможна смена
 * фамилии). Исходный порядок персон сохраняется.
 * @param {Iterable<Object>} persons персоны модели или датасета
 * @return {Array<Object>} найденные пары
 */
export function findDuplicates(persons) {
  const list = [];
  for (const person of persons || []) {
    if (person && person.id) {
      list.push(person);
    }
  }
  const out = [];
  const seen = new Set();
  for (let i = 0; i < list.length; i += 1) {
    const left = dupFields(list[i]);
    for (let j = i + 1; j < list.length; j += 1) {
      const right = dupFields(list[j]);
      const reason = dupReason(left, right);
      if (!reason) {
        continue;
      }
      const key = [list[i].id, list[j].id].sort().join('|');
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push({
        ids: [list[i].id, list[j].id],
        names: [list[i].name || list[i].id, list[j].name || list[j].id],
        reason: reason,
      });
    }
  }
  return out;
}
