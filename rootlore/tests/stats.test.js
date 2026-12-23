import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {createModel} from '../engine/model.js';
import {computeStats} from '../engine/stats.js';

// Фикстура статистики: подтверждённые и гипотеза, разные фамилии и
// одна персона без фамилии, три поколения.
const FIXTURE = {
  persons: [
    {id: 'A', name: 'Анна Сустатова', given: 'Анна', surn: 'Сустатова',
      sex: 'F', birth: '1900', source: 'РС 1919'},
    {id: 'B', name: 'Борис Сустатов', given: 'Борис', surn: 'Сустатов',
      sex: 'M', birth: '1925', source: 'РС 1919'},
    {id: 'C', name: 'Безымянный', given: 'Безымянный', surn: '',
      sex: 'M', birth: '1890'},
    {id: 'D', name: 'Гаврила Сустатов', given: 'Гаврила', surn: 'Сустатов',
      sex: 'M', birth: '1870', source: 'РС 1919', parents: ['A']},
    {id: 'E', name: 'Ева Сустатова', given: 'Ева', surn: 'Сустатова',
      sex: 'F', birth: '1930', source: 'РС 1919', parents: ['B']},
  ],
  families: [
    {id: 'F1', h: 'B', w: null, ch: ['E']},
  ],
};

/**
 * Строит минимальную персону для ручной модели (createModel).
 * @param {string} id идентификатор
 * @param {Object=} extra дополнительные поля
 * @return {Object} персона модели
 */
function makePerson(id, extra) {
  return Object.assign({
    id: id,
    name: id,
    given: id,
    surname: '',
    sex: '',
    birth: null,
    death: null,
    status: 'CONFIRMED',
    parents: [],
    fams: [],
    famc: [],
  }, extra || {});
}

/**
 * Складывает все значения объекта-счётчика.
 * @param {Object} bucket счётчик «ключ → число»
 * @return {number} сумма значений
 */
function sum(bucket) {
  let total = 0;
  for (const value of Object.values(bucket)) {
    total += value;
  }
  return total;
}

test('статистика: число персон и семей', () => {
  const model = normalize(FIXTURE);
  const stats = computeStats(model);
  assert.equal(stats.persons, 5);
  assert.equal(stats.families, 1);
});

test('статистика: сумма по статусам равна числу персон', () => {
  const model = normalize(FIXTURE);
  const stats = computeStats(model);
  assert.equal(sum(stats.byStatus), stats.persons);
  assert.equal(stats.byStatus.CONFIRMED, 4);
  assert.equal(stats.byStatus.HYPOTHESIS, 1);
});

test('статистика: сумма по поколениям равна числу персон', () => {
  const model = normalize(FIXTURE);
  const stats = computeStats(model);
  assert.equal(sum(stats.byGeneration), stats.persons);
  const values = Object.values(stats.byGeneration);
  assert.ok(values.length >= 2, 'ожидались разные поколения');
});

test('статистика: фамилии, включая пустые, суммируются верно', () => {
  const model = normalize(FIXTURE);
  const stats = computeStats(model);
  assert.equal(sum(stats.bySurname), stats.persons);
  assert.equal(stats.bySurname['Сустатов'], 2);
  assert.equal(stats.bySurname['Сустатова'], 2);
  assert.equal(stats.bySurname[''], 1, 'пустая фамилия считается отдельно');
});

test('статистика: места считаются только непустые', () => {
  const persons = new Map([
    ['P1', makePerson('P1', {surname: 'Сустатов',
      place: 'Казань', birth: {y: 1900}})],
    ['P2', makePerson('P2', {surname: 'Сустатов',
      place: 'Казань', birth: {y: 1910}})],
    ['P3', makePerson('P3', {place: '', birth: {y: 1920}})],
  ]);
  const model = createModel(persons, new Map());
  const stats = computeStats(model);
  assert.equal(stats.persons, 3);
  assert.equal(stats.byPlace['Казань'], 2);
  assert.equal(Object.keys(stats.byPlace).length, 1,
      'пустое место не должно попадать в счётчик');
});

test('статистика: во всех счётчиках нет NaN и отрицательных значений', () => {
  const model = normalize(FIXTURE);
  const stats = computeStats(model);
  const buckets = [stats.byGeneration, stats.byStatus,
    stats.bySurname, stats.byPlace];
  for (const bucket of buckets) {
    for (const value of Object.values(bucket)) {
      assert.ok(Number.isFinite(value), 'значение счётчика не число');
      assert.ok(value >= 0, 'отрицательное значение счётчика');
    }
  }
  assert.ok(Number.isFinite(stats.persons) && Number.isFinite(stats.families));
});

test('статистика: пустое дерево даёт нули и пустые счётчики', () => {
  const model = normalize({persons: [], families: []});
  const stats = computeStats(model);
  assert.equal(stats.persons, 0);
  assert.equal(stats.families, 0);
  assert.equal(sum(stats.byStatus), 0);
  assert.equal(sum(stats.bySurname), 0);
  assert.equal(sum(stats.byGeneration), 0);
  assert.equal(sum(stats.byPlace), 0);
});

test('статистика: поколения совпадают с model.generation', () => {
  const model = normalize(FIXTURE);
  const stats = computeStats(model);
  const expected = {};
  for (const person of model.persons.values()) {
    const gen = model.generation(person.id);
    expected[gen] = (expected[gen] || 0) + 1;
  }
  assert.deepEqual(stats.byGeneration, expected);
});
