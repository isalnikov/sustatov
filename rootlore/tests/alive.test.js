import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {aliveLivingSet, aliveEstimateYear} from '../engine/alive.js';

// Живой (1955, нет смерти), старый без смерти (1900), без дат,
// ребёнок (2015), родитель без дат (есть ребёнок 1982) и супруг без дат
// (есть супруг 1985).
const FIXTURE = {
  persons: [
    {id: 'LIVE', name: 'Живой', sex: 'M', birth: '1955', death: ''},
    {id: 'OLD', name: 'Старый', sex: 'M', birth: '1900', death: ''},
    {id: 'NONE', name: 'Без Дат', sex: 'F', birth: '', death: ''},
    {id: 'KID', name: 'Ребёнок', sex: 'M', birth: '2015', death: ''},
    {id: 'PARENT', name: 'Родитель', sex: 'M', birth: '', death: ''},
    {id: 'CHILD', name: 'Сын', sex: 'M', birth: '1982', death: ''},
    {id: 'SPOUSE', name: 'Супруг', sex: 'F', birth: '', death: ''},
    {id: 'WIFE', name: 'Жена', sex: 'F', birth: '1985', death: ''},
  ],
  families: [
    {id: 'F1', h: 'PARENT', w: null, ch: ['CHILD']},
    {id: 'F2', h: 'SPOUSE', w: 'WIFE', ch: []},
  ],
};

test('живые: молодой и ребёнок; старый без даты смерти — нет', () => {
  const model = normalize(FIXTURE);
  const living = aliveLivingSet(model, 2026);
  assert.ok(living.has('LIVE'), '1955 — живой');
  assert.ok(living.has('KID'), '2015 — живой');
  assert.ok(living.has('CHILD'), '1982 — живой');
  assert.ok(!living.has('OLD'), '1900 без смерти — не живой');
  assert.ok(!living.has('NONE'), 'без дат — не живой');
});

test('живые: год рождения оценивается по детям и супругу', () => {
  const model = normalize(FIXTURE);
  const living = aliveLivingSet(model, 2026);
  assert.equal(aliveEstimateYear(model, 'PARENT'), 1957);
  assert.ok(living.has('PARENT'), 'родитель 1982 года — живой');
  assert.equal(aliveEstimateYear(model, 'SPOUSE'), 1985);
  assert.ok(living.has('SPOUSE'), 'супруг 1985 года — живой');
  assert.ok(living.has('WIFE'));
});

test('живые: явный флаг dead исключает даже молодого', () => {
  const model = normalize({
    persons: [
      {id: 'D', name: 'Явно Мёртвый', sex: 'M', birth: '1990',
        death: '', dead: true},
      {id: 'L', name: 'Живой', sex: 'F', birth: '1990', death: ''},
    ],
    families: [],
  });
  const living = aliveLivingSet(model, 2026);
  assert.ok(!living.has('D'), 'dead=true — не живой');
  assert.ok(living.has('L'));
});
