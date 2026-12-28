import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {applyPrivacy} from '../engine/privacy.js';
import {yearsOf} from '../engine/main.js';

const FIXTURE = {
  persons: [
    {id: 'D', name: 'Давний Сустатов', sex: 'M', birth: '1866',
      death: '1930'},
    {id: 'L', name: 'Живой Сустатов', sex: 'M', birth: '1955', death: ''},
    {id: 'U', name: 'Без Дат', sex: 'F', birth: '', death: ''},
  ],
  families: [],
};

test('yearsOf: у умершего годы на месте', () => {
  const model = normalize(FIXTURE);
  assert.equal(yearsOf(model.person('D')), '1866–1930');
});

test('yearsOf: у живого без маскировки только год рождения', () => {
  const model = normalize(FIXTURE);
  assert.equal(yearsOf(model.person('L')), '1955–');
});

test('yearsOf: без дат строка пуста', () => {
  const model = normalize(FIXTURE);
  assert.equal(yearsOf(model.person('U')), '');
});

test('yearsOf: в публичном режиме у живого — «жив», а не годы', () => {
  const model = normalize(FIXTURE);
  const masked = applyPrivacy(model, true);
  assert.equal(yearsOf(masked.person('L')), 'жив (данные скрыты)');
  assert.ok(!masked.person('U').masked, 'без дат — не живой, не маскируется');
  assert.equal(yearsOf(masked.person('U')), '');
  assert.equal(yearsOf(masked.person('D')), '1866–1930');
});
