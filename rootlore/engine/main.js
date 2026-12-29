'use strict';

/**
 * Точка входа движка «Корнеслов».
 *
 * Собирает каркас интерфейса (шапка, вкладки видов, холст, панель
 * персоны, легенда), нормализует встроенные данные, выбирает фокус
 * и рисует вид «Родословная». Зум и пан работают через
 * `requestAnimationFrame` с лёгкой инерцией.
 * @module engine/main
 */

import {normalize} from './dataset.js';
import {TOKENS} from './theme.js';
import {views} from './views.js';
import {openPanel} from './panel.js';
import {filterPersons, find} from './search.js';
import {pickFocus, pickUploadFocus} from './focus.js';
import {pickFanFocus} from './layouts/fan.js';
import {applyPrivacy} from './privacy.js';
import {mountUpload, builtinModel, pickupDataset} from './upload.js';
import {t} from './labels.js';
import {aliveIn, yearRange} from './slice.js';
import {computeStats} from './stats.js';
import {renderMinimap} from './minimap.js';
import {cull, lodFor} from './render.js';
import {readHash, applyHash} from './hash.js';
import {openDialog} from './dialog.js';
import {formatYears} from './format.js';
import {openPrintDialog} from './print.js';

/** Минимальный масштаб сцены (позволяет уместить очень большое дерево). */
const MIN_SCALE = 0.05;
/** Максимальный масштаб сцены. */
const MAX_SCALE = 3;
/** Доля последнего смещения, уходящая в инерцию (мягкое затухание). */
const GLIDE = 0.25;
/** Порог смещения (px), после которого нажатие считается перетаскиванием. */
const DRAG_THRESHOLD = 4;
/** Шаг кнопок зума. */
const ZOOM_STEP = 1.2;
/** Шаг пана стрелками клавиатуры, px. */
const PAN_STEP = 60;
/** Отступ «уместить всё», px. */
const FIT_PADDING = 40;
/**
 * Порог числа узлов, ниже которого отсечение не применяется.
 *
 * Малые деревья рисуются целиком (поведение не меняется), отсечение
 * включается только на больших раскладках (Review Focus #4).
 */
const CULL_MIN_NODES = 400;

/**
 * Создаёт элемент с классом и текстом.
 * @param {string} tag имя тега
 * @param {string=} className класс (CSS)
 * @param {string=} text текст содержимого
 * @return {Element} готовый элемент
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined && text !== null) {
    node.textContent = text;
  }
  return node;
}

/**
 * Собирает строку годов жизни персоны (подпись узла).
 *
 * Логика живёт в общем `formatYears`: карточка персоны и подпись узла
 * не должны расходиться. Без дат подпись узла пуста.
 * @param {Object} person персона модели
 * @return {string} годы (пустая строка, если данных нет)
 */
export function yearsOf(person) {
  return formatYears(person, '');
}

/**
 * Создаёт контроллер зума и пана холста.
 * @param {Element} canvas элемент холста
 * @param {Element} viewport трансформируемый слой сцены
 * @param {Function=} onPaint обработчик после каждой перерисовки камеры
 * @return {Object} методы управления камерой
 */
function createCamera(canvas, viewport, onPaint) {
  const view = {x: 0, y: 0, k: 1};
  let frame = 0;
  let velocityX = 0;
  let velocityY = 0;
  let armed = false;
  let dragging = false;
  let pressX = 0;
  let pressY = 0;
  let lastX = 0;
  let lastY = 0;

  /**
   * Ограничивает масштаб допустимым диапазоном.
   * @param {number} k желаемый масштаб
   * @return {number} масштаб в границах
   */
  function clampScale(k) {
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE, k));
  }

  /**
   * Применяет текущее состояние камеры к вьюпорту.
   * @return {void}
   */
  function paint() {
    viewport.style.transform = 'translate(' + view.x + 'px, ' + view.y +
      'px) scale(' + view.k + ')';
    if (typeof onPaint === 'function') {
      onPaint();
    }
  }

  /**
   * Батчит перерисовку в ближайший кадр.
   * @return {void}
   */
  function schedule() {
    if (frame) {
      return;
    }
    frame = requestAnimationFrame(() => {
      frame = 0;
      paint();
    });
  }

  /**
   * Плавно доезжает по инерции после перетаскивания.
   * @return {void}
   */
  function glide() {
    if (!velocityX && !velocityY) {
      return;
    }
    view.x += velocityX;
    view.y += velocityY;
    velocityX *= 0.8;
    velocityY *= 0.8;
    if (Math.abs(velocityX) < 0.2) {
      velocityX = 0;
    }
    if (Math.abs(velocityY) < 0.2) {
      velocityY = 0;
    }
    paint();
    if (velocityX || velocityY) {
      requestAnimationFrame(glide);
    }
  }

  /**
   * Масштабирует сцену так, чтобы точка под курсором осталась на месте.
   * @param {number} px координата курсора по X внутри холста
   * @param {number} py координата курсора по Y внутри холста
   * @param {number} factor множитель масштаба
   * @return {void}
   */
  function zoomAt(px, py, factor) {
    const next = clampScale(view.k * factor);
    const ratio = next / view.k;
    view.x = px - (px - view.x) * ratio;
    view.y = py - (py - view.y) * ratio;
    view.k = next;
    schedule();
  }

  /**
   * Возвращает координаты события относительно холста.
   * @param {Event} event событие указателя или колеса
   * @return {Object} {x, y}
   */
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return {x: event.clientX - rect.left, y: event.clientY - rect.top};
  }

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const at = point(event);
    zoomAt(at.x, at.y, event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
  }, {passive: false});

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) {
      return;
    }
    // Захват указателя НЕ берём здесь: иначе браузер перенаправит
    // pointerup/click на холст и клик по узлу не сработает.
    armed = true;
    dragging = false;
    velocityX = 0;
    velocityY = 0;
    pressX = event.clientX;
    pressY = event.clientY;
    lastX = event.clientX;
    lastY = event.clientY;
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!armed) {
      return;
    }
    if (!dragging) {
      const movedX = event.clientX - pressX;
      const movedY = event.clientY - pressY;
      if (Math.hypot(movedX, movedY) < DRAG_THRESHOLD) {
        return;
      }
      // Порог пройден — только теперь это перетаскивание: захватываем
      // указатель, чтобы не потерять его за пределами холста.
      dragging = true;
      canvas.classList.add('is-dragging');
      if (canvas.setPointerCapture) {
        canvas.setPointerCapture(event.pointerId);
      }
    }
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    velocityX = dx * GLIDE;
    velocityY = dy * GLIDE;
    view.x += dx;
    view.y += dy;
    schedule();
  });

  /**
   * Завершает взаимодействие с указателем: если было перетаскивание —
   * отпускает захват и запускает инерцию; простой клик не трогает.
   * @param {Event} event событие указателя
   * @return {void}
   */
  function release(event) {
    if (!armed) {
      return;
    }
    armed = false;
    if (!dragging) {
      return;
    }
    dragging = false;
    canvas.classList.remove('is-dragging');
    if (canvas.hasPointerCapture && event.pointerId !== undefined &&
        canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    glide();
  }

  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // Указатель ушёл с холста до начала перетаскивания — снимаем нажатие,
  // чтобы «зависшее» состояние не запускало пан без кнопки.
  canvas.addEventListener('pointerleave', () => {
    if (armed && !dragging) {
      armed = false;
    }
  });

  /**
   * Масштабирует вокруг центра холста.
   * @param {number} factor множитель масштаба
   * @return {void}
   */
  function zoomBy(factor) {
    const rect = canvas.getBoundingClientRect();
    zoomAt(rect.width / 2, rect.height / 2, factor);
  }

  /**
   * Умещает всю раскладку в холст.
   * @param {Object} bounds границы сцены
   * @param {number=} limit верхний предел масштаба (по умолчанию MAX)
   * @return {void}
   */
  function fit(bounds, limit) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(bounds.width, 1);
    const height = Math.max(bounds.height, 1);
    const cap = typeof limit === 'number' ? limit : MAX_SCALE;
    const k = clampScale(Math.min(cap,
        (rect.width - FIT_PADDING * 2) / width,
        (rect.height - FIT_PADDING * 2) / height));
    view.k = k;
    view.x = rect.width / 2 - (bounds.minX + bounds.width / 2) * k;
    view.y = rect.height / 2 - (bounds.minY + bounds.height / 2) * k;
    schedule();
  }

  /**
   * Ставит узел в центр холста при заданном масштабе.
   * @param {Object} node узел раскладки
   * @param {number} k масштаб
   * @return {void}
   */
  function center(node, k) {
    const rect = canvas.getBoundingClientRect();
    view.k = clampScale(k);
    view.x = rect.width / 2 - (node.x + node.w / 2) * view.k;
    view.y = rect.height / 2 - (node.y + node.h / 2) * view.k;
    schedule();
  }

  /**
   * Ставит произвольную точку мира в центр холста (для миникарты).
   * @param {number} wx координата мира по X
   * @param {number} wy координата мира по Y
   * @return {void}
   */
  function centerWorld(wx, wy) {
    const rect = canvas.getBoundingClientRect();
    view.x = rect.width / 2 - wx * view.k;
    view.y = rect.height / 2 - wy * view.k;
    schedule();
  }

  /**
   * Смещает сцену на заданный вектор (шаг пана клавиатуры).
   * @param {number} dx смещение по X, px
   * @param {number} dy смещение по Y, px
   * @return {void}
   */
  function panBy(dx, dy) {
    view.x += dx;
    view.y += dy;
    schedule();
  }

  return {
    view: view,
    paint: paint,
    zoomBy: zoomBy,
    fit: fit,
    center: center,
    centerWorld: centerWorld,
    panBy: panBy,
  };
}

