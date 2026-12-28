import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {createModel} from '../engine/model.js';
import {applyPrivacy} from '../engine/privacy.js';

// Та же семья, что и в search.test.js:
// живые (нет смерти и возраст < 100 лет) — I5, I7.
// Умершие — I1, I3, I6; без даты смерти, но старые/без дат — I2, I4.
const FIXTURE = {
  persons: [
    {
      id: 'I1',
      name: 'Григорий Сустатов',
      surname: 'Сустатов',
      sex: 'M',
      birth: '1866',
      death: '1930',
      source: 'метрическая книга 1866',
    },
    {
      id: 'I2',
      name: 'Марья Сустатова',
      surname: 'Сустатова',
      sex: 'F',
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
      sex: 'F',
      birth: '1955',
      death: '',
      note: 'секретное примечание',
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
      sex: 'F',
      birth: '1985',
      death: '',
    },
  ],
  families: [],
};

test('on=true: у живых очищены даты и стоит флаг alive', () => {
  const model = normalize(FIXTURE);
  const masked = applyPrivacy(model, true);
  for (const id of ['I5', 'I7']) {
    const person = masked.person(id);
    assert.equal(person.birth, null, id + ': дата рождения скрыта');
    assert.equal(person.death, null, id + ': дата смерти скрыта');
    assert.equal(person.birthRaw, '', id + ': сырая дата рождения скрыта');
    assert.equal(person.deathRaw, '', id + ': сырая дата смерти скрыта');
    assert.equal(person.alive, true, id + ': флаг alive');
    assert.equal(person.masked, true, id + ': флаг masked');
  }
});

test('on=true: имя, пол и статус живого сохраняются', () => {
  const model = normalize(FIXTURE);
  const masked = applyPrivacy(model, true);
  const person = masked.person('I5');
  assert.equal(person.name, 'Анна Сустатова');
  assert.equal(person.sex, 'F');
  assert.equal(person.status, model.person('I5').status);
  assert.equal(person.id, 'I5');
});

test('on=true: персоны с датой смерти не маскируются', () => {
  const model = normalize(FIXTURE);
  const masked = applyPrivacy(model, true);
  for (const id of ['I1', 'I3', 'I6']) {
    const person = masked.person(id);
    assert.ok(person.birth, id + ': дата рождения на месте');
    assert.ok(person.death, id + ': дата смерти на месте');
    assert.ok(!person.alive, id + ': флага alive нет');
    assert.ok(!person.masked, id + ': флага masked нет');
  }
  assert.equal(masked.person('I1').birth.y, 1866);
  assert.equal(masked.person('I1').death.y, 1930);
});

test('on=false: данные на месте, модель возвращается без маскировки', () => {
  const model = normalize(FIXTURE);
  const plain = applyPrivacy(model, false);
  assert.equal(plain.person('I2').birth, null);
  assert.equal(plain.person('I4').birth.y, 1880);
  assert.equal(plain.person('I5').birth.y, 1955);
  assert.ok(!plain.person('I5').masked);
});

test('маскировка не меняет исходную модель (это копия)', () => {
  const model = normalize(FIXTURE);
  applyPrivacy(model, true);
  const origin = model.person('I5');
  assert.equal(origin.birth.y, 1955, 'исходная дата рождения цела');
  assert.equal(origin.deathRaw, '', 'исходная смерть пуста');
  assert.ok(!origin.alive, 'исходная персона без флага alive');
  assert.ok(!origin.masked, 'исходная персона без флага masked');
  assert.equal(origin.note, 'секретное примечание');
});

test('пустые даты: персона без дат не считается живой', () => {
  const model = normalize(FIXTURE);
  const masked = applyPrivacy(model, true);
  const person = masked.person('I2');
  assert.ok(!person.alive, 'без дат — не живой');
  assert.ok(!person.masked, 'без дат — не маскируется');
});

