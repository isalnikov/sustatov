'use strict';

/**
 * Модель родословного дерева «Корнеслов».
 *
 * Хранит персон и семьи в `Map` и умеет отвечать на вопросы о родстве:
 * родители, дети, супруги, поколение и поиск по имени. Все обходы
 * защищены от циклов множеством посещённых узлов.
 * @module engine/model
 */

/**
 * Добавляет связь в индекс (Map id → Set id), пропуская пустые и петли.
 * @param {Map<string, Set<string>>} index индекс связей
 * @param {string} key идентификатор узла
 * @param {string} value идентификатор связанного узла
 * @return {void}
 */
function link(index, key, value) {
  if (!key || !value || key === value) {
    return;
  }
  let set = index.get(key);
  if (!set) {
    set = new Set();
    index.set(key, set);
  }
  set.add(value);
}

/**
 * Превращает значение индекса в массив (пустой, если связей нет).
 * @param {Set<string>|undefined} set множество связей
 * @return {Array<string>} список идентификаторов
 */
function toArray(set) {
  return set ? Array.from(set) : [];
}

/**
 * Приводит текст к виду для сравнения: регистр и «ё/й».
 *
 * Нижний регистр плюс свёртка «ё»→«е» и «й»→«и»: поиск «Королева»
 * должен находить «Королёва», а «Майоров» — «Маиоров». Свёртка идёт
 * и по запросу, и по имени персоны, чтобы написание не влияло.
 * @param {string} text исходный текст
 * @return {string} текст для сравнения
 */
function foldSearch(text) {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/й/g, 'и');
}

/**
 * Строит модель с индексами и обходами родства.
 *
 * Связи берутся и из семей (HUSB/WIFE/CHIL), и из ссылок самой персоны
 * (FAMS/FAMC), и из явного списка родителей в форме датасета. Это делает
 * модель устойчивой к обеим входным формам.
 * @param {Map<string, Object>} persons персоны по id
 * @param {Map<string, Object>} families семьи по id
 * @return {Object} модель с методами доступа к родству
 */
export function createModel(persons, families) {
  const parentOf = new Map();
  const childOf = new Map();
  const spouseOf = new Map();

  for (const family of families.values()) {
    const parents = [family.h, family.w].filter(Boolean);
    for (const child of family.ch) {
      for (const parent of parents) {
        link(parentOf, child, parent);
        link(childOf, parent, child);
      }
    }
    if (family.h && family.w) {
      link(spouseOf, family.h, family.w);
      link(spouseOf, family.w, family.h);
    }
  }

  for (const person of persons.values()) {
    for (const famc of person.famc) {
      const family = families.get(famc);
      if (!family) {
        continue;
      }
      for (const parent of [family.h, family.w]) {
        link(parentOf, person.id, parent);
        link(childOf, parent, person.id);
      }
    }
    for (const fams of person.fams) {
      const family = families.get(fams);
      if (!family) {
        continue;
      }
      link(spouseOf, person.id, family.w === person.id ?
        family.h : family.w);
      link(spouseOf, family.h === person.id ? family.w : family.h,
          person.id);
    }
    for (const parent of person.parents) {
      link(parentOf, person.id, parent);
      link(childOf, parent, person.id);
    }
  }

  /**
   * Возвращает персону по идентификатору.
   * @param {string} id идентификатор персоны
   * @return {?Object} персона или null
   */
  function person(id) {
    return persons.get(String(id)) || null;
  }

  /**
   * Возвращает идентификаторы родителей персоны.
   * @param {string} id идентификатор персоны
   * @return {Array<string>} идентификаторы родителей
   */
  function parents(id) {
    return toArray(parentOf.get(String(id)));
  }

  /**
   * Возвращает идентификаторы детей персоны.
   * @param {string} id идентификатор персоны
   * @return {Array<string>} идентификаторы детей
   */
  function children(id) {
    return toArray(childOf.get(String(id)));
  }

  /**
   * Возвращает идентификаторы супругов персоны.
   * @param {string} id идентификатор персоны
   * @return {Array<string>} идентификаторы супругов
   */
  function spouses(id) {
    return toArray(spouseOf.get(String(id)));
  }

  /**
   * Считает поколение: длину самой длинной цепочки предков.
   *
   * У самого раннего известного предка поколение 0. Обход защищён от
   * циклов: повторно встреченный узел даёт обрыв ветви, значение всегда
   * конечно.
   * @param {string} id идентификатор персоны
   * @return {number} номер поколения от предка
   */
  function generation(id) {
    const memo = new Map();
    const visiting = new Set();
    const walk = (current) => {
      if (memo.has(current)) {
        return memo.get(current);
      }
      if (visiting.has(current)) {
        return 0;
      }
      visiting.add(current);
      let best = 0;
      for (const parent of toArray(parentOf.get(current))) {
        const deeper = walk(parent) + 1;
        if (deeper > best) {
          best = deeper;
        }
      }
      visiting.delete(current);
      memo.set(current, best);
      return best;
    };
    return walk(String(id));
  }

  /**
   * Ищет персон по подстроке имени без учёта регистра.
   *
   * Сравнение не зависит от «ё/й»: «Королева» находит «Королёва».
   * @param {string} query строка поиска
   * @return {Array<string>} идентификаторы найденных персон
   */
  function search(query) {
    const text = foldSearch(String(query === null || query === undefined ?
      '' : query)).trim();
    if (text === '') {
      return [];
    }
    const found = [];
    for (const item of persons.values()) {
      const haystack = foldSearch([item.name, item.given, item.surname]
          .join(' '));
      if (haystack.indexOf(text) !== -1) {
        found.push(item.id);
      }
    }
    return found;
  }

  return {
    persons: persons,
    families: families,
    person: person,
    parents: parents,
    children: children,
    spouses: spouses,
    generation: generation,
    search: search,
  };
}