/**
 * Строит шапку с логотипом, поиском и кнопками.
 * @return {Object} {bar, search, results, gedcom, builtin, publicMode}
 */
function buildToolbar() {
  const bar = el('header', 'toolbar');
  bar.appendChild(el('h1', 'logo', t('appTitle')));

  const box = el('div', 'searchbox');
  const search = el('input', 'search');
  search.type = 'search';
  search.placeholder = t('searchPlaceholder');
  search.setAttribute('aria-label', t('searchPlaceholder'));
  const results = el('ul', 'search-results');
  results.hidden = true;
  box.appendChild(search);
  box.appendChild(results);
  bar.appendChild(box);

  const actions = el('div', 'toolbar-actions');
  const gedcom = el('button', 'button', t('openGedcom'));
  gedcom.type = 'button';
  // Кнопка возврата к встроенному дереву: появляется только после
  // успешной загрузки чужого файла.
  const builtin = el('button', 'button', t('builtinTree'));
  builtin.type = 'button';
  builtin.hidden = true;
  const publicMode = el('button', 'button', t('publicMode'));
  publicMode.type = 'button';
  publicMode.title = t('publicModeHint');
  publicMode.setAttribute('aria-label', t('publicModeHint'));
  publicMode.setAttribute('aria-pressed', 'false');
  const print = el('button', 'button', t('print'));
  print.type = 'button';
  print.title = t('printTitle');
  print.setAttribute('aria-label', t('printTitle'));
  const stats = el('button', 'button', t('stats'));
  stats.type = 'button';
  stats.setAttribute('aria-label', t('statsTitle'));
  const theme = el('button', 'button', t('theme'));
  theme.type = 'button';
  theme.setAttribute('aria-label', t('themeLight'));
  theme.setAttribute('aria-pressed', 'false');
  actions.appendChild(gedcom);
  actions.appendChild(builtin);
  actions.appendChild(publicMode);
  actions.appendChild(print);
  actions.appendChild(stats);
  actions.appendChild(theme);
  bar.appendChild(actions);
  return {bar: bar, search: search, results: results,
    gedcom: gedcom, builtin: builtin, publicMode: publicMode, print: print,
    stats: stats, theme: theme};
}

/**
 * Строит панель фильтров, «Срез», режим раскладки и её регуляторы.
 *
 * Панель ничего не перестраивает: при любом изменении она лишь зовёт
 * `onChange` с текущими настройками. Регуляторы раскладки активируются
 * только для видов, которые их поддерживают (`setView`).
 * @param {Object} range диапазон лет дерева {min, max}
 * @param {Function} onChange обработчик настроек
 * @param {Function=} onReset обработчик полного сброса (все фильтры и вид)
 * @return {Object} {bar, setRange, setView}
 */
