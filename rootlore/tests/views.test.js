import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {layoutHourglass} from '../engine/layouts/hourglass.js';
import {layoutFan, pickFanFocus} from '../engine/layouts/fan.js';
import {layoutDescendants} from '../engine/layouts/descendants.js';
import {layoutRegister} from '../engine/layouts/register.js';
import {layoutTimeline} from '../engine/layouts/timeline.js';

// Фикстура из трёх поколений вокруг фокуса «Фёдор»:
//   прадеды/прабабки (G1..G4) → родители (P1, P2) →
//   фокус (F) с супругой (S) → дети (C1, C2).
// У семей заданы даты брака — они питают «Таймлайн».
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
    {id: 'FG1', h: 'G1', w: 'G2', ch: ['P1'], mdate: '1820'},
    {id: 'FG2', h: 'G3', w: 'G4', ch: ['P2'], mdate: '1822'},
    {id: 'FP', h: 'P1', w: 'P2', ch: ['F'], mdate: '1850'},
    // Дети перечислены в обратном порядке — раскладки обязаны
    // упорядочить их по году рождения (C1 раньше C2).
    {id: 'FF', h: 'F', w: 'S', ch: ['C2', 'C1'], mdate: '1875'},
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

/**
 * Проверяет, что узлы раскладки попарно не накладываются.
 * @param {Array<Object>} nodes узлы раскладки
 * @return {void}
 */
function assertNoOverlap(nodes) {
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      assert.ok(!overlaps(nodes[i], nodes[j]),
          `узлы ${nodes[i].id} и ${nodes[j].id} накладываются`);
    }
  }
}

/**
 * Строит индекс «id → узел».
 * @param {Array<Object>} nodes узлы раскладки
 * @return {Map<string, Object>} карта узлов
 */
function indexNodes(nodes) {
  return new Map(nodes.map((node) => [node.id, node]));
}

/**
 * Возвращает строку росписи по идентификатору.
 * @param {Object} layout результат layoutRegister
 * @param {string} id идентификатор персоны
 * @return {Object} строка росписи
 */
function indexRows(layout, id) {
  return layout.rows.find((row) => row.id === id);
}

/**
 * Возвращает год рождения персоны модели.
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {number} год рождения или Infinity
 */
function yearOf(model, id) {
  const person = model.person(id);
  if (person && person.birth && person.birth.y) {
    return person.birth.y;
  }
  return Infinity;
}

test('часы: предки выше фокуса, потомки ниже', () => {
  const model = normalize(FIXTURE);
  const layout = layoutHourglass(model, 'F');
  const byId = indexNodes(layout.nodes);
  const focus = byId.get('F');
  assert.equal(focus.depth, 0);
  assert.ok(byId.get('P1').y < focus.y, 'родители должны быть выше');
  assert.ok(byId.get('G1').y < byId.get('P1').y, 'прадеды выше родителей');
  assert.ok(byId.get('C1').y > focus.y, 'дети должны быть ниже');
  assert.ok(byId.get('P1').depth < 0, 'предки — с отрицательной глубиной');
  assert.ok(byId.get('C1').depth > 0, 'потомки — с положительной глубиной');
  assert.ok(byId.get('S').depth === 0, 'супруг на полосе фокуса');
});

test('часы: узлы не накладываются и конечны', () => {
  const model = normalize(FIXTURE);
  const layout = layoutHourglass(model, 'F');
  assertNoOverlap(layout.nodes);
  for (const node of layout.nodes) {
    for (const value of [node.x, node.y, node.w, node.h, node.depth]) {
      assert.ok(Number.isFinite(value), `NaN у узла ${node.id}`);
    }
  }
});

test('часы: детерминированы', () => {
  const model = normalize(FIXTURE);
  const first = layoutHourglass(model, 'F');
  const second = layoutHourglass(model, 'F');
  assert.equal(JSON.stringify(first), JSON.stringify(second));
});

test('веер: сектора в пределах [0,180]°, предки выше', () => {
  const model = normalize(FIXTURE);
  const layout = layoutFan(model, 'F');
  const byId = indexNodes(layout.nodes);
  const focus = byId.get('F');
  const cx = focus.x + focus.w / 2;
  const cy = focus.y + focus.h / 2;
  for (const node of layout.nodes) {
    if (node.id === focus.id) {
      continue;
    }
    const px = node.x + node.w / 2;
    const py = node.y + node.h / 2;
    const deg = Math.atan2(-(py - cy), px - cx) * 180 / Math.PI;
    assert.ok(deg >= -0.001 && deg <= 180.001,
        `сектор ${node.id} вне полукруга: ${deg}`);
    assert.ok(node.y < focus.y, `предок ${node.id} должен быть выше фокуса`);
    assert.ok(node.depth < 0, `предок ${node.id} — с отрицательной глубиной`);
  }
});

test('веер: сектора не накладываются по углам', () => {
  const model = normalize(FIXTURE);
  const layout = layoutFan(model, 'F');
  const byGen = new Map();
  for (const node of layout.nodes) {
    assert.ok(node.a1 > node.a0, `сектор ${node.id}: пустой угол`);
    assert.ok(node.r1 > node.r0, `сектор ${node.id}: пустое кольцо`);
    if (!byGen.has(node.gen)) {
      byGen.set(node.gen, []);
    }
    byGen.get(node.gen).push(node);
  }
  for (const [gen, list] of byGen) {
    list.sort((a, b) => a.a0 - b.a0);
    for (let i = 1; i < list.length; i += 1) {
      assert.ok(list[i - 1].a1 <= list[i].a0 + 0.001,
          `поколение ${gen}: сектора ${list[i - 1].id} и ` +
          `${list[i].id} перекрываются`);
    }
  }
});

