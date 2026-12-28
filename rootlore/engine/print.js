'use strict';

/**
 * Печать дерева «Корнеслов» на листах A0 или A1.
 *
 * Дерево целиком (все узлы и связи текущего вида) умещается на одном
 * листе выбранного формата. Формат подбирается по размерам раскладки:
 * если на A1 подписи остаются читаемыми (шрифт не мельче
 * `PRINT_MIN_FONT_PT`), рекомендуется A1, иначе A0. Ориентация листа
 * выбирается автоматически по соотношению сторон дерева.
 * @module engine/print
 */

import {openDialog} from './dialog.js';
import {TOKENS} from './theme.js';
import {t} from './labels.js';

/** Форматы листа в миллиметрах (портретная ориентация). */
export const PRINT_FORMATS = {
  A0: {width: 841, height: 1189},
  A1: {width: 594, height: 841},
};

/** Поле печати по краям листа, мм. */
export const PRINT_MARGIN_MM = 10;

/** Минимальный читаемый размер шрифта в печати, пт. */
export const PRINT_MIN_FONT_PT = 6;

/** Базовый размер имени на карточке (px при 100% масштабе). */
const PRINT_FONT_PX = 15;

/** CSS-пикселей в миллиметре (96 dpi). */
const PRINT_PX_PER_MM = 96 / 25.4;

/** Безопасный отступ от краёв листа, px. */
const PRINT_PADDING_PX = 20;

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
 * Считает параметры печати для одного формата и ориентации.
 * @param {Object} bounds границы раскладки {minX, minY, width, height}
 * @param {Object} paper размеры листа {width, height} в мм
 * @param {string} orientation 'portrait' | 'landscape'
 * @return {Object} метрики печати
 */
function printOrientation(bounds, paper, orientation) {
  const landscape = orientation === 'landscape';
  const paperWidthMm = landscape ? paper.height : paper.width;
  const paperHeightMm = landscape ? paper.width : paper.height;
  const printableWidthMm = paperWidthMm - 2 * PRINT_MARGIN_MM;
  const printableHeightMm = paperHeightMm - 2 * PRINT_MARGIN_MM;
  const printableWidthPx = printableWidthMm * PRINT_PX_PER_MM;
  const printableHeightPx = printableHeightMm * PRINT_PX_PER_MM;
  const width = Math.max(1, bounds && bounds.width ? bounds.width : 1);
  const height = Math.max(1, bounds && bounds.height ? bounds.height : 1);
  const usableWidth = printableWidthPx - 2 * PRINT_PADDING_PX;
  const usableHeight = printableHeightPx - 2 * PRINT_PADDING_PX;
  const scale = Math.min(1, usableWidth / width, usableHeight / height);
  const fontPt = PRINT_FONT_PX * scale * 72 / 96;
  return {
    orientation: orientation,
    paperWidthMm: paperWidthMm,
    paperHeightMm: paperHeightMm,
    printableWidthMm: printableWidthMm,
    printableHeightMm: printableHeightMm,
    printableWidthPx: printableWidthPx,
    printableHeightPx: printableHeightPx,
    scale: scale,
    fontPt: fontPt,
    readable: fontPt >= PRINT_MIN_FONT_PT,
  };
}

/**
 * Считает метрики печати для формата A0 или A1 (лучшая ориентация).
 * @param {Object} bounds границы раскладки {minX, minY, width, height}
 * @param {string} format 'A0' | 'A1'
 * @return {Object} метрики: формат, ориентация, масштаб, шрифт и др.
 */
export function computePrintMetrics(bounds, format) {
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
 * Готовит печатный лист: рендерит весь вид в скрытый контейнер и
 * задаёт правило @page с размерами выбранного формата.
 * @param {Object} options {view, layout, bounds, describe, metrics}
 * @return {Element} корень печатного листа
 */
function renderPrintSheet(options) {
  cleanupPrint();
  const metrics = options.metrics;
  const bounds = options.bounds || {minX: 0, minY: 0, width: 1, height: 1};
  const style = document.createElement('style');
  style.id = 'print-page-style';
  style.textContent = '@page { size: ' + metrics.paperWidthMm + 'mm ' +
    metrics.paperHeightMm + 'mm; margin: ' + metrics.marginMm + 'mm; }';
  document.head.appendChild(style);

  const root = printEl('div', 'print-root');
  root.id = 'print-root';
  const sheet = printEl('div', 'print-sheet');
  sheet.style.width = metrics.printableWidthMm + 'mm';
  sheet.style.height = metrics.printableHeightMm + 'mm';
  const viewport = printEl('div', 'viewport print-viewport');
  sheet.appendChild(viewport);
  root.appendChild(sheet);
  document.body.appendChild(root);

  if (options.view && typeof options.view.render === 'function') {
    options.view.render(viewport, options.layout, TOKENS,
        {onNodeClick: function() {}}, options.describe);
  }
  const worldWidth = bounds.width || 1;
  const worldHeight = bounds.height || 1;
  const tx = (metrics.printableWidthPx - worldWidth * metrics.scale) / 2 -
    (bounds.minX || 0) * metrics.scale;
  const ty = (metrics.printableHeightPx - worldHeight * metrics.scale) / 2 -
    (bounds.minY || 0) * metrics.scale;
  viewport.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' +
    metrics.scale + ')';
  return root;
}

/**
 * Открывает диалог печати с выбором A0/A1 и запускает window.print().
 *
 * Диалог показывает рекомендуемый формат, ориентацию, масштаб и
 * примерный размер шрифта. Печать выполняется через системный диалог
 * браузера с правилом @page на выбранный формат.
 * @param {Object} options {view, layout, bounds, describe}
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
  if (count === 0) {
    dialog.appendChild(printEl('p', 'print-hint', t('printEmpty')));
  }

  const info = printEl('p', 'print-metrics');
  dialog.appendChild(printEl('h3', 'report-heading', t('printFormat')));
  const choices = printEl('div', 'print-formats');
  const radios = [];
  for (const format of ['A1', 'A0']) {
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
    label.appendChild(printEl('span', null, format + ' (' +
        paper.width + '×' + paper.height + ' мм)' + suffix));
    radios.push(radio);
    choices.appendChild(label);
  }
  dialog.appendChild(choices);
  dialog.appendChild(info);

  /**
   * Обновляет сводку по выбранному формату.
   * @return {Object} метрики печати
   */
  function refresh() {
    const metrics = computePrintMetrics(bounds, selected);
    const orientation = metrics.orientation === 'landscape' ?
      t('printLandscape') : t('printPortrait');
    let text = source.view && source.view.title ?
      source.view.title + '\n' : '';
    text += t('countPersons') + ': ' + count + ' · ' + t('countLinks') +
      ': ' + (source.layout && Array.isArray(source.layout.edges) ?
        source.layout.edges.length : 0) + '\n';
    text += selected + ', ' + orientation + ': ' + t('printScale') + ' ' +
      Math.round(metrics.scale * 100) + '%, ' + t('printFont') + ' ~' +
      metrics.fontPt.toFixed(1) + ' ' + t('printPt');
    if (!metrics.readable) {
      text += '\n' + t('printWarningSmall');
    }
    info.textContent = text;
    info.classList.toggle('is-warning', !metrics.readable);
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
  refresh();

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
