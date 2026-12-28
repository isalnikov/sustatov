import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from '../engine/dataset.js';
import {applyPrivacy} from '../engine/privacy.js';
import {aliveIn, yearRange} from '../engine/slice.js';

// Фикстура «Среза»: у каждой персоны свой случай периода жизни.
//   A 1900–1980 — жив в 1912 (родился раньше, умер позже)
//   B 1920–1990 — не жив (родился после)
//   C 1880–1905 — не жив (умер раньше)
//   D 1900–     — жив (родился раньше, смерти нет)
//   E —1970     — не жив (дата рождения пуста — Review Focus #5)
//   F —          — не жив (обе даты пусты)
//   G 1912–1960 — жив (родился ровно в 1912)
//   H 1890–1912 — жив (умер ровно в 1912)
const FIXTURE = {
  persons: [
    {id: 'A', name: 'Анна Сустатова', sex: 'F', birth: '1900', death: '1980'},
    {id: 'B', name: 'Борис Сустатов', sex: 'M', birth: '1920', death: '1990'},
    {id: 'C', name: 'Гаврила Сустатов', sex: 'M', birth: '1880',
      death: '1905'},
    {id: 'D', name: 'Дарья Сустатова', sex: 'F', birth: '1900', death: ''},
    {id: 'E', name: 'Ева', sex: 'F', birth: '', death: '1970'},
    {id: 'F', name: 'Фома', sex: 'M', birth: '', death: ''},
    {id: 'G', name: 'Гордей Сустатов', sex: 'M', birth: '1912',
      death: '1960'},
    {id: 'H', name: 'Харитон Сустатов', sex: 'M', birth: '1890',
      death: '1912'},
  ],
  families: [],
};

test('срез: в 1912 живы родившиеся раньше и умершие позже', () => {
  const model = normalize(FIXTURE);
  const ids = aliveIn(model, 1912).sort();
  assert.deepEqual(ids, ['A', 'D', 'G', 'H']);
});

test('срез: исключает родившихся после и умерших до', () => {
  const model = normalize(FIXTURE);
  const ids = new Set(aliveIn(model, 1912));
  assert.ok(!ids.has('B'), 'родившийся после не должен быть жив');
  assert.ok(!ids.has('C'), 'умерший раньше не должен быть жив');
});

test('срез: пустые даты рождения не включаются', () => {
  const model = normalize(FIXTURE);
  const ids = new Set(aliveIn(model, 1912));
  assert.ok(!ids.has('E'), 'персона без даты рождения не включается');
  assert.ok(!ids.has('F'), 'персона без дат не включается');
});

test('срез: границы года включаются', () => {
  const model = normalize(FIXTURE);
  const ids = new Set(aliveIn(model, 1912));
  assert.ok(ids.has('G'), 'родившийся ровно в год среза — жив');
  assert.ok(ids.has('H'), 'умерший ровно в год среза — жив');
});

test('срез: все возвращённые идентификаторы — строки без повторов', () => {
  const model = normalize(FIXTURE);
  const ids = aliveIn(model, 1930);
  assert.ok(ids.every((id) => typeof id === 'string'));
  assert.equal(new Set(ids).size, ids.length, 'идентификаторы не уникальны');
});

test('срез: пустая модель и пустой год дают пустой список', () => {
  const empty = normalize({persons: [], families: []});
  assert.deepEqual(aliveIn(empty, 1900), []);
  const model = normalize(FIXTURE);
  assert.deepEqual(aliveIn(model, null), []);
});

test('срез: диапазон лет берётся из данных дерева', () => {
  const model = normalize(FIXTURE);
  const range = yearRange(model);
  assert.equal(range.min, 1880);
  assert.equal(range.max, 1990);
  for (const value of Object.values(range)) {
    assert.ok(Number.isFinite(value), 'граница диапазона не число');
  }
});

// Публичный режим скрывает даты живых и ставит флаг `alive`: «Срез» не
// должен приглушать их — иначе живые выпадают из собственного года.
test('срез: маскированные живые в публичном режиме считаются живыми', () => {
  const raw = normalize({
    persons: [
      {id: 'LIVE', name: 'Живой Сустатов', sex: 'M', birth: '1980',
        death: ''},
      {id: 'DEAD', name: 'Умерший Сустатов', sex: 'M', birth: '1900',
        death: '1950'},
    ],
    families: [],
  });
  const masked = applyPrivacy(raw, true);
  assert.equal(masked.person('LIVE').alive, true, 'живой должен быть помечен');
  assert.equal(masked.person('LIVE').birth, null, 'дата рождения скрыта');
  const ids = new Set(aliveIn(masked, 2026));
  assert.ok(ids.has('LIVE'),
      'маскированный живой должен считаться живым в год среза');
  assert.ok(!ids.has('DEAD'), 'умерший в 1950 не жив в 2026');
});

test('срез: без даты смерти, но старше предельного возраста — не жив', () => {
  const model = normalize({
    persons: [
      {id: 'OLD', name: 'Старый', sex: 'M', birth: '1800', death: ''},
      {id: 'NOW', name: 'Наш', sex: 'M', birth: '1950', death: ''},
    ],
    families: [],
  });
  assert.ok(!aliveIn(model, 1912).includes('OLD'), '1800 — не жив в 1912');
  assert.ok(aliveIn(model, 1850).includes('OLD'), '1800 — жив в 1850');
  assert.ok(aliveIn(model, 2020).includes('NOW'), '1950 — жив в 2020');
});