test('веер: фокус по умолчанию — самая глубокая ветвь предков', () => {
  const model = normalize(FIXTURE);
  // Больше всего предков у C1/C2 (дети F), при равенстве — старший.
  assert.equal(pickFanFocus(model), 'C1');
});

test('веер: generations ограничивает число предков', () => {
  const model = normalize(FIXTURE);
  const one = layoutFan(model, 'F', {generations: 1});
  const ids = one.nodes.map((node) => node.id).sort();
  assert.deepEqual(ids, ['F', 'P1', 'P2']);
  const two = layoutFan(model, 'F', {generations: 2});
  assert.ok(two.nodes.length > one.nodes.length, 'два поколения больше одного');
});

test('потомки: глубина растёт вниз', () => {
  const model = normalize(FIXTURE);
  const layout = layoutDescendants(model, 'F');
  const byId = indexNodes(layout.nodes);
  const focus = byId.get('F');
  assert.equal(focus.depth, 0);
  assert.ok(byId.get('C1').depth > focus.depth, 'дети глубже фокуса');
  assert.ok(byId.get('C1').y > focus.y, 'дети ниже фокуса');
  for (const edge of layout.edges) {
    if (edge.kind === 'parent') {
      assert.ok(byId.get(edge.to).depth > byId.get(edge.from).depth,
          `глубина не растёт: ${edge.from} → ${edge.to}`);
    }
  }
  assertNoOverlap(layout.nodes);
});

test('роспись: нумерация начинается с 1 и уникальна', () => {
  const model = normalize(FIXTURE);
  const layout = layoutRegister(model, 'F');
  assert.equal(layout.rows[0].id, 'F');
  assert.equal(layout.rows[0].num, '1');
  assert.equal(layout.rows[0].depth, 0);
  const nums = layout.rows.map((row) => row.num);
  assert.equal(new Set(nums).size, layout.rows.length, 'номера не уникальны');
  const ids = new Set(layout.rows.map((row) => row.id));
  assert.ok(ids.has('C1') && ids.has('C2'), 'дети должны быть в росписи');
  assert.equal(indexRows(layout, 'C1').depth, 1);
});

test('роспись: порядок по поколениям и году рождения', () => {
  const model = normalize(FIXTURE);
  const layout = layoutRegister(model, 'F');
  for (let i = 1; i < layout.rows.length; i += 1) {
    const prev = layout.rows[i - 1];
    const next = layout.rows[i];
    const okDepth = prev.depth < next.depth ||
      (prev.depth === next.depth && yearOf(model, prev.id) <=
        yearOf(model, next.id));
    assert.ok(okDepth, `нарушен порядок: ${prev.id} → ${next.id}`);
  }
});

test('роспись: номера уникальны и при десяти и более детях', () => {
  const many = {persons: [], families: []};
  many.persons.push({id: 'R', name: 'Родоначальник', sex: 'M',
    birth: '1800'});
  const children = [];
  for (let i = 0; i < 12; i += 1) {
    const id = 'K' + (i < 10 ? '0' + i : i);
    many.persons.push({id: id, name: 'Ребёнок ' + i, sex: 'M',
      birth: String(1820 + i)});
    children.push(id);
  }
  many.families.push({id: 'RF', h: 'R', w: null, ch: children});
  const layout = layoutRegister(normalize(many), 'R');
  const nums = layout.rows.map((row) => row.num);
  assert.equal(new Set(nums).size, nums.length, 'номера не уникальны');
  assert.equal(layout.rows.length, 13);
});

test('таймлайн: точки отсортированы по году и без NaN', () => {
  const model = normalize(FIXTURE);
  const layout = layoutTimeline(model, {});
  assert.ok(layout.points.length > 0, 'должны быть события');
  const kinds = new Set(['birth', 'marriage', 'death']);
  for (const point of layout.points) {
    assert.ok(Number.isFinite(point.year), 'год события не число');
    assert.ok(Number.isFinite(point.x), 'координата события не число');
    assert.ok(kinds.has(point.kind), `неизвестный вид события: ${point.kind}`);
  }
  for (let i = 1; i < layout.points.length; i += 1) {
    assert.ok(layout.points[i].year >= layout.points[i - 1].year,
        'точки не отсортированы по году');
  }
  assert.ok(layout.points.some((p) => p.kind === 'marriage'),
      'браки должны попадать в таймлайн');
});

test('таймлайн: персона без года пропускается', () => {
  const model = normalize({
    persons: [
      {id: 'U', name: 'Без Дат', sex: 'M', birth: '', death: ''},
      {id: 'V', name: 'С Датой', sex: 'F', birth: '1900'},
    ],
    families: [],
  });
  const layout = layoutTimeline(model, {});
  assert.ok(layout.points.every((point) => point.id !== 'U'),
      'персона без года не должна попадать в таймлайн');
  assert.equal(layout.points.length, 1);
});

test('цикл не зацикливает ни один вид', {timeout: 2000}, () => {
  const model = normalize(CYCLE);
  const hourglass = layoutHourglass(model, 'A');
  assert.ok(hourglass.nodes.length >= 1 && hourglass.nodes.length < 100);
  for (const node of hourglass.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
  }
  const fan = layoutFan(model, 'A');
  assert.ok(fan.nodes.length >= 1 && fan.nodes.length < 100);
  const descendants = layoutDescendants(model, 'A');
  assert.ok(descendants.nodes.length >= 1 && descendants.nodes.length < 100);
  const register = layoutRegister(model, 'A');
  assert.ok(register.rows.length >= 1 && register.rows.length < 100);
  const timeline = layoutTimeline(model, {});
  assert.ok(timeline.points.length >= 1 && timeline.points.length < 100);
});
