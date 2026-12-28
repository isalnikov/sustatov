'use strict';

/**
 * Загрузка внешнего GEDCOM в «Корнеслов».
 *
 * `loadGedcom` разбирает и проверяет файл, строя модель только при
 * успехе. `mountUpload` вешает на элемент выбор файла и приём drag&drop,
 * а по итогу показывает модальный отчёт валидации. `builtinModel`
 * возвращает встроенное дерево, чтобы вернуться к нему после чужого
 * файла.
 * @module engine/upload
 */

import {parseGedcom, validateGedcom} from './gedcom.js';
import {findDuplicates} from './duplicates.js';
import {normalize} from './dataset.js';
import {openDialog} from './dialog.js';
import {t} from './labels.js';

/** Расширения файлов, которые принимаем как GEDCOM. */
const UPLOAD_EXTS = ['.ged', '.gedcom'];
/** MIME-типы, которые принимаем (пустой — тип не определён). */
const UPLOAD_TYPES = ['text/plain', 'text/vnd.familysearch.gedcom', ''];
/** Подпись для поля выбора файла. */
const UPLOAD_ACCEPT = '.ged,.gedcom,text/plain';

/**
 * Создаёт элемент с классом и текстом.
 * @param {string} tag имя тега
 * @param {string=} className класс (CSS)
 * @param {string=} text текст содержимого
 * @return {Element} готовый элемент
 */
function uploadEl(tag, className, text) {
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
 * Проверяет, что файл похож на GEDCOM по расширению или типу.
 * @param {File} file выбранный файл
 * @return {boolean} true, если формат принимаем
 */
function uploadMatch(file) {
  const name = String((file && file.name) || '').toLowerCase();
  const type = String((file && file.type) || '').toLowerCase();
  for (const ext of UPLOAD_EXTS) {
    if (name.slice(-ext.length) === ext) {
      return true;
    }
  }
  return UPLOAD_TYPES.indexOf(type) !== -1;
}

/**
 * Читает файл целиком как ArrayBuffer.
 *
 * Предпочитает современный `file.arrayBuffer()`, при отсутствии —
 * откатывается на `FileReader`.
 * @param {File} file выбранный файл
 * @return {Promise<ArrayBuffer>} содержимое файла
 */
function uploadRead(file) {
  if (file && typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Строит заголовок успеха: «✓ загружено: N персон, M семей».
 * @param {Object} report отчёт валидации
 * @return {string} заголовок
 */
function uploadOkTitle(report) {
  return t('uploadOk') + ': ' + report.persons + ' ' + t('countPersons') +
    ', ' + report.families + ' ' + t('countFamilies');
}

/**
 * Строит список строк отчёта.
 * @param {Array<string>} rows строки сообщений
 * @param {string=} className класс списка
 * @return {Element} элемент ul
 */
function uploadList(rows, className) {
  const list = uploadEl('ul', className || 'report-list');
  for (const row of rows) {
    list.appendChild(uploadEl('li', 'report-item', row));
  }
  return list;
}

/**
 * Показывает модальный отчёт о загрузке файла.
 *
 * При успехе заголовок сообщает число персон и семей, ниже идут
 * предупреждения (если есть) и кнопки «Показать» / «Отмена». При отказе
 * показывается заголовок «не удалось загрузить» и список причин.
 * @param {Object} options {ok, report, onShow, onClose}
 * @return {void}
 */
function uploadReport(options) {
  const report = options.report || {errors: [], warnings: []};
  const backdrop = uploadEl('div', 'report-backdrop');
  const dialog = uploadEl('div', 'report');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  const title = options.ok ? uploadOkTitle(report) : t('uploadFailed');
  dialog.setAttribute('aria-label', title);
  dialog.appendChild(uploadEl('h2', 'report-title', title));
  const errors = report.errors || [];
  const warnings = report.warnings || [];
  if (!options.ok && errors.length > 0) {
    dialog.appendChild(uploadEl('h3', 'report-heading', t('uploadErrors')));
    dialog.appendChild(uploadList(errors, 'report-list is-error'));
  }
  if (options.ok && warnings.length > 0) {
    dialog.appendChild(uploadEl('h3', 'report-heading',
        t('uploadWarnings')));
    dialog.appendChild(uploadList(warnings));
  }
  const actions = uploadEl('div', 'report-actions');
  let closeDialog = () => {};

  if (options.ok) {
    const show = uploadEl('button', 'button is-active', t('uploadShow'));
    show.type = 'button';
    show.addEventListener('click', () => {
      closeDialog();
      if (typeof options.onShow === 'function') {
        options.onShow();
      }
    });
    actions.appendChild(show);
  }
  const cancel = uploadEl('button', 'button', t('uploadCancel'));
  cancel.type = 'button';
  cancel.addEventListener('click', () => {
    closeDialog();
    if (typeof options.onClose === 'function') {
      options.onClose();
    }
  });
  actions.appendChild(cancel);
  dialog.appendChild(actions);

  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  // Фокус, Escape и Tab берёт на себя общий механизм диалогов.
  closeDialog = openDialog(backdrop, dialog, null);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      closeDialog();
    }
  });
}

/**
 * Разбирает и проверяет GEDCOM, строит модель при успехе.
 *
 * Принимает строку, а также байты (ArrayBuffer / Uint8Array): кодировку
 * определяет сам парсер. При ошибках валидации модель не строится —
 * возвращается только отчёт.
 * @param {string|Uint8Array|ArrayBuffer} input текст или байты GEDCOM
 * @return {Object} {ok, model?, report:{persons, families, errors, warnings}}
 */
