import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';

const URL_FILE = 'file:///home/igor/cursorwork/sustatov/rootlore/index.html';
const PORT = 9225;

const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--window-size=1280,900',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/opencode/cl-prof4',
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
await send('Page.navigate', {url: URL_FILE});
await sleep(2500);

/**
 * Проверяет переполнение карточек: содержимое узла не должно вылезать.
 * @return {Promise<string>} JSON с числом узлов и списком «грязных»
 */
async function overflowScan() {
  return await evaluate(`(() => {
    const nodes = Array.from(document.querySelectorAll('.node'));
    const bad = nodes
      .filter((n) => n.scrollHeight > n.clientHeight + 1)
      .map((n) => ({
        id: n.dataset.id,
        scroll: n.scrollHeight,
        client: n.clientHeight,
      }));
    return JSON.stringify({total: nodes.length, bad: bad});
  })()`);
}

// Переполнение карточек на стартовой раскладке (длинные имена).
const overflowStart = await overflowScan();

/**
 * Набирает строку в поиск и кликает по первому совпадению настоящей
 * мышью, затем возвращает число совпадений и заголовок панели.
 * @param {string} text строка поиска
 * @return {Promise<Object>} {hits, title}
 */
async function searchAndPick(text) {
  const hits = await evaluate(`(() => {
    const input = document.querySelector('.search');
    input.value = ${JSON.stringify(text)};
    input.dispatchEvent(new Event('input', {bubbles: true}));
    return document.querySelectorAll('.search-hit').length;
  })()`);
  const at = await evaluate(`(() => {
    const el = document.querySelector('.search-hit');
    if (!el) {
      return null;
    }
    const r = el.getBoundingClientRect();
    return {x: r.left + r.width / 2, y: r.top + r.height / 2};
  })()`);
  if (!at) {
    return {hits: hits, title: ''};
  }
  await mouse('mouseMoved', at.x, at.y, {buttons: 0});
  await mouse('mousePressed', at.x, at.y, {buttons: 1});
  await mouse('mouseReleased', at.x, at.y, {buttons: 0});
  await sleep(300);
  const title = await evaluate(
      'document.querySelector(".panel-title").textContent');
  return {hits: hits, title: title};
}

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
  if (res.result && res.result.exceptionDetails) {
    throw new Error('evaluate: ' + res.result.exceptionDetails.text);
  }
  return res.result?.result?.value;
}

/**
 * Отправляет настоящее событие мыши через CDP.
 * @param {string} type тип события
 * @param {number} x координата X
 * @param {number} y координата Y
 * @param {Object=} extra дополнительные параметры
 * @return {Promise<void>}
 */
async function mouse(type, x, y, extra) {
  await send('Input.dispatchMouseEvent', Object.assign({
    type: type, x: x, y: y, button: 'left', clickCount: 1,
  }, extra || {}));
}

const transform = () =>
  evaluate('document.querySelector(".viewport").style.transform');

// Перехватываем настоящую цель события click (проверка ретаргетинга).
await evaluate(`(() => {
  window.__lastClick = null;
  document.addEventListener('click', (event) => {
    window.__lastClick = (event.target.className || '');
  }, true);
})()`);

const before = await transform();

// --- настоящий клик по узлу I3 ---
const node = await evaluate(`(() => {
  const el = document.querySelector('.node[data-id="I3"]');
  const r = el.getBoundingClientRect();
  return {x: r.left + r.width / 2, y: r.top + r.height / 2};
})()`);
await mouse('mouseMoved', node.x, node.y, {buttons: 0});
await mouse('mousePressed', node.x, node.y, {buttons: 1});
await mouse('mouseReleased', node.x, node.y, {buttons: 0});
await sleep(350);
const afterClick = await transform();
const clickTarget = await evaluate('window.__lastClick');
const panelTitle = await evaluate(
    'document.querySelector(".panel-title").textContent');

