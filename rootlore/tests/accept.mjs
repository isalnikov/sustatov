import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

// Приёмка «Корнеслова»: чек-лист спека §1 в настоящем браузере.
// Запуск: node tests/accept.mjs (нужен google-chrome). В suite не входит.

const ROOT = '/home/igor/cursorwork/sustatov';
const URL_FILE = 'file://' + ROOT + '/rootlore/index.html';
const SHOTS_DIR = ROOT + '/rootlore/tests/shots';
const VALID_GED = readFileSync(ROOT + '/tree/export.ged', 'utf-8');
const BAD_GED = 'hello';
const DUP_GED = [
  '0 HEAD',
  '1 GEDC',
  '2 VERS 5.5.1',
  '1 CHAR UTF-8',
  '0 @I0@ INDI',
  '1 NAME Иван Сустатов',
  '2 GIVN Иван',
  '2 SURN Сустатов',
  '1 SEX M',
  '1 BIRT',
  '2 DATE 1900',
  '0 @I1@ INDI',
  '1 NAME Иван Сустатов',
  '2 GIVN Иван',
  '2 SURN Сустатов',
  '1 SEX F',
  '1 BIRT',
  '2 DATE 1900',
  '0 @I2@ INDI',
  '1 NAME Анна Сустатова',
  '2 GIVN Анна',
  '2 SURN Сустатова',
  '1 SEX F',
  '1 BIRT',
  '2 DATE 2020',
  '0 @F1@ FAM',
  '1 HUSB @I0@',
  '1 WIFE @I1@',
  '1 CHIL @I2@',
  '0 TRLR',
].join('\n');
const PORT = 9226;

mkdirSync(SHOTS_DIR, {recursive: true});

const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--window-size=1440,900',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/opencode/cl-accept',
  'about:blank',
], {stdio: 'ignore'});

/**
 * Ждёт появления endpoint отладки.
 * @param {string} url адрес проверки
 * @param {number} tries число попыток
 * @return {Promise<Object>} ответ
 */
async function waitDevtools(url, tries) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return await res.json();
      }
    } catch (error) {
      // ещё не поднялся
    }
    await sleep(200);
  }
  throw new Error('devtools не поднялся');
}

await waitDevtools(`http://127.0.0.1:${PORT}/json/version`, 50);
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = targets.find((target) => target.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const errors = [];
const consoleErrors = [];

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id !== undefined && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails;
    errors.push(details.exception?.description || details.text);
  }
  if (message.method === 'Runtime.consoleAPICalled' &&
      (message.params.type === 'error' || message.params.type === 'warning')) {
    consoleErrors.push(message.params.type);
  }
  if (message.method === 'Log.entryAdded' &&
      message.params.entry.level === 'error') {
    errors.push('log: ' + message.params.entry.text);
  }
});

/**
 * Отправляет CDP-команду.
 * @param {string} method имя метода
 * @param {Object=} params параметры
 * @return {Promise<Object>} результат
 */
function send(method, params) {
  return new Promise((resolve) => {
    id += 1;
    const messageId = id;
    pending.set(messageId, resolve);
    ws.send(JSON.stringify({id: messageId, method: method, params: params}));
  });
}

await new Promise((resolve) => ws.addEventListener('open', resolve));
await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('DOM.enable');
await send('Page.navigate', {url: URL_FILE});
await sleep(2500);

/**
 * Вычисляет выражение в странице.
 * @param {string} expression код
 * @return {Promise<*>} значение
 */
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', {
    expression: expression,
    returnByValue: true,
    awaitPromise: true,
  });
  return res.result?.result?.value;
}

/**
 * Делает снимок экрана и сохраняет его в файл.
 * @param {string} name имя файла без расширения
 * @return {Promise<void>}
 */
async function shot(name) {
  const res = await send('Page.captureScreenshot', {format: 'png'});
  writeFileSync(`${SHOTS_DIR}/${name}.png`,
      Buffer.from(res.result.data, 'base64'));
}

/**
 * Кладёт файл в скрытое поле загрузки GEDCOM и запускает обработчик.
 *
 * Текст файла передаётся в страницу и оборачивается в File через
 * DataTransfer — так обходим ограничения чтения локальных файлов.
 * @param {string} name имя файла
 * @param {string} text содержимое файла
 * @return {Promise<void>}
 */
