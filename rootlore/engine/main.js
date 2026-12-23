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
 * Выбирает фокус по умолчанию: первая персона с детьми, иначе первая.
 * @param {Object} model модель дерева
 * @return {?string} идентификатор фокус-персоны
 */
function pickFocus(model) {
  for (const person of model.persons.values()) {
    if (model.children(person.id).length > 0) {
      return person.id;
    }
  }
  const first = model.persons.values().next();
  return first.done ? null : first.value.id;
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
   * @return {void}
   */
  function fit(bounds) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(bounds.width, 1);
    const height = Math.max(bounds.height, 1);
    const k = clampScale(Math.min(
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
 * Строит шапку с логотипом, поиском и заглушками кнопок.
 * @return {Element} элемент .toolbar
 */
function buildToolbar() {
  const bar = el('header', 'toolbar');
  bar.appendChild(el('h1', 'logo', 'Корнеслов'));

  const search = el('input', 'search');
  search.type = 'search';
  search.placeholder = 'Поиск персоны';
  search.setAttribute('aria-label', 'Поиск персоны');
  bar.appendChild(search);

  const actions = el('div', 'toolbar-actions');
  const gedcom = el('button', 'button', 'Открыть GEDCOM');
  gedcom.type = 'button';
  const publicMode = el('button', 'button', 'Публичный режим');
  publicMode.type = 'button';
  const theme = el('button', 'button', 'Тема');
  theme.type = 'button';
  actions.appendChild(gedcom);
  actions.appendChild(publicMode);
  actions.appendChild(theme);
  bar.appendChild(actions);
  return bar;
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
 * @param {Object} counts счётчики {persons, families}
 * @param {Object} handlers обработчики {onZoomIn, onZoomOut, onFit}
 * @return {Element} элемент .legend
 */
function buildLegend(counts, handlers) {
  const legend = el('footer', 'legend');
  legend.appendChild(legendItem('is-ok', 'CONFIRMED — есть источник'));
  legend.appendChild(legendItem('is-hyp', 'HYPOTHESIS — требует проверки'));
  legend.appendChild(legendItem('is-spouse', 'брак'));
  legend.appendChild(el('span', 'legend-item',
      counts.persons + ' персон · ' + counts.families + ' семей'));

  const zoom = el('div', 'zoom');
  const minus = el('button', 'zoom-button', '−');
  minus.type = 'button';
  minus.title = 'Уменьшить';
  minus.addEventListener('click', handlers.onZoomOut);
  const plus = el('button', 'zoom-button', '+');
  plus.type = 'button';
  plus.title = 'Увеличить';
  plus.addEventListener('click', handlers.onZoomIn);
  const fit = el('button', 'button', 'Уместить всё');
  fit.type = 'button';
  fit.addEventListener('click', handlers.onFit);
  zoom.appendChild(minus);
  zoom.appendChild(plus);
  zoom.appendChild(fit);
  legend.appendChild(zoom);
  return legend;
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
  const model = normalize(data && Array.isArray(data.persons) ?
    data : {persons: [], families: []});

  const state = {view: 'ancestry', focus: pickFocus(model)};

  const canvas = el('div', 'canvas');
  const viewport = el('div', 'viewport');
  canvas.appendChild(viewport);
  const camera = createCamera(canvas, viewport);

  const panelTitle = el('h2', 'panel-title', 'Персона');
  const panelNote = el('p', 'panel-note',
      'Выберите персону на холсте, чтобы увидеть карточку.');
  const panel = el('aside', 'panel');
  panel.appendChild(panelTitle);
  panel.appendChild(panelNote);

  const workspace = el('div', 'workspace');
  workspace.appendChild(canvas);
  workspace.appendChild(panel);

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
   * Пересобирает сцену активного вида.
   * @return {void}
   */
  function draw() {
    const view = views.get(state.view);
    if (!view || !view.layout || !view.render) {
      return;
    }
    const layout = view.layout(model, state.focus, {});
    lastBounds = view.render(viewport, layout, TOKENS, {
      onNodeClick: select,
    }, describePerson);
    const focusNode = layout.nodes.find((node) => node.id === state.focus);
    if (focusNode) {
      camera.center(focusNode, 1);
    } else {
      camera.fit(lastBounds);
    }
    camera.paint();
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
   * Делает персону фокусом и обновляет панель-заглушку.
   * @param {string} id идентификатор персоны
   * @return {void}
   */
  function select(id) {
    state.focus = id;
    const person = model.person(id);
    if (person) {
      panelTitle.textContent = person.name || person.id;
      const years = yearsOf(person);
      panelNote.textContent = years ?
        'Годы: ' + years + '. Карточка персоны — в следующей задаче.' :
        'Карточка персоны — в следующей задаче.';
    }
    draw();
  }

  tabs = buildTabs(state.view, activate);

  app.textContent = '';
  app.appendChild(buildToolbar());
  app.appendChild(tabs.bar);
  app.appendChild(workspace);
  app.appendChild(buildLegend({
    persons: model.persons.size,
    families: model.families.size,
  }, {
    onZoomIn: () => camera.zoomBy(ZOOM_STEP),
    onZoomOut: () => camera.zoomBy(1 / ZOOM_STEP),
    onFit: () => camera.fit(lastBounds),
  }));

  // Первая отрисовка — после того, как холст получит размеры.
  requestAnimationFrame(draw);
}
