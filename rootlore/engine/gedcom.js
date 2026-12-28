'use strict';

/**
 * Парсер и валидатор GEDCOM 5.5.1 для «Корнеслов».
 *
 * Разбирает записи INDI/FAM, склеивает многострочные значения
 * (CONC/CONT), определяет кодировку (UTF-8 / CP1251) и проверяет
 * структуру файла. Разбор никогда не бросает исключение.
 * @module engine/gedcom
 */

/** Строка записи GEDCOM: уровень, тег (или xref), значение. */
const GED_LINE_RE = /^\s*(\d+)\s+(\S+)(?:[ \t]([\s\S]*))?$/;

/** Ссылка-указатель вида '@X@'. */
const GED_XREF_RE = /^@[^@]+@$/;

/** Имена кодировок, которые трактуем как UTF-8. */
const GED_UTF8_NAMES = ['UTF-8', 'UTF8'];

/** Имена кодировок, которые трактуем как CP1251. */
const GED_CP1251_NAMES = ['ANSI', 'CP1251', 'WINDOWS-1251', '1251'];

/**
 * Убирает обрамляющие символы '@' из ссылки GEDCOM.
 * @param {string} ref ссылка вида '@I1@'
 * @return {string} ссылка без '@' ('I1')
 */
function gedStripRef(ref) {
  return String(ref || '').replace(/@/g, '').trim();
}

/**
 * Проверяет, что байты образуют корректную последовательность UTF-8.
 * @param {Uint8Array} bytes входные байты
 * @return {boolean} true, если это валидный UTF-8
 */
function gedIsUtf8(bytes) {
  let i = 0;
  while (i < bytes.length) {
    const first = bytes[i];
    if (first < 0x80) {
      i += 1;
      continue;
    }
    let extra = 0;
    if ((first & 0xE0) === 0xC0) {
      extra = 1;
    } else if ((first & 0xF0) === 0xE0) {
      extra = 2;
    } else if ((first & 0xF8) === 0xF0) {
      extra = 3;
    } else {
      return false;
    }
    if (i + extra >= bytes.length) {
      return false;
    }
    for (let k = 1; k <= extra; k += 1) {
      if ((bytes[i + k] & 0xC0) !== 0x80) {
        return false;
      }
    }
    i += extra + 1;
  }
  return true;
}

/**
 * Проверяет наличие маркера BOM UTF-8 в начале байтов.
 * @param {Uint8Array} bytes входные байты
 * @return {boolean} true, если есть BOM
 */
function gedHasBom(bytes) {
  if (bytes.length < 3) {
    return false;
  }
  return bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
}

/**
 * Декодирует байты как CP1251 (с запасным вариантом при отказе).
 * @param {Uint8Array} bytes входные байты
 * @return {string} текст в Unicode
 */
