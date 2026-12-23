import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseGedcom, validateGedcom} from '../engine/gedcom.js';

// Небольшой корректный GEDCOM: пара (муж и жена с девичьей) и их брак.
const VALID = [
  '0 HEAD',
  '1 CHAR UTF-8',
  '0 @I1@ INDI',
  '1 NAME Иван Сустатов',
  '2 GIVN Иван',
  '2 SURN Сустатов',
  '1 SEX M',
  '1 BIRT',
  '2 DATE 1900',
  '1 FAMS @F1@',
  '0 @I2@ INDI',
  '1 NAME Мария Ковригина',
  '2 GIVN Мария',
  '2 SURN Ковригина',
  '2 _MARNM Сустатова',
  '1 SEX F',
  '1 FAMS @F1@',
  '0 @F1@ FAM',
  '1 HUSB @I1@',
  '1 WIFE @I2@',
  '1 MARR',
  '2 DATE 1920',
  '0 TRLR',
  '',
].join('\n');

// Тот же заголовок «Иван», записанный в CP1251 (CHAR ANSI).
const CP1251 = new Uint8Array([
  0x30, 0x20, 0x48, 0x45, 0x41, 0x44, 0x0A,
  0x31, 0x20, 0x43, 0x48, 0x41, 0x52, 0x20,
  0x41, 0x4E, 0x53, 0x49, 0x0A,
  0x30, 0x20, 0x40, 0x49, 0x31, 0x40, 0x20,
  0x49, 0x4E, 0x44, 0x49, 0x0A,
  0x31, 0x20, 0x4E, 0x41, 0x4D, 0x45, 0x20,
  0xC8, 0xE2, 0xE0, 0xED, 0x0A,
  0x30, 0x20, 0x54, 0x52, 0x4C, 0x52, 0x0A,
]);

test('parses HEAD/TRLR and counts INDI/FAM', () => {
  const parsed = parseGedcom(VALID);
  assert.equal(parsed.persons.length, 2);
  assert.equal(parsed.families.length, 1);
});

test('reads NAME/GIVN/SURN/_MARNM', () => {
  const parsed = parseGedcom(VALID);
  const husband = parsed.persons.find((person) => person.xref === 'I1');
  const wife = parsed.persons.find((person) => person.xref === 'I2');
  assert.equal(husband.name, 'Иван Сустатов');
  assert.equal(husband.given, 'Иван');
  assert.equal(husband.surname, 'Сустатов');
  assert.equal(husband.marnm, '');
  assert.equal(wife.surname, 'Ковригина');
  assert.equal(wife.marnm, 'Сустатова');
  assert.equal(parsed.families[0].husb, 'I1');
  assert.equal(parsed.families[0].wife, 'I2');
});

test('joins NOTE with CONC', () => {
  const text = [
    '0 HEAD',
    '0 @I1@ INDI',
    '1 NAME Тест',
    '1 NOTE первая ',
    '2 CONC вторая',
    '2 CONT третья',
    '0 TRLR',
  ].join('\n');
  const person = parseGedcom(text).persons[0];
  assert.equal(person.note, 'первая вторая\nтретья');
});

test('detects cp1251', () => {
  const parsed = parseGedcom(CP1251);
  assert.equal(parsed.persons.length, 1);
  assert.equal(parsed.persons[0].name, 'Иван');
});

test('rejects garbage', () => {
  const report = validateGedcom(parseGedcom('hello'));
  assert.equal(report.ok, false);
  assert.ok(report.errors.length > 0);
});

test('warns on dangling refs', () => {
  const text = [
    '0 HEAD',
    '0 @I1@ INDI',
    '1 NAME Один',
    '1 FAMS @I999@',
    '0 TRLR',
  ].join('\n');
  const report = validateGedcom(parseGedcom(text));
  assert.equal(report.ok, true);
  assert.ok(report.warnings.length > 0);
});

test('tolerates empty name', () => {
  const text = [
    '0 HEAD',
    '0 @I1@ INDI',
    '1 SEX M',
    '0 TRLR',
  ].join('\n');
  const person = parseGedcom(text).persons[0];
  assert.equal(person.name, '');
  assert.equal(person.given, '');
  assert.equal(person.surname, '');
});