function buildFilters(range, onChange, onReset) {
  const bar = el('div', 'filters');
  bar.appendChild(el('span', 'filters-title', t('filters')));

  const years = el('span', 'filter-group');
  years.appendChild(el('span', null, t('filterYears')));
  const from = el('input', 'filter-year');
  from.type = 'number';
  from.placeholder = t('filterFrom');
  from.setAttribute('aria-label', t('filterFrom'));
  const dash = el('span', null, '–');
  const to = el('input', 'filter-year');
  to.type = 'number';
  to.placeholder = t('filterTo');
  to.setAttribute('aria-label', t('filterTo'));
  years.appendChild(from);
  years.appendChild(dash);
  years.appendChild(to);
  bar.appendChild(years);

  const status = el('label', 'filter-group');
  status.appendChild(el('span', null, t('filterStatus')));
  const select = el('select', 'filter-status');
  for (const pair of [
    ['all', t('statusAll')],
    ['CONFIRMED', t('statusConfirmed')],
    ['HYPOTHESIS', t('statusHypothesis')],
  ]) {
    const option = el('option', null, pair[1]);
    option.value = pair[0];
    select.appendChild(option);
  }
  status.appendChild(select);
  bar.appendChild(status);

  const alive = el('label', 'filter-alive');
  const aliveBox = el('input');
  aliveBox.type = 'checkbox';
  alive.appendChild(aliveBox);
  alive.appendChild(el('span', null, t('aliveOnly')));
  bar.appendChild(alive);

  // «Срез»: включение и ползунок года (диапазон берётся из данных).
  const slice = el('label', 'filter-group slice');
  const sliceBox = el('input', 'slice-toggle');
  sliceBox.type = 'checkbox';
  sliceBox.setAttribute('aria-label', t('slice'));
  slice.appendChild(sliceBox);
  slice.appendChild(el('span', null, t('slice')));
  const sliceYear = el('input', 'range slice-range');
  sliceYear.type = 'range';
  sliceYear.min = String(range && range.min ? range.min : 0);
  sliceYear.max = String(range && range.max ? range.max : 0);
  sliceYear.value = String(range && range.max ? range.max : 0);
  sliceYear.title = t('sliceHint');
  sliceYear.setAttribute('aria-label', t('sliceHint'));
  const sliceValue = el('span', 'slice-value', t('sliceOff'));
  slice.appendChild(sliceYear);
  slice.appendChild(sliceValue);
  bar.appendChild(slice);

  // Режим раскладки «Иерархия/Радиальная» и регуляторы «разрядка»,
  // «длина связей». Применяются к «Родословной» и «Часам».
  const layout = el('span', 'filter-group layout-group');
  layout.appendChild(el('span', null, t('layout')));
  const mode = el('select', 'layout-mode');
  for (const pair of [
    ['hierarchy', t('modeHierarchy')],
    ['radial', t('modeRadial')],
  ]) {
    const option = el('option', null, pair[1]);
    option.value = pair[0];
    mode.appendChild(option);
  }
  layout.appendChild(mode);
  layout.appendChild(el('span', null, t('spread')));
  const spread = el('input', 'range layout-spread');
  spread.type = 'range';
  spread.min = '0.4';
  spread.max = '3';
  spread.step = '0.1';
  spread.value = '1';
  spread.setAttribute('aria-label', t('spread'));
  layout.appendChild(spread);
  layout.appendChild(el('span', null, t('linkLength')));
  const link = el('input', 'range layout-link');
  link.type = 'range';
  link.min = '0.5';
  link.max = '3';
  link.step = '0.1';
  link.value = '1';
  link.setAttribute('aria-label', t('linkLength'));
  layout.appendChild(link);
  bar.appendChild(layout);

  const reset = el('button', 'button', t('reset'));
  reset.type = 'button';
  bar.appendChild(reset);

  // Активный вид запоминается, чтобы выключить «разрядку» в радиальном
  // режиме: там она бесполезна и вызывала бы лишнюю перерисовку.
  let activeView = 'ancestry';

  /**
   * Обновляет подпись «Срез» (год или «выкл»).
   * @return {void}
   */
  const refreshSlice = () => {
    sliceValue.textContent = sliceBox.checked ?
      sliceYear.value : t('sliceOff');
  };

  /**
   * Включает и выключает регуляторы раскладки по виду и режиму.
   * @return {void}
   */
  const refreshLayout = () => {
    const canMode = activeView === 'ancestry';
    const canSpacing = activeView === 'ancestry' ||
      activeView === 'hourglass';
    const radial = mode.value === 'radial';
    mode.disabled = !canMode;
    spread.disabled = !canSpacing || (canMode && radial);
    link.disabled = !canSpacing;
    layout.classList.toggle('is-disabled', !canSpacing);
  };

  /**
   * Отдаёт текущие настройки панели наружу.
   * @return {void}
   */
  const emit = () => {
    onChange({
      years: [from.value === '' ? null : Number(from.value),
        to.value === '' ? null : Number(to.value)],
      status: select.value,
      aliveOnly: aliveBox.checked,
      slice: {
        on: sliceBox.checked,
        year: sliceYear.value === '' ? null : Number(sliceYear.value),
      },
      layout: {
        mode: mode.value,
        spread: Number(spread.value),
        linkLength: Number(link.value),
      },
    });
  };
  from.addEventListener('input', emit);
  to.addEventListener('input', emit);
  select.addEventListener('change', emit);
  aliveBox.addEventListener('change', emit);
  sliceBox.addEventListener('change', () => {
    refreshSlice();
    emit();
  });
  sliceYear.addEventListener('input', () => {
    refreshSlice();
    emit();
  });
  mode.addEventListener('change', () => {
    refreshLayout();
    emit();
  });
  spread.addEventListener('input', emit);
  link.addEventListener('input', emit);
  reset.addEventListener('click', () => {
    from.value = '';
    to.value = '';
    select.value = 'all';
    aliveBox.checked = false;
    sliceBox.checked = false;
    sliceYear.value = sliceYear.max;
    mode.value = 'hierarchy';
    spread.value = '1';
    link.value = '1';
    refreshSlice();
    refreshLayout();
    emit();
    if (typeof onReset === 'function') {
      onReset();
    }
  });

  return {
    bar: bar,

    /**
     * Задаёт новый диапазон лет «Среза» (после загрузки дерева).
     * @param {Object} next диапазон {min, max}
     * @return {void}
     */
    setRange(next) {
      sliceYear.min = String(next && next.min ? next.min : 0);
      sliceYear.max = String(next && next.max ? next.max : 0);
      sliceYear.value = sliceYear.max;
      sliceBox.checked = false;
      refreshSlice();
    },

    /**
     * Переключает регуляторы под активный вид.
     * @param {string} viewId идентификатор активного вида
     * @return {void}
     */
    setView(viewId) {
      activeView = viewId;
      refreshLayout();
    },

    /**
     * Сбрасывает фильтры «годы / статус / живые» и их элементы.
     *
     * Вызывается при загрузке нового дерева, чтобы старые фильтры и их
     * подписи не применялись к чужим данным.
     * @return {void}
     */
    resetFilters() {
      from.value = '';
      to.value = '';
      select.value = 'all';
      aliveBox.checked = false;
      refreshSlice();
    },

    /**
     * Записывает в элементы управления настройки из адреса.
     * @param {Object=} settings настройки в форме emit()
     * @return {void}
     */
    setFilter(settings) {
      const source = settings || {};
      const years = Array.isArray(source.years) ? source.years : [];
      from.value = years[0] === null || years[0] === undefined ?
        '' : String(years[0]);
      to.value = years[1] === null || years[1] === undefined ?
        '' : String(years[1]);
      select.value = source.status || 'all';
      aliveBox.checked = Boolean(source.aliveOnly);
      const slice = source.slice || {};
      sliceBox.checked = Boolean(slice.on);
      if (slice.on && slice.year !== null && slice.year !== undefined) {
        sliceYear.value = String(slice.year);
      }
      const settingsLayout = source.layout || {};
      mode.value = settingsLayout.mode || 'hierarchy';
      if (typeof settingsLayout.spread === 'number') {
        spread.value = String(settingsLayout.spread);
      }
      if (typeof settingsLayout.linkLength === 'number') {
        link.value = String(settingsLayout.linkLength);
      }
      refreshSlice();
      refreshLayout();
    },
  };
}