async function loadGedcomFile(name, text) {
  await evaluate(`(() => {
    const input = document.querySelector('.upload-input');
    const file = new File([${JSON.stringify(text)}], ${JSON.stringify(name)},
        {type: 'text/plain'});
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', {bubbles: true}));
    return true;
  })()`);
  await sleep(900);
}

/**
 * Кликает элемент по подстроке текста (кнопки панели).
 * @param {string} text подстрока текста
 * @return {Promise<void>}
 */
async function clickText(text) {
  await evaluate(`(() => {
    const btn = Array.from(document.querySelectorAll('.button'))
      .find((b) => b.textContent.includes(${JSON.stringify(text)}));
    if (btn) {
      btn.click();
    }
    return !!btn;
  })()`);
  await sleep(250);
}

/**
 * Переключает вид по подписи вкладки и делает снимок.
 * @param {string} title подпись вкладки
 * @param {string} file имя снимка
 * @return {Promise<Object>} состояние после переключения
 */
async function openView(title, file) {
  const state = await evaluate(`(() => {
    const tab = Array.from(document.querySelectorAll('.tab'))
      .find((t) => t.textContent.includes(${JSON.stringify(title)}));
    if (!tab) {
      return null;
    }
    tab.click();
    return true;
  })()`);
  await sleep(500);
  const info = JSON.parse(await evaluate(`JSON.stringify({
    activeTab: document.querySelector('.tab.is-active').textContent,
    nodes: document.querySelectorAll('.node').length,
    edges: document.querySelectorAll('.edge').length,
    sectors: document.querySelectorAll('.fan-node').length,
  })`));
  if (file) {
    await shot(file);
  }
  return Object.assign({clicked: !!state}, info);
}

const results = {};
// Ожидания по видам: какие из них дают узлы и связи. «Роспись» и
// «Таймлайн» — списки без звеньев, «Связь» пуста, пока не выбрана пара.
// --- Печать: диалог A0/A1 и рекомендуемый формат ---
await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('.toolbar-actions .button'))
    .find((b) => b.textContent.trim() === 'Печать');
  if (btn) btn.click();
  return !!btn;
})()`);
await sleep(300);
results.print = JSON.parse(await evaluate(`(() => {
  const box = document.querySelector('.print-dialog');
  return JSON.stringify({
    opened: !!box,
    text: box ? box.textContent : '',
    checked: box ? (box.querySelector('input[value="A0"]:checked') ||
      box.querySelector('input[value="A1"]:checked') || {}).value : null,
  });
})()`));
await shot('15-print');
await evaluate(`(() => {
  const cancel = Array.from(document.querySelectorAll('.print-dialog .button'))
    .find((b) => b.textContent.includes('Отмена'));
  if (cancel) cancel.click();
  return !!cancel;
})()`);
await sleep(200);

const views = [
  {title: 'Родословная', file: '01-rodoslovnaya', nodes: true, edges: true},
  {title: 'Часы', file: '02-chasy', nodes: true, edges: true},
  {title: 'Веер', file: '03-veer', nodes: true, edges: false, sectors: true},
  {title: 'Потомки', file: '04-potomki', nodes: true, edges: true},
  {title: 'Роспись', file: '05-rospis', nodes: true, edges: false},
  {title: 'Таймлайн', file: '06-taymlayn', nodes: true, edges: false},
  {title: 'Связь', file: '07-svyaz', nodes: false, edges: false},
];
results.views = [];
for (const view of views) {
  const info = await openView(view.title, view.file);
  results.views.push(Object.assign({title: view.title}, info));
}

// --- «Сбросить всё» возвращает к полному дереву ---
await openView('Потомки', null);
await evaluate(`(() => {
  const years = document.querySelectorAll('.filter-year');
  years[0].value = '1800';
  years[0].dispatchEvent(new Event('input', {bubbles: true}));
  years[1].value = '1850';
  years[1].dispatchEvent(new Event('input', {bubbles: true}));
})()`);
await sleep(150);
const resetBefore = await evaluate(
    'document.querySelectorAll(".node.dimmed").length');
await evaluate('document.querySelector(".filters .button").click()');
await sleep(400);
results.reset = JSON.parse(await evaluate(`JSON.stringify({
  activeTab: document.querySelector('.tab.is-active').textContent,
  dimmed: document.querySelectorAll('.node.dimmed').length,
  yearFrom: document.querySelectorAll('.filter-year')[0].value,
  nodes: document.querySelectorAll('.node').length,
})`));
results.reset.beforeDimmed = resetBefore;

// Вернуться к «Родословной» для поиска.
await openView('Родословная', null);

// --- Поиск ---
results.search = JSON.parse(await evaluate(`(() => {
  const input = document.querySelector('.search');
  input.value = 'Сустатов Григорий Васильевич';
  input.dispatchEvent(new Event('input', {bubbles: true}));
  return JSON.stringify({
    hits: document.querySelectorAll('.search-hit').length,
  });
})()`));

// --- Публичный режим ---
await clickText('Публичный режим');
results.publicMode = JSON.parse(await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('.button'))
    .find((b) => b.textContent.includes('Публичный режим'));
  return JSON.stringify({
    pressed: btn.getAttribute('aria-pressed'),
    hash: location.hash,
    aliveMasked: Array.from(document.querySelectorAll('.node-years'))
      .filter((el) => el.textContent.includes('жив')).length,
  });
})()`));
await shot('08-public');
await clickText('Публичный режим');

