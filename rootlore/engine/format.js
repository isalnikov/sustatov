'use strict';

/**
 * Общее форматирование подписей «Корнеслов».
 *
 * Собирает строку годов жизни персоны в одном месте, чтобы карточка
 * персоны (`panel.js`) и подписи узлов (`main.js`) не расходились.
 * @module engine/format
 */

import {t} from './labels.js';

/**
 * Собирает строку годов жизни персоны.
 *
 * У живых персон в публичном режиме годы скрыты — вместо них подпись
 * «жив (данные скрыты)». Если дат нет, отдаётся `fallback`: карточка
 * показывает «даты неизвестны», а подпись узла — пустую строку.
 * @param {Object} person персона модели
 * @param {string=} fallback строка при полном отсутствии дат
 * @return {string} годы жизни, подпись маскировки или fallback
 */
export function formatYears(person, fallback) {
  const who = person || {};
  if (who.masked) {
    return t('aliveHidden');
  }
  const birth = who.birth && who.birth.y ? who.birth.y : '';
  const death = who.death && who.death.y ? who.death.y : '';
  if (birth && death) {
    return birth + '–' + death;
  }
  if (birth) {
    return birth + '–';
  }
  if (death) {
    return '–' + death;
  }
  return typeof fallback === 'string' ? fallback : '';
}