/**
 * Строит панель вида «Связь»: два поля выбора персон с автодополнением.
 *
 * Каждое поле повторяет поведение шапки: до 20 совпадений, выбор мышью
 * отдаёт идентификатор в `onPick(side, id)`. Подпись родства обновляет
 * вызывающий код. Модель запрашивается через `getModel`, чтобы смена
 * публичного режима подхватывалась без пересборки панели.
 * @param {Function} getModel функция, отдающая текущую модель
 * @param {Function} onPick обработчик выбора (side, id)
 * @return {Object} {bar, label, fill, focusB}
 */
function buildKinship(getModel, onPick) {
  const bar = el('div', 'kinship');
  bar.hidden = true;

  /**
   * Строит одно поле выбора персоны.
   * @param {string} title заголовок поля
   * @param {string} side сторона пары ('a' или 'b')
   * @return {Object} {box, input}
   */
  function field(title, side) {
    const box = el('div', 'kinship-field');
    box.appendChild(el('span', 'kinship-title', title));
    const wrap = el('div', 'searchbox kinship-search');
    const input = el('input', 'search');
    input.type = 'search';
    input.placeholder = t('searchPlaceholder');
    input.setAttribute('aria-label', title);
    const results = el('ul', 'search-results');
    results.hidden = true;
    wrap.appendChild(input);
    wrap.appendChild(results);
    box.appendChild(wrap);

    const run = () => {
      const query = input.value;
      results.textContent = '';
      if (!query || query.trim() === '') {
        results.hidden = true;
        return;
      }
      const ids = find(getModel(), query).slice(0, 20);
      if (ids.length === 0) {
        results.appendChild(el('li', 'search-empty', t('searchEmpty')));
      }
      for (const id of ids) {
        const person = getModel().person(id);
        const item = el('li', 'search-item');
        const hit = el('button', 'search-hit', person ? person.name : id);
        hit.type = 'button';
        hit.addEventListener('click', () => {
          input.value = person ? person.name : id;
          results.hidden = true;
          onPick(side, id);
        });
        item.appendChild(hit);
        results.appendChild(item);
      }
      results.hidden = false;
    };
    input.addEventListener('input', run);
    input.addEventListener('focus', () => {
      if (input.value.trim() !== '') {
        run();
      }
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        input.value = '';
        results.hidden = true;
      }
    });
    input.addEventListener('blur', () => {
      setTimeout(() => {
        results.hidden = true;
      }, 150);
    });
    return {box: box, input: input};
  }

  const a = field(t('kinPickA'), 'a');
  const b = field(t('kinPickB'), 'b');
  const label = el('p', 'kinship-label', t('kinHint'));
  bar.appendChild(a.box);
  bar.appendChild(b.box);
  bar.appendChild(label);

  return {
    bar: bar,
    label: label,

    /**
     * Записывает персону в поле (без идентификатора — очищает).
     * @param {string} side сторона пары ('a' или 'b')
     * @param {?string} id идентификатор персоны
     * @return {void}
     */
    fill(side, id) {
      const input = side === 'a' ? a.input : b.input;
      if (!id) {
        input.value = '';
        return;
      }
      const person = getModel().person(id);
      input.value = person ? person.name : id;
    },

    /**
     * Переводит фокус во поле «Персона B».
     * @return {void}
     */
    focusB() {
      b.input.focus();
    },
  };
}

/**
 * Строит полосу вкладок видов.
 * @param {string} activeId активный вид
 * @param {Function} onSelect обработчик выбора вида
 * @return {Object} {bar, buttons}
 */
function buildTabs(activeId, onSelect) {
  const bar = el('nav', 'tabs');
  bar.setAttribute('role', 'tablist');
  const buttons = new Map();
  for (const view of views.list()) {
    const enabled = Boolean(view.layout && view.render);
    const button = el('button', 'tab', view.title);
    button.type = 'button';
    button.dataset.view = view.id;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-label', view.title);
    button.setAttribute('aria-selected', view.id === activeId ?
      'true' : 'false');
    if (enabled) {
      button.addEventListener('click', () => onSelect(view.id));
    } else {
      button.classList.add('is-disabled');
      button.disabled = true;
    }
    if (view.id === activeId) {
      button.classList.add('is-active');
    }
    bar.appendChild(button);
    buttons.set(view.id, button);
  }
  return {bar: bar, buttons: buttons};
}

/**
 * Строит пункт легенды (маркер и подпись).
 * @param {string} swatchClass класс маркера
 * @param {string} text подпись
 * @return {Element} элемент .legend-item
 */
function legendItem(swatchClass, text) {
  const item = el('span', 'legend-item');
  item.appendChild(el('span', 'legend-swatch ' + swatchClass));
  item.appendChild(el('span', null, text));
  return item;
}

/**
 * Строит легенду с контролами зума.
 *
 * Возвращает и сам элемент, и узел со счётчиками: после загрузки чужого
 * GEDCOM счётчики нужно обновлять без пересборки легенды.
 * @param {Object} counts счётчики {persons, families}
 * @param {Object} handlers обработчики {onZoomIn, onZoomOut, onFit}
 * @return {Object} {el, counts} — элемент и узел счётчиков
 */
function buildLegend(counts, handlers) {
  const legend = el('footer', 'legend');
  legend.appendChild(legendItem('is-ok', t('legendConfirmed')));
  legend.appendChild(legendItem('is-hyp', t('legendHypothesis')));
  legend.appendChild(legendItem('is-spouse', t('legendMarriage')));
  const countsNode = el('span', 'legend-item',
      counts.persons + ' ' + t('countPersons') + ' · ' +
      counts.families + ' ' + t('countFamilies'));
  legend.appendChild(countsNode);

  const zoom = el('div', 'zoom');
  const minus = el('button', 'zoom-button', '−');
  minus.type = 'button';
  minus.title = t('zoomOut');
  minus.setAttribute('aria-label', t('zoomOut'));
  minus.addEventListener('click', handlers.onZoomOut);
  const plus = el('button', 'zoom-button', '+');
  plus.type = 'button';
  plus.title = t('zoomIn');
  plus.setAttribute('aria-label', t('zoomIn'));
  plus.addEventListener('click', handlers.onZoomIn);
  const fit = el('button', 'button', t('fit'));
  fit.type = 'button';
  fit.setAttribute('aria-label', t('fit'));
  fit.addEventListener('click', handlers.onFit);
  zoom.appendChild(minus);
  zoom.appendChild(plus);
  zoom.appendChild(fit);
  legend.appendChild(zoom);
  return {el: legend, counts: countsNode};
}

