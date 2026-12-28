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
