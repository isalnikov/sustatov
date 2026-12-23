import {test} from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {normalize} from '../engine/dataset.js';
import {layoutAncestry} from '../engine/layouts/ancestry.js';
import {cull, lodFor, layoutBounds} from '../engine/render.js';

// Та же фикстура трёх поколений, что в layouts.test.js.
const FIXTURE = {
  persons: [
    {id: 'G1', name: 'Гаврила Сустатов', sex: 'M', birth: '1800'},
    {id: 'G2', name: 'Аграфена Сустатова', sex: 'F', birth: '1804'},
    {id: 'G3', name: 'Гордей Порунов', sex: 'M', birth: '1799'},
    {id: 'G4', name: 'Глафира Порунина', sex: 'F', birth: '1803'},
    {id: 'P1', name: 'Пётр Сустатов', sex: 'M', birth: '1826'},
    {id: 'P2', name: 'Прасковья Сустатова', sex: 'F', birth: '1830'},
    {id: 'F', name: 'Фёдор Сустатов', sex: 'M', birth: '1852'},
    {id: 'S', name: 'Федосья Сустатова', sex: 'F', birth: '1856'},
    {id: 'C1', name: 'Иван Сустатов', sex: 'M', birth: '1901'},
    {id: 'C2', name: 'Ирина Сустатова', sex: 'F', birth: '1903'},
  ],
  families: [
    {id: 'FG1', h: 'G1', w: 'G2', ch: ['P1']},
    {id: 'FG2', h: 'G3', w: 'G4', ch: ['P2']},
    {id: 'FP', h: 'P1', w: 'P2', ch: ['F']},
    {id: 'FF', h: 'F', w: 'S', ch: ['C2', 'C1']},
  ],
};

// Замкнутый на себя род: A — родитель B, B — родитель A.
const CYCLE = {
  persons: [
    {id: 'A', name: 'Анна Сустатова', sex: 'F', birth: '1900'},
    {id: 'B', name: 'Борис Сустатов', sex: 'M', birth: '1920'},
  ],
  families: [
    {id: 'F1', h: 'A', w: null, ch: ['B']},
    {id: 'F2', h: 'B', w: null, ch: ['A']},
  ],
};

/**
 * Порождает синтетическое двоичное дерево нужного размера.
 *
 * Корень — P0, у персоны Pi дети P(2i+1) и P(2i+2). Глубина дерева
 * логарифмическая, поэтому рекурсивные обходы раскладки безопасны.
 * @param {number} count число персон
 * @return {Object} {persons, families} для normalize
 */
function synthetic(count) {
  const persons = [];
  const families = [];
  for (let i = 0; i < count; i += 1) {
    persons.push({
      id: 'P' + i,
      name: 'Персона ' + i,
      sex: i % 2 === 0 ? 'M' : 'F',
      birth: String(1500 + i % 500),
    });
  }
  for (let i = 0; i < count; i += 1) {
    const ch = [];
    if (2 * i + 1 < count) {
      ch.push('P' + (2 * i + 1));
    }
    if (2 * i + 2 < count) {
      ch.push('P' + (2 * i + 2));
    }
    if (ch.length > 0) {
      families.push({id: 'F' + i, h: 'P' + i, w: null, ch: ch});
    }
  }
  return {persons: persons, families: families};
}

test('cull: вьюпорт на весь холст оставляет все узлы', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  const bounds = layoutBounds(layout);
  const viewport = {
    x: -bounds.minX + 10,
    y: -bounds.minY + 10,
    k: 1,
    width: bounds.width + 20,
    height: bounds.height + 20,
  };
  const ids = cull(layout, viewport).sort();
  assert.equal(ids.length, layout.nodes.length);
  assert.deepEqual(ids, layout.nodes.map((node) => node.id).sort());
});

test('cull: узкий вьюпорт отсекает дальние узлы', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  const focus = layout.nodes.find((node) => node.id === 'F');
  const viewport = {
    x: -focus.x,
    y: -focus.y,
    k: 1,
    width: focus.w,
    height: focus.h,
  };
  const ids = new Set(cull(layout, viewport));
  assert.ok(ids.has('F'), 'фокус должен быть виден');
  assert.ok(!ids.has('G1'), 'прадед не должен попадать в узкий вьюпорт');
  assert.ok(!ids.has('C1'), 'ребёнок не должен попадать в узкий вьюпорт');
});

