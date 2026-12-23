import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDate} from '../engine/dates.js';

// Имена тестов повторяют входные значения из брифа (шаг 1).

test('12 FEB 1866', () => {
  assert.deepEqual(parseDate('12 FEB 1866'), {y: 1866, m: 2, d: 12});
});

test('1900', () => {
  assert.deepEqual(parseDate('1900'), {y: 1900});
});

test('12.02.1866', () => {
  assert.deepEqual(parseDate('12.02.1866'), {y: 1866, m: 2, d: 12});
});

test('1900–1910', () => {
  assert.deepEqual(parseDate('1900–1910'), {y: 1900});
});

test('ABT 1900', () => {
  assert.deepEqual(parseDate('ABT 1900'), {y: 1900});
});

test('?', () => {
  assert.equal(parseDate('?'), null);
});

test('', () => {
  assert.equal(parseDate(''), null);
});

// Дополнительные формы, которые встречаются в данных и GEDCOM.

test('JUL 2021', () => {
  assert.deepEqual(parseDate('JUL 2021'), {y: 2021, m: 7});
});

test('BET 1900 AND 1910', () => {
  assert.deepEqual(parseDate('BET 1900 AND 1910'), {y: 1900});
});

test('BEF 1900', () => {
  assert.deepEqual(parseDate('BEF 1900'), {y: 1900});
});

test('1900-02-12 (ISO)', () => {
  assert.deepEqual(parseDate('1900-02-12'), {y: 1900, m: 2, d: 12});
});

test('null', () => {
  assert.equal(parseDate(null), null);
});

test('мусор без года', () => {
  assert.equal(parseDate('около'), null);
});
