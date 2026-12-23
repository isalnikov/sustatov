import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadGedcom, builtinModel, pickupDataset} from '../engine/upload.js';

// Небольшой корректный GEDCOM: супруги и их брак.
const VALID = [
  '0 HEAD',
  '1 CHAR UTF-8',
  '0 @I1@ INDI',
  '1 NAME Иван /Сустатов/',
  '2 GIVN Иван',
  '2 SURN Сустатов',
  '1 SEX M',
  '1 BIRT',
  '2 DATE 1900',
  '1 FAMS @F1@',
  '0 @I2@ INDI',
  '1 NAME Мария /Ковригина/',
  '2 GIVN Мария',
  '2 SURN Ковригина',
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

// GEDCOM со ссылкой на несуществующую семью (висячая ссылка).
const DANGLING = [
  '0 HEAD',
  '0 @I1@ INDI',
  '1 NAME Один',
  '1 FAMS @F999@',
  '0 TRLR',
  '',
].join('\n');

test('валидный GEDCOM загружается и строит модель', () => {
  const result = loadGedcom(VALID);
  assert.equal(result.ok, true);
  assert.ok(result.model, 'модель не построена');
  assert.equal(typeof result.model.person, 'function');
  assert.ok(result.report.persons > 0, 'нет персон в отчёте');
  assert.equal(typeof result.report.families, 'number');
  assert.ok(Array.isArray(result.report.errors));
  assert.ok(Array.isArray(result.report.warnings));
  assert.deepEqual(result.report.errors, []);
});

test('мусор отклоняется без модели', () => {
  const result = loadGedcom('hello');
  assert.equal(result.ok, false);
  assert.ok(result.report.errors.length > 0, 'нет причин отказа');
  assert.equal(result.model, undefined, 'модель построена зря');
});

test('висячие ссылки дают предупреждения, но файл грузится', () => {
  const result = loadGedcom(DANGLING);
  assert.equal(result.ok, true);
  assert.ok(result.report.warnings.length > 0, 'нет предупреждений');
});

test('принимает байты (ArrayBuffer) и определяет кодировку', () => {
  const buffer = new TextEncoder().encode(VALID).buffer;
  const result = loadGedcom(buffer);
  assert.equal(result.ok, true);
  assert.ok(result.report.persons > 0);
});

test('встроенное дерево восстанавливается из датасета', () => {
  const data = {
    persons: [
      {id: 'A', name: 'Сустат', given: 'Сустат', birth: '1580'},
      {id: 'B', name: 'Бажен', birth: '1610', parents: ['A']},
    ],
    families: [],
  };
  const model = builtinModel(data);
  assert.equal(model.persons.size, 2);
  assert.ok(model.person('A'), 'нет персоны A');
  assert.deepEqual(model.parents('B'), ['A']);
});

test('без данных и без глобального дерева — пустая модель', () => {
  const model = builtinModel(null);
  assert.equal(model.persons.size, 0);
  assert.equal(model.families.size, 0);
});

/**
 * Кодирует строку в CP1251 (кириллица + ASCII) для проверки байтов.
 * @param {string} text исходный текст
 * @return {ArrayBuffer} байты в CP1251
 */
function cp1251(text) {
  const bytes = [];
  for (const symbol of text) {
    const code = symbol.codePointAt(0);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code >= 0x0410 && code <= 0x042F) {
      bytes.push(0xC0 + (code - 0x0410));
    } else if (code >= 0x0430 && code <= 0x044F) {
      bytes.push(0xE0 + (code - 0x0430));
    } else if (code === 0x0401) {
      bytes.push(0xA8);
    } else if (code === 0x0451) {
      bytes.push(0xB8);
    } else {
      bytes.push(0x3F);
    }
  }
  return Uint8Array.from(bytes).buffer;
}

// Тот же корректный GEDCOM, но в CP1251 и с указанием кодировки CHAR ANSI.
const CP1251 = [
  '0 HEAD',
  '1 CHAR ANSI',
  '0 @I1@ INDI',
  '1 NAME Иван /Сустатов/',
  '1 SEX M',
  '1 BIRT',
  '2 DATE 1900',
  '1 FAMS @F1@',
  '0 @I2@ INDI',
  '1 NAME Мария /Ковригина/',
  '1 SEX F',
  '1 FAMS @F1@',
  '0 @F1@ FAM',
  '1 HUSB @I1@',
  '1 WIFE @I2@',
  '0 TRLR',
  '',
].join('\n');

test('loadGedcom: ArrayBuffer в CP1251 читается с кириллицей', () => {
  const result = loadGedcom(cp1251(CP1251));
  assert.equal(result.ok, true, JSON.stringify(result.report));
  assert.ok(result.model, 'модель не построена');
  assert.equal(result.report.persons, 2);
  const names = result.model.persons.get('I1').name ||
    result.model.persons.get('I1').given;
  assert.ok(names.includes('Иван'), 'имя не декодировано: ' + names);
  assert.ok(result.model.persons.get('I2').surname.includes('Ковригина'),
      'фамилия не декодирована');
});

test('pickupDataset: неудачный разбор не меняет текущий датасет', () => {
  const current = builtinModel({
    persons: [
      {id: 'A', name: 'Сустат', birth: '1580'},
      {id: 'B', name: 'Бажен', birth: '1610', parents: ['A']},
    ],
    families: [],
  });
  const failed = loadGedcom('hello');
  assert.equal(failed.ok, false);
  assert.equal(failed.model, undefined);
  assert.equal(pickupDataset(current, failed), current,
      'сломанный файл подменил дерево');
  assert.equal(current.persons.size, 2);
});

test('pickupDataset: удачный разбор подменяет датасет', () => {
  const current = builtinModel(null);
  const result = loadGedcom(VALID);
  assert.equal(result.ok, true);
  const next = pickupDataset(current, result);
  assert.equal(next, result.model);
  assert.ok(next.persons.size > 0);
});
