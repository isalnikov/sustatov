import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {findDuplicates} from '../engine/duplicates.js';

const FIXTURE = {
  persons: [
    {id: 'A', name: 'Иван Сустатов', surname: 'Сустатов', given: 'Иван',
      birth: '1900', death: '1970'},
    {id: 'B', name: 'Иван Сустатов', surname: 'Сустатов', given: 'Иван',
      birth: '1900', death: ''},
    {id: 'C', name: 'Иван Сустатов', surname: 'Сустатов', given: 'Иван',
      birth: '1910', death: ''},
    {id: 'D', name: 'Иван Сустатов', surname: 'Сустатов',
      given: 'Иван Петрович', birth: '1899', death: ''},
    {id: 'E', name: 'Пётр Сустатов', surname: 'Сустатов', given: 'Пётр',
      birth: '1900', death: ''},
  ],
  families: [],
};

test('дубли: одинаковые имя, фамилия и дата рождения', () => {
  const model = normalize(FIXTURE);
  const pairs = findDuplicates(model.persons.values());
  assert.equal(pairs.length, 1, JSON.stringify(pairs));
  assert.deepEqual(pairs[0].ids, ['A', 'B']);
  assert.equal(pairs[0].reason, 'name');
});

test('дубли: та же дата и имя при смене фамилии', () => {
  const model = normalize({
    persons: [
      {id: 'A', name: 'Иван Сустатов', surname: 'Сустатов',
        given: 'Иван', birth: '1900'},
      {id: 'B', name: 'Иван Сальников', surname: 'Сальников',
        given: 'Иван', birth: '1900'},
    ],
    families: [],
  });
  const pairs = findDuplicates(model.persons.values());
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].reason, 'birth');
});

test('дубли: пустой список без персон', () => {
  assert.deepEqual(findDuplicates([]), []);
});

test('дубли: разные отчества не считаются дублем без общей даты', () => {
  const model = normalize({
    persons: [
      {id: 'A', name: 'Сустатова Анна', surname: 'Сустатова',
        given: 'Анна', birth: '1934'},
      {id: 'B', name: 'Сустатова Анна Тимофеевна',
        surname: 'Сустатова', given: 'Анна Тимофеевна', birth: ''},
    ],
    families: [],
  });
  assert.deepEqual(findDuplicates(model.persons.values()), []);
});