/**
 * Упорядочивает счётчик «ключ → число» по убыванию.
 * @param {Object} bucket счётчик
 * @return {Array<Array>} пары [ключ, число], отсортированные
 */
function statsEntries(bucket) {
  return Object.keys(bucket).map((key) => [key, bucket[key]])
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/**
 * Переводит код статуса в русскую подпись.
 * @param {string} key код статуса
 * @return {string} подпись
 */
function statsStatusLabel(key) {
  if (key === 'CONFIRMED') {
    return t('statusConfirmed');
  }
  if (key === 'HYPOTHESIS') {
    return t('statusHypothesis');
  }
  return key === '' ? t('statsNone') : key;
}

/**
 * Открывает модалку со статистикой дерева.
 *
 * Счётчики считаются по текущей модели в момент открытия. Модалка
 * закрывается по кнопке, клику по фону и клавише Esc.
 * @param {Object} model модель дерева
 * @return {void}
 */
function openStats(model) {
  const stats = computeStats(model);
  const backdrop = el('div', 'report-backdrop');
  const box = el('div', 'report');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', t('statsTitle'));
  box.appendChild(el('h2', 'report-title', t('statsTitle')));

  const grid = el('div', 'stats-grid');
  const cell = (value, caption) => {
    const node = el('div', 'stats-cell');
    node.appendChild(el('span', 'stats-value', String(value)));
    node.appendChild(el('span', 'stats-caption', caption));
    return node;
  };
  grid.appendChild(cell(stats.persons, t('statsPersons')));
  grid.appendChild(cell(stats.families, t('statsFamilies')));
  box.appendChild(grid);

  /**
   * Добавляет в модалку список «подпись → число».
   * @param {string} title заголовок раздела
   * @param {Array<Array>} rows пары [подпись, число]
   * @return {void}
   */
  const addList = (title, rows) => {
    box.appendChild(el('h3', 'report-heading', title));
    if (rows.length === 0) {
      box.appendChild(el('p', 'panel-empty', t('statsNone')));
      return;
    }
    const list = el('ul', 'stats-list');
    for (const pair of rows) {
      const row = el('li', 'stats-row');
      row.appendChild(el('span', 'stats-label', pair[0]));
      row.appendChild(el('span', 'stats-count', String(pair[1])));
      list.appendChild(row);
    }
    box.appendChild(list);
  };

  addList(t('statsByStatus'), statsEntries(stats.byStatus)
      .map((pair) => [statsStatusLabel(pair[0]), pair[1]]));
  addList(t('statsByGeneration'), Object.keys(stats.byGeneration)
      .map(Number).sort((a, b) => a - b)
      .map((gen) => [t('statsGeneration') + ' ' + gen,
        stats.byGeneration[gen]]));
  addList(t('statsBySurname'), statsEntries(stats.bySurname)
      .slice(0, 10)
      .map((pair) => [pair[0] === '' ? t('statsNoSurname') : pair[0],
        pair[1]]));
  addList(t('statsByPlace'), statsEntries(stats.byPlace)
      .slice(0, 10));

  const actions = el('div', 'report-actions');
  const close = el('button', 'button', t('statsClose'));
  close.type = 'button';
  actions.appendChild(close);
  box.appendChild(actions);
  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  // Фокус, Escape и Tab берёт на себя общий механизм диалогов.
  const dismiss = openDialog(backdrop, box, null);
  close.addEventListener('click', dismiss);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      dismiss();
    }
  });
}

/**
 * Запускает движок: собирает каркас и рисует «Родословную».
 * @return {void}
 */
