import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readHash, writeHash, applyHash} from '../engine/hash.js';

// Значения по умолчанию: пустой фрагмент адреса ничего не задаёт.
const DEFAULTS = {
  view: null,
  person: null,
  public: false,
  theme: null,
  filter: {
    years: [null, null],
    status: 'all',
    aliveOnly: false,
    slice: {on: false, year: null},
    layout: {mode: 'hierarchy', spread: 1, linkLength: 1},
  },
};

test('hash: пустой фрагмент даёт значения по умолчанию', () => {
  assert.deepEqual(readHash(''), DEFAULTS);
  assert.deepEqual(readHash('#'), DEFAULTS);
  assert.deepEqual(readHash('#&'), DEFAULTS);
});

test('hash: разбирает пример из брифа', () => {
  const parsed = readHash('#view=ancestry&person=I71&public=1&theme=dark');
  assert.equal(parsed.view, 'ancestry');
  assert.equal(parsed.person, 'I71');
  assert.equal(parsed.public, true);
  assert.equal(parsed.theme, 'dark');
  assert.deepEqual(parsed.filter, DEFAULTS.filter);
});

test('hash: разбирает фильтры и настройки раскладки', () => {
  const text = '#filter=status:CONFIRMED~from:1600~to:1700~alive:1' +
    '~slice:1700~mode:radial~spread:2~link:1.5';
  const parsed = readHash(text);
  assert.deepEqual(parsed.filter.years, [1600, 1700]);
  assert.equal(parsed.filter.status, 'CONFIRMED');
  assert.equal(parsed.filter.aliveOnly, true);
  assert.deepEqual(parsed.filter.slice, {on: true, year: 1700});
  assert.deepEqual(parsed.filter.layout,
      {mode: 'radial', spread: 2, linkLength: 1.5});
});

test('hash: неизвестная тема трактуется как светлая', () => {
  assert.equal(readHash('#theme=dark').theme, 'dark');
  assert.equal(readHash('#theme=light').theme, 'light');
  assert.equal(readHash('#theme=weird').theme, 'light');
  assert.equal(readHash('#view=fan').theme, null);
});

test('hash: сериализация опускает значения по умолчанию', () => {
  assert.equal(writeHash({}), '');
  assert.equal(writeHash({view: 'ancestry'}), '#view=ancestry');
  assert.equal(writeHash({public: false, theme: 'light'}), '');
});

test('hash: сериализация пишет все заданные параметры', () => {
  const hash = writeHash({
    view: 'fan',
    person: 'I7',
    public: true,
    theme: 'dark',
    filter: {
      years: [1500, 1900],
      status: 'HYPOTHESIS',
      aliveOnly: true,
      slice: {on: true, year: 1850},
      layout: {mode: 'radial', spread: 1.5, linkLength: 0.8},
    },
  });
  assert.ok(hash.startsWith('#'));
  assert.ok(hash.includes('view=fan'));
  assert.ok(hash.includes('person=I7'));
  assert.ok(hash.includes('public=1'));
  assert.ok(hash.includes('theme=dark'));
  assert.ok(hash.includes('status:HYPOTHESIS'));
});

test('hash: полное состояние переживает разбор и сборку', () => {
  const state = {
    view: 'fan',
    person: 'I7',
    public: true,
    theme: 'dark',
    filter: {
      years: [1500, 1900],
      status: 'HYPOTHESIS',
      aliveOnly: true,
      slice: {on: true, year: 1850},
      layout: {mode: 'radial', spread: 1.5, linkLength: 0.8},
    },
  };
  assert.deepEqual(readHash(writeHash(state)), state);
});

test('hash: лишние и пустые параметры не ломают разбор', () => {
  const parsed = readHash('#view=&foo=bar&person=%3');
  assert.equal(parsed.view, null);
  assert.equal(parsed.person, '%3');
  assert.equal(parsed.public, false);
});

test('hash: applyHash пишет через replaceState без новой записи', () => {
  const calls = [];
  const history = {replaceState: (...args) => calls.push(args)};
  applyHash({view: 'ancestry', person: 'I1'}, history);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2], '#view=ancestry&person=I1');
});

test('hash: applyHash без истории не бросает и возвращает фрагмент', () => {
  assert.equal(applyHash({view: 'ancestry'}, null), '#view=ancestry');
});
