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
import {pickFocus} from './focus.js';
import {applyPrivacy} from './privacy.js';
import {mountUpload, builtinModel} from './upload.js';
import {t} from './labels.js';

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
/** Отступ «уместить всё», px. */
const FIT_PADDING = 40;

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
 * Собирает строку годов жизни персоны.
 * @param {Object} person персона модели
 * @return {string} годы (пустая строка, если данных нет)
 */
function yearsOf(person) {
  const birth = person.birth && person.birth.y ? person.birth.y : '';
  const death = person.death && person.death.y ? person.death.y : '';
  if (birth && death) {
    return birth + '–' + death;
  }
  if (birth) {
    return birth + '–';
  }
  if (death) {
    return '–' + death;
  }
  return '';
}

/**
 * Создаёт контроллер зума и пана холста.
 * @param {Element} canvas элемент холста
 * @param {Element} viewport трансформируемый слой сцены
 * @return {Object} методы управления камерой
 */
function createCamera(canvas, viewport) {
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

  return {
    view: view,
    paint: paint,
    zoomBy: zoomBy,
    fit: fit,
    center: center,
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
  const theme = el('button', 'button', t('theme'));
  theme.type = 'button';
  actions.appendChild(gedcom);
  actions.appendChild(builtin);
  actions.appendChild(publicMode);
  actions.appendChild(theme);
  bar.appendChild(actions);
  return {bar: bar, search: search, results: results,
    gedcom: gedcom, builtin: builtin, publicMode: publicMode};
}

/**
 * Строит компактную панель фильтров (годы, статус, «только живые»).
 *
 * Панель ничего не перестраивает: при любом изменении она лишь зовёт
 * `onChange` с текущими настройками фильтра.
 * @param {Function} onChange обработчик настроек фильтра
 * @return {Element} элемент .filters
 */
function buildFilters(onChange) {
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

  const reset = el('button', 'button', t('reset'));
  reset.type = 'button';
  bar.appendChild(reset);

  const emit = () => {
    onChange({
      years: [from.value === '' ? null : Number(from.value),
        to.value === '' ? null : Number(to.value)],
      status: select.value,
      aliveOnly: aliveBox.checked,
    });
  };
  from.addEventListener('input', emit);
  to.addEventListener('input', emit);
  select.addEventListener('change', emit);
  aliveBox.addEventListener('change', emit);
  reset.addEventListener('click', () => {
    from.value = '';
    to.value = '';
    select.value = 'all';
    aliveBox.checked = false;
    emit();
  });
  return bar;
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
  const buttons = new Map();
  for (const view of views.list()) {
    const enabled = Boolean(view.layout && view.render);
    const button = el('button', 'tab', view.title);
    button.type = 'button';
    button.dataset.view = view.id;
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
  minus.addEventListener('click', handlers.onZoomOut);
  const plus = el('button', 'zoom-button', '+');
  plus.type = 'button';
  plus.title = t('zoomIn');
  plus.addEventListener('click', handlers.onZoomIn);
  const fit = el('button', 'button', t('fit'));
  fit.type = 'button';
  fit.addEventListener('click', handlers.onFit);
  zoom.appendChild(minus);
  zoom.appendChild(plus);
  zoom.appendChild(fit);
  legend.appendChild(zoom);
  return {el: legend, counts: countsNode};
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

  const state = {view: 'ancestry', focus: pickFocus(model), allowed: null,
    pair: {a: null, b: null}, selected: null, privacy: false};
  const filter = {years: [null, null], status: 'all', aliveOnly: false};

  const canvas = el('div', 'canvas');
  const viewport = el('div', 'viewport');
  canvas.appendChild(viewport);
  const camera = createCamera(canvas, viewport);

  const panel = el('aside', 'panel');

  const kinship = buildKinship(() => model, (side, id) => {
    state.pair[side] = id;
    draw();
  });
  canvas.appendChild(kinship.bar);

  const workspace = el('div', 'workspace');
  workspace.appendChild(canvas);
  workspace.appendChild(panel);

  const toolbar = buildToolbar();

  let tabs = null;
  let lastBounds = {minX: 0, minY: 0, width: 0, height: 0};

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
   * Приглушает узлы, не прошедшие фильтр (класс `dimmed`).
   * @return {void}
   */
  function paintDim() {
    for (const node of viewport.querySelectorAll('.node')) {
      const on = state.allowed === null || state.allowed.has(node.dataset.id);
      node.classList.toggle('dimmed', !on);
    }
  }

  /**
   * Пересчитывает множество разрешённых персон по текущим фильтрам.
   *
   * Раскладка не меняется: несовпавшие узлы лишь получают `dimmed`.
   * @return {void}
   */
  function applyFilter() {
    const active = filter.status !== 'all' || filter.aliveOnly ||
      filter.years[0] !== null || filter.years[1] !== null;
    state.allowed = active ? new Set(filterPersons(model, filter)) : null;
    paintDim();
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
    const layout = view.layout(model, state.focus, {pair: state.pair});
    lastBounds = view.render(viewport, layout, TOKENS, {
      onNodeClick: select,
    }, describePerson);
    const kinshipView = view.id === 'kinship';
    // Панель «Связь» живёт поверх холста; подпись родства обновляем
    // только при выбранной паре, иначе показываем подсказку.
    kinship.bar.hidden = !kinshipView;
    if (kinshipView) {
      const pair = state.pair;
      kinship.label.textContent = pair.a && pair.b ?
        layout.text || '' : t('kinHint');
    }
    // Не все виды дают узлы («Роспись» и «Таймлайн» — списки),
    // поэтому фокус ищем только среди настоящих узлов. В «Связи»
    // фокус не важен: умещаем весь путь целиком.
    const nodes = Array.isArray(layout.nodes) ? layout.nodes : [];
    const focusNode = kinshipView ? null :
      nodes.find((node) => node.id === state.focus);
    if (focusNode) {
      camera.center(focusNode, 1);
    } else {
      camera.fit(lastBounds, kinshipView ? 1 : undefined);
    }
    camera.paint();
    paintDim();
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
      button.classList.toggle('is-active', id === state.view);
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
    markTabs();
    draw();
  }

  /**
   * Открывает карточку текущей выбранной персоны (или подсказку).
   * @return {void}
   */
  function refreshPanel() {
    openPanel(panel, model, state.selected,
        {onFocus: select, onLink: linkFrom});
  }

  /**
   * Делает персону фокусом и открывает её карточку в панели.
   * @param {string} id идентификатор персоны
   * @return {void}
   */
  function select(id) {
    state.focus = id;
    state.selected = id;
    refreshPanel();
    draw();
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
  }

  /**
   * Подменяет датасет дерева (например, после загрузки GEDCOM).
   *
   * Сбрасывает выбор и пару «Связи», пересчитывает фокус, заново
   * применяет публичный режим, обновляет счётчики легенды, закрывает
   * карточку персоны и перерисовывает текущий вид.
   * @param {Object} next новая «сырая» модель дерева
   * @return {void}
   */
  function setDataset(next) {
    raw = next;
    model = state.privacy ? applyPrivacy(raw, true) : raw;
    state.focus = pickFocus(model);
    state.selected = null;
    state.pair = {a: null, b: null};
    state.allowed = null;
    kinship.fill('a', null);
    kinship.fill('b', null);
    toolbar.search.value = '';
    toolbar.results.hidden = true;
    legend.counts.textContent = model.persons.size + ' ' + t('countPersons') +
      ' · ' + model.families.size + ' ' + t('countFamilies');
    applyFilter();
    refreshPanel();
    draw();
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
        select(id);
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

  tabs = buildTabs(state.view, activate);

  // Загрузка GEDCOM: кнопка в шапке, drag&drop на холст и отчёт.
  const upload = mountUpload(canvas, {
    onLoad: (next) => {
      setDataset(next);
      toolbar.builtin.hidden = false;
    },
    onError: () => {
      // Отчёт об ошибке уже показан в модалке загрузки.
    },
  });
  toolbar.gedcom.addEventListener('click', () => upload.open());
  toolbar.builtin.addEventListener('click', () => {
    setDataset(builtinModel(window.__ROOTLORE__));
    toolbar.builtin.hidden = true;
  });

  const legend = buildLegend({
    persons: model.persons.size,
    families: model.families.size,
  }, {
    onZoomIn: () => camera.zoomBy(ZOOM_STEP),
    onZoomOut: () => camera.zoomBy(1 / ZOOM_STEP),
    onFit: () => camera.fit(lastBounds),
  });

  app.textContent = '';
  app.appendChild(toolbar.bar);
  app.appendChild(tabs.bar);
  app.appendChild(buildFilters((settings) => {
    filter.years = settings.years;
    filter.status = settings.status;
    filter.aliveOnly = settings.aliveOnly;
    applyFilter();
  }));
  app.appendChild(workspace);
  app.appendChild(legend.el);

  openPanel(panel, model, null, {onFocus: select, onLink: linkFrom});

  // Первая отрисовка — после того, как холст получит размеры.
  requestAnimationFrame(draw);
}