export function loadGedcom(input) {
  const parsed = parseGedcom(input);
  const check = validateGedcom(parsed);
  const report = {
    persons: Array.isArray(parsed.persons) ? parsed.persons.length : 0,
    families: Array.isArray(parsed.families) ? parsed.families.length : 0,
    errors: Array.isArray(check.errors) ? check.errors.slice() : [],
    warnings: Array.isArray(check.warnings) ? check.warnings.slice() : [],
  };
  if (!check.ok) {
    return {ok: false, report: report};
  }
  const model = normalize(parsed);
  const duplicates = findDuplicates(model.persons.values());
  report.duplicates = duplicates;
  for (const pair of duplicates) {
    report.warnings.push(t('uploadDup') + ': ' + pair.names.join(' / ') +
      ' (' + pair.ids.join(', ') + ')');
  }
  return {ok: true, model: model, report: report};
}

/**
 * Решает, какое дерево показывать после разбора GEDCOM.
 *
 * Удачный разбор (с готовой моделью) отдаёт новую модель; неудачный
 * разбор или результат без модели оставляет текущее дерево как есть —
 * сломанный файл не подменяет открытое дерево.
 * @param {Object} current текущая модель дерева
 * @param {Object} result результат loadGedcom
 * @return {Object} модель для показа
 */
export function pickupDataset(current, result) {
  if (result && result.ok && result.model) {
    return result.model;
  }
  return current;
}

/**
 * Возвращает модель встроенного дерева.
 *
 * Данные берутся из аргумента, а без него — из глобального
 * `window.__ROOTLORE__`. Если данных нет, отдаётся пустая модель.
 * @param {Object=} data данные встроенного дерева
 * @return {Object} модель дерева
 */
export function builtinModel(data) {
  let source = data;
  if (!source && typeof window !== 'undefined') {
    source = window.__ROOTLORE__;
  }
  if (!source || !Array.isArray(source.persons)) {
    return normalize({persons: [], families: []});
  }
  return normalize(source);
}

/**
 * Вешает на элемент выбор файла и приём drag&drop.
 *
 * По выбранному файлу читает его как ArrayBuffer, проверяет и показывает
 * отчёт. Кнопка «Показать» в отчёте отдаёт модель в
 * `handlers.onLoad(model, report)`; при отказе вызывается
 * `handlers.onError(report)`. Пока файл тащат над элементом, он получает
 * класс `is-drop` (подсветка).
 * @param {Element} el зона приёма файлов (обычно холст)
 * @param {Object=} handlers обработчики {onLoad, onError}
 * @return {Object} {open} — открыть системный выбор файла
 */
export function mountUpload(el, handlers) {
  const hooks = handlers || {};
  let depth = 0;
  const input = uploadEl('input', 'upload-input');
  input.type = 'file';
  input.accept = UPLOAD_ACCEPT;
  input.hidden = true;
  if (el) {
    el.appendChild(input);
  }

  /**
   * Сообщает об отказе: зовёт onError и показывает отчёт.
   * @param {Object} report отчёт валидации
   * @return {void}
   */
  function fail(report) {
    if (typeof hooks.onError === 'function') {
      hooks.onError(report);
    }
    uploadReport({ok: false, report: report});
  }

  /**
   * Сбрасывает подсветку зоны приёма.
   * @return {void}
   */
  function unlit() {
    depth = 0;
    if (el) {
      el.classList.remove('is-drop');
    }
  }

  /**
   * Обрабатывает выбранный файл: читает, проверяет, отчитывается.
   * @param {File} file выбранный файл
   * @return {void}
   */
  function accept(file) {
    if (!file) {
      return;
    }
    if (!uploadMatch(file)) {
      fail({persons: 0, families: 0, errors: [t('uploadType')],
        warnings: []});
      return;
    }
    uploadRead(file).then((buffer) => {
      const result = loadGedcom(buffer);
      if (result.ok) {
        uploadReport({
          ok: true,
          report: result.report,
          onShow: () => {
            if (typeof hooks.onLoad === 'function') {
              hooks.onLoad(result.model, result.report);
            }
          },
        });
      } else {
        fail(result.report);
      }
    }).catch(() => {
      fail({persons: 0, families: 0, errors: [t('uploadReadError')],
        warnings: []});
    });
  }

  input.addEventListener('change', () => {
    accept(input.files && input.files[0]);
    input.value = '';
  });

  if (el) {
    el.addEventListener('dragenter', (event) => {
      event.preventDefault();
      depth += 1;
      el.classList.add('is-drop');
    });
    el.addEventListener('dragover', (event) => {
      event.preventDefault();
      el.classList.add('is-drop');
    });
    el.addEventListener('dragleave', () => {
      depth -= 1;
      if (depth <= 0) {
        unlit();
      }
    });
    el.addEventListener('drop', (event) => {
      event.preventDefault();
      unlit();
      const transfer = event.dataTransfer;
      accept(transfer && transfer.files ? transfer.files[0] : null);
    });
  }

  // Гасим открытие файла браузером, если его уронили мимо зоны приёма.
  document.addEventListener('dragover', (event) => event.preventDefault());
  document.addEventListener('drop', (event) => event.preventDefault());

  return {
    open: function() {
      input.click();
    },
  };
}