function gedDecodeCp1251(bytes) {
  try {
    return new TextDecoder('windows-1251').decode(bytes);
  } catch (error) {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/**
 * Приводит вход к строке, определяя кодировку по CHAR или эвристике.
 * @param {string|Uint8Array|ArrayBuffer} input текст или байты GEDCOM
 * @return {string} текст в Unicode
 */
function gedDecode(input) {
  if (typeof input === 'string') {
    return input;
  }
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    return String(input);
  }
  if (gedHasBom(bytes)) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  const latin = new TextDecoder('windows-1252').decode(bytes);
  const match = /^[ \t]*1[ \t]+CHAR[ \t]+(\S+)/m.exec(latin);
  const charset = match ? match[1].toUpperCase() : '';
  if (GED_UTF8_NAMES.indexOf(charset) !== -1) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (GED_CP1251_NAMES.indexOf(charset) !== -1) {
    return gedDecodeCp1251(bytes);
  }
  if (gedIsUtf8(bytes)) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  return gedDecodeCp1251(bytes);
}

/**
 * Строит иерархию узлов из строк GEDCOM.
 * @param {string} text текст GEDCOM
 * @return {{roots: Array<Object>, warnings: Array<string>}} лес узлов
 */
function gedBuildTree(text) {
  const roots = [];
  const stack = [];
  const warnings = [];
  const lines = text.split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    if (raw.trim() === '') {
      continue;
    }
    const match = GED_LINE_RE.exec(raw);
    if (!match) {
      warnings.push('строка ' + (i + 1) + ': не распознана');
      continue;
    }
    const level = Number(match[1]);
    const second = match[2];
    const rest = match[3] === undefined ? '' : match[3];
    const node = {level: level, tag: '', value: '', xref: '', children: []};
    if (GED_XREF_RE.test(second)) {
      node.xref = gedStripRef(second);
      const parts = rest.split(/[ \t]+/);
      node.tag = parts.shift() || '';
      node.value = parts.join(' ').trim();
    } else {
      node.tag = second;
      node.value = rest;
    }
    if (level === 0) {
      roots.push(node);
      stack.length = 0;
    } else {
      const parent = stack[level - 1];
      if (parent) {
        parent.children.push(node);
        stack.length = level;
      } else {
        roots.push(node);
        stack.length = 0;
        warnings.push('строка ' + (i + 1) + ': потеряна иерархия');
      }
    }
    stack[level] = node;
  }
  return {roots: roots, warnings: warnings};
}

/**
 * Склеивает значение узла с продолжениями CONC/CONT.
 * @param {Object|null} node узел GEDCOM
 * @return {string} собранный текст
 */
function gedText(node) {
  if (!node) {
    return '';
  }
  let out = node.value || '';
  for (const item of node.children) {
    if (item.tag === 'CONC') {
      out += gedText(item);
    } else if (item.tag === 'CONT') {
      out += '\n' + gedText(item);
    }
  }
  return out;
}

/**
 * Находит первого потомка узла с заданным тегом.
 * @param {Object|null} node узел GEDCOM
 * @param {string} tag искомый тег
 * @return {Object|null} найденный узел или null
 */
function gedChild(node, tag) {
  if (!node) {
    return null;
  }
  for (const item of node.children) {
    if (item.tag === tag) {
      return item;
    }
  }
  return null;
}

/**
 * Находит всех потомков узла с заданным тегом.
 * @param {Object|null} node узел GEDCOM
 * @param {string} tag искомый тег
 * @return {Array<Object>} список найденных узлов
 */
function gedChildren(node, tag) {
  if (!node) {
    return [];
  }
  return node.children.filter((item) => item.tag === tag);
}

/**
 * Возвращает значение узла-указателя без обрамляющих '@'.
 * @param {Object|null} node узел GEDCOM
 * @return {string} нормализованная ссылка
 */
function gedRef(node) {
  return node ? gedStripRef(node.value) : '';
}

/**
 * Собирает персону из записи INDI.
 * @param {Object} rec корневой узел записи
 * @return {Object} объект персоны
 */
function gedReadPerson(rec) {
  const nameNode = gedChild(rec, 'NAME');
  const birth = gedChild(rec, 'BIRT');
  const death = gedChild(rec, 'DEAT');
  return {
    xref: rec.xref,
    name: gedText(nameNode),
    given: gedText(gedChild(nameNode, 'GIVN')),
    surname: gedText(gedChild(nameNode, 'SURN')),
    marnm: gedText(gedChild(nameNode, '_MARNM')),
    sex: gedText(gedChild(rec, 'SEX')),
    birthRaw: gedText(gedChild(birth, 'DATE')),
    deathRaw: gedText(gedChild(death, 'DATE')),
    dead: death !== null,
    note: gedText(gedChild(rec, 'NOTE')),
    fams: gedChildren(rec, 'FAMS').map(gedRef),
    famc: gedChildren(rec, 'FAMC').map(gedRef),
  };
}

