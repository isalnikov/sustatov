'use strict';

/**
 * Родство двух персон «Корнеслов».
 *
 * `findPath` ищет кратчайший путь по графу родства (родители, дети,
 * супруги) обходом в ширину; обход защищён множеством посещённых и не
 * зацикливается. Соседи перебираются в отсортированном порядке, поэтому
 * при нескольких путях одной длины выбор детерминирован. `describe`
 * дополняет путь текстовой степенью родства: прямые (отец/мать,
 * сын/дочь), сиблинги, двоюродные и т. п.; для сложных случаев —
 * «родственник (N шагов)», для связи только через брак — «свойственник».
 * @module engine/kinship
 */

/**
 * Сравнивает идентификаторы по возрастанию (для детерминизма).
 * @param {string} a первый идентификатор
 * @param {string} b второй идентификатор
 * @return {number} результат сравнения
 */
function kinCompareId(a, b) {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/**
 * Собирает соседей персоны по родству: родители, дети, супруги.
 *
 * Повторы убираются, результат отсортирован — так при нескольких
 * путях одной длины обход всегда выбирает один и тот же.
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {Array<string>} идентификаторы соседей
 */
function kinNeighbors(model, id) {
  const ids = model.parents(id).concat(model.children(id),
      model.spouses(id));
  const unique = Array.from(new Set(ids));
  unique.sort(kinCompareId);
  return unique;
}

/**
 * Восстанавливает путь по карте предшественников (от цели к началу).
 * @param {Map<string, ?string>} prev карта «узел → предыдущий узел»
 * @param {string} goal идентификатор конца пути
 * @return {Array<string>} путь от начала к цели
 */
function kinTrace(prev, goal) {
  const path = [];
  let cursor = goal;
  while (cursor !== null && cursor !== undefined) {
    path.push(cursor);
    cursor = prev.get(cursor);
  }
  path.reverse();
  return path;
}

/**
 * Определяет вид шага пути (вверх к родителю, вниз к ребёнку, брак).
 * @param {Object} model модель дерева
 * @param {string} from идентификатор начала шага
 * @param {string} to идентификатор конца шага
 * @return {string} 'up' | 'down' | 'spouse' | 'unknown'
 */
function kinStepKind(model, from, to) {
  if (model.parents(from).indexOf(to) !== -1) {
    return 'up';
  }
  if (model.children(from).indexOf(to) !== -1) {
    return 'down';
  }
  if (model.spouses(from).indexOf(to) !== -1) {
    return 'spouse';
  }
  return 'unknown';
}

/**
 * Проверяет, что персона — женщина (для женских форм родства).
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {boolean} true для пола «F»
 */
function kinFemale(model, id) {
  const person = model.person(id);
  return Boolean(person) && person.sex === 'F';
}

/**
 * Строит название предка по числу шагов вверх.
 * @param {number} gen число шагов вверх (1 — отец/мать)
 * @param {boolean} female пол описанной персоны
 * @return {string} русская степень родства
 */
function kinAncestor(gen, female) {
  if (gen === 1) {
    return female ? 'мать' : 'отец';
  }
  return 'пра'.repeat(gen - 2) + (female ? 'бабушка' : 'дед');
}

/**
 * Строит название потомка по числу шагов вниз.
 * @param {number} gen число шагов вниз (1 — сын/дочь)
 * @param {boolean} female пол описанной персоны
 * @return {string} русская степень родства
 */
function kinDescendant(gen, female) {
  if (gen === 1) {
    return female ? 'дочь' : 'сын';
  }
  return 'пра'.repeat(gen - 2) + (female ? 'внучка' : 'внук');
}

/** Основы «юродных» степеней: индекс 0 — двоюродный, 1 — троюродный. */
const KIN_COUSIN = [
  'двоюродн', 'троюродн', 'четвероюродн', 'пятиюродн', 'шестиюродн',
  'семиюродн', 'восьмиюродн', 'девятиюродн', 'десятиюродн',
];

/**
 * Строит название двоюродного родственника по степени родства.
 * @param {number} degree степень (1 — двоюродный, 2 — троюродный)
 * @param {boolean} female пол описанной персоны
 * @return {string} русская степень родства
 */
function kinCousin(degree, female) {
  const stem = degree >= 1 && degree <= KIN_COUSIN.length ?
    KIN_COUSIN[degree - 1] : null;
  if (!stem) {
    return 'дальний ' + (female ? 'родственница' : 'родственник');
  }
  return stem + (female ? 'ая сестра' : 'ый брат');
}

/**
 * Строит словесную степень родства по числу шагов вверх и вниз.
 *
 * Каноническая кровная связь читается как «вверх `up` раз, затем вниз
 * `down` раз». Случаи, не сводимые к простой формуле, отдают
 * обобщённую подпись с числом шагов, чтобы формулировка оставалась
 * стабильной и понятной.
 * @param {number} up число шагов к родителям
 * @param {number} down число шагов к детям
 * @param {boolean} female пол описанной персоны
 * @param {number} steps общее число шагов пути
 * @return {string} русская степень родства
 */
function kinBloodText(up, down, female, steps) {
  if (up === 0 && down === 0) {
    return 'та же персона';
  }
  if (up === 0) {
    return kinDescendant(down, female);
  }
  if (down === 0) {
    return kinAncestor(up, female);
  }
  if (up === 1 && down === 1) {
    return female ? 'сестра' : 'брат';
  }
  if (up === 1 && down === 2) {
    return female ? 'племянница' : 'племянник';
  }
  if (up === 2 && down === 1) {
    return female ? 'тётя' : 'дядя';
  }
  if (up >= 2 && up === down) {
    return kinCousin(up - 1, female);
  }
  return 'родственник (' + steps + ' шагов)';
}

/**
 * Строит текстовую степень родства для готового пути.
 * @param {Object} model модель дерева
 * @param {Array<string>} path путь идентификаторов от A к B
 * @return {string} русская подпись родства
 */
function kinText(model, path) {
  if (!Array.isArray(path) || path.length === 0) {
    return 'родство не найдено';
  }
  if (path.length === 1) {
    return 'та же персона';
  }
  let up = 0;
  let down = 0;
  let spouse = 0;
  for (let i = 1; i < path.length; i += 1) {
    const kind = kinStepKind(model, path[i - 1], path[i]);
    if (kind === 'up') {
      up += 1;
    } else if (kind === 'down') {
      down += 1;
    } else if (kind === 'spouse') {
      spouse += 1;
    }
  }
  const steps = path.length - 1;
  const target = path[path.length - 1];
  const female = kinFemale(model, target);
  if (spouse === steps) {
    return 'свойственник';
  }
  if (spouse > 0) {
    return 'родственник (' + steps + ' шагов)';
  }
  return kinBloodText(up, down, female, steps);
}

/**
 * Ищет кратчайший путь родства между двумя персонами (BFS).
 *
 * Обход идёт по родителям, детям и супругам. Множество посещённых не
 * даёт зациклиться, отсортированные соседи обеспечивают
 * детерминированный выбор при равной длине путей.
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} aId идентификатор первой персоны
 * @param {string} bId идентификатор второй персоны
 * @return {Array<string>} путь от A к B или пустой массив
 */
export function findPath(model, aId, bId) {
  if (!model || typeof model.person !== 'function') {
    return [];
  }
  const start = model.person(aId);
  const goal = model.person(bId);
  if (!start || !goal) {
    return [];
  }
  if (start.id === goal.id) {
    return [start.id];
  }
  const prev = new Map();
  prev.set(start.id, null);
  const queue = [start.id];
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    for (const next of kinNeighbors(model, current)) {
      if (prev.has(next)) {
        continue;
      }
      prev.set(next, current);
      if (next === goal.id) {
        return kinTrace(prev, goal.id);
      }
      queue.push(next);
    }
  }
  return [];
}

/**
 * Описывает родство двух персон: путь и текстовую степень.
 *
 * Текст описывает вторую персону (B) относительно первой (A): для
 * «отец → сын» получится «сын». Если пути нет, возвращается пустой
 * путь и подпись «родство не найдено».
 * @param {Object} model модель дерева (см. engine/model.js)
 * @param {string} aId идентификатор первой персоны
 * @param {string} bId идентификатор второй персоны
 * @return {Object} {path: Array<string>, text: string}
 */
export function describe(model, aId, bId) {
  const path = findPath(model, aId, bId);
  return {path: path, text: kinText(model, path)};
}
