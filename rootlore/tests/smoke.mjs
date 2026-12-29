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

// --- настоящий клик по узлу фокуса (Сывель Савелий) ---
const node = await evaluate(`(() => {
  const all = Array.from(document.querySelectorAll('.node'));
  const el = all.find((n) => n.textContent.includes('Сывель Савелий')) ||
    all[0];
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

// --- печать: диалог A0/A1, печатный лист со всеми узлами и связями ---
const printDialog = JSON.parse(await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('.toolbar-actions .button'))
    .find((b) => b.textContent.trim() === 'Печать');
  if (btn) btn.click();
  const box = document.querySelector('.print-dialog');
  return JSON.stringify({
    opened: !!box,
    text: box ? box.textContent : '',
    checked: box ? (box.querySelector('input[value="A0"]:checked') ||
      box.querySelector('input[value="A1"]:checked') || {}).value : null,
    previewSheets: document.querySelectorAll(
      '.print-preview .print-sheet').length,
    previewNodes: document.querySelectorAll(
      '.print-preview .print-sheet .node').length,
    previewFrame: !!document.querySelector('.print-preview-frame'),
  });
})()`));
const printA1 = JSON.parse(await evaluate(`(() => {
  const opt = document.querySelector(
    '.print-dialog input[name="print-format"][value="A1"]');
  if (opt) { opt.click(); }
  const box = document.querySelector('.print-dialog');
  const info = box ? box.querySelector('.print-metrics') : null;
  return JSON.stringify({
    info: info ? info.textContent : '',
    warning: info ? info.classList.contains('is-warning') : false,
    previewNodes: document.querySelectorAll(
      '.print-preview .print-sheet .node').length,
    sheetWidth: (document.querySelector('.print-preview .print-sheet') || {})
      .style ? document.querySelector('.print-preview .print-sheet')
        .style.width : null,
  });
})()`));
const printed = JSON.parse(await evaluate(`(() => {
  window.__printed = null;
  window.print = () => {
    const root = document.getElementById('print-root');
    const sheet = root ? root.querySelector('.print-sheet') : null;
    const view = root ? root.querySelector('.print-viewport') : null;
    const style = document.getElementById('print-page-style');
    window.__printed = JSON.stringify({
      nodes: root ? root.querySelectorAll('.node').length : 0,
      edges: root ? root.querySelectorAll('.edge').length : 0,
      sheetWidth: sheet ? sheet.style.width : null,
      sheetHeight: sheet ? sheet.style.height : null,
      transform: view ? view.style.transform : null,
      pageRule: style ? style.textContent : null,
      emblem: root ? root.querySelectorAll('.print-emblem').length : 0,
      frame: root ? root.querySelectorAll('.print-frame').length : 0,
      posterTitle: root && root.querySelector('.print-poster-title') ?
        root.querySelector('.print-poster-title').textContent : '',
      gens: root ? root.querySelectorAll('.print-gen').length : 0,
      foot: root && root.querySelector('.print-foot') ?
        root.querySelector('.print-foot').textContent : '',
    });
  };
  const a0 = document.querySelector(
    '.print-dialog input[name="print-format"][value="A0"]');
  if (a0) a0.click();
  const btn = Array.from(document.querySelectorAll('.print-dialog .button'))
    .find((b) => b.textContent.includes('Печать'));
  if (btn) btn.click();
  return window.__printed || 'null';
})()`));
await sleep(450);
const printedClean = await evaluate(
    'document.getElementById("print-root") === null && ' +
    'document.getElementById("print-page-style") === null');
