'use strict';

/**
 * Раскладка «пути родства» для вида «Связь».
 *
 * Выстраивает персон пути цепочкой: кровный шаг идёт вниз (к родителю
 * или ребёнку), супружеский — вбок, на ту же «полосу». Соседние узлы
 * соединяются связью `{from, to, kind}`: `spouse` — брак, иначе
 * родительская связь. Форма узла совпадает с другими раскладками
 * (`{id, x, y, w, h, depth}`), поэтому путь рисуется общим `renderScene`.
 * Функция чистая: ни DOM, ни `window`.
 * @module engine/layouts/path
 */

/** Ширина карточки персоны, px. */
const PATH_CARD_WIDTH = 176;
/** Высота карточки персоны, px. */
const PATH_CARD_HEIGHT = 72;
/** Вертикальный шаг кровного звена, px (больше высоты карточки). */
const PATH_ROW = 150;
/** Горизонтальный шаг супружеского звена, px. */
const PATH_COLUMN = 210;

/**
 * Проверяет, что шаг пути — супружество.
 * @param {Object} model модель дерева
 * @param {string} from идентификатор начала шага
 * @param {string} to идентификатор конца шага
 * @return {boolean} true для супругов
 */
function pathSpouse(model, from, to) {
  if (!model || typeof model.spouses !== 'function') {
    return false;
  }
  return model.spouses(from).indexOf(to) !== -1;
}

/**
 * Раскладывает путь родства цепочкой узлов и связей.
 *
 * Пустой путь даёт пустую сцену. Узлы идут в порядке пути, `depth`
 * растёт от начала к концу.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {Array<string>} path путь идентификаторов от A к B
 * @return {Object} {nodes, edges} — координаты узлов и связи
 */
export function layoutPath(model, path) {
  const nodes = [];
  const edges = [];
  if (!Array.isArray(path) || path.length === 0) {
    return {nodes: nodes, edges: edges};
  }
  let x = 0;
  let y = 0;
  nodes.push({id: path[0], x: x, y: y, w: PATH_CARD_WIDTH,
    h: PATH_CARD_HEIGHT, depth: 0});
  for (let i = 1; i < path.length; i += 1) {
    const spouse = pathSpouse(model, path[i - 1], path[i]);
    if (spouse) {
      x += PATH_COLUMN;
    } else {
      y += PATH_ROW;
    }
    nodes.push({id: path[i], x: x, y: y, w: PATH_CARD_WIDTH,
      h: PATH_CARD_HEIGHT, depth: i});
    edges.push({from: path[i - 1], to: path[i],
      kind: spouse ? 'spouse' : 'parent'});
  }
  return {nodes: nodes, edges: edges};
}
