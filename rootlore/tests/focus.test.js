import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {pickFocus, pickUploadFocus} from '../engine/focus.js';

// Основная фикстура: гипотеза «H» многодетнее всех, но её выбирать
// нельзя. Среди подтверждённых больше всех потомков у «A» (3).
const MAIN = {
  persons: [
    {id: 'H', name: 'Гипотеза Многодетная', sex: 'M', birth: '1700',
      source: ''},
    {id: 'H1', name: 'Первая', sex: 'M', birth: '1720', source: '',
      parents: ['H']},
    {id: 'H2', name: 'Вторая', sex: 'M', birth: '1740', source: '',
      parents: ['H1']},
    {id: 'H3', name: 'Третья', sex: 'F', birth: '1760', source: '',
      parents: ['H2']},
    {id: 'H4', name: 'Четвёртая', sex: 'F', birth: '1761', source: '',
      parents: ['H2']},
    {id: 'H5', name: 'Пятая', sex: 'F', birth: '1762', source: '',
      parents: ['H2']},
    {id: 'A', name: 'Анна', sex: 'F', birth: '1850', source: 'дело'},
    {id: 'A1', name: 'Аграфена', sex: 'F', birth: '1870', source: '',
      parents: ['A']},
    {id: 'A2', name: 'Акулина', sex: 'F', birth: '1871', source: '',
      parents: ['A']},
    {id: 'A3', name: 'Аксинья', sex: 'F', birth: '1872', source: '',
      parents: ['A']},
    {id: 'B', name: 'Борис', sex: 'M', birth: '1840', source: 'дело'},
    {id: 'B1', name: 'Богдан', sex: 'M', birth: '1865', source: '',
      parents: ['B']},
    {id: 'B2', name: 'Беляй', sex: 'M', birth: '1866', source: '',
      parents: ['B']},
    {id: 'C', name: 'Семён', sex: 'M', birth: '1840', source: 'дело'},
    {id: 'C1', name: 'Савва', sex: 'M', birth: '1865', source: '',
      parents: ['C']},
    {id: 'C2', name: 'Селиван', sex: 'M', birth: '1866', source: '',
      parents: ['C']},
  ],
  families: [],
};

// Тай-брейк по году рождения: потомков поровну, но «OLD» старше.
const YEAR = {
  persons: [
    {id: 'OLD', name: 'Старый', sex: 'M', birth: '1800', source: 'дело'},
    {id: 'O1', name: 'Один', sex: 'M', birth: '1820', source: '',
      parents: ['OLD']},
    {id: 'YOUNG', name: 'Молодой', sex: 'M', birth: '1900', source: 'дело'},
    {id: 'Y1', name: 'Двое', sex: 'M', birth: '1920', source: '',
      parents: ['YOUNG']},
  ],
  families: [],
};

// Тай-брейк по id: потомков и лет поровну — выигрывает меньший id.
const ID = {
  persons: [
    {id: 'B2', name: 'Беляй', sex: 'M', birth: '1850', source: 'дело'},
    {id: 'B2a', name: 'Борис', sex: 'M', birth: '1870', source: '',
      parents: ['B2']},
    {id: 'A9', name: 'Аким', sex: 'M', birth: '1850', source: 'дело'},
    {id: 'A9a', name: 'Анна', sex: 'F', birth: '1870', source: '',
      parents: ['A9']},
  ],
  families: [],
};