export function boot() {
  const app = document.getElementById('app');
  if (!app) {
    return;
  }
  const data = window.__ROOTLORE__;
  // `raw` — исходные данные; `model` — то, что показывается сейчас
  // (в публичном режиме — маскированная копия).
  let raw = normalize(data && Array.isArray(data.persons) ?
    data : {persons: [], families: []});
  let model = raw;

  // Состояние из адреса восстанавливается до первой отрисовки.
  const initial = readHash();
  const initialEntry = initial.view ? views.get(initial.view) : null;
  const initialView = initialEntry && initialEntry.layout &&
    initialEntry.render ? initial.view : 'ancestry';
  const initialPrivacy = Boolean(initial.public);
  model = initialPrivacy ? applyPrivacy(raw, true) : raw;
  const initialPerson = initial.person && model.person(initial.person) ?
    initial.person : null;

  const state = {
    view: initialView,
    focus: initialPerson || pickFocus(model),
    allowed: null,
    pair: {a: null, b: null},
    selected: initialPerson,
    privacy: initialPrivacy,
    theme: initial.theme === 'dark' ? 'dark' : 'light',
    mode: initial.filter.layout.mode,
    spread: initial.filter.layout.spread,
    linkLength: initial.filter.layout.linkLength,
    slice: initial.filter.slice,
    sliceSet: null,
    duplicates: new Set(),
  };
  // «Веер» — диаграмма предков фокуса. Если вид открыт без явной
  // персоны, берём того, у кого предков больше всего: фокус по
  // умолчанию (корень рода) дал бы одну-две карточки.
  if (state.view === 'fan' && !initialPerson) {
    state.focus = pickFanFocus(model) || state.focus;
  }
  const filter = {
    years: initial.filter.years,
    status: initial.filter.status,
    aliveOnly: initial.filter.aliveOnly,
  };

  const canvas = el('div', 'canvas');
  const viewport = el('div', 'viewport');
  canvas.appendChild(viewport);

  // Обзор сцены: последняя раскладка, её элементы и контроллер
  // миникарты (нужны отсечению, LOD и обновлению рамки).
  let lastLayout = null;
  let nodeElements = [];
  let minimapApi = null;
  let cullActive = false;
  let lastLayoutKey = state.mode + '|' + state.spread + '|' +
    state.linkLength;

  const minimapBox = el('div', 'minimap');
  minimapBox.hidden = true;
  minimapBox.setAttribute('aria-label', t('minimap'));

  const camera = createCamera(canvas, viewport, () => refreshViewport());

  const panel = el('aside', 'panel');

  const kinship = buildKinship(() => model, (side, id) => {
    state.pair[side] = id;
    draw();
  });
  canvas.appendChild(kinship.bar);
  canvas.appendChild(minimapBox);

  const workspace = el('div', 'workspace');
  workspace.appendChild(canvas);
  workspace.appendChild(panel);

  const toolbar = buildToolbar();

  let tabs = null;
  let filters = null;
  let lastBounds = {minX: 0, minY: 0, width: 0, height: 0};

  /**
   * Собирает описание текущего вьюпорта для отсечения и миникарты.
   * @return {Object} {x, y, k, width, height, center}
   */
  function currentViewport() {
    const rect = canvas.getBoundingClientRect();
    return {
      x: camera.view.x,
      y: camera.view.y,
      k: camera.view.k,
      width: rect.width,
      height: rect.height,

      /**
       * Ставит точку мира в центр холста (перенаправление в камеру).
       * @param {number} wx координата мира по X
       * @param {number} wy координата мира по Y
       * @return {void}
       */
      center(wx, wy) {
        camera.centerWorld(wx, wy);
      },
    };
  }

  /**
   * Применяет уровень детализации (LOD) к сцене по текущему масштабу.
   * @param {number} scale масштаб камеры
   * @return {void}
   */
  function applyLod(scale) {
    const level = lodFor(scale);
    viewport.classList.toggle('lod-dot', level === 'dot');
    viewport.classList.toggle('lod-compact', level === 'compact');
  }

  /**
   * Скрывает узлы вне видимой области (класс `is-culled`).
   *
   * Отсечение включается только на больших раскладках, поэтому малые
   * деревья (и смоук-проверки) видят всю сцену как раньше.
   * @param {Object} viewportInfo описание вьюпорта
   * @return {void}
   */
  function applyCull(viewportInfo) {
    const nodes = lastLayout && Array.isArray(lastLayout.nodes) ?
      lastLayout.nodes : [];
    if (nodes.length <= CULL_MIN_NODES) {
      if (cullActive) {
        for (const element of nodeElements) {
          element.classList.remove('is-culled');
        }
        cullActive = false;
      }
      return;
    }
    const visible = new Set(cull(lastLayout, viewportInfo));
    for (const element of nodeElements) {
      const want = !visible.has(element.dataset.id);
      if (element.classList.contains('is-culled') !== want) {
        element.classList.toggle('is-culled', want);
      }
    }
    cullActive = true;
  }

  /**
   * Обновляет миникарту, отсечение и LOD после движения камеры.
   * @return {void}
   */
  function refreshViewport() {
    const viewportInfo = currentViewport();
    applyLod(viewportInfo.k);
    applyCull(viewportInfo);
    if (minimapApi) {
      minimapApi.update(viewportInfo);
    }
  }

  /**
   * Превращает персону в подпись узла.
   * @param {string} id идентификатор персоны
   * @return {Object} {name, years, status}
   */
  function describePerson(id) {
    const person = model.person(id);
    if (!person) {
      return {name: id};
    }
    return {
      name: person.name || person.id,
      years: yearsOf(person),
      status: person.status,
    };
  }

  /**
   * Приглушает узлы, не прошедшие фильтр или «Срез» (класс `dimmed`).
   * @return {void}
   */
  function paintDim() {
    for (const element of nodeElements) {
      const id = element.dataset.id;
      const byFilter = state.allowed === null || state.allowed.has(id);
      const bySlice = state.sliceSet === null || state.sliceSet.has(id);
      element.classList.toggle('dimmed', !(byFilter && bySlice));
    }
  }

  /**
   * Пересчитывает множества фильтра и «Среза».
   *
   * Раскладка не меняется: несовпавшие узлы лишь получают `dimmed`.
   * @return {void}
   */
  function applyFilter() {
    const active = filter.status !== 'all' || filter.aliveOnly ||
      filter.years[0] !== null || filter.years[1] !== null;
    state.allowed = active ? new Set(filterPersons(model, filter)) : null;
    state.sliceSet = state.slice.on && state.slice.year !== null ?
      new Set(aliveIn(model, state.slice.year)) : null;
    paintDim();
  }

  /**
   * Собирает состояние интерфейса для адреса страницы.
   * @return {Object} состояние {view, person, public, theme, filter}
   */
  function hashState() {
    return {
      view: state.view,
      person: state.selected || state.focus || null,
      public: state.privacy,
      theme: state.theme,
      filter: {
        years: filter.years,
        status: filter.status,
        aliveOnly: filter.aliveOnly,
        slice: state.slice,
        layout: {
          mode: state.mode,
          spread: state.spread,
          linkLength: state.linkLength,
        },
      },
    };
  }

  /**
   * Записывает состояние в адрес без новой записи истории.
   * @return {void}
   */
  function syncHash() {
    applyHash(hashState());
  }

  /**
   * Применяет тему к корню документа и кнопке (без записи в адрес).
   * @return {void}
   */
  function paintTheme() {
    const dark = state.theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    toolbar.theme.textContent = dark ? t('themeDark') : t('themeLight');
    toolbar.theme.setAttribute('aria-pressed', dark ? 'true' : 'false');
    toolbar.theme.setAttribute('aria-label',
        dark ? t('themeDark') : t('themeLight'));
  }

  /**
   * Переключает тему и обновляет адрес.
   * @param {string} name 'dark' | 'light'
   * @return {void}
   */
  function setTheme(name) {
    state.theme = name === 'dark' ? 'dark' : 'light';
    paintTheme();
    syncHash();
  }

  /**
   * Применяет настройки панели фильтров и раскладки.
   *
   * Перерисовка запускается только при смене режима или зазоров,
   * чтобы фильтры по-прежнему не перестраивали раскладку.
   * @param {Object} settings настройки в форме buildFilters.emit()
   * @return {void}
   */
  function applySettings(settings) {
    filter.years = settings.years;
    filter.status = settings.status;
    filter.aliveOnly = settings.aliveOnly;
    state.slice = settings.slice;
    state.mode = settings.layout.mode;
    state.spread = settings.layout.spread;
    state.linkLength = settings.layout.linkLength;
    const key = state.mode + '|' + state.spread + '|' +
      state.linkLength;
    const relayout = key !== lastLayoutKey;
    lastLayoutKey = key;
    applyFilter();
    if (relayout) {
      draw();
    }
    syncHash();
  }

  /**
   * Полный сброс: снимает все фильтры, «Срез», раскладку и выбор,
   * возвращает исходный вид «Родословная» с фокусом по умолчанию.
   * @return {void}
   */
  function resetAll() {
    filter.years = [null, null];
    filter.status = 'all';
    filter.aliveOnly = false;
    state.slice = {on: false, year: null};
    state.mode = 'hierarchy';
    state.spread = 1;
    state.linkLength = 1;
    state.allowed = null;
    state.sliceSet = null;
    state.focus = pickFocus(model);
    state.selected = null;
    state.pair = {a: null, b: null};
    kinship.fill('a', null);
    kinship.fill('b', null);
    toolbar.search.value = '';
    toolbar.results.hidden = true;
    lastLayoutKey = state.mode + '|' + state.spread + '|' +
      state.linkLength;
    state.view = 'ancestry';
    markTabs();
    if (filters) {
      filters.setView('ancestry');
      filters.setFilter({
        years: [null, null],
        status: 'all',
        aliveOnly: false,
        slice: {on: false, year: null},
        layout: {mode: 'hierarchy', spread: 1, linkLength: 1},
      });
    }
    applyFilter();
    refreshPanel();
    animateViewport();
    draw();
    syncHash();
  }

  /**
   * Подсвечивает выбранную персону среди узлов сцены.
   * @return {void}
   */
  function markSelected() {
    for (const element of nodeElements) {
      element.classList.toggle('is-selected',
          element.dataset.id === state.selected);
    }
  }

  /**
   * Запускает плавную смену вида (проявление сцены).
   * @return {void}
   */
  function animateViewport() {
    viewport.classList.remove('view-in');
    // Форсируем перезапуск анимации (чтение offsetWidth).
    void viewport.offsetWidth;
    viewport.classList.add('view-in');
  }

  /**
   * Пересобирает сцену активного вида.
   * @return {void}
   */
  function draw() {
    const view = views.get(state.view);
    if (!view || !view.layout || !view.render) {
      return;
    }
    const layout = view.layout(model, state.focus, {
      pair: state.pair,
      mode: state.mode,
      spread: state.spread,
      linkLength: state.linkLength,
    });
    lastLayout = layout;
    lastBounds = view.render(viewport, layout, TOKENS, {
      onNodeClick: select,
    }, describePerson);
    nodeElements = Array.from(viewport.querySelectorAll('.node'));
    markSelected();
    paintDuplicates();
    cullActive = false;
    const kinshipView = view.id === 'kinship';
    // Панель «Связь» живёт поверх холста; подпись родства обновляем
    // только при выбранной паре, иначе показываем подсказку.
    kinship.bar.hidden = !kinshipView;
    if (kinshipView) {
      const pair = state.pair;
      kinship.label.textContent = pair.a && pair.b ?
        layout.text || '' : t('kinHint');
    }
    minimapApi = renderMinimap(minimapBox, layout, currentViewport());
    // Не все виды дают узлы («Роспись» и «Таймлайн» — списки),
    // поэтому фокус ищем только среди настоящих узлов. В «Связи»
    // фокус не важен: умещаем весь путь целиком. «Веер» — диаграмма:
    // её тоже умещаем целиком (вид помечен fit), иначе предки уходят
    // за край экрана. Масштаб при умещении ограничен единицей, чтобы
    // мелкое содержимое (одна строка списка) не раздувалось.
    const nodes = Array.isArray(layout.nodes) ? layout.nodes : [];
    const focusNode = kinshipView ? null :
      nodes.find((node) => node.id === state.focus);
    const fitView = Boolean(view.fit) || kinshipView || !focusNode;
    if (fitView) {
      camera.fit(lastBounds, 1);
    } else {
      camera.center(focusNode, 1);
    }
    camera.paint();
    refreshViewport();
    paintDim();
  }

  /**
   * Подсвечивает узлы, попавшие в предупреждение о возможных дублях
   * (после загрузки GEDCOM).
   * @return {void}
   */
  function paintDuplicates() {
    for (const element of nodeElements) {
      element.classList.toggle('is-duplicate',
          state.duplicates.has(element.dataset.id));
    }
  }

  /**
   * Обновляет подсветку активной вкладки.
   * @return {void}
   */
  function markTabs() {
    if (!tabs) {
      return;
    }
    for (const [id, button] of tabs.buttons) {
      const active = id === state.view;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    }
  }

  /**
   * Переключает активный вид.
   * @param {string} id идентификатор вида
   * @return {void}
   */
  function activate(id) {
    const view = views.get(id);
    if (!view || !view.layout || !view.render) {
      return;
    }
    state.view = id;
    // «Веер» с фокусом по умолчанию: выбираем персону с самым богатым
    // набором предков, иначе от корня рода останутся две карточки.
    // Явный выбор персоны (state.selected) не трогаем.
    if (id === 'fan' && !state.selected &&
        state.focus === pickFocus(model)) {
      state.focus = pickFanFocus(model) || state.focus;
    }
    markTabs();
    if (filters) {
      filters.setView(id);
    }
    animateViewport();
    draw();
    syncHash();
  }

  /**
   * Открывает карточку текущей выбранной персоны (или подсказку).
   * @return {void}
   */
  function refreshPanel() {
    openPanel(panel, model, state.selected,
        {onFocus: focusPerson, onLink: linkFrom});
  }

  /**
   * Открывает карточку персоны без перецентровки камеры.
   *
   * Обычный клик по узлу не меняет фокус раскладки: камера остаётся на
   * месте, перецентровка — только по кнопке «в фокус» (focusPerson).
   * @param {string} id идентификатор персоны
   * @return {void}
   */
  function select(id) {
    state.selected = id;
    refreshPanel();
    markSelected();
    syncHash();
  }

  /**
   * Делает персону фокусом, перерисовывает сцену и открывает карточку.
   * @param {string} id идентификатор персоны
   * @return {void}
   */
  function focusPerson(id) {
    state.focus = id;
    state.selected = id;
    refreshPanel();
    draw();
    syncHash();
  }

  /**
   * Закрывает карточку персоны (клавиша Escape).
   * @return {void}
   */
  function closePanel() {
    if (!state.selected) {
      return;
    }
    state.selected = null;
    refreshPanel();
    markSelected();
    syncHash();
  }

  /**
   * Включает или выключает публичный режим (маскировку живых).
   *
   * Маскированная модель подменяет текущую, затем вид, фильтры и
   * карточка персоны перерисовываются на свежих данных.
   * @param {boolean} on включить маскировку
   * @return {void}
   */
  function setPrivacy(on) {
    state.privacy = on;
    model = on ? applyPrivacy(raw, true) : raw;
    toolbar.publicMode.classList.toggle('is-active', on);
    toolbar.publicMode.setAttribute('aria-pressed', on ? 'true' : 'false');
    applyFilter();
    refreshPanel();
    draw();
    syncHash();
  }

  /**
   * Подменяет датасет дерева (например, после загрузки GEDCOM).
   *
   * Сбрасывает выбор и пару «Связи», пересчитывает фокус, заново
   * применяет публичный режим, обновляет счётчики легенды, закрывает
   * карточку персоны и перерисовывает текущий вид.
   * @param {Object} next новая «сырая» модель дерева
   * @param {Array<Object>=} duplicates пары возможных дублей из отчёта
   * @param {?string=} focusId желаемый фокус (для загруженного GEDCOM)
   * @return {void}
   */
  function setDataset(next, duplicates, focusId) {
    raw = next;
    state.duplicates = new Set();
    for (const pair of duplicates || []) {
      for (const id of (pair.ids || [])) {
        state.duplicates.add(id);
      }
    }
    model = state.privacy ? applyPrivacy(raw, true) : raw;
    state.focus = focusId && model.person(focusId) ?
      focusId : pickFocus(model);
    state.selected = null;
    state.pair = {a: null, b: null};
    state.allowed = null;
    state.slice = {on: false, year: null};
    state.sliceSet = null;
    // Фильтры «годы / статус / живые» сбрасываются вместе с данными:
    // иначе прежние ограничения молча применялись бы к новому дереву.
    filter.years = [null, null];
    filter.status = 'all';
    filter.aliveOnly = false;
    kinship.fill('a', null);
    kinship.fill('b', null);
    toolbar.search.value = '';
    toolbar.results.hidden = true;
    if (filters) {
      filters.setRange(yearRange(model));
      filters.resetFilters();
    }
    legend.counts.textContent = model.persons.size + ' ' + t('countPersons') +
      ' · ' + model.families.size + ' ' + t('countFamilies');
    applyFilter();
    refreshPanel();
    draw();
    syncHash();
  }

  /**
   * Открывает «Связь»: выбранная персона становится A, предлагается B.
   * @param {string} id идентификатор персоны
   * @return {void}
   */
  function linkFrom(id) {
    state.pair.a = id;
    state.pair.b = null;
    kinship.fill('a', id);
    kinship.fill('b', null);
    activate('kinship');
    kinship.focusB();
  }

  /**
   * Показывает выпадающий список совпадений поиска (до 20).
   * @return {void}
   */
  function runSearch() {
    const query = toolbar.search.value;
    toolbar.results.textContent = '';
    if (!query || query.trim() === '') {
      toolbar.results.hidden = true;
      return;
    }
    const ids = find(model, query).slice(0, 20);
    if (ids.length === 0) {
      toolbar.results.appendChild(el('li', 'search-empty', t('searchEmpty')));
    }
    for (const id of ids) {
      const person = model.person(id);
      const item = el('li', 'search-item');
      const hit = el('button', 'search-hit', person ? person.name : id);
      hit.type = 'button';
      hit.addEventListener('click', () => {
        focusPerson(id);
        toolbar.search.value = person ? person.name : id;
        toolbar.results.hidden = true;
      });
      item.appendChild(hit);
      toolbar.results.appendChild(item);
    }
    toolbar.results.hidden = false;
  }

  toolbar.search.addEventListener('input', runSearch);
  toolbar.search.addEventListener('focus', () => {
    if (toolbar.search.value.trim() !== '') {
      runSearch();
    }
  });
  toolbar.search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      toolbar.search.value = '';
      toolbar.results.hidden = true;
    }
  });
  toolbar.search.addEventListener('blur', () => {
    setTimeout(() => {
      toolbar.results.hidden = true;
    }, 150);
  });

  // «Публичный режим» — переключатель маскировки данных живых персон.
  toolbar.publicMode.addEventListener('click', () => {
    setPrivacy(!state.privacy);
  });

  // «Статистика» — модалка со счётчиками текущего дерева.
  toolbar.stats.addEventListener('click', () => {
    openStats(model);
  });

  // «Печать» — диалог выбора A0/A1 и печать текущего вида целиком.
  toolbar.print.addEventListener('click', () => {
    const view = views.get(state.view);
    if (!view || !view.render) {
      return;
    }
    const focus = state.focus ? describePerson(state.focus) : null;
    let subtitle = focus && focus.name ? focus.name : '';
    if (subtitle && focus.years) {
      subtitle += ' · ' + focus.years;
    }
    openPrintDialog({
      view: view,
      layout: lastLayout,
      bounds: lastBounds,
      describe: describePerson,
      subtitle: subtitle,
      focusId: state.focus,
    });
  });

  // «Тема» — переключение светлой и тёмной темы.
  toolbar.theme.addEventListener('click', () => {
    setTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  // Клавиатура: зум, пан, закрытие панели и фокус в поиск.
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented) {
      return;
    }
    const target = event.target;
    const typing = Boolean(target && (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' ||
      target.isContentEditable === true));
    const modal = document.querySelector('.report-backdrop') !== null;
    if (event.key === 'Escape') {
      // В поле ввода Esc чистит поиск, в модалке — закрывает её.
      if (!typing && !modal) {
        closePanel();
      }
      return;
    }
    if (typing || modal) {
      return;
    }
    if (event.key === '+' || event.key === '=') {
      camera.zoomBy(ZOOM_STEP);
      event.preventDefault();
    } else if (event.key === '-' || event.key === '_') {
      camera.zoomBy(1 / ZOOM_STEP);
      event.preventDefault();
    } else if (event.key === 'ArrowLeft') {
      camera.panBy(PAN_STEP, 0);
      event.preventDefault();
    } else if (event.key === 'ArrowRight') {
      camera.panBy(-PAN_STEP, 0);
      event.preventDefault();
    } else if (event.key === 'ArrowUp') {
      camera.panBy(0, PAN_STEP);
      event.preventDefault();
    } else if (event.key === 'ArrowDown') {
      camera.panBy(0, -PAN_STEP);
      event.preventDefault();
    } else if (event.key === '/') {
      toolbar.search.focus();
      event.preventDefault();
    }
  });

  // Смена хэша в адресной строке (без перезагрузки страницы) применяет
  // новое состояние: перезагружаемся — boot восстановит всё из адреса.
  window.addEventListener('hashchange', () => {
    window.location.reload();
  });

  tabs = buildTabs(state.view, activate);

  const legend = buildLegend({
    persons: model.persons.size,
    families: model.families.size,
  }, {
    onZoomIn: () => camera.zoomBy(ZOOM_STEP),
    onZoomOut: () => camera.zoomBy(1 / ZOOM_STEP),
    onFit: () => camera.fit(lastBounds, 1),
  });

  app.textContent = '';
  app.appendChild(toolbar.bar);
  app.appendChild(tabs.bar);
  filters = buildFilters(yearRange(model), applySettings, resetAll);
  filters.setView(state.view);
  filters.setFilter(initial.filter);
  app.appendChild(filters.bar);
  app.appendChild(workspace);
  app.appendChild(legend.el);

  // Загрузка GEDCOM: кнопка в шапке, drag&drop на всё приложение и отчёт.
  // Монтируем после пересборки DOM: скрытое поле файла остаётся в разметке
  // (сброс через app.textContent = '' иначе отцепил бы его).
  const upload = mountUpload(app, {
    onLoad: (next, report) => {
      const loaded = pickupDataset(raw,
          {ok: true, model: next, report: report});
      setDataset(loaded, report && report.duplicates,
          pickUploadFocus(loaded));
      toolbar.builtin.hidden = false;
    },
    onError: () => {
      // Отчёт об ошибке уже показан в модалке загрузки, дерево не меняем.
    },
  });
  toolbar.gedcom.addEventListener('click', () => upload.open());
  toolbar.builtin.addEventListener('click', () => {
    setDataset(builtinModel(window.__ROOTLORE__), []);
    toolbar.builtin.hidden = true;
  });

  if (state.privacy) {
    toolbar.publicMode.classList.add('is-active');
    toolbar.publicMode.setAttribute('aria-pressed', 'true');
  }
  paintTheme();
  applyFilter();
  openPanel(panel, model, state.selected,
      {onFocus: focusPerson, onLink: linkFrom});

  // Первая отрисовка — после того, как холст получит размеры.
  requestAnimationFrame(draw);
}
