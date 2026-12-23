'use strict';

/**
 * Раскладка вида «Таймлайн» для «Корнеслов».
 *
 * Собирает события рода в один поток: рождение и смерть персон, а
 * также браки семей. Точки `{id, x, year, kind}` отсортированы по
 * году (при равенстве — по виду события и id), `x` — порядковый
 * сдвиг вдоль ленты, поэтому соседние точки не сливаются. Персоны и
 * браки без читаемого года пропускаются; годи везде числа, `NaN`
 * невозможен. `renderTimeline` рисует три дорожки (рождение, брак,
 * смерть) карточками `.node`. Раскладка — чистая функция.
 * @module engine/layouts/timeline
 */

import {makeNodeAccessible} from '../render.js';

/** Ширина карточки события, px. */
const TL_WIDTH = 150;
/** Высота карточки события, px (хватает на две строки имени и годы). */
const TL_HEIGHT = 72;
/** Горизонтальный шаг между событиями, px. */
const TL_STEP = 170;
/** Вертикальный шаг между дорожками (рождение/брак/смерть), px. */
const TL_LANE = 170;
/** Ограничение числа точек (защита от гигантских лент). */
const TL_LIMIT = 6000;

/** Русские подписи событий таймлайна. */
const TL_LABELS = {
  birth: 'рождение',
  marriage: 'брак',
  death: 'смерть',
};

/** Порядок дорожек и тай-брейк сортировки событий одного года. */
const TL_RANK = {
  birth: 0,
  marriage: 1,
  death: 2,
};

/**
 * Сравнивает идентификаторы по возрастанию (для детерминизма).
 * @param {string} a первый идентификатор
 * @param {string} b второй идентификатор
 * @return {number} результат сравнения
 */
function tlCompareId(a, b) {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/**
 * Разбирает год брака семьи: сначала готовую дату, затем строку.
 * @param {Object} family семья модели
 * @return {?number} год брака или null
 */
function tlMarriageYear(family) {
  if (family.marry && family.marry.y) {
    return family.marry.y;
  }
  const raw = family.marryRaw !== undefined && family.marryRaw !== '' ?
    family.marryRaw : family.mdate;
  if (raw) {
    const match = /(\d{3,4})/.exec(String(raw));
    if (match) {
      return Number(match[1]);
    }
  }
  return null;
}

/**
 * Создаёт элемент с классом и текстом (локальный хелпер рендера).
 * @param {string} tag имя тега
 * @param {string=} className класс (CSS)
 * @param {string=} text текст содержимого
 * @return {Element} готовый элемент
 */
function tlEl(tag, className, text) {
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
 * Собирает события рода, отсортированные по году.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {Object=} options настройки: limit — предел числа точек
 * @return {Object} {points: [{id, x, year, kind}]}
 */
export function layoutTimeline(model, options) {
  const source = options || {};
  const limit = typeof source.limit === 'number' ? source.limit : TL_LIMIT;
  const points = [];
  if (!model || !model.persons ||
      typeof model.persons.values !== 'function') {
    return {points: points};
  }
  for (const person of model.persons.values()) {
    const birth = person.birth && person.birth.y ? person.birth.y : null;
    if (birth) {
      points.push({id: person.id, x: 0, year: birth, kind: 'birth'});
    }
    const death = person.death && person.death.y ? person.death.y : null;
    if (death) {
      points.push({id: person.id, x: 0, year: death, kind: 'death'});
    }
  }
  if (model.families && typeof model.families.values === 'function') {
    for (const family of model.families.values()) {
      const year = tlMarriageYear(family);
      if (year) {
        points.push({id: family.h || family.w || family.id, x: 0,
          year: year, kind: 'marriage'});
      }
    }
  }
  points.sort((a, b) => a.year - b.year ||
    TL_RANK[a.kind] - TL_RANK[b.kind] || tlCompareId(a.id, b.id));
  const size = Math.min(points.length, limit);
  const result = [];
  for (let i = 0; i < size; i += 1) {
    const point = points[i];
    result.push({id: point.id, x: i * TL_STEP, year: point.year,
      kind: point.kind});
  }
  return {points: result};
}

/**
 * Рисует таймлайн тремя дорожками карточек `.node`.
 *
 * Дорожки сверху вниз: рождение, брак, смерть. Карточки кликабельны
 * и участвуют в фильтрации. Возвращаются границы сцены.
 * @param {Element} container контейнер `.viewport`
 * @param {Object} layout результат layoutTimeline
 * @param {Object} theme токены темы (цвет оси)
 * @param {Object=} handlers обработчики {onNodeClick}
 * @param {Function=} describe функция id → {name, years}
 * @return {Object} границы сцены
 */
export function renderTimeline(container, layout, theme, handlers, describe) {
  const points = layout && Array.isArray(layout.points) ? layout.points : [];
  if (container) {
    container.textContent = '';
  }
  let maxX = 0;
  if (container && points.length > 0) {
    const axis = tlEl('div', 'timeline-axis');
    axis.style.position = 'absolute';
    axis.style.left = '0';
    axis.style.top = '0';
    axis.style.width = Math.max(1,
        (points.length - 1) * TL_STEP + TL_WIDTH) + 'px';
    axis.style.height = '0';
    axis.style.borderTop = '1px solid ' +
      (theme && theme.line ? theme.line : '#D8C9AE');
    container.appendChild(axis);
  }
  for (const point of points) {
    const info = describe ? describe(point.id) : {};
    const rank = TL_RANK[point.kind] !== undefined ? TL_RANK[point.kind] : 0;
    const node = tlEl('div', 'node');
    node.dataset.id = point.id;
    node.style.left = point.x + 'px';
    node.style.top = rank * TL_LANE + 'px';
    node.style.width = TL_WIDTH + 'px';
    node.style.height = TL_HEIGHT + 'px';
    node.appendChild(tlEl('div', 'node-name', info.name || point.id));
    const label = TL_LABELS[point.kind] || point.kind;
    node.appendChild(tlEl('div', 'node-years',
        point.year + ' · ' + label));
    const confirmed = info.status === 'CONFIRMED';
    node.appendChild(tlEl('span', 'node-badge' +
        (confirmed ? ' is-ok' : ''), confirmed ? '✓' : '?'));
    /**
     * Открывает персону события (клик и клавиатура).
     * @return {void}
     */
    const activate = () => {
      if (handlers && typeof handlers.onNodeClick === 'function') {
        handlers.onNodeClick(point.id);
      }
    };
    node.addEventListener('click', activate);
    makeNodeAccessible(node, {name: info.name || point.id,
      years: point.year + ' · ' + label}, activate);
    if (container) {
      container.appendChild(node);
    }
    maxX = Math.max(maxX, point.x + TL_WIDTH);
  }
  const height = 2 * TL_LANE + TL_HEIGHT;
  return {minX: 0, minY: 0, maxX: maxX, maxY: height,
    width: maxX, height: height};
}
