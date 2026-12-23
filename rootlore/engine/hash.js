'use strict';

/**
 * Состояние «Корнеслова» в адресе страницы.
 *
 * `readHash` разбирает фрагмент адреса (`#view=…&person=…`), `writeHash`
 * собирает его обратно, `applyHash` записывает состояние в адрес через
 * `history.replaceState` (без новых записей истории). Фильтры и настройки
 * раскладки кодируются одним параметром `filter` в виде пар
 * `ключ:значение`, соединённых тильдой; значения по умолчанию не пишутся,
 * поэтому адрес остаётся коротким.
 * @module engine/hash
 */

/**
 * Значения по умолчанию для фильтров и раскладки.
 * @return {Object} настройки по умолчанию
 */
function hashDefaults() {
  return {
    years: [null, null],
    status: 'all',
    aliveOnly: false,
    slice: {on: false, year: null},
    layout: {mode: 'hierarchy', spread: 1, linkLength: 1},
  };
}

/**
 * Приводит строку к конечному числу (иначе null).
 * @param {string} value текстовое значение
 * @return {?number} число или null
 */
function hashNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/**
 * Безопасно декодирует значение параметра (битый ввод не роняет разбор).
 * @param {string} value закодированное значение
 * @return {string} декодированное значение
 */
function hashDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    return value;
  }
}

/**
 * Разбирает параметр `filter`.
 * @param {?string} text строка вида `status:CONFIRMED~from:1600`
 * @return {Object} настройки фильтра и раскладки
 */
function hashParseFilter(text) {
  const filter = hashDefaults();
  if (!text) {
    return filter;
  }
  for (const part of String(text).split('~')) {
    const colon = part.indexOf(':');
    const key = colon === -1 ? part : part.slice(0, colon);
    const value = colon === -1 ? '' : part.slice(colon + 1);
    if (key === 'status' && value) {
      filter.status = value;
    } else if (key === 'from') {
      filter.years[0] = hashNumber(value);
    } else if (key === 'to') {
      filter.years[1] = hashNumber(value);
    } else if (key === 'alive') {
      filter.aliveOnly = value === '1';
    } else if (key === 'slice') {
      const year = hashNumber(value);
      filter.slice = {on: year !== null, year: year};
    } else if (key === 'mode' && value) {
      filter.layout.mode = value;
    } else if (key === 'spread') {
      const spread = hashNumber(value);
      if (spread !== null) {
        filter.layout.spread = spread;
      }
    } else if (key === 'link') {
      const link = hashNumber(value);
      if (link !== null) {
        filter.layout.linkLength = link;
      }
    }
  }
  return filter;
}

/**
 * Собирает параметр `filter` (значения по умолчанию не пишутся).
 * @param {Object=} filter настройки фильтра и раскладки
 * @return {string} строка фильтра (пустая, если всё по умолчанию)
 */
function hashBuildFilter(filter) {
  const source = filter || {};
  const years = Array.isArray(source.years) ? source.years : [null, null];
  const slice = source.slice || {};
  const layout = source.layout || {};
  const parts = [];
  if (source.status && source.status !== 'all') {
    parts.push('status:' + source.status);
  }
  if (years[0] !== null && years[0] !== undefined) {
    parts.push('from:' + years[0]);
  }
  if (years[1] !== null && years[1] !== undefined) {
    parts.push('to:' + years[1]);
  }
  if (source.aliveOnly) {
    parts.push('alive:1');
  }
  if (slice.on && slice.year !== null && slice.year !== undefined) {
    parts.push('slice:' + slice.year);
  }
  if (layout.mode && layout.mode !== 'hierarchy') {
    parts.push('mode:' + layout.mode);
  }
  if (typeof layout.spread === 'number' && layout.spread !== 1) {
    parts.push('spread:' + layout.spread);
  }
  if (typeof layout.linkLength === 'number' && layout.linkLength !== 1) {
    parts.push('link:' + layout.linkLength);
  }
  return parts.join('~');
}

/**
 * Разбирает фрагмент адреса в состояние интерфейса.
 * @param {string=} text фрагмент (без параметра берётся из адреса)
 * @return {Object} {view, person, public, theme, filter}
 */
export function readHash(text) {
  let source = text;
  if (source === undefined || source === null) {
    source = (typeof window !== 'undefined' && window.location) ?
      window.location.hash : '';
  }
  const params = new Map();
  for (const part of String(source).replace(/^#/, '').split('&')) {
    if (part === '') {
      continue;
    }
    const eq = part.indexOf('=');
    const key = eq === -1 ? part : part.slice(0, eq);
    const value = eq === -1 ? '' : hashDecode(part.slice(eq + 1));
    params.set(key, value);
  }
  const theme = params.has('theme') ?
    (params.get('theme') === 'dark' ? 'dark' : 'light') : null;
  return {
    view: params.get('view') || null,
    person: params.get('person') || null,
    public: params.get('public') === '1',
    theme: theme,
    filter: hashParseFilter(params.get('filter')),
  };
}

/**
 * Собирает фрагмент адреса из состояния интерфейса.
 * @param {Object=} state состояние {view, person, public, theme, filter}
 * @return {string} фрагмент с ведущей решёткой (пустая строка — нет данных)
 */
export function writeHash(state) {
  const source = state || {};
  const parts = [];
  if (source.view) {
    parts.push('view=' + encodeURIComponent(source.view));
  }
  if (source.person) {
    parts.push('person=' + encodeURIComponent(source.person));
  }
  if (source.public) {
    parts.push('public=1');
  }
  if (source.theme === 'dark') {
    parts.push('theme=dark');
  }
  const filter = hashBuildFilter(source.filter);
  if (filter) {
    parts.push('filter=' + filter);
  }
  return parts.length === 0 ? '' : '#' + parts.join('&');
}

/**
 * Записывает состояние в адрес без новой записи истории.
 *
 * Если `history` недоступна (например, вне браузера), функция лишь
 * возвращает собранный фрагмент. Ошибки `replaceState` (некоторые схемы
 * адресов) перехватываются: адрес остаётся прежним, интерфейс — рабочим.
 * @param {Object=} state состояние интерфейса
 * @param {Object=} target объект истории (по умолчанию `window.history`)
 * @return {string} собранный фрагмент
 */
export function applyHash(state, target) {
  const hash = writeHash(state);
  const history = target || (typeof window !== 'undefined' ?
    window.history : null);
  if (!history || typeof history.replaceState !== 'function') {
    return hash;
  }
  const loc = typeof window !== 'undefined' ? window.location : null;
  const url = loc ? loc.pathname + loc.search + hash : hash;
  try {
    history.replaceState(null, '', url);
  } catch (error) {
    if (loc && 'hash' in loc) {
      loc.hash = hash;
    }
  }
  return hash;
}