test('cull: без вьюпорта возвращаются все узлы', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  assert.equal(cull(layout, null).length, layout.nodes.length);
  assert.deepEqual(cull({nodes: [], edges: []}, null), []);
});

test('lod: масштаб определяет уровень детализации', () => {
  assert.equal(lodFor(1), 'full');
  assert.equal(lodFor(0.8), 'full');
  assert.equal(lodFor(0.59), 'compact');
  assert.equal(lodFor(0.28), 'compact');
  assert.equal(lodFor(0.1), 'dot');
  assert.equal(lodFor(NaN), 'full');
  assert.equal(lodFor(undefined), 'full');
});

test('раскладка: радиальный режим конечен и детерминирован', () => {
  const model = normalize(FIXTURE);
  const first = layoutAncestry(model, 'F', {mode: 'radial'});
  const second = layoutAncestry(model, 'F', {mode: 'radial'});
  assert.equal(first.nodes.length, 10);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  const byId = new Map(first.nodes.map((node) => [node.id, node]));
  const focus = byId.get('F');
  let centerX = 0;
  let centerCount = 0;
  for (const node of first.nodes) {
    if (node.depth === 0) {
      centerX += node.x + node.w / 2;
      centerCount += 1;
    }
  }
  assert.ok(Math.abs(centerX / centerCount) < 0.001,
      'фокус с супругами не в центре X');
  assert.ok(Math.abs(focus.y + focus.h / 2) < 0.001, 'фокус не в центре Y');
  assert.ok(byId.get('P1').y < focus.y, 'предки должны быть выше');
  assert.ok(byId.get('C1').y > focus.y, 'потомки должны быть ниже');
  for (const node of first.nodes) {
    for (const value of [node.x, node.y, node.w, node.h, node.depth]) {
      assert.ok(Number.isFinite(value), `NaN у узла ${node.id}`);
    }
  }
});

test('раскладка: радиальный режим не зацикливается', {timeout: 2000}, () => {
  const model = normalize(CYCLE);
  const layout = layoutAncestry(model, 'A', {mode: 'radial'});
  assert.ok(layout.nodes.length >= 1 && layout.nodes.length < 100);
  for (const node of layout.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
  }
});

test('раскладка: дефолтные настройки не меняют иерархию', () => {
  const model = normalize(FIXTURE);
  const base = layoutAncestry(model, 'F');
  const same = layoutAncestry(model, 'F', {spread: 1, linkLength: 1});
  assert.equal(JSON.stringify(base), JSON.stringify(same));
});

test('раскладка: «разрядка» расширяет иерархию без наложений', () => {
  const model = normalize(FIXTURE);
  const base = layoutAncestry(model, 'F');
  const wide = layoutAncestry(model, 'F', {spread: 2});
  assert.ok(layoutBounds(wide).width > layoutBounds(base).width,
      'разрядка должна расширять раскладку');
  const nodes = wide.nodes;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      const gapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const gapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      assert.ok(!(gapX > 0 && gapY > 0),
          `узлы ${a.id} и ${b.id} накладываются`);
    }
  }
});

test('производительность: 5000 персон раскладываются и отсекаются < 2 с', {
  timeout: 20000,
}, () => {
  const total = 5000;
  const model = normalize(synthetic(total));
  const started = performance.now();
  const layout = layoutAncestry(model, 'P0', {limit: total + 10});
  const bounds = layoutBounds(layout);
  const viewport = {x: 0, y: 0, k: 1, width: 1280, height: 800};
  const visible = cull(layout, viewport);
  const elapsed = performance.now() - started;
  assert.equal(layout.nodes.length, total);
  assert.ok(visible.length <= layout.nodes.length);
  assert.ok(Number.isFinite(bounds.width) && Number.isFinite(bounds.height));
  for (const node of layout.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y),
        `NaN у узла ${node.id}`);
  }
  assert.ok(elapsed < 2000, `слишком долго: ${elapsed} мс`);
  // Дефолтные «разрядка» и «длина связей» в иерархии не дают наложений.
  const nodes = layout.nodes;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      const gapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const gapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      assert.ok(!(gapX > 0 && gapY > 0),
          `наложение ${a.id} и ${b.id} на 5000 персон`);
    }
  }
});
