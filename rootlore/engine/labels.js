'use strict';

/**
 * Русские подписи интерфейса «Корнеслов».
 *
 * Все видимые пользователю строки собраны в словаре `ru`, чтобы текст
 * правился в одном месте. `t(key)` отдаёт подпись по ключу, а при
 * опечатке возвращает сам ключ — интерфейс не падает.
 * @module engine/labels
 */

/**
 * Словарь подписей: ключ (английский) → текст (русский, кириллица).
 * @type {Object<string, string>}
 */
export const ru = {
  appTitle: 'Корнеслов',
  searchPlaceholder: 'Поиск персоны',
  searchEmpty: 'Ничего не найдено',
  openGedcom: 'Открыть GEDCOM',
  publicMode: 'Публичный режим',
  publicModeHint: 'Скрыть данные живых персон',
  theme: 'Тема',

  filters: 'Фильтры',
  filterYears: 'Годы',
  filterFrom: 'от',
  filterTo: 'до',
  filterStatus: 'Статус',
  statusAll: 'Все',
  statusConfirmed: 'Подтверждено',
  statusHypothesis: 'Гипотеза',
  aliveOnly: 'Только живые',
  reset: 'Сбросить',

  panelTitle: 'Персона',
  panelHint: 'Выберите персону на холсте, чтобы увидеть карточку.',
  datesUnknown: 'даты неизвестны',
  aliveHidden: 'жив (данные скрыты)',
  badgeConfirmed: '✅ подтверждено',
  badgeHypothesis: '❓ гипотеза',
  note: 'Примечание',
  source: 'Источник',
  parents: 'Родители',
  spouses: 'Супруги',
  children: 'Дети',
  empty: '—',
  focus: 'В фокус',
  link: 'Связь с…',
  linkHint: 'Показать родство с другой персоной',

  kinPickA: 'Персона A',
  kinPickB: 'Персона B',
  kinHint: 'Выберите две персоны, чтобы увидеть родство',

  legendConfirmed: 'CONFIRMED — есть источник',
  legendHypothesis: 'HYPOTHESIS — требует проверки',
  legendMarriage: 'брак',
  countPersons: 'персон',
  countFamilies: 'семей',
  zoomIn: 'Увеличить',
  zoomOut: 'Уменьшить',
  fit: 'Уместить всё',
};

/**
 * Возвращает подпись по ключу (при отсутствии — сам ключ).
 * @param {string} key ключ подписи
 * @return {string} русский текст или ключ
 */
export function t(key) {
  const text = ru[key];
  return text === undefined ? String(key) : text;
}