// Наличие предков важнее многодетности: «B» подтверждён и имеет
// родителя «G», поэтому фокусом станет «B», хотя у безродной «A»
// потомков больше. Так «Веер» и «Часы» получают осмысленную сцену.
const ROOTED = {
  persons: [
    {id: 'G', name: 'Родоначальник', sex: 'M', birth: '1780',
      source: 'дело'},
    {id: 'B', name: 'Боковой', sex: 'M', birth: '1800', source: 'дело',
      parents: ['G']},
    {id: 'B1', name: 'Сын', sex: 'M', birth: '1820', source: '',
      parents: ['B']},
    {id: 'A', name: 'Безродная', sex: 'F', birth: '1850', source: 'дело'},
    {id: 'A1', name: 'Первый', sex: 'M', birth: '1870', source: '',
      parents: ['A']},
    {id: 'A2', name: 'Второй', sex: 'M', birth: '1871', source: '',
      parents: ['A']},
    {id: 'A3', name: 'Третий', sex: 'M', birth: '1872', source: '',
      parents: ['A']},
  ],
  families: [],
};

// Ни у одной подтверждённой персоны нет предков — прежнее поведение:
// выбираем самого многодетного.
const NOROOT = {
  persons: [
    {id: 'A', name: 'Анна', sex: 'F', birth: '1850', source: 'дело'},
    {id: 'A1', name: 'Первый', sex: 'M', birth: '1870', source: '',
      parents: ['A']},
    {id: 'A2', name: 'Второй', sex: 'M', birth: '1871', source: '',
      parents: ['A']},
    {id: 'B', name: 'Борис', sex: 'M', birth: '1840', source: 'дело'},
    {id: 'B1', name: 'Сын', sex: 'M', birth: '1865', source: '',
      parents: ['B']},
  ],
  families: [],
};

// Все персоны — гипотезы: выбирать приходится из них.
const ALL_HYPOTHESIS = {
  persons: [
    {id: 'P', name: 'Первый', sex: 'M', birth: '1800', source: ''},
    {id: 'Q', name: 'Второй', sex: 'M', birth: '1810', source: '',
      parents: ['P']},
    {id: 'R', name: 'Третий', sex: 'M', birth: '1820', source: '',
      parents: ['Q']},
  ],
  families: [],
};

test('фокус: самый многодетный среди CONFIRMED', () => {
  const model = normalize(MAIN);
  assert.equal(pickFocus(model), 'A');
});

test('фокус: игнорирует HYPOTHESIS даже при большем числе потомков', () => {
  const model = normalize(MAIN);
  const picked = pickFocus(model);
  assert.notEqual(picked, 'H');
  assert.equal(model.person(picked).status, 'CONFIRMED');
});

test('фокус: тай-брейк по году рождения (старший)', () => {
  const model = normalize(YEAR);
  assert.equal(pickFocus(model), 'OLD');
});

test('фокус: тай-брейк по id (меньший)', () => {
  const model = normalize(ID);
  assert.equal(pickFocus(model), 'A9');
});

test('фокус: если подтверждённых нет — лучший из всех', () => {
  const model = normalize(ALL_HYPOTHESIS);
  assert.equal(pickFocus(model), 'P');
});

test('фокус: предпочитает CONFIRMED с предками', () => {
  const model = normalize(ROOTED);
  assert.equal(pickFocus(model), 'B');
});

test('фокус: без предков у подтверждённых — прежнее поведение', () => {
  const model = normalize(NOROOT);
  assert.equal(pickFocus(model), 'A');
});

test('фокус: пустая модель даёт null', () => {
  assert.equal(pickFocus(normalize({persons: [], families: []})), null);
});

test('фокус загрузки: самый младший лист в самой глубокой ветви', () => {
  const model = normalize({
    persons: [
      {id: 'R', name: 'Корень', sex: 'M', birth: '1900'},
      {id: 'P', name: 'Отец', sex: 'M', birth: '1950', parents: ['R']},
      {id: 'A', name: 'Мать', sex: 'F', birth: '1980', parents: ['P']},
      {id: 'K1', name: 'Старший', sex: 'M', birth: '2015',
        parents: ['A']},
      {id: 'K2', name: 'Младшая', sex: 'F', birth: '2017',
        parents: ['A']},
      {id: 'B', name: 'Другой', sex: 'M', birth: '2020', parents: ['P']},
    ],
    families: [],
  });
  assert.equal(pickUploadFocus(model), 'K2');
});
