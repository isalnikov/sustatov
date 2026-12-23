import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderMinimap} from '../engine/minimap.js';

/**
 * Создаёт минимальный DOM-элемент-заглушку для тестов миникарты.
 * @return {Object} заглушка элемента
 */
function makeElement() {
  let text = '';
  const element = {
    attributes: {},
    children: [],
    listeners: 0,
    hidden: false,
    tag: '',

    /**
     * Записывает атрибут.
     * @param {string} name имя атрибута
     * @param {*} value значение
     * @return {void}
     */
    setAttribute(name, value) {
      element.attributes[name] = String(value);
    },

    /**
     * Добавляет дочерний элемент.
     * @param {Object} child дочерний элемент
     * @return {Object} добавленный элемент
     */
    appendChild(child) {
      element.children.push(child);
      return child;
    },

    /**
     * Считает подписки на события.
     * @return {void}
     */
    addEventListener() {
      element.listeners += 1;
    },

    /**
     * Отдаёт размеры заглушки.
     * @return {Object} прямоугольник
     */
    getBoundingClientRect() {
      return {left: 0, top: 0, width: 190, height: 130};
    },

    /**
     * Заглушка захвата указателя.
     * @return {void}
     */
    setPointerCapture() {},

    /**
     * Заглушка проверки захвата указателя.
     * @return {boolean} всегда false
     */
    hasPointerCapture() {
      return false;
    },

    /**
     * Заглушка освобождения указателя.
     * @return {void}
     */
    releasePointerCapture() {},
  };
  // Установка текста очищает детей — как в настоящем DOM.
  Object.defineProperty(element, 'textContent', {
    get() {
      return text;
    },
    set(value) {
      text = value;
      element.children.length = 0;
    },
  });
  return element;
}

/**
 * Подменяет document заглушкой, собирающей созданные элементы.
 * @param {Array<Object>} created накопитель созданных элементов
 * @return {void}
 */
function stubDocument(created) {
  globalThis.document = {
    /**
     * Создаёт элемент-заглушку нужного имени тега.
     * @param {string} ns пространство имён
     * @param {string} tag имя тега
     * @return {Object} элемент-заглушка
     */
    createElementNS(ns, tag) {
      const element = makeElement();
      element.tag = tag;
      created.push(element);
      return element;
    },
  };
}

test('миникарта: повторные отрисовки не накапливают слушатели', () => {
  const container = makeElement();
  const layout = {
    nodes: [
      {id: 'A', x: 0, y: 0, w: 100, h: 40},
      {id: 'B', x: 200, y: 0, w: 100, h: 40},
    ],
    edges: [],
  };
  const viewport = {x: 0, y: 0, k: 1, width: 800, height: 600,
    center() {}};
  const created = [];
  stubDocument(created);

  for (let i = 0; i < 5; i += 1) {
    renderMinimap(container, layout, viewport);
  }

  assert.equal(container.listeners, 0,
      'переиспользуемый контейнер не должен получать слушателей');
  const svgs = created.filter((element) => element.tag === 'svg');
  assert.equal(svgs.length, 5, 'каждая отрисовка создаёт свежий svg');
  for (const svg of svgs) {
    assert.equal(svg.listeners, 5,
        'на svg ровно pointerdown/move/up/cancel/wheel');
  }
  assert.equal(container.children.length, 1,
      'в контейнере остаётся один (последний) svg');
  assert.equal(container.children[0], svgs[svgs.length - 1]);

  delete globalThis.document;
});

test('миникарта: раскладка без узлов скрывает контейнер и не вешает слушателей',
    () => {
      const container = makeElement();
      const created = [];
      stubDocument(created);

      renderMinimap(container, {nodes: [], edges: []}, null);

      assert.equal(container.hidden, true, 'контейнер должен быть скрыт');
      assert.equal(container.listeners, 0, 'слушатели не нужны');
      assert.equal(container.children.length, 0, 'внутренних элементов нет');
      assert.equal(created.length, 0, 'svg не создаётся');

      delete globalThis.document;
    });
