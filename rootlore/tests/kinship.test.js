import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {findPath, describe} from '../engine/kinship.js';
import {layoutPath} from '../engine/layouts/path.js';

// Фикстура из четырёх «кровных» звеньев вокруг общего деда «Г»:
//   Г + ГМ → П (отец) и У2 (тётя) →
//   П + У → С1 (сын), С2 (дочь); у У2 → Н (двоюродный брат С1).
// «Х» — чужая ветвь без связей: пути к ней нет.
const FIXTURE = {
  persons: [
    {id: 'G', name: 'Григорий Сустатов', sex: 'M', birth: '1800',
      source: 'дело'},
    {id: 'GM', name: 'Глафира Сустатова', sex: 'F', birth: '1804',
      source: 'дело'},
    {id: 'P', name: 'Пётр Сустатов', sex: 'M', birth: '1826',
      source: 'дело'},
    {id: 'U', name: 'Устинья Сустатова', sex: 'F', birth: '1830',
      source: 'дело'},
    {id: 'U2', name: 'Ульяна Сустатова', sex: 'F', birth: '1832',
      source: 'дело'},
    {id: 'C1', name: 'Иван Сустатов', sex: 'M', birth: '1852',
      source: 'дело'},
    {id: 'C2', name: 'Ирина Сустатова', sex: 'F', birth: '1855',
      source: 'дело'},
    {id: 'N', name: 'Николай Сустатов', sex: 'M', birth: '1858',
      source: 'дело'},
    {id: 'X', name: 'Ксения Чужая', sex: 'F', birth: '1860', source: ''},
  ],
  families: [
    {id: 'FG', h: 'G', w: 'GM', ch: ['P', 'U2'], mdate: '1820'},
    {id: 'FP', h: 'P', w: 'U', ch: ['C1', 'C2'], mdate: '1850'},
    {id: 'F2', w: 'U2', ch: ['N']},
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

test('связь: путь родитель→ребёнок, текст «сын»/«дочь»', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(findPath(model, 'P', 'C1'), ['P', 'C1']);
  assert.ok(describe(model, 'P', 'C1').text.includes('сын'));
  assert.ok(describe(model, 'P', 'C2').text.includes('дочь'));
});

test('связь: путь ребёнок→родитель, текст «отец»/«мать»', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(findPath(model, 'C1', 'P'), ['C1', 'P']);
  assert.equal(describe(model, 'C1', 'P').text, 'отец');
  assert.equal(describe(model, 'C1', 'U').text, 'мать');
});

test('связь: братья и сёстры (общий родитель)', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(findPath(model, 'C1', 'C2'), ['C1', 'P', 'C2']);
  assert.equal(describe(model, 'C1', 'C2').text, 'сестра');
  assert.equal(describe(model, 'C2', 'C1').text, 'брат');
});

test('связь: двоюродные через общего деда', () => {
  const model = normalize(FIXTURE);
  const path = findPath(model, 'C1', 'N');
  assert.equal(path[0], 'C1');
  assert.equal(path[path.length - 1], 'N');
  assert.equal(path.length, 5);
  assert.equal(describe(model, 'C1', 'N').text, 'двоюродный брат');
  assert.equal(describe(model, 'N', 'C1').text, 'двоюродный брат');
});

test('связь: нет пути — пустой путь и подпись', () => {
  const model = normalize(FIXTURE);
  const result = describe(model, 'C1', 'X');
  assert.deepEqual(result.path, []);
  assert.equal(result.text, 'родство не найдено');
  assert.deepEqual(findPath(model, 'C1', 'НЕТ'), []);
});

test('связь: цикл не зацикливает поиск', {timeout: 2000}, () => {
  const model = normalize(CYCLE);
  const path = findPath(model, 'A', 'B');
  assert.ok(path.length >= 2 && path.length <= 3, 'путь должен быть коротким');
  assert.equal(typeof describe(model, 'A', 'B').text, 'string');
});

test('связь: поиск детерминирован', () => {
  const model = normalize(FIXTURE);
  const first = JSON.stringify(findPath(model, 'C1', 'N'));
  const second = JSON.stringify(findPath(model, 'C1', 'N'));
  assert.equal(first, second);
});

test('связь: прямой супруг — свойственник', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(findPath(model, 'P', 'U'), ['P', 'U']);
  assert.equal(describe(model, 'P', 'U').text, 'свойственник');
});

test('связь: раскладка пути — цепочка узлов и связей', () => {
  const model = normalize(FIXTURE);
  const scene = layoutPath(model, ['C1', 'P', 'G']);
  assert.deepEqual(scene.nodes.map((node) => node.id), ['C1', 'P', 'G']);
  assert.deepEqual(scene.nodes.map((node) => node.depth), [0, 1, 2]);
  assert.equal(scene.edges.length, 2);
  assert.deepEqual(scene.edges.map((edge) => [edge.from, edge.to]),
      [['C1', 'P'], ['P', 'G']]);
  assert.ok(scene.edges.every((edge) => edge.kind === 'parent'));
  for (const node of scene.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
    assert.ok(node.w > 0 && node.h > 0);
  }
});

test('связь: раскладка пути помечает супружескую связь', () => {
  const model = normalize(FIXTURE);
  const scene = layoutPath(model, ['P', 'U']);
  assert.equal(scene.edges.length, 1);
  assert.equal(scene.edges[0].kind, 'spouse');
  assert.ok(scene.nodes[1].x > scene.nodes[0].x, 'супруг стоит правее');
});

test('связь: пустой путь даёт пустую раскладку', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(layoutPath(model, []), {nodes: [], edges: []});
  assert.deepEqual(layoutPath(model, null), {nodes: [], edges: []});
});
