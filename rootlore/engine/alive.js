'use strict';

/**
 * Признак «живой» для «Корнеслова».
 *
 * Раньше живым считался всякий, у кого нет даты смерти, — и в «живых»
 * оказывались люди XVIII–XIX веков без записанной смерти. Теперь
 * «живой» — это отсутствие даты смерти И разумный возраст:
 *   • год рождения известен и моложе `ALIVE_AGE` лет — живой;
 *   • год рождения неизвестен — оцениваем по детям (младший ребёнок
 *     минус `ALIVE_PARENT_GAP`), родителям (старший плюс
 *     `ALIVE_PARENT_GAP`) или супругу (его год рождения); если и
 *     оценки нет — не живой (нет данных о том, что человек жив);
 *   • явный флаг `alive` (маскированная копия публичного режима) — живой;
 *   • есть дата смерти или явный флаг `dead` (GEDCOM DEAT / mp.world
 *     is_dead) — всегда не живой;
 *
 * Порог `ALIVE_AGE` = 85 лет: без даты смерти старше этого возраста
 * человек считается умершим. Так в живых остаются примерно три
 * последних поколения, а не все безымянные предки подряд.
 * @module engine/alive
 */

/** Предельный возраст, до которого персона считается живой, лет. */
export const ALIVE_AGE = 85;
/** Оценка разницы поколений (родитель — ребёнок), лет. */
const ALIVE_PARENT_GAP = 25;

/**
 * Есть ли у персоны дата смерти (разобранная или «сырая» строка).
 * @param {Object} person персона модели
 * @return {boolean} true, если смерть известна
 */
function aliveHasDeath(person) {
  if (person.death) {
    return true;
  }
  const raw = person.deathRaw;
  return raw !== null && raw !== undefined && String(raw).trim() !== '';
}

/**
 * Год рождения персоны (null, если неизвестен).
 * @param {Object} person персона модели
 * @return {?number} год рождения или null
 */
function aliveBirthYear(person) {
  return person && person.birth && person.birth.y ? person.birth.y : null;
}

/**
 * Оценивает год рождения по ближайшим родственникам.
 *
 * Сначала по детям (самый младший ребёнок минус разница поколений),
 * затем по родителям (самый старший плюс разница поколений), затем по
 * супругу (берём его год рождения).
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @return {?number} оценка года или null
 */
export function aliveEstimateYear(model, id) {
  const person = model && typeof model.person === 'function' ?
    model.person(id) : null;
  if (!person) {
    return null;
  }
  const own = aliveBirthYear(person);
  if (own !== null) {
    return own;
  }
  const childYears = [];
  for (const childId of model.children(id)) {
    const year = aliveBirthYear(model.person(childId));
    if (year !== null) {
      childYears.push(year);
    }
  }
  if (childYears.length > 0) {
    return Math.min.apply(null, childYears) - ALIVE_PARENT_GAP;
  }
  const parentYears = [];
  for (const parentId of model.parents(id)) {
    const year = aliveBirthYear(model.person(parentId));
    if (year !== null) {
      parentYears.push(year);
    }
  }
  if (parentYears.length > 0) {
    return Math.max.apply(null, parentYears) + ALIVE_PARENT_GAP;
  }
  const spouseYears = [];
  for (const spouseId of model.spouses(id)) {
    const year = aliveBirthYear(model.person(spouseId));
    if (year !== null) {
      spouseYears.push(year);
    }
  }
  if (spouseYears.length > 0) {
    return Math.min.apply(null, spouseYears);
  }
  return null;
}

/**
 * Множество идентификаторов живых персон.
 *
 * @param {Object} model модель дерева
 * @param {number=} nowYear текущий год (по умолчанию — системный)
 * @return {Set<string>} идентификаторы живых
 */
export function aliveLivingSet(model, nowYear) {
  const living = new Set();
  if (!model || !model.persons ||
      typeof model.persons.values !== 'function') {
    return living;
  }
  const now = typeof nowYear === 'number' && Number.isFinite(nowYear) ?
    nowYear : new Date().getFullYear();
  for (const person of model.persons.values()) {
    if (person.alive === true) {
      living.add(person.id);
      continue;
    }
    if (person.dead === true || aliveHasDeath(person)) {
      continue;
    }
    const year = aliveEstimateYear(model, person.id);
    if (year !== null && now - year < ALIVE_AGE) {
      living.add(person.id);
    }
  }
  return living;
}

/**
 * Проверяет, считается ли персона живой.
 * @param {Object} model модель дерева
 * @param {string} id идентификатор персоны
 * @param {number=} nowYear текущий год
 * @return {boolean} true, если персона жива
 */
export function aliveIsLiving(model, id, nowYear) {
  return aliveLivingSet(model, nowYear).has(id);
}