// --- Тёмная тема ---
await clickText('Светлая тема');
results.theme = JSON.parse(await evaluate(`JSON.stringify({
  attr: document.documentElement.dataset.theme,
  hash: location.hash,
})`));
await shot('09-dark');

// --- Загрузка валидного GEDCOM ---
await loadGedcomFile('export.ged', VALID_GED);
results.uploadOk = JSON.parse(await evaluate(`(() => {
  const title = document.querySelector('.report-title');
  return JSON.stringify({
    title: title ? title.textContent : null,
    warnings: document.querySelectorAll('.report-list li').length,
    errors: document.querySelectorAll('.report-list.is-error li').length,
  });
})()`));
await shot('10-upload-ok');
await clickText('Показать');
results.afterLoad = JSON.parse(await evaluate(`JSON.stringify({
  reportOpen: document.querySelector('.report-backdrop') !== null,
  nodes: document.querySelectorAll('.node').length,
})`));
await shot('11-uploaded-tree');

// --- Отказ на битом GEDCOM ---
await loadGedcomFile('hello.ged', BAD_GED);
results.uploadBad = JSON.parse(await evaluate(`(() => {
  const title = document.querySelector('.report-title');
  const items = Array.from(
      document.querySelectorAll('.report-list.is-error li'))
    .map((li) => li.textContent);
  return JSON.stringify({
    title: title ? title.textContent : null,
    errors: items,
  });
})()`));
await shot('12-upload-fail');
await evaluate(`(() => {
  const cancel = Array.from(
      document.querySelectorAll('.report-actions .button'))
    .find((b) => b.textContent.includes('Отмена'));
  if (cancel) {
    cancel.click();
  }
})()`);
await sleep(200);
results.afterBad = JSON.parse(await evaluate(`JSON.stringify({
  reportOpen: document.querySelector('.report-backdrop') !== null,
  nodes: document.querySelectorAll('.node').length,
})`));

// --- Контроль дублей при загрузке GEDCOM ---
await loadGedcomFile('duplicates.ged', DUP_GED);
results.duplicates = JSON.parse(await evaluate(`JSON.stringify({
  warnings: Array.from(document.querySelectorAll('.report-list li'))
    .map((li) => li.textContent),
  title: (document.querySelector('.report-title') || {}).textContent || null,
})`));
await clickText('Показать');
await sleep(400);
results.duplicates.highlighted = await evaluate(
    'document.querySelectorAll(".node.is-duplicate").length');
results.duplicates.nodes = await evaluate(
    'document.querySelectorAll(".node").length');
await shot('14-duplicates');

// Вернуться к встроенному дереву перед проверкой hash.
await clickText('Наше дерево');

// --- Восстановление состояния из hash ---
await send('Page.navigate',
    {url: URL_FILE + '?accept=1#view=fan&theme=dark&public=1'});
await sleep(2200);
results.restore = JSON.parse(await evaluate(`JSON.stringify({
  theme: document.documentElement.dataset.theme,
  activeTab: document.querySelector('.tab.is-active').textContent,
  publicPressed: Array.from(document.querySelectorAll('.button'))
    .find((b) => b.textContent.includes('Публичный режим'))
    .getAttribute('aria-pressed'),
})`));
await shot('13-restore-hash');

results.errors = errors;
results.consoleErrors = consoleErrors;

// --- Само-проверка: регресс должен валить приёмку, а не молчать. ---
const failures = [];
const check = (ok, message) => {
  if (!ok) {
    failures.push(message);
  }
};

if (errors.length > 0) {
  failures.push('ошибки страницы: ' + JSON.stringify(errors));
}
if (consoleErrors.length > 0) {
  failures.push('ошибки/предупреждения консоли: ' +
    JSON.stringify(consoleErrors));
}

