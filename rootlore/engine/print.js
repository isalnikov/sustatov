'use strict';

/**
 * Печать дерева «Корнеслов» на листах A0, A1 или A4.
 *
 * Печатный лист оформляется как постер семейного архива: белый фон,
 * двойная рамка, эмблема, заголовок «Родословное древо», подзаголовок
 * с персоной, легенда, номера поколений и подпись внизу. Дерево
 * целиком (все узлы и связи текущего вида) умещается в рамке на одном
 * листе A0/A1. Формат A0/A1 подбирается по размерам раскладки: если на
 * A1 подписи остаются читаемыми (шрифт не мельче `PRINT_MIN_FONT_PT`),
 * рекомендуется A1, иначе A0. Ориентация выбирается автоматически.
 * Для обычного принтера A4 тот же постер режется на мозаику листов
 * A4 с перекрытием, поля и масштаб у всех листов одинаковые.
 * @module engine/print
 */

import {openDialog} from './dialog.js';
import {TOKENS} from './theme.js';
import {t} from './labels.js';
import {SVG_NS} from './render.js';

/** Форматы листа в миллиметрах (портретная ориентация). */
export const PRINT_FORMATS = {
  A0: {width: 841, height: 1189},
  A1: {width: 594, height: 841},
  A4: {width: 210, height: 297},
};

/** Поле печати по краям листа, мм. */
export const PRINT_MARGIN_MM = 10;

/** Минимальный читаемый размер шрифта в печати, пт. */
export const PRINT_MIN_FONT_PT = 6;

/** Базовый размер имени на карточке (px при 100% масштабе). */
const PRINT_FONT_PX = 15;

/** CSS-пикселей в миллиметре (96 dpi). */
const PRINT_PX_PER_MM = 96 / 25.4;

/** Геометрия шаблона листа (мм от края области печати). */
const PRINT_TREE_LEFT_MM = 12;
const PRINT_TREE_RIGHT_MM = 12;
const PRINT_TREE_TOP_MM = 46;
const PRINT_TREE_BOTTOM_MM = 15;

/** Поля и перекрытие листов при печати мозаикой на A4, мм. */
const PRINT_A4_MARGIN_MM = 10;
const PRINT_A4_OVERLAP_MM = 8;
/** Минимальная ширина/высота постера для шапки и подписи, мм. */
const PRINT_POSTER_MIN_WIDTH_MM = 250;
const PRINT_POSTER_MIN_HEIGHT_MM = 150;

/**
 * Создаёт элемент с классом и текстом.
 * @param {string} tag имя тега
 * @param {string=} className класс
 * @param {string=} text текст
 * @return {Element} готовый элемент
 */
function printEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined && text !== null) {
    node.textContent = text;
  }
  return node;
}

/**
 * Строит эмблему «ветвь родословного древа» для шапки листа.
 * @return {Element} SVG-элемент эмблемы
 */