// --- настоящий пан перетаскиванием (пустое место холста) ---
const empty = await evaluate(`(() => {
  const r = document.querySelector('.canvas').getBoundingClientRect();
  const spots = [
    [r.left + 8, r.top + 8],
    [r.right - 8, r.top + 8],
    [r.left + 8, r.bottom - 8],
    [r.left + r.width / 2, r.top + 8],
  ];
  for (const [x, y] of spots) {
    if (document.elementFromPoint(x, y)?.closest('.node') === null ||
        !document.elementFromPoint(x, y)?.closest('.node')) {
      return {x: x, y: y};
    }
  }
  return {x: r.left + 8, y: r.top + 8};
})()`);
const beforePan = await transform();
await mouse('mouseMoved', empty.x, empty.y, {buttons: 0});
await mouse('mousePressed', empty.x, empty.y, {buttons: 1});
await mouse('mouseMoved', empty.x + 40, empty.y + 30, {buttons: 1});
await mouse('mouseMoved', empty.x + 90, empty.y + 70, {buttons: 1});
await mouse('mouseReleased', empty.x + 90, empty.y + 70, {buttons: 0});
await sleep(400);
const afterPan = await transform();

// --- настоящее колесо (зум) ---
const beforeWheel = await transform();
await mouse('mouseWheel', node.x, node.y, {
  button: 'none', buttons: 0, deltaX: 0, deltaY: -120,
});
await sleep(300);
const afterWheel = await transform();

const report = await evaluate(`JSON.stringify({
  nodes: document.querySelectorAll('.node').length,
  edges: document.querySelectorAll('.edge').length,
  tabs: Array.from(document.querySelectorAll('.tab')).map((t) => t.textContent),
  activeTab: document.querySelector('.tab.is-active').textContent,
  disabledTabs: document.querySelectorAll('.tab.is-disabled').length,
  panelTitle: document.querySelector('.panel-title').textContent,
})`);

console.log('REPORT', report);
console.log('CLICK', JSON.stringify({
  clickTarget: clickTarget,
  panelTitle: panelTitle,
  transformUnchangedByClick: before === afterClick,
}));
console.log('GESTURES', JSON.stringify({
  panChanged: beforePan !== afterPan,
  wheelChanged: beforeWheel !== afterWheel,
}));

// --- поиск: находим «Сустатов Григорий Васильевич» ---
const search = await searchAndPick('Сустатов Григорий Васильевич');

// --- фильтры не перестраивают раскладку (только приглушают узлы) ---
const nodesBefore = await evaluate('document.querySelectorAll(".node").length');
await evaluate(`(() => {
  const years = document.querySelectorAll('.filter-year');
  years[0].value = '1600';
  years[0].dispatchEvent(new Event('input', {bubbles: true}));
  years[1].value = '1700';
  years[1].dispatchEvent(new Event('input', {bubbles: true}));
})()`);
await sleep(150);
const filtered = JSON.parse(await evaluate(`JSON.stringify({
  nodes: document.querySelectorAll('.node').length,
  dimmed: document.querySelectorAll('.node.dimmed').length,
})`));
await evaluate('document.querySelector(".filters .button").click()');
await sleep(150);
const afterReset = await evaluate(
    'document.querySelectorAll(".node.dimmed").length');

// --- переполнение карточек на длинном имени (фокус на «Королёва») ---
const longFocus = await searchAndPick('Королёва');
const overflowLong = await overflowScan();

console.log('SEARCH', JSON.stringify(search));
console.log('FILTER', JSON.stringify({
  nodesBefore: nodesBefore,
  nodesAfter: filtered.nodes,
  dimmed: filtered.dimmed,
  dimmedAfterReset: afterReset,
}));
console.log('LONGFOCUS', JSON.stringify(longFocus));
console.log('OVERFLOW', JSON.stringify({
  start: JSON.parse(overflowStart),
  long: JSON.parse(overflowLong),
}));
console.log('ERRORS', JSON.stringify({errors, consoleErrors}));

ws.close();
chrome.kill('SIGKILL');