test('без даты смерти, но старше 100 лет — не живой', () => {
  const model = normalize(FIXTURE);
  const masked = applyPrivacy(model, true);
  const person = masked.person('I4');
  assert.ok(!person.alive, '1880 — не живой');
  assert.equal(person.birth.y, 1880, 'дата не скрыта');
});

test('связи родства сохраняются в маскированной модели', () => {
  const fixture = {
    persons: FIXTURE.persons,
    families: [{id: 'F1', h: 'I1', w: 'I2', ch: ['I3']}],
  };
  const model = normalize(fixture);
  const masked = applyPrivacy(model, true);
  assert.deepEqual(masked.children('I1'), model.children('I1'));
  assert.deepEqual(masked.parents('I3'), model.parents('I3'));
  assert.deepEqual(masked.spouses('I1'), model.spouses('I1'));
});

test('поиск по имени живого работает на маскированной модели', () => {
  const model = normalize(FIXTURE);
  const masked = applyPrivacy(model, true);
  assert.deepEqual(masked.search('марья'), ['I2']);
  assert.deepEqual(masked.search('сустат').sort(), ['I1', 'I2', 'I3', 'I5']);
});

test('места очищаются, если поля есть', () => {
  const persons = new Map();
  persons.set('P1', {
    id: 'P1',
    name: 'Живой Тестов',
    sex: 'M',
    birth: {y: 1985},
    death: null,
    birthRaw: '',
    deathRaw: '',
    birthPlace: 'Москва',
    deathPlace: 'Тверь',
    place: 'где-то',
    note: '',
    source: '',
    status: 'HYPOTHESIS',
    parents: [],
    fams: [],
    famc: [],
  });
  const model = createModel(persons, new Map());
  const masked = applyPrivacy(model, true);
  const person = masked.person('P1');
  assert.equal(person.birthPlace, '');
  assert.equal(person.deathPlace, '');
  assert.equal(person.place, '');
  assert.equal(person.alive, true);
});

test('пустая модель и отсутствие модели не бросают ошибок', () => {
  const model = normalize({persons: [], families: []});
  assert.equal(applyPrivacy(model, true).persons.size, 0);
  assert.equal(applyPrivacy(null, true), null);
  assert.equal(applyPrivacy(model, false), model);
});

test('идемпотентность: повторная маскировка даёт тот же результат', () => {
  const model = normalize(FIXTURE);
  const once = applyPrivacy(model, true);
  const twice = applyPrivacy(once, true);
  for (const id of ['I1', 'I2', 'I5']) {
    assert.equal(JSON.stringify(twice.person(id)),
        JSON.stringify(once.person(id)), id + ': повтор изменил данные');
  }
});

test('идемпотентность: вкл → выкл возвращает исходные данные', () => {
  const model = normalize(FIXTURE);
  const snapshot = JSON.stringify(Array.from(model.persons.values()));
  const masked = applyPrivacy(model, true);
  assert.notEqual(JSON.stringify(masked.person('I5')),
      JSON.stringify(model.person('I5')), 'I5 не замаскирована');
  // Выключение отдаёт исходную модель без изменений.
  const back = applyPrivacy(model, false);
  assert.equal(back, model);
  assert.equal(JSON.stringify(Array.from(model.persons.values())), snapshot,
      'исходные данные испорчены маскировкой');
});

test('маскированная персона не делит массивы связей с raw', () => {
  const persons = new Map();
  persons.set('P1', {
    id: 'P1',
    name: 'Живой Тестов',
    sex: 'M',
    birth: {y: 1985},
    death: null,
    birthRaw: '',
    deathRaw: '',
    status: 'CONFIRMED',
    parents: ['P0'],
    fams: ['F1'],
    famc: ['F0'],
  });
  const model = createModel(persons, new Map());
  const masked = applyPrivacy(model, true);
  const copy = masked.person('P1');
  copy.parents.push('X');
  copy.fams.push('Y');
  copy.famc.push('Z');
  assert.deepEqual(model.person('P1').parents, ['P0']);
  assert.deepEqual(model.person('P1').fams, ['F1']);
  assert.deepEqual(model.person('P1').famc, ['F0']);
});
