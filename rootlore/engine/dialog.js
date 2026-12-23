'use strict';

/**
 * Модальные окна «Корнеслова»: роль диалога, ловушка Tab и возврат фокуса.
 *
 * `openDialog` вешает обработку Escape и Tab на документ в фазе
 * перехвата (поэтому Esc закрывает окно, а не панель под ним), переводит
 * фокус внутрь окна при открытии и возвращает его на прежний элемент
 * при закрытии.
 * @module engine/dialog
 */

/** Что считается фокусируемым внутри диалога. */
const DIALOG_FOCUSABLE = 'button, [href], input, select, textarea, ' +
  '[tabindex]:not([tabindex="-1"])';

/**
 * Собирает список видимых фокусируемых элементов диалога.
 * @param {Element} box корневой элемент диалога
 * @return {Array<Element>} фокусируемые элементы в порядке следования
 */
function dialogItems(box) {
  const items = [];
  if (!box || typeof box.querySelectorAll !== 'function') {
    return items;
  }
  for (const item of box.querySelectorAll(DIALOG_FOCUSABLE)) {
    if (!item.disabled && item.offsetParent !== null) {
      items.push(item);
    }
  }
  return items;
}

/**
 * Открывает модальное окно: ловушка Tab, Escape, возврат фокуса.
 *
 * Возвращает функцию закрытия: она снимает слушатель, убирает фон,
 * возвращает фокус на прежний элемент и зовёт `onClose`. Повторный
 * вызов закрытия безопасен.
 * @param {Element} backdrop затемнённый фон (удаляется при закрытии)
 * @param {Element} box панель диалога
 * @param {Function=} onClose обработчик закрытия
 * @return {Function} функция закрытия диалога
 */
export function openDialog(backdrop, box, onClose) {
  const previous = document.activeElement;
  let closed = false;

  /**
   * Закрывает диалог: снимает слушатель и возвращает фокус.
   * @return {void}
   */
  function close() {
    if (closed) {
      return;
    }
    closed = true;
    document.removeEventListener('keydown', keydown, true);
    if (backdrop.parentNode) {
      backdrop.remove();
    }
    if (previous && typeof previous.focus === 'function') {
      previous.focus();
    }
    if (typeof onClose === 'function') {
      onClose();
    }
  }

  /**
   * Обрабатывает Escape и циклический обход Tab внутри окна.
   * @param {KeyboardEvent} event событие клавиатуры
   * @return {void}
   */
  function keydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const items = dialogItems(box);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  document.addEventListener('keydown', keydown, true);
  const items = dialogItems(box);
  if (items.length > 0) {
    items[0].focus();
  } else {
    box.setAttribute('tabindex', '-1');
    box.focus();
  }
  return close;
}
