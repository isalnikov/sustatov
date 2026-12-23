import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalize} from '../engine/dataset.js';
import {layoutAncestry} from '../engine/layouts/ancestry.js';

const here = dirname(fileURLToPath(import.meta.url));

// Фикстура из трёх поколений вокруг фокуса «Фёдор»:
//   прадеды/прабабки (G1..G4) → родители (P1, P2) →
//   фокус (F) с супругой (S) → дети (C1, C2).
// У детей разный год рождения — проверяем порядок по рождению.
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
    // Дети перечислены в обратном порядке — раскладка обязана
    // упорядочить их по году рождения (C1 раньше C2).
    {id: 'FF', h: 'F', w: 'S', ch: ['C2', 'C1']},
  ],
};

/**
 * Проверяет, что два прямоугольника пересекаются (площадь > 0).
 * @param {Object} a первый узел
 * @param {Object} b второй узел
 * @return {boolean} true, если есть наложение
 */
function overlaps(a, b) {
  const gapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const gapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return gapX > 0 && gapY > 0;
}

test('раскладка: число узлов на фикстуре 3 поколений', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  assert.equal(layout.nodes.length, 10);
  const ids = layout.nodes.map((node) => node.id).sort();
  assert.deepEqual(ids, [
    'C1', 'C2', 'F', 'G1', 'G2', 'G3', 'G4', 'P1', 'P2', 'S',
  ]);
});

test('раскладка: узлы не накладываются', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  for (let i = 0; i < layout.nodes.length; i += 1) {
    for (let j = i + 1; j < layout.nodes.length; j += 1) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      assert.ok(!overlaps(a, b),
          `узлы ${a.id} и ${b.id} накладываются`);
    }
  }
});

test('раскладка: детерминирована', () => {
  const model = normalize(FIXTURE);
  const first = layoutAncestry(model, 'F');
  const second = layoutAncestry(model, 'F');
  assert.equal(JSON.stringify(first), JSON.stringify(second));
});

test('раскладка: границы конечны (без NaN)', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  for (const node of layout.nodes) {
    for (const value of [node.x, node.y, node.w, node.h, node.depth]) {
      assert.ok(Number.isFinite(value),
          `значение узла ${node.id} не конечно: ${value}`);
    }
  }
  for (const edge of layout.edges) {
    assert.equal(typeof edge.from, 'string');
    assert.equal(typeof edge.to, 'string');
    assert.ok(edge.kind === 'parent' || edge.kind === 'spouse');
  }
});

test('раскладка: предки выше, потомки ниже, супруг рядом', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  const focus = byId.get('F');
  assert.equal(focus.depth, 0);
  assert.ok(byId.get('P1').y < focus.y, 'родители должны быть выше');
  assert.ok(byId.get('G1').y < byId.get('P1').y, 'прадеды выше родителей');
  assert.ok(byId.get('C1').y > focus.y, 'дети должны быть ниже');
  const spouse = byId.get('S');
  assert.equal(spouse.depth, 0);
  assert.ok(spouse.x > focus.x, 'супруг должен стоять рядом справа');
});

test('раскладка: дети упорядочены по году рождения', () => {
  const model = normalize(FIXTURE);
  const layout = layoutAncestry(model, 'F');
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  assert.equal(byId.get('C1').depth, byId.get('C2').depth);
  assert.ok(byId.get('C1').x < byId.get('C2').x,
      'старший ребёнок должен быть левее младшего');
});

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

test('раскладка: цикл не зацикливает, границы конечны', {timeout: 2000}, () => {
  const model = normalize(CYCLE);
  const layout = layoutAncestry(model, 'A');
  assert.ok(layout.nodes.length >= 1, 'должен быть хотя бы фокус');
  for (let i = 0; i < layout.nodes.length; i += 1) {
    for (let j = i + 1; j < layout.nodes.length; j += 1) {
      assert.ok(!overlaps(layout.nodes[i], layout.nodes[j]));
    }
  }
  for (const node of layout.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y),
        `узел ${node.id} должен иметь конечные координаты`);
  }
});

test('раскладка: всё встроенное дерево без наложений и NaN', {
  timeout: 10000,
}, () => {
  const raw = JSON.parse(
      readFileSync(join(here, '..', 'data', 'tree.json'), 'utf8'));
  const model = normalize(raw);
  for (const person of model.persons.values()) {
    const layout = layoutAncestry(model, person.id);
    const ids = new Set(layout.nodes.map((node) => node.id));
    assert.equal(ids.size, layout.nodes.length,
        `дубли узлов в фокусе ${person.id}`);
    for (const node of layout.nodes) {
      assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y) &&
          Number.isFinite(node.depth), `NaN в фокусе ${person.id}`);
    }
    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        assert.ok(!overlaps(layout.nodes[i], layout.nodes[j]),
            `наложение в фокусе ${person.id}: ` +
            `${layout.nodes[i].id} и ${layout.nodes[j].id}`);
      }
    }
  }
});
