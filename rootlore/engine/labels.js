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
  builtinTree: 'Наше дерево',
  uploadOk: '✓ загружено',
  uploadFailed: 'не удалось загрузить',
  uploadErrors: 'Причины',
  uploadWarnings: 'Предупреждения',
  uploadDup: 'возможный дубль',
  uploadShow: 'Показать',
  uploadCancel: 'Отмена',
  uploadType: 'это не файл GEDCOM (.ged или .gedcom)',
  uploadReadError: 'не удалось прочитать файл',
  publicMode: 'Публичный режим',
  publicModeHint: 'Скрыть данные живых персон',
  theme: 'Тема',
  themeLight: 'Светлая тема',
  themeDark: 'Тёмная тема',

  filters: 'Фильтры',
  filterYears: 'Годы',
  filterFrom: 'от',
  filterTo: 'до',
  filterStatus: 'Статус',
  statusAll: 'Все',
  statusConfirmed: 'Подтверждено',
  statusHypothesis: 'Гипотеза',
  aliveOnly: 'Только живые',
  reset: 'Сбросить всё',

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
  countLinks: 'связей',
  print: 'Печать',
  printTitle: 'Печать дерева',
  printFormat: 'Формат листа',
  printRecommended: 'рекомендуется',
  printLandscape: 'альбомная ориентация',
  printPortrait: 'книжная ориентация',
  printScale: 'масштаб',
  printFont: 'шрифт',
  printPt: 'пт',
  printWarningSmall: 'Текст на этом формате мелкий — лучше ' +
      'выбрать A0 или другой вид.',
  printEmpty: 'В этом виде нет персон для печати.',
  printAction: 'Печать',
  printKicker: 'Семейный архив · печать',
  printDocTitle: 'РОДОСЛОВНОЕ ДРЕВО',
  printLegendKin: 'линии родства',
  printLegendMarriage: 'брак',
  printLegendDates: 'даты жизни: год рождения — год смерти',
  printFootLeft: 'Родословное древо',
  printFootRight: 'формат',
  printMm: 'мм',
  printPreview: 'Предпросмотр листа',
  printPreviewNote: 'Так древо будет выглядеть на печатном листе',
  printPreviewTiles: 'Сетка листов A4',
  printSheets: 'листов',
  printOverlap: 'перекрытие',
  printOrder: 'порядок печати — по номерам',
  printA4Title: 'A4',
  printA4TileHint: 'мозаика листов',
  printA4Hint: 'Печатайте 100% без масштабирования и без колонтитулов; ' +
    'листы идут по порядку: слева направо, сверху вниз. ' +
    'Клейте внахлёст и совмещайте по линиям и именам.',
  zoomIn: 'Увеличить',
  zoomOut: 'Уменьшить',
  fit: 'Уместить всё',
  minimap: 'Обзор дерева',

  slice: 'Срез',
  sliceOff: 'выкл',
  sliceHint: 'Приглушить персон, не живших в выбранном году',

  layout: 'Раскладка',
  layoutMode: 'Режим',
  modeHierarchy: 'Иерархия',
  modeRadial: 'Радиальная',
  spread: 'Разрядка',
  linkLength: 'Длина связей',

  stats: 'Статистика',
  statsTitle: 'Статистика дерева',
  statsPersons: 'персон',
  statsFamilies: 'семей',
  statsByStatus: 'По статусам',
  statsByGeneration: 'По поколениям',
  statsBySurname: 'Топ фамилий',
  statsByPlace: 'Топ мест',
  statsNoSurname: 'без фамилии',
  statsGeneration: 'Поколение',
  statsNone: 'нет данных',
  statsClose: 'Закрыть',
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