/**
 * Собирает семью из записи FAM.
 * @param {Object} rec корневой узел записи
 * @return {Object} объект семьи
 */
function gedReadFamily(rec) {
  const marry = gedChild(rec, 'MARR');
  return {
    xref: rec.xref,
    husb: gedRef(gedChild(rec, 'HUSB')),
    wife: gedRef(gedChild(rec, 'WIFE')),
    children: gedChildren(rec, 'CHIL').map(gedRef),
    marryRaw: gedText(gedChild(marry, 'DATE')),
  };
}

/**
 * Разбирает текст GEDCOM в персон и семьи.
 *
 * Принимает строку, а также Uint8Array / ArrayBuffer / Buffer в UTF-8
 * либо CP1251. Разбор терпим к мусору: проблемы строк попадают в
 * warnings, строгие проверки выполняет validateGedcom.
 * @param {string|Uint8Array|ArrayBuffer} input текст или байты GEDCOM
 * @return {{persons: Array<Object>, families: Array<Object>,
 *   warnings: Array<string>, errors: Array<string>,
 *   head: boolean, trlr: boolean}} результат разбора
 */
export function parseGedcom(input) {
  const tree = gedBuildTree(gedDecode(input));
  const persons = [];
  const families = [];
  let head = false;
  let trlr = false;
  for (const rec of tree.roots) {
    if (rec.tag === 'HEAD') {
      head = true;
    } else if (rec.tag === 'TRLR') {
      trlr = true;
    } else if (rec.tag === 'INDI') {
      persons.push(gedReadPerson(rec));
    } else if (rec.tag === 'FAM') {
      families.push(gedReadFamily(rec));
    }
  }
  return {
    persons: persons,
    families: families,
    warnings: tree.warnings,
    errors: [],
    head: head,
    trlr: trlr,
  };
}

/**
 * Проверяет структуру разобранного GEDCOM.
 *
 * Ошибки (файл не грузится): нет HEAD/TRLR или 0 персон. Ссылки на
 * отсутствующие персоны/семьи дают только предупреждения.
 * @param {Object} parsed результат parseGedcom
 * @return {{ok: boolean, errors: Array<string>,
 *   warnings: Array<string>}} отчёт проверки
 */
export function validateGedcom(parsed) {
  const errors = [];
  const warnings = [];
  if (!parsed || typeof parsed !== 'object') {
    errors.push('нет данных для проверки');
    return {ok: false, errors: errors, warnings: warnings};
  }
  const persons = Array.isArray(parsed.persons) ? parsed.persons : [];
  const families = Array.isArray(parsed.families) ? parsed.families : [];
  for (const item of (parsed.warnings || [])) {
    warnings.push(item);
  }
  if (parsed.head !== true) {
    errors.push('нет строки HEAD — файл не похож на GEDCOM');
  }
  if (parsed.trlr !== true) {
    errors.push('нет строки TRLR — файл обрывается');
  }
  if (persons.length === 0) {
    errors.push('нет структуры GEDCOM: не найдено ни одной персоны');
  }
  const known = new Set();
  for (const person of persons) {
    known.add(person.xref);
  }
  for (const family of families) {
    known.add(family.xref);
  }
  const check = (ref, where) => {
    if (ref && !known.has(ref)) {
      warnings.push('висит ссылка ' + ref + ' (' + where + ')');
    }
  };
  for (const person of persons) {
    for (const ref of (person.fams || [])) {
      check(ref, person.xref + ': FAMS');
    }
    for (const ref of (person.famc || [])) {
      check(ref, person.xref + ': FAMC');
    }
  }
  for (const family of families) {
    check(family.husb, family.xref + ': HUSB');
    check(family.wife, family.xref + ': WIFE');
    for (const ref of (family.children || [])) {
      check(ref, family.xref + ': CHIL');
    }
  }
  return {ok: errors.length === 0, errors: errors, warnings: warnings};
}
