import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalize} from '../engine/dataset.js';
import {parseGedcom} from '../engine/gedcom.js';

const here = dirname(fileURLToPath(import.meta.url));

// Небольшая семья во встроенной форме датасета (data/tree.json).
// У I1 есть источник, у I2 и I3 — нет; даты у I2/I3 пустые.
const FIXTURE = {
  persons: [
    {
      id: 'I1',
      name: 'Григорий Сустатов',
      given: 'Григорий',
      surname: 'Сустатов',
      sex: 'M',
      birth: '1866',
      death: '',
      source: 'метрическая книга 1866',
    },
    {
      id: 'I2',
      name: 'Марья Сустатова',
      given: 'Марья',
      surname: 'Сустатова',
      sex: 'F',
      birth: '',
      death: '',
    },
    {
      id: 'I3',
      name: 'Иван Сустатов',
      given: 'Иван',
      surname: 'Сустатов',
      sex: 'M',
      birth: '',
      death: '',
    },
  ],
  families: [
    {id: 'F1', h: 'I1', w: 'I2', ch: ['I3'], mdate: ''},
  ],
};

// Персона — собственный предок: A родитель B, B родитель A.
const CYCLE = {
  persons: [
    {id: 'A', name: 'Анна'},
    {id: 'B', name: 'Борис'},
  ],
  families: [
    {id: 'F1', h: 'A', w: null, ch: ['B']},
    {id: 'F2', h: 'B', w: null, ch: ['A']},
  ],
};

test('parents/children/spouses на фикстуре', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(model.parents('I3'), ['I1', 'I2']);
  assert.deepEqual(model.children('I1'), ['I3']);
  assert.deepEqual(model.spouses('I1'), ['I2']);
  assert.deepEqual(model.spouses('I2'), ['I1']);
  assert.deepEqual(model.children('I2'), ['I3']);
  assert.equal(model.person('I1').name, 'Григорий Сустатов');
  assert.equal(model.person('нет'), null);
});

test('generation считает поколения от предка', () => {
  const model = normalize(FIXTURE);
  assert.equal(model.generation('I1'), 0);
  assert.equal(model.generation('I2'), 0);
  assert.equal(model.generation('I3'), 1);
});

test('БЕЗ цикла', {timeout: 2000}, () => {
  const model = normalize(CYCLE);
  const gen = model.generation('A');
  assert.ok(Number.isFinite(gen), 'поколение должно быть числом');
  assert.ok(gen >= 0, 'поколение не может быть отрицательным');
});

test(`search('Григорий')`, () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(model.search('Григорий'), ['I1']);
  assert.deepEqual(model.search('григорий'), ['I1']);
  assert.deepEqual(model.search('Марья'), ['I2']);
  assert.deepEqual(model.search(''), []);
  assert.deepEqual(model.search('   '), []);
});

test('search не различает «ё/й»', () => {
  const model = normalize({
    persons: [
      {id: 'I1', name: 'Мария Королёва', given: 'Мария',
        surname: 'Королёва'},
      {id: 'I2', name: 'Пётр Майоров', given: 'Пётр', surname: 'Майоров'},
    ],
    families: [],
  });
  // «Королева» (через «е») находит «Королёву» (через «ё»).
  assert.deepEqual(model.search('Королева'), ['I1']);
  assert.deepEqual(model.search('Королёва'), ['I1']);
  // Свёртка работает и в обратную сторону: «й»→«и».
  assert.deepEqual(model.search('Маиоров'), ['I2']);
  assert.deepEqual(model.search('Майоров'), ['I2']);
});

test('status', () => {
  const model = normalize(FIXTURE);
  assert.equal(model.person('I1').status, 'CONFIRMED');
  assert.equal(model.person('I2').status, 'HYPOTHESIS');
  assert.equal(model.person('I3').status, 'HYPOTHESIS');
  // Пустые даты не влияют на статус (Review Focus #5).
  assert.deepEqual(model.person('I1').birth, {y: 1866});
  assert.equal(model.person('I2').birth, null);
});

test('имя со слэшами GEDCOM разбирается в given/surname', () => {
  const text = [
    '0 HEAD',
    '0 @I7@ INDI',
    '1 NAME Иван /Сустатов/',
    '0 TRLR',
  ].join('\n');
  const model = normalize(parseGedcom(text));
  const person = model.person('I7');
  assert.ok(person.given.includes('Иван'), 'имя должно содержать «Иван»');
  assert.equal(person.surname, 'Сустатов');
  // В GEDCOM-форме источника нет — статус HYPOTHESIS.
  assert.equal(person.status, 'HYPOTHESIS');
});

test('нормализует встроенный датасет', () => {
  const path = join(here, '..', 'data', 'tree.json');
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  const model = normalize(raw);
  assert.equal(model.persons.size, 250);
  const sivel = Array.from(model.persons.values())
      .find((person) => person.name === 'Сывель Савелий');
  assert.ok(sivel, 'в дереве есть Сывель Савелий');
  assert.equal(sivel.status, 'CONFIRMED');
});
