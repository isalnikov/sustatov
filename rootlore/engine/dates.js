'use strict';

/**
 * Разбор дат «Корнеслов».
 *
 * Понимает основные формы GEDCOM и «человеческие» записи:
 * `12 FEB 1866`, `1900`, `12.02.1866`, `1900–1910`, `ABT 1900`,
 * `BET 1900 AND 1910`, `JUL 2021` и ISO `1900-02-12`. Непонятные
 * значения и пустые строки дают `null`.
 * @module engine/dates
 */

/** Номера месяцев по трёхбуквенным обозначениям GEDCOM. */
const MONTHS = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

/** Слова-уточнители и служебные слова, не несущие числа. */
const NOISE_RE =
  /\b(ABT|ABOUT|CAL|EST|CIRCA|BEF|AFT|BET|AND|FROM|TO|INT)\b/gi;

/**
 * Собирает результат разбора, опуская отсутствующие части.
 * @param {?number} y год
 * @param {?number} m месяц (1..12)
 * @param {?number} d день (1..31)
 * @return {?Object} объект даты или null, если год не найден
 */
function makeDate(y, m, d) {
  if (!y) {
    return null;
  }
  const out = {y: y};
  if (m) {
    out.m = m;
  }
  if (d) {
    out.d = d;
  }
  return out;
}

/**
 * Разбирает одну дату в объект «год/месяц/день».
 *
 * Возвращаются только найденные части: `1900` даёт `{y: 1900}`,
 * пустое или непонятное значение — `null`.
 * @param {string} raw исходная строка даты
 * @return {?Object} разобранная дата или null
 */
export function parseDate(raw) {
  if (raw === null || raw === undefined) {
    return null;
  }
  let text = String(raw).replace(/[~?]/g, ' ').trim();
  if (text === '') {
    return null;
  }
  text = text.replace(NOISE_RE, ' ').replace(/\s+/g, ' ').trim();
  if (text === '') {
    return null;
  }
  // ISO: 1900-02-12.
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (match) {
    return makeDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  // Числовая запись: 12.02.1866 или 12/02/1866.
  match = /^(\d{1,2})[./](\d{1,2})[./](\d{3,4})$/.exec(text);
  if (match) {
    return makeDate(Number(match[3]), Number(match[2]), Number(match[1]));
  }
  // Словами: «12 FEB 1866» или «FEB 1866».
  match = /^(\d{1,2})?\.?\s*([A-Z]{3,})\.?\s+(\d{3,4})$/.exec(
      text.toUpperCase());
  if (match && MONTHS[match[2]] !== undefined) {
    const day = match[1] ? Number(match[1]) : null;
    return makeDate(Number(match[3]), MONTHS[match[2]], day);
  }
  // Только год.
  match = /^(\d{3,4})$/.exec(text);
  if (match) {
    return makeDate(Number(match[1]), null, null);
  }
  // Запасной вариант: первое четырёхзначное число (диапазоны и пр.).
  match = /(\d{3,4})/.exec(text);
  if (match) {
    return makeDate(Number(match[1]), null, null);
  }
  return null;
}