function printEmblem() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'print-emblem');
  svg.setAttribute('viewBox', '0 0 64 64');
  const add = (tag, attrs) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const key of Object.keys(attrs)) {
      node.setAttribute(key, attrs[key]);
    }
    svg.appendChild(node);
  };
  add('rect', {'x': 3, 'y': 3, 'width': 58, 'height': 58, 'rx': 15,
    'fill': '#ffffff', 'stroke': '#a9713f', 'stroke-width': 3});
  add('path', {'d': 'M32 51V34M32 40L20 28M32 40L44 28M32 34V20',
    'fill': 'none', 'stroke': '#2b2118', 'stroke-width': 4,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round'});
  add('circle', {cx: 32, cy: 17, r: 5, fill: '#a9713f'});
  add('circle', {cx: 18, cy: 26, r: 5, fill: '#c9a227'});
  add('circle', {cx: 46, cy: 26, r: 5, fill: '#c9a227'});
  add('circle', {cx: 32, cy: 50, r: 6.5, fill: '#2b2118'});
  return svg;
}

/**
 * Переводит число в римскую запись (для номеров поколений).
 * @param {number} value положительное целое
 * @return {string} римская запись
 */
function printRoman(value) {
  const pairs = [
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, Math.floor(value));
  let out = '';
  for (const pair of pairs) {
    while (n >= pair[0]) {
      out += pair[1];
      n -= pair[0];
    }
  }
  return out;
}

/**
 * Считает параметры печати для одного формата и ориентации.
 * @param {Object} bounds границы раскладки {minX, minY, width, height}
 * @param {Object} paper размеры листа {width, height} в мм
 * @param {string} orientation 'portrait' | 'landscape'
 * @return {Object} метрики печати и геометрия шаблона
 */
function printOrientation(bounds, paper, orientation) {
  const landscape = orientation === 'landscape';
  const paperWidthMm = landscape ? paper.height : paper.width;
  const paperHeightMm = landscape ? paper.width : paper.height;
  const sheetWidthMm = paperWidthMm - 2 * PRINT_MARGIN_MM;
  const sheetHeightMm = paperHeightMm - 2 * PRINT_MARGIN_MM;
  const treeWidthMm = sheetWidthMm - PRINT_TREE_LEFT_MM - PRINT_TREE_RIGHT_MM;
  const treeHeightMm = sheetHeightMm - PRINT_TREE_TOP_MM - PRINT_TREE_BOTTOM_MM;
  const treeWidthPx = treeWidthMm * PRINT_PX_PER_MM;
  const treeHeightPx = treeHeightMm * PRINT_PX_PER_MM;
  const width = Math.max(1, bounds && bounds.width ? bounds.width : 1);
  const height = Math.max(1, bounds && bounds.height ? bounds.height : 1);
  const scale = Math.min(1, treeWidthPx / width, treeHeightPx / height);
  const fontPt = PRINT_FONT_PX * scale * 72 / 96;
  return {
    orientation: orientation,
    paperWidthMm: paperWidthMm,
    paperHeightMm: paperHeightMm,
    printableWidthMm: sheetWidthMm,
    printableHeightMm: sheetHeightMm,
    sheetWidthMm: sheetWidthMm,
    sheetHeightMm: sheetHeightMm,
    treeLeftMm: PRINT_TREE_LEFT_MM,
    treeTopMm: PRINT_TREE_TOP_MM,
    treeWidthMm: treeWidthMm,
    treeHeightMm: treeHeightMm,
    treeWidthPx: treeWidthPx,
    treeHeightPx: treeHeightPx,
    scale: scale,
    fontPt: fontPt,
    readable: fontPt >= PRINT_MIN_FONT_PT,
  };
}

/**
 * Считает параметры мозаики A4: несколько листов с перекрытием.
 *
 * Дерево печатается в масштабе, при котором шрифт не мельче
 * `PRINT_MIN_FONT_PT`; постер-шаблон разрезается на листы A4 с полями
 * `PRINT_A4_MARGIN_MM` и перекрытием `PRINT_A4_OVERLAP_MM`, чтобы
 * соседние листы можно было совместить по линиям и именам.
 * @param {Object} bounds границы раскладки {minX, minY, width, height}
 * @param {string} orientation 'portrait' | 'landscape'
 * @return {Object} метрики мозаики A4
 */
function printA4Orientation(bounds, orientation) {
  const paper = PRINT_FORMATS.A4;
  const landscape = orientation === 'landscape';
  const paperWidthMm = landscape ? paper.height : paper.width;
  const paperHeightMm = landscape ? paper.width : paper.height;
  const tileWidthMm = paperWidthMm - 2 * PRINT_A4_MARGIN_MM;
  const tileHeightMm = paperHeightMm - 2 * PRINT_A4_MARGIN_MM;
  const width = Math.max(1, bounds && bounds.width ? bounds.width : 1);
  const height = Math.max(1, bounds && bounds.height ? bounds.height : 1);
  const minScale = (PRINT_MIN_FONT_PT * 96 / 72) / PRINT_FONT_PX;
  const fitW = (tileWidthMm - PRINT_TREE_LEFT_MM -
      PRINT_TREE_RIGHT_MM) * PRINT_PX_PER_MM / width;
  const fitH = (tileHeightMm - PRINT_TREE_TOP_MM -
      PRINT_TREE_BOTTOM_MM) * PRINT_PX_PER_MM / height;
  const scale = Math.min(1, Math.max(minScale, Math.min(fitW, fitH)));
  const treeWidthPx = width * scale;
  const treeHeightPx = height * scale;
  const treeWidthMm = treeWidthPx / PRINT_PX_PER_MM;
  const treeHeightMm = treeHeightPx / PRINT_PX_PER_MM;
  const sheetWidthMm = Math.max(
      treeWidthMm + PRINT_TREE_LEFT_MM + PRINT_TREE_RIGHT_MM,
      PRINT_POSTER_MIN_WIDTH_MM);
  const sheetHeightMm = Math.max(
      treeHeightMm + PRINT_TREE_TOP_MM + PRINT_TREE_BOTTOM_MM,
      PRINT_POSTER_MIN_HEIGHT_MM);
  const bodyWidthMm = sheetWidthMm - PRINT_TREE_LEFT_MM - PRINT_TREE_RIGHT_MM;
  const bodyHeightMm = sheetHeightMm - PRINT_TREE_TOP_MM - PRINT_TREE_BOTTOM_MM;
  const stepWidthMm = tileWidthMm - PRINT_A4_OVERLAP_MM;
  const stepHeightMm = tileHeightMm - PRINT_A4_OVERLAP_MM;
  const cols = Math.max(1, Math.ceil(
      (sheetWidthMm - PRINT_A4_OVERLAP_MM) / stepWidthMm));
  const rows = Math.max(1, Math.ceil(
      (sheetHeightMm - PRINT_A4_OVERLAP_MM) / stepHeightMm));
  const fontPt = PRINT_FONT_PX * scale * 72 / 96;
  return {
    format: 'A4',
    multipage: true,
    orientation: orientation,
    paperWidthMm: paperWidthMm,
    paperHeightMm: paperHeightMm,
    marginMm: PRINT_A4_MARGIN_MM,
    printableWidthMm: tileWidthMm,
    printableHeightMm: tileHeightMm,
    sheetWidthMm: sheetWidthMm,
    sheetHeightMm: sheetHeightMm,
    treeLeftMm: PRINT_TREE_LEFT_MM,
    treeTopMm: PRINT_TREE_TOP_MM,
    treeWidthMm: bodyWidthMm,
    treeHeightMm: bodyHeightMm,
    treeWidthPx: bodyWidthMm * PRINT_PX_PER_MM,
    treeHeightPx: bodyHeightMm * PRINT_PX_PER_MM,
    scale: scale,
    fontPt: fontPt,
    readable: fontPt >= PRINT_MIN_FONT_PT,
    tileWidthMm: tileWidthMm,
    tileHeightMm: tileHeightMm,
    tileStepWidthMm: stepWidthMm,
    tileStepHeightMm: stepHeightMm,
    tileOverlapMm: PRINT_A4_OVERLAP_MM,
    tileCols: cols,
    tileRows: rows,
    tileCount: cols * rows,
  };
}

/**
 * Считает метрики печати для формата A0, A1 или A4.
 * @param {Object} bounds границы раскладки {minX, minY, width, height}
 * @param {string} format 'A0' | 'A1' | 'A4'
 * @return {Object} метрики: формат, ориентация, масштаб, шрифт и др.
 */
export function computePrintMetrics(bounds, format) {
  if (format === 'A4') {
    const portrait = printA4Orientation(bounds, 'portrait');
    const landscape = printA4Orientation(bounds, 'landscape');
    const best = landscape.tileCount <= portrait.tileCount ?
      landscape : portrait;
    return best;
  }
  const paper = PRINT_FORMATS[format] || PRINT_FORMATS.A1;
  const portrait = printOrientation(bounds, paper, 'portrait');
  const landscape = printOrientation(bounds, paper, 'landscape');
  const best = landscape.scale >= portrait.scale ? landscape : portrait;
  return Object.assign({
    format: PRINT_FORMATS[format] ? format : 'A1',
    marginMm: PRINT_MARGIN_MM,
  }, best);
}

/**
 * Рекомендует формат: A1, если на нём текст читаем, иначе A0.
 * @param {Object} bounds границы раскладки {minX, minY, width, height}
 * @return {string} 'A0' | 'A1'
 */
export function choosePrintFormat(bounds) {
  return computePrintMetrics(bounds, 'A1').readable ? 'A1' : 'A0';
}

/**
 * Считает число персон в раскладке (для информационной строки).
 * @param {Object} layout раскладка вида
 * @return {number} число узлов/строк/точек
 */
function printNodeCount(layout) {
  if (!layout) {
    return 0;
  }
  if (Array.isArray(layout.nodes)) {
    return layout.nodes.length;
  }
  if (Array.isArray(layout.rows)) {
    return layout.rows.length;
  }
  if (Array.isArray(layout.points)) {
    return layout.points.length;
  }
  return 0;
}

/**
 * Удаляет временные элементы печати (лист и правило @page).
 * @return {void}
 */
export function cleanupPrint() {
  for (const id of ['print-root', 'print-page-style']) {
    const node = document.getElementById(id);
    if (node && node.parentNode) {
      node.parentNode.removeChild(node);
    }
  }
}

/**
 * Строит номер поколения для каждой строки раскладки (если есть depth).
 * @param {Element} sheet лист, куда добавляются номера
 * @param {Object} layout раскладка вида
 * @param {Object} metrics метрики печати
 * @param {number} ty вертикальное смещение сцены внутри области, px
 * @return {void}
 */
function addGenerationLabels(sheet, layout, metrics, ty) {
  const nodes = layout && Array.isArray(layout.nodes) ? layout.nodes : [];
  const rows = new Map();
  for (const node of nodes) {
    if (typeof node.depth !== 'number' || !Number.isFinite(node.depth)) {
      continue;
    }
    if (!rows.has(node.depth)) {
      rows.set(node.depth, []);
    }
    rows.get(node.depth).push(node);
  }
  if (rows.size < 2) {
    return;
  }
  const depths = Array.from(rows.keys()).sort((a, b) => b - a);
  depths.forEach((depth, index) => {
    const row = rows.get(depth);
    let sum = 0;
    for (const node of row) {
      sum += node.y + node.h / 2;
    }
    const yWorld = sum / row.length;
    const ySheet = metrics.treeTopMm + (ty + yWorld * metrics.scale) /
      PRINT_PX_PER_MM;
    const label = printEl('div', 'print-gen', printRoman(index + 1));
    label.style.top = ySheet.toFixed(2) + 'mm';
    sheet.appendChild(label);
  });
}

/**
 * Собирает печатный лист (шапка, рамка, сцена и подпись) без вставки в DOM.
 * @param {Object} options {view, layout, bounds, describe, metrics,
 *     subtitle, focusId}
 * @return {Element} элемент .print-sheet
 */
function buildPrintSheet(options) {
  const metrics = options.metrics;
  const bounds = options.bounds || {minX: 0, minY: 0, width: 1, height: 1};
  const sheet = printEl('div', 'print-sheet');
  sheet.style.width = metrics.sheetWidthMm + 'mm';
  sheet.style.height = metrics.sheetHeightMm + 'mm';

  const frame = printEl('div', 'print-frame');
  sheet.appendChild(frame);

  const count = printNodeCount(options.layout);
  const edges = options.layout && Array.isArray(options.layout.edges) ?
    options.layout.edges.length : 0;
  const viewTitle = options.view && options.view.title ?
    options.view.title : '';

  const head = printEl('div', 'print-head');
  const brand = printEl('div', 'print-brand');
  brand.appendChild(printEmblem());
  const titles = printEl('div', 'print-titles');
  titles.appendChild(printEl('div', 'print-kicker', t('printKicker')));
  titles.appendChild(printEl('h1', 'print-poster-title', t('printDocTitle')));
  const subtitle = options.subtitle || viewTitle;
  if (subtitle) {
    titles.appendChild(printEl('div', 'print-poster-sub', subtitle));
  }
  let note = viewTitle;
  if (note) {
    note += ' · ';
  }
  note += t('countPersons') + ': ' + count;
  if (edges > 0) {
    note += ' · ' + t('countLinks') + ': ' + edges;
  }
  titles.appendChild(printEl('div', 'print-poster-note', note));
  brand.appendChild(titles);
  head.appendChild(brand);

  const legend = printEl('div', 'print-legend');
  const lineKin = printEl('div', 'print-legend-line');
  lineKin.appendChild(printEl('span', 'print-swatch brown'));
  lineKin.appendChild(printEl('span', null, t('printLegendKin')));
  legend.appendChild(lineKin);
  const lineWed = printEl('div', 'print-legend-line');
  lineWed.appendChild(printEl('span', 'print-swatch gold'));
  lineWed.appendChild(printEl('span', null, t('printLegendMarriage')));
  legend.appendChild(lineWed);
  legend.appendChild(printEl('div', null, t('printLegendDates')));
  head.appendChild(legend);
  sheet.appendChild(head);

  sheet.appendChild(printEl('div', 'print-rule'));

  const body = printEl('div', 'print-body');
  body.style.left = metrics.treeLeftMm + 'mm';
  body.style.top = metrics.treeTopMm + 'mm';
  body.style.width = metrics.treeWidthMm + 'mm';
  body.style.height = metrics.treeHeightMm + 'mm';
  const viewport = printEl('div', 'viewport print-viewport');
  body.appendChild(viewport);
  sheet.appendChild(body);

  if (options.view && typeof options.view.render === 'function') {
    options.view.render(viewport, options.layout, TOKENS,
        {onNodeClick: function() {}}, options.describe);
  }
  if (options.focusId) {
    for (const nodeEl of viewport.querySelectorAll('.node')) {
      if (nodeEl.dataset.id === options.focusId) {
        nodeEl.classList.add('print-focus');
      }
    }
  }
  const worldWidth = bounds.width || 1;
  const worldHeight = bounds.height || 1;
  const tx = (metrics.treeWidthPx - worldWidth * metrics.scale) / 2 -
    (bounds.minX || 0) * metrics.scale;
  const ty = (metrics.treeHeightPx - worldHeight * metrics.scale) / 2 -
    (bounds.minY || 0) * metrics.scale;
  viewport.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' +
    metrics.scale + ')';
  addGenerationLabels(sheet, options.layout, metrics, ty);

  const foot = printEl('div', 'print-foot');
  let footLeft = t('printFootLeft');
  if (viewTitle) {
    footLeft += ' · ' + viewTitle;
  }
  footLeft += ' · ' + count + ' ' + t('countPersons');
  foot.appendChild(printEl('span', null, footLeft));
  foot.appendChild(printEl('span', null, t('printFootRight') + ' ' +
      metrics.format + ' · ' + metrics.paperWidthMm + ' × ' +
      metrics.paperHeightMm + ' ' + t('printMm') + ' · ' +
      new Date().getFullYear()));
  sheet.appendChild(foot);
  return sheet;
}

/**
 * Готовит печатный лист: добавляет правило @page и вставляет лист в body.
 * @param {Object} options {view, layout, bounds, describe, metrics,
 *     subtitle, focusId}
 * @return {Element} корень печатного листа
 */
function renderPrintSheet(options) {
  cleanupPrint();
  const metrics = options.metrics;
  const style = document.createElement('style');
  style.id = 'print-page-style';
  style.textContent = '@page { size: ' + metrics.paperWidthMm + 'mm ' +
    metrics.paperHeightMm + 'mm; margin: ' + metrics.marginMm + 'mm; }';
  document.head.appendChild(style);

  const root = printEl('div', 'print-root');
  root.id = 'print-root';
  if (metrics.multipage) {
    const base = buildPrintSheet(options);
    for (let row = 0; row < metrics.tileRows; row += 1) {
      for (let col = 0; col < metrics.tileCols; col += 1) {
        const page = printEl('div', 'print-a4-page');
        page.style.width = metrics.tileWidthMm + 'mm';
        page.style.height = metrics.tileHeightMm + 'mm';
        const clip = printEl('div', 'print-a4-clip');
        const sheet = base.cloneNode(true);
        sheet.style.left = (-(col * metrics.tileStepWidthMm)) + 'mm';
        sheet.style.top = (-(row * metrics.tileStepHeightMm)) + 'mm';
        clip.appendChild(sheet);
        page.appendChild(clip);
        root.appendChild(page);
      }
    }
  } else {
    root.appendChild(buildPrintSheet(options));
  }
  document.body.appendChild(root);
  return root;
}

/**
 * Открывает диалог печати с выбором A0/A1, предпросмотром и запуском
 * window.print().
 *
 * Диалог показывает рекомендуемый формат, ориентацию, масштаб и
 * примерный размер шрифта, а также миниатюру печатного листа в
 * шаблоне постера. Печать выполняется через системный диалог браузера
 * с правилом @page на выбранный формат.
 * @param {Object} options {view, layout, bounds, describe, subtitle,
 *     focusId}
 * @return {Function} функция закрытия диалога
 */
export function openPrintDialog(options) {
  const source = options || {};
  const bounds = source.bounds || {minX: 0, minY: 0, width: 0, height: 0};
  const count = printNodeCount(source.layout);
  const recommended = choosePrintFormat(bounds);
  let selected = recommended;

  const backdrop = printEl('div', 'report-backdrop print-backdrop');
  const dialog = printEl('div', 'report print-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', t('printTitle'));
  dialog.appendChild(printEl('h2', 'report-title', t('printTitle')));

  const layoutBox = printEl('div', 'print-layout');
  const controls = printEl('div', 'print-controls');
  if (count === 0) {
    controls.appendChild(printEl('p', 'print-hint', t('printEmpty')));
  }
  controls.appendChild(printEl('h3', 'report-heading', t('printFormat')));
  const choices = printEl('div', 'print-formats');
  const radios = [];
  for (const format of ['A4', 'A1', 'A0']) {
    const label = printEl('label', 'print-option');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'print-format';
    radio.value = format;
    radio.checked = format === recommended;
    label.appendChild(radio);
    const paper = PRINT_FORMATS[format];
    let suffix = '';
    if (format === recommended) {
      suffix = ' — ' + t('printRecommended');
    }
    let formatHint = '';
    if (format === 'A4') {
      formatHint = ' — ' + t('printA4TileHint');
    }
    label.appendChild(printEl('span', null, format + ' (' +
        paper.width + '×' + paper.height + ' мм)' + formatHint + suffix));
    radios.push(radio);
    choices.appendChild(label);
  }
  controls.appendChild(choices);
  const info = printEl('p', 'print-metrics');
  controls.appendChild(info);
  layoutBox.appendChild(controls);

  const previewWrap = printEl('div', 'print-preview-wrap');
  previewWrap.appendChild(printEl('h3', 'report-heading', t('printPreview')));
  const previewFrame = printEl('div', 'print-preview-frame');
  previewWrap.appendChild(previewFrame);
  const previewNote = printEl('p', 'print-preview-note',
      t('printPreviewNote'));
  previewWrap.appendChild(previewNote);
  layoutBox.appendChild(previewWrap);
  dialog.appendChild(layoutBox);

  /**
   * Рисует уменьшенную копию печатного листа в рамке предпросмотра.
   * @param {Object} metrics метрики печати выбранного формата
   * @return {void}
   */
  function updatePreview(metrics) {
    previewFrame.textContent = '';
    const previewRoot = printEl('div', 'print-root print-preview');
    const sheet = buildPrintSheet({
      view: source.view,
      layout: source.layout,
      bounds: bounds,
      describe: source.describe,
      metrics: metrics,
      subtitle: source.subtitle,
      focusId: source.focusId,
    });
    previewRoot.appendChild(sheet);
    if (metrics.multipage) {
      const grid = printEl('div', 'print-preview-grid');
      for (let col = 1; col < metrics.tileCols; col += 1) {
        const line = printEl('div', 'print-preview-grid-v');
        line.style.left = (col * metrics.tileStepWidthMm /
          metrics.sheetWidthMm * 100) + '%';
        grid.appendChild(line);
      }
      for (let row = 1; row < metrics.tileRows; row += 1) {
        const line = printEl('div', 'print-preview-grid-h');
        line.style.top = (row * metrics.tileStepHeightMm /
          metrics.sheetHeightMm * 100) + '%';
        grid.appendChild(line);
      }
      for (let row = 0; row < metrics.tileRows; row += 1) {
        for (let col = 0; col < metrics.tileCols; col += 1) {
          const startX = col * metrics.tileStepWidthMm;
          const endX = Math.min((col + 1) * metrics.tileStepWidthMm,
              metrics.sheetWidthMm);
          const startY = row * metrics.tileStepHeightMm;
          const endY = Math.min((row + 1) * metrics.tileStepHeightMm,
              metrics.sheetHeightMm);
          const label = printEl('div', 'print-preview-tile',
              String(row * metrics.tileCols + col + 1));
          label.style.left = ((startX + endX) / 2 /
            metrics.sheetWidthMm * 100) + '%';
          label.style.top = ((startY + endY) / 2 /
            metrics.sheetHeightMm * 100) + '%';
          grid.appendChild(label);
        }
      }
      previewRoot.appendChild(grid);
      previewNote.textContent = t('printPreviewTiles') + ': ' +
        metrics.tileCols + '×' + metrics.tileRows + ' (' +
        metrics.tileCount + ' ' + t('printSheets') + '), ' +
        t('printOverlap') + ' ' + metrics.tileOverlapMm + ' ' + t('printMm') +
        ', ' + t('printOrder');
    } else {
      previewNote.textContent = t('printPreviewNote');
    }
    const sheetWidthPx = metrics.sheetWidthMm * PRINT_PX_PER_MM;
    const sheetHeightPx = metrics.sheetHeightMm * PRINT_PX_PER_MM;
    const frameWidth = previewFrame.clientWidth || 700;
    const frameHeight = previewFrame.clientHeight || 480;
    const pad = 24;
    const fit = Math.min((frameWidth - pad) / sheetWidthPx,
        (frameHeight - pad) / sheetHeightPx);
    const holder = printEl('div', 'print-preview-holder');
    holder.style.width = (sheetWidthPx * fit).toFixed(2) + 'px';
    holder.style.height = (sheetHeightPx * fit).toFixed(2) + 'px';
    previewRoot.style.width = sheetWidthPx.toFixed(2) + 'px';
    previewRoot.style.height = sheetHeightPx.toFixed(2) + 'px';
    previewRoot.style.transform = 'scale(' + fit + ')';
    holder.appendChild(previewRoot);
    previewFrame.appendChild(holder);
  }

  /**
   * Обновляет сводку и предпросмотр по выбранному формату.
   * @return {Object} метрики печати
   */
  function refresh() {
    const metrics = computePrintMetrics(bounds, selected);
    const orientation = metrics.orientation === 'landscape' ?
      t('printLandscape') : t('printPortrait');
    const lines = [];
    if (source.view && source.view.title) {
      lines.push(source.view.title);
    }
    const edges = source.layout && Array.isArray(source.layout.edges) ?
      source.layout.edges.length : 0;
    lines.push(t('countPersons') + ': ' + count + ' · ' +
      t('countLinks') + ': ' + edges);
    if (metrics.multipage) {
      lines.push(selected + ' (' + metrics.tileCols + '×' +
        metrics.tileRows + ' = ' + metrics.tileCount + ' ' +
        t('printSheets') + ', ' + t('printOverlap') + ' ' +
        metrics.tileOverlapMm + ' ' + t('printMm') + '), ' +
        orientation + ': ' + t('printScale') + ' ' +
        Math.round(metrics.scale * 100) + '%, ' + t('printFont') + ' ~' +
        metrics.fontPt.toFixed(1) + ' ' + t('printPt'));
      lines.push(t('printA4Hint'));
    } else {
      lines.push(selected + ', ' + orientation + ': ' +
        t('printScale') + ' ' + Math.round(metrics.scale * 100) +
        '%, ' + t('printFont') + ' ~' + metrics.fontPt.toFixed(1) + ' ' +
        t('printPt'));
    }
    if (!metrics.readable) {
      lines.push(t('printWarningSmall'));
    }
    info.textContent = lines.join('\n');
    info.classList.toggle('is-warning', !metrics.readable);
    if (source.view && count > 0) {
      updatePreview(metrics);
    }
    return metrics;
  }
  for (const radio of radios) {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        selected = radio.value;
        refresh();
      }
    });
  }

  const actions = printEl('div', 'report-actions');
  const cancel = printEl('button', 'button', t('uploadCancel'));
  cancel.type = 'button';
  const printButton = printEl('button', 'button is-active',
      t('printAction'));
  printButton.type = 'button';
  printButton.disabled = count === 0 || !source.view;
  actions.appendChild(cancel);
  actions.appendChild(printButton);
  dialog.appendChild(actions);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  refresh();
  let closeDialog = function() {};
  printButton.addEventListener('click', () => {
    const metrics = refresh();
    closeDialog();
    renderPrintSheet({
      view: source.view,
      layout: source.layout,
      bounds: bounds,
      describe: source.describe,
      metrics: metrics,
      subtitle: source.subtitle,
      focusId: source.focusId,
    });
    window.print();
    setTimeout(cleanupPrint, 300);
  });
  closeDialog = openDialog(backdrop, dialog, null);
  cancel.addEventListener('click', () => closeDialog());
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      closeDialog();
    }
  });
  return closeDialog;
}
