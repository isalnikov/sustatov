import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {filterPersons, find} from '../engine/search.js';

// Небольшая семья для проверки поиска и фильтров.
// I1, I3, I5, I6 — с источником (CONFIRMED); I2, I4 — без (HYPOTHESIS).
// Живые (нет смерти и возраст < 100 лет) — I5, I7;
// I2, I4 — без смерти, но старые/без дат.
const FIXTURE = {
  persons: [
    {
      id: 'I1',
      name: 'Григорий Сустатов',
      surname: 'Сустатов',
      birth: '1866',
      death: '1930',
      source: 'метрическая книга 1866',
    },
    {
      id: 'I2',
      name: 'Марья Сустатова',
      surname: 'Сустатова',
      birth: '',
      death: '',
    },
    {
      id: 'I3',
      name: 'Иван Сустатов',
      surname: 'Сустатов',
      birth: '1920',
      death: '1990',
      source: 'метрическая книга 1920',
    },
    {
      id: 'I4',
      name: 'Пётр Кузнецов',
      surname: 'Кузнецов',
      birth: '1880',
      death: '',
    },
    {
      id: 'I5',
      name: 'Анна Сустатова',
      surname: 'Сустатова',
      birth: '1955',
      death: '',
      source: 'запись ЗАГС',
    },
    {
      id: 'I6',
      name: 'Борис Кузнецов',
      surname: 'Кузнецов',
      birth: '1800',
      death: '1850',
      source: 'ревизская сказка',
    },
    {
      id: 'I7',
      name: 'Ольга Кузнецова',
      surname: 'Кузнецова',
      birth: '1985',
      death: '',
    },
  ],
  families: [],
};

test('поиск по части фамилии находит всех Сустатовых', () => {
  const model = normalize(FIXTURE);
  const ids = find(model, 'сустат');
  assert.deepEqual(ids, ['I1', 'I2', 'I3', 'I5']);
});

test('поиск по части имени без учёта регистра', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(find(model, 'ГРИГОРИЙ'), ['I1']);
  assert.deepEqual(find(model, 'борис'), ['I6']);
});

test('пустой запрос даёт пустой результат без ошибок', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(find(model, ''), []);
  assert.deepEqual(find(model, '   '), []);
  assert.deepEqual(find(model, null), []);
  assert.deepEqual(find(model, undefined), []);
});

test('фильтр status:CONFIRMED — только персоны с источником', () => {
  const model = normalize(FIXTURE);
  const ids = filterPersons(model, {status: 'CONFIRMED'});
  assert.deepEqual(ids, ['I1', 'I3', 'I5', 'I6']);
  for (const id of ids) {
    assert.equal(model.person(id).status, 'CONFIRMED');
    assert.ok(model.person(id).source.trim() !== '', 'должен быть источник');
  }
});

test('фильтр status:HYPOTHESIS — только персоны без источника', () => {
  const model = normalize(FIXTURE);
  assert.deepEqual(filterPersons(model, {status: 'HYPOTHESIS'}),
      ['I2', 'I4', 'I7']);
});

test('фильтр years:[1900,1950] — по пересечению периода жизни', () => {
  const model = normalize(FIXTURE);
  // I1 1866–1930 и I4 1880–… задевают 1900; I5 1955–… и I6 1800–1850 — нет.
  const ids = filterPersons(model, {years: [1900, 1950]});
  assert.deepEqual(ids, ['I1', 'I2', 'I3', 'I4']);
});

test('фильтр aliveOnly — только живые (нет смерти и < 100 лет)', () => {
  const model = normalize(FIXTURE);
  const ids = filterPersons(model, {aliveOnly: true});
  assert.deepEqual(ids, ['I5', 'I7']);
  for (const id of ids) {
    assert.equal(model.person(id).death, null);
  }
});

test('фильтры складываются (status + years + aliveOnly)', () => {
  const model = normalize(FIXTURE);
  const ids = filterPersons(model, {
    status: 'CONFIRMED',
    years: [1900, 2000],
    aliveOnly: true,
  });
  assert.deepEqual(ids, ['I5']);
});

test('пустые/дефолтные фильтры возвращают всех персон', () => {
  const model = normalize(FIXTURE);
  assert.equal(filterPersons(model, {}).length, 7);
  assert.equal(filterPersons(model, {status: 'all'}).length, 7);
  assert.equal(filterPersons(model, {years: null}).length, 7);
});