const printA4 = JSON.parse(await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('.toolbar-actions .button'))
    .find((b) => b.textContent.trim() === 'Печать');
  if (btn) btn.click();
  const opt = document.querySelector(
    '.print-dialog input[name="print-format"][value="A4"]');
  if (opt) opt.click();
  const box = document.querySelector('.print-dialog');
  const info = box ? box.querySelector('.print-metrics') : null;
  const note = box ? box.querySelector('.print-preview-note') : null;
  const out = {
    formats: Array.from(document.querySelectorAll('.print-option'))
      .map((l) => l.textContent),
    info: info ? info.textContent : '',
    note: note ? note.textContent : '',
    tiles: document.querySelectorAll('.print-preview-tile').length,
    gridV: document.querySelectorAll('.print-preview-grid-v').length,
    gridH: document.querySelectorAll('.print-preview-grid-h').length,
    previewNodes: document.querySelectorAll(
      '.print-preview .print-sheet .node').length,
  };
  const cancel = Array.from(document.querySelectorAll('.print-dialog .button'))
    .find((b) => b.textContent.includes('Отмена'));
  if (cancel) cancel.click();
  return JSON.stringify(out);
})()`));
console.log('PRINT', JSON.stringify({
  dialog: printDialog,
  a1: printA1,
  printed: printed,
  clean: printedClean,
  a4: printA4,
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

/**
 * Кладёт в страницу хелпер для поиска кнопки по тексту.
 * @return {Promise<void>}
 */
async function pageHelpers() {
  await evaluate(`(() => {
    window.__byText = (text) => Array.from(
      document.querySelectorAll('.toolbar-actions .button'))
      .find((b) => b.textContent.includes(text));
    window.__rect = (el) => {
      const r = el.getBoundingClientRect();
      return {x: r.left + r.width / 2, y: r.top + r.height / 2};
    };
  })()`);
}

/**
 * Кликает элемент, найденный по тексту, настоящей мышью.
 * @param {string} text подстрока текста кнопки
 * @return {Promise<void>}
 */
async function clickText(text) {
  const at = await evaluate(
      `window.__rect(window.__byText(${JSON.stringify(text)}))`);
  await mouse('mouseMoved', at.x, at.y, {buttons: 0});
  await mouse('mousePressed', at.x, at.y, {buttons: 1});
  await mouse('mouseReleased', at.x, at.y, {buttons: 0});
  await sleep(220);
}

/**
 * Отправляет нажатие клавиши через CDP.
 * @param {string} key значение клавиши
 * @param {number} code виртуальный код клавиши
 * @param {string=} domCode код клавиши
 * @return {Promise<void>}
 */
async function press(key, code, domCode) {
  const base = {key: key, code: domCode || key, windowsVirtualKeyCode: code,
    nativeVirtualKeyCode: code};
  await send('Input.dispatchKeyEvent', Object.assign({type: 'keyDown'}, base));
  await send('Input.dispatchKeyEvent', Object.assign({type: 'keyUp'}, base));
  await sleep(120);
}

await pageHelpers();

// --- тёмная тема: переключение и сохранение в адресе ---
await clickText('Светлая тема');
const theme = JSON.parse(await evaluate(`JSON.stringify({
  attr: document.documentElement.dataset.theme,
  hash: location.hash,
  label: window.__byText('тема').textContent,
})`));

// --- модалка статистики: роль, фокус, Escape, возврат фокуса ---
await clickText('Статистика');
const modal = JSON.parse(await evaluate(`(() => {
  const box = document.querySelector('.report');
  return JSON.stringify({
    role: box.getAttribute('role'),
    ariaModal: box.getAttribute('aria-modal'),
    focusInside: box.contains(document.activeElement),
  });
})()`));
await press('Escape', 27);
const modalClosed = JSON.parse(await evaluate(`JSON.stringify({
  backdrop: document.querySelector('.report-backdrop') !== null,
  focusBack: document.activeElement === window.__byText('Статистика'),
})`));

// --- клавиатура: пан, зум, поиск, закрытие панели ---
const beforeArrow = await transform();
await press('ArrowLeft', 37, 'ArrowLeft');
const arrowPanned = beforeArrow !== await transform();
const beforePlus = await transform();
await press('+', 187, 'Equal');
const plusZoomed = beforePlus !== await transform();
await press('/', 191, 'Slash');
const searchFocused = await evaluate(
    'document.activeElement === document.querySelector(".search")');
await evaluate('document.activeElement.blur()');
await press('Escape', 27);
const panelClosed = await evaluate(
    'document.querySelector(".panel-note") !== null');

// --- режим «Радиальная»: «разрядка» отключена ---
const radial = JSON.parse(await evaluate(`(() => {
  const select = document.querySelector('.layout-mode');
  select.value = 'radial';
  select.dispatchEvent(new Event('change', {bubbles: true}));
  return JSON.stringify({
    spreadDisabled: document.querySelector('.layout-spread').disabled,
    linkDisabled: document.querySelector('.layout-link').disabled,
    mode: select.value,
  });
})()`));

// --- состояние из адреса: перезагрузка восстанавливает тему и вид ---
const currentHash = await evaluate('location.hash');
const restoreUrl = URL_FILE + '?p11=1#view=fan&theme=dark&public=1';
await send('Page.navigate', {url: restoreUrl});
await sleep(2200);
const restore = JSON.parse(await evaluate(`JSON.stringify({
  theme: document.documentElement.dataset.theme,
  activeTab: document.querySelector('.tab.is-active').textContent,
  publicOn: document.querySelector('.toolbar-actions .button.is-active') ?
    document.querySelector('.toolbar-actions .button.is-active')
      .textContent : '',
  maskedNodes: document.querySelectorAll('.node').length,
  aliveNodes: Array.from(document.querySelectorAll('.node-years'))
    .filter((el) => el.textContent.includes('жив')).length,
})`));

console.log('THEME', JSON.stringify(theme));
console.log('MODAL', JSON.stringify({open: modal, closed: modalClosed}));
console.log('KEYBOARD', JSON.stringify({arrowPanned: arrowPanned,
  plusZoomed: plusZoomed, searchFocused: searchFocused,
  panelClosed: panelClosed}));
console.log('RADIAL', JSON.stringify(radial));

// В «Родословной» публичного режима у живых узлов подпись «жив».
await evaluate(`(() => {
  Array.from(document.querySelectorAll('.tab'))
    .find((t) => t.textContent.includes('Родословная')).click();
})()`);
await sleep(300);
const aliveInAncestry = await evaluate(
    `Array.from(document.querySelectorAll('.node-years'))
      .filter((el) => el.textContent.includes('жив')).length`);
console.log('RESTORE', JSON.stringify(Object.assign(restore,
    {aliveInAncestry: aliveInAncestry})));
console.log('PREVHASH', JSON.stringify(currentHash));
console.log('ERRORS2', JSON.stringify({errors, consoleErrors}));

/**
 * Переключает вид по подписи вкладки и возвращает счётчики сцены.
 * @param {string} title подпись вкладки
 * @return {Promise<Object>} {clicked, activeTab, nodes, edges}
 */
async function openView(title) {
  const clicked = await evaluate(`(() => {
    const tab = Array.from(document.querySelectorAll('.tab'))
      .find((t) => t.textContent.includes(${JSON.stringify(title)}));
    if (!tab) {
      return false;
    }
    tab.click();
    return true;
  })()`);
  await sleep(350);
  const info = JSON.parse(await evaluate(`JSON.stringify({
    activeTab: document.querySelector('.tab.is-active').textContent,
    nodes: document.querySelectorAll('.node').length,
    edges: document.querySelectorAll('.edge').length,
    sectors: document.querySelectorAll('.fan-node').length,
  })`));
  return Object.assign({clicked: clicked}, info);
}

// --- семь видов дают узлы/связи там, где их ждут ---
const VIEWS = [
  {title: 'Родословная', nodes: true, edges: true},
  {title: 'Часы', nodes: true, edges: true},
  {title: 'Веер', nodes: true, edges: false, sectors: true},
  {title: 'Потомки', nodes: true, edges: true},
  {title: 'Роспись', nodes: true, edges: false},
  {title: 'Таймлайн', nodes: true, edges: false},
  {title: 'Связь', nodes: false, edges: false},
];
const viewResults = [];
for (const view of VIEWS) {
  viewResults.push(Object.assign({title: view.title},
      await openView(view.title)));
}
console.log('VIEWS', JSON.stringify(viewResults));

// --- «Сбросить всё»: из другого вида с фильтром — к полному дереву ---
// Публичный режим скрывает годы, поэтому сначала выключаем маскировку.
await evaluate(`(() => {
  const btn = Array.from(document.querySelectorAll('.button'))
    .find((b) => b.textContent.includes('Публичный режим'));
  if (btn && btn.getAttribute('aria-pressed') === 'true') {
    btn.click();
  }
})()`);
await openView('Потомки');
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
await sleep(350);
const fullReset = JSON.parse(await evaluate(`JSON.stringify({
  activeTab: document.querySelector('.tab.is-active').textContent,
  dimmed: document.querySelectorAll('.node.dimmed').length,
  yearFrom: document.querySelectorAll('.filter-year')[0].value,
  alive: document.querySelector('.filter-alive input').checked,
  slice: document.querySelector('.slice-toggle').checked,
})`));
console.log('RESET', JSON.stringify({before: resetBefore, after: fullReset}));

// --- само-проверка: регресс должен валить смоук, а не молчать ---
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

VIEWS.forEach((view, index) => {
  const info = viewResults[index] || {};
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

const scene = JSON.parse(report);
check(scene.nodes > 0, 'стартовая сцена: нет узлов');
check(scene.edges > 0, 'стартовая сцена: нет связей');
check(scene.activeTab === 'Родословная', 'стартовая вкладка не «Родословная»');
check(scene.disabledTabs === 0, 'есть отключённые вкладки видов');
check(scene.panelTitle === 'Сывель Савелий',
    'панель персоны: неверный заголовок в стартовой сцене');
check(clickTarget && String(clickTarget).includes('node'),
    'клик по узлу: цель события не узел (' + clickTarget + ')');
check(before === afterClick, 'клик по узлу сдвинул камеру');
check(beforePan !== afterPan, 'перетаскивание не сдвинуло сцену');
check(beforeWheel !== afterWheel, 'колесо не изменило масштаб');
check(printDialog.opened === true, 'печать: диалог не открылся');
check(String(printDialog.text).includes('A0') &&
    String(printDialog.text).includes('A1'), 'печать: нет выбора A0/A1');
check(printDialog.checked === 'A0',
    'печать: для большого дерева не выбран A0');
check(printDialog.previewSheets === 1 && printDialog.previewFrame === true,
    'печать: в диалоге нет предпросмотра листа');
check(printDialog.previewNodes === 75,
    'печать: в предпросмотре не все персоны');
check(printA1.warning === true,
    'печать: на A1 нет предупреждения о мелком тексте');
check(printA1.previewNodes > 0,
    'печать: предпросмотр не обновился для A1');
check(printA4.formats.some((f) => String(f).includes('A4')),
    'печать: нет варианта A4');
check(String(printA4.info).includes('листов') &&
    String(printA4.info).includes('перекрытие'),
'печать: для A4 не показана мозаика и перекрытие');
check(String(printA4.info).includes('100%') &&
    String(printA4.info).includes('колонтитулов'),
'печать: нет подсказки для печати A4');
check(printA4.tiles === 10 && printA4.gridV === 4 && printA4.gridH === 1,
    'печать: сетка листов A4 в предпросмотре неверная');
check(printA4.previewNodes === 75,
    'печать: в предпросмотре A4 не все персоны');
check(printed && printed.nodes > 0, 'печать: на листе нет персон');
check(printed && printed.edges > 0, 'печать: на листе нет связей');
check(printed && String(printed.pageRule).includes('size: 1189mm 841mm'),
    'печать: не задан размер A0 альбомный');
check(printed && String(printed.transform).includes('scale('),
    'печать: сцена не отмасштабирована');
check(printed.emblem === 1, 'печать: на листе нет эмблемы');
check(printed.frame === 1, 'печать: на листе нет рамки');
check(printed.posterTitle === 'РОДОСЛОВНОЕ ДРЕВО',
    'печать: неверный заголовок постера');
check(printed.gens > 1, 'печать: нет номеров поколений');
check(String(printed.foot).includes('формат A0'),
    'печать: нет подписи формата внизу');
check(printedClean === true, 'печать: временный лист не убран');
check(search.hits > 0, 'поиск «Сустатов Григорий Васильевич»: нет совпадений');
check(String(search.title).includes('Сустатов'),
    'поиск: панель открыла не ту персону (' + search.title + ')');
check(nodesBefore === filtered.nodes,
    'фильтры перестроили раскладку (число узлов изменилось)');
check(filtered.dimmed > 0, 'фильтр по годам никого не приглушил');
check(afterReset === 0, 'сброс фильтров не снял приглушение');
check(resetBefore > 0, '«Сбросить всё»: фильтр не приглушил узлы');
check(fullReset.activeTab === 'Родословная',
    '«Сбросить всё»: не вернулся вид «Родословная»');
check(fullReset.dimmed === 0, '«Сбросить всё»: осталось приглушение');
check(fullReset.yearFrom === '' && !fullReset.alive && !fullReset.slice,
    '«Сбросить всё»: фильтры не очищены');
check(longFocus.hits > 0, 'поиск «Королёва»: нет совпадений');
check(JSON.parse(overflowStart).bad.length === 0,
    'стартовая раскладка: содержимое карточек вылезает');
check(JSON.parse(overflowLong).bad.length === 0,
    'длинное имя: содержимое карточек вылезает');
check(theme.attr === 'dark', 'тёмная тема не включилась');
check(modal.role === 'dialog' && modal.ariaModal === 'true',
    'модалка статистики: нет role/aria-modal');
check(modal.focusInside === true, 'модалка статистики: фокус не внутри');
check(modalClosed.backdrop === false, 'модалка не закрылась по Escape');
check(modalClosed.focusBack === true, 'после Escape фокус не вернулся');
check(arrowPanned, 'стрелка не сдвинула сцену');
check(plusZoomed, 'клавиша «+» не изменила масштаб');
check(searchFocused, '«/» не перевела фокус в поиск');
check(panelClosed, 'Escape не закрыл карточку персоны');
check(radial.spreadDisabled === true,
    'радиальный режим: «разрядка» должна быть выключена');
check(radial.mode === 'radial', 'режим раскладки не переключился');
check(restore.theme === 'dark', 'восстановление: тема не вернулась');
check(restore.activeTab === 'Веер', 'восстановление: вид не вернулся');
check(String(restore.publicOn).includes('Публичный режим'),
    'восстановление: публичный режим не вернулся');
check(restore.maskedNodes > 0, 'восстановление: сцена пуста');
check(aliveInAncestry > 0,
    'публичный режим: в «Родословной» у живых нет подписи «жив»');

if (failures.length > 0) {
  console.error('\nСМОУК ПРОВАЛЕН: ' + failures.length + ' проверок');
  for (const failure of failures) {
    console.error('  ✗ ' + failure);
  }
  process.exitCode = 1;
} else {
  console.log('СМОУК ПРОЙДЕН: все проверки выполнены');
}

ws.close();
chrome.kill('SIGKILL');
