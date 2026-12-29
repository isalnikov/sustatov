import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  PRINT_FORMATS,
  PRINT_MIN_FONT_PT,
  computePrintMetrics,
  choosePrintFormat,
} from '../engine/print.js';

const BIG = {minX: 0, minY: 0, width: 7860, height: 2172};
const SMALL = {minX: 0, minY: 0, width: 1200, height: 600};
const TALL = {minX: 0, minY: 0, width: 900, height: 4000};

test('печать: большое дерево — A0, альбомная, текст читаемый', () => {
  const m = computePrintMetrics(BIG, 'A0');
  assert.equal(m.orientation, 'landscape');
  assert.equal(m.readable, true);
  assert.ok(m.fontPt >= PRINT_MIN_FONT_PT, 'шрифт ' + m.fontPt);
  assert.equal(choosePrintFormat(BIG), 'A0');
});

test('печать: на A1 большое дерево не помещается читаемо', () => {
  const m = computePrintMetrics(BIG, 'A1');
  assert.equal(m.readable, false);
  assert.ok(m.fontPt < PRINT_MIN_FONT_PT);
});

test('печать: маленькое дерево — A1', () => {
  assert.equal(choosePrintFormat(SMALL), 'A1');
  const m = computePrintMetrics(SMALL, 'A1');
  assert.equal(m.readable, true);
  assert.ok(m.scale <= 1, 'масштаб не раздувает карточки');
});

test('печать: высокая раскладка — книжная ориентация', () => {
  assert.equal(computePrintMetrics(TALL, 'A1').orientation, 'portrait');
});

test('печать: A0 даёт больший масштаб, чем A1', () => {
  const a0 = computePrintMetrics(BIG, 'A0');
  const a1 = computePrintMetrics(BIG, 'A1');
  assert.ok(a0.scale > a1.scale);
  assert.equal(PRINT_FORMATS.A0.width, 841);
  assert.equal(PRINT_FORMATS.A1.height, 841);
});


test('печать: A4 — мозаика листов с перекрытием и читаемым шрифтом', () => {
  const m = computePrintMetrics(BIG, 'A4');
  assert.equal(m.format, 'A4');
  assert.equal(m.multipage, true);
  assert.equal(m.orientation, 'landscape');
  assert.equal(m.marginMm, 10);
  assert.ok(m.fontPt >= PRINT_MIN_FONT_PT, 'шрифт ' + m.fontPt);
  assert.equal(m.tileCols, 5);
  assert.equal(m.tileRows, 2);
  assert.equal(m.tileCount, 10);
  assert.ok(m.tileOverlapMm > 0, 'есть перекрытие листов');
  const coverW = (m.tileCols - 1) * m.tileStepWidthMm + m.tileWidthMm;
  const coverH = (m.tileRows - 1) * m.tileStepHeightMm + m.tileHeightMm;
  assert.ok(coverW >= m.sheetWidthMm, 'листы покрывают постер по ширине');
  assert.ok(coverH >= m.sheetHeightMm, 'листы покрывают постер по высоте');
  assert.equal(PRINT_FORMATS.A4.width, 210);
  assert.equal(PRINT_FORMATS.A4.height, 297);
});

test('печать: маленькое дерево на A4 — один лист', () => {
  const m = computePrintMetrics(SMALL, 'A4');
  assert.equal(m.tileCount, 1);
  assert.equal(m.tileCols, 1);
  assert.equal(m.tileRows, 1);
  assert.equal(m.readable, true);
});

test('печать: высокая раскладка на A4 — мозаика по вертикали', () => {
  const m = computePrintMetrics(TALL, 'A4');
  assert.ok(m.tileRows > m.tileCols, 'листов по вертикали больше');
  assert.equal(m.tileCols, 1);
});
