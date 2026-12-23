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
  })`));
  if (file) {
    await shot(file);
  }
  return Object.assign({clicked: !!state}, info);
}

const results = {};
const views = [
  ['Родословная', '01-rodoslovnaya'],
  ['Часы', '02-chasy'],
  ['Веер', '03-veer'],
  ['Потомки', '04-potomki'],
  ['Роспись', '05-rospis'],
  ['Таймлайн', '06-taymlayn'],
  ['Связь', '07-svyaz'],
];
results.views = [];
for (const [title, file] of views) {
  const info = await openView(title, file);
  results.views.push(Object.assign({title: title}, info));
}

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

console.log('ACCEPT ' + JSON.stringify(results, null, 2));

ws.close();
chrome.kill('SIGKILL');