// Каждый вид должен переключиться и дать узлы/связи, где их ждут.
views.forEach((view, index) => {
  const info = results.views[index] || {};
  check(info.clicked === true, `вид «${view.title}»: вкладка не нажалась`);
  check(info.activeTab === view.title,
      `вид «${view.title}»: активна вкладка «${info.activeTab}»`);
  if (view.nodes) {
    check(info.nodes > 0, `вид «${view.title}»: нет узлов (.node)`);
  }
  if (view.edges) {
    check(info.edges > 0, `вид «${view.title}»: нет связей (.edge)`);
  }
  if (view.sectors) {
    check(info.sectors > 0, `вид «${view.title}»: нет секторов (.fan-node)`);
  }
});

const print = results.print || {};
check(print.opened === true, 'печать: диалог не открылся');
check(String(print.text).includes('A0') && String(print.text).includes('A1'),
    'печать: нет выбора A0/A1');
check(print.checked === 'A0', 'печать: для большого дерева не выбран A0');

const reset = results.reset || {};
check(reset.beforeDimmed > 0, '«Сбросить всё»: фильтр не приглушил узлы');
check(reset.activeTab === 'Родословная',
    '«Сбросить всё»: не вернулся вид «Родословная»');
check(reset.dimmed === 0, '«Сбросить всё»: осталось приглушение');
check(reset.yearFrom === '', '«Сбросить всё»: год не очищен');
check(reset.nodes > 0, '«Сбросить всё»: дерево пусто');

const search = results.search || {};
check(search.hits > 0, 'поиск «Сустатов Григорий Васильевич»: нет совпадений');

const publicMode = results.publicMode || {};
check(publicMode.pressed === 'true',
    'публичный режим: кнопка не нажата (aria-pressed)');
check(String(publicMode.hash).includes('public=1'),
    'публичный режим: состояние не попало в адрес');
check(publicMode.aliveMasked > 0,
    'публичный режим: у живых узлов нет подписи «жив»');

const theme = results.theme || {};
check(theme.attr === 'dark', 'тёмная тема: тема не переключилась');
check(String(theme.hash).includes('theme=dark'),
    'тёмная тема: состояние не попало в адрес');

const uploadOk = results.uploadOk || {};
check(String(uploadOk.title).includes('загружено'),
    'загрузка валидного GEDCOM: нет заголовка «загружено»');
check(uploadOk.errors === 0,
    'загрузка валидного GEDCOM: неожиданные ошибки в отчёте');

const afterLoad = results.afterLoad || {};
check(afterLoad.reportOpen === false,
    'загрузка валидного GEDCOM: отчёт не закрылся по «Показать»');
check(afterLoad.nodes > 0, 'после загрузки: дерево пусто на холсте');

const uploadBad = results.uploadBad || {};
check(String(uploadBad.title).includes('не удалось загрузить'),
    'битый GEDCOM: нет заголовка отказа');
check(Array.isArray(uploadBad.errors) && uploadBad.errors.length > 0,
    'битый GEDCOM: нет причин отказа');

const afterBad = results.afterBad || {};
check(afterBad.reportOpen === false, 'битый GEDCOM: отчёт не закрылся');
check(afterBad.nodes === afterLoad.nodes,
    'битый GEDCOM: подменил открытое дерево');

const dups = results.duplicates || {};
check(Array.isArray(dups.warnings) &&
    dups.warnings.some((row) => row.includes('возможный дубль')),
'контроль дублей: нет предупреждения в отчёте');
check(dups.highlighted === 2,
    'контроль дублей: узлы не подсвечены (' + dups.highlighted + ')');

const restore = results.restore || {};
check(restore.theme === 'dark', 'восстановление: тема не вернулась');
check(restore.activeTab === 'Веер', 'восстановление: вид не вернулся');
check(restore.publicPressed === 'true',
    'восстановление: публичный режим не вернулся');

console.log('ACCEPT ' + JSON.stringify(results, null, 2));
if (failures.length > 0) {
  console.error('\nПРИЁМКА ПРОВАЛЕНА: ' + failures.length + ' проверок');
  for (const failure of failures) {
    console.error('  ✗ ' + failure);
  }
  process.exitCode = 1;
} else {
  console.log('ПРИЁМКА ПРОЙДЕНА: все проверки чек-листа выполнены');
}

ws.close();
chrome.kill('SIGKILL');
