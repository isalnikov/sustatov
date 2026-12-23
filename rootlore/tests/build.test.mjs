import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readdirSync, readFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const indexPath = join(root, 'index.html');
const dataPath = join(root, 'data', 'tree.json');

/**
 * Запускает сборку и возвращает текст артефакта.
 * @return {string} содержимое index.html
 */
function build() {
  execFileSync('python3', ['build.py'], {cwd: root, stdio: 'pipe'});
  return readFileSync(indexPath, 'utf8');
}

let cached = null;

/**
 * Собирает артефакт один раз за прогон тестов.
 * @return {string} содержимое index.html
 */
function html() {
  if (cached === null) {
    cached = build();
  }
  return cached;
}

/**
 * Извлекает встроенные данные дерева из артефакта.
 * @param {string} text содержимое index.html
 * @return {Object} объект с персонами и семьями
 */
function embeddedData(text) {
  const marker = 'window.__ROOTLORE__';
  const start = text.indexOf(marker);
  assert.notEqual(start, -1, 'нет маркера данных');
  const eq = text.indexOf('=', start);
  const end = text.indexOf('</script>', eq);
  assert.notEqual(end, -1, 'нет конца блока данных');
  const raw = text.slice(eq + 1, end).trim().replace(/;$/, '').trim();
  return JSON.parse(raw);
}

test('артефакт без внешних ссылок и зависимостей', () => {
  const text = html();
  assert.ok(!text.includes('<script src'), 'найден внешний скрипт');
  assert.ok(!text.includes('<link rel="stylesheet"'), 'найден внешний стиль');
  assert.ok(!text.includes('http://'), 'найден адрес http');
  assert.ok(!text.includes('https://'), 'найден адрес https');
});

test('артефакт содержит данные дерева', () => {
  const text = html();
  assert.ok(text.includes('window.__ROOTLORE__'), 'нет маркера данных');
  const expected = JSON.parse(readFileSync(dataPath, 'utf8'));
  const actual = embeddedData(text);
  assert.equal(actual.persons.length, expected.persons.length);
  assert.equal(actual.families.length, expected.families.length);
  assert.equal(actual.persons.length, 208);
});

// Сборщик склеивает модули в один классический скрипт, поэтому
// одноимённые верхнеуровневые объявления молча перекрывают друг друга
// (так `birthYear` из search.js затёр `birthYear` из ancestry.js).
test('модули движка не дублируют верхнеуровневые имена', () => {
  const dirs = [join(root, 'engine'), join(root, 'engine', 'layouts')];
  const files = [];
  for (const dir of dirs) {
    for (const name of readdirSync(dir)) {
      if (name.endsWith('.js')) {
        files.push(join(dir, name));
      }
    }
  }
  const pattern = new RegExp('^(?:export\\s+)?(?:async\\s+)?' +
      '(?:function|const|let|class)\\s+([A-Za-z_$][\\w$]*)');
  const seen = new Map();
  const duplicates = [];
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = pattern.exec(line);
      if (!match) {
        continue;
      }
      if (seen.has(match[1])) {
        duplicates.push(match[1] + ': ' + basename(seen.get(match[1])) +
            ', ' + basename(file));
      } else {
        seen.set(match[1], file);
      }
    }
  }
  assert.deepEqual(duplicates, []);
});
