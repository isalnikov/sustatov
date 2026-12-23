/* Род Сустатовых — интерактивная одностраничная родословная.
   Чистый JavaScript без внешних библиотек. Данные берутся из window.TREE_DATA (data.js). */
(function () {
  'use strict';

  var DATA = window.TREE_DATA || { persons: [], families: [] };
  var P = DATA.persons || [];
  var F = DATA.families || [];

  /* ---------- Индексы ---------- */
  var byId = {};
  P.forEach(function (p) { byId[p.id] = p; });

  var famById = {};
  F.forEach(function (f) { famById[f.id] = f; });

  // Дети — только по полю parents (тот, кто указан родителем ребёнка).
  var childIndex = {};
  P.forEach(function (p) {
    (p.parents || []).forEach(function (pid) {
      if (!childIndex[pid]) childIndex[pid] = [];
      childIndex[pid].push(p.id);
    });
  });

  /* ---------- Утилиты ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }

  function pName(p) { return (p && p.name) ? p.name : 'Без имени'; }

  function parseYear(s) {
    var m = String(s == null ? '' : s).match(/\d{4}/);
    return m ? parseInt(m[0], 10) : null;
  }

  function yearsLabel(p) {
    var b = (p.birth || '').trim();
    var d = (p.death || '').trim();
    if (!b && !d) return 'даты неизвестны';
    if (b && d) return b + ' – ' + d;
    if (b) return 'род. ' + b;
    return 'ум. ' + d;
  }

  function shortYears(p) {
    var b = parseYear(p.birth);
    var d = parseYear(p.death);
    if (!b && !d) return 'даты неизвестны';
    return (b || '?') + '–' + (d || '…');
  }

  function childrenOf(id) { return (childIndex[id] || []).slice(); }

  function spousesOf(p) {
    var res = [];
    (p.fams || []).forEach(function (fid) {
      var f = famById[fid];
      if (!f) return;
      var other = f.h === p.id ? f.w : (f.w === p.id ? f.h : null);
      res.push({ fam: f, spouseId: other });
    });
    return res;
  }

  function hasSource(p) { return !!(p.source && String(p.source).trim()); }

  /* ---------- Статусы ---------- */
  // «Подтверждено» — в данных указан архивный источник. Иначе — «гипотеза».
  function statusOf(p) { return hasSource(p) ? 'confirmed' : 'hypothesis'; }
  function badge(p) {
    return statusOf(p) === 'confirmed'
      ? '<span class="tag tag-ok">✅ подтверждено</span>'
      : '<span class="tag tag-hyp">❓ гипотеза</span>';
  }

  /* ---------- Прямая линия ---------- */
  var DIRECT_SPEC = [
    'Григорий Васильевич Сустатов (1954)',
    'Василий Григорьевич Сустатов (1930)',
    'Григорий Васильевич Сустатов (1912)',
    'Василий Иванович Сустатов (1890)',
    'Иван Стефанович Сустатов (1866)',
    'Степан Васильевич Сустатов (1827)',
    'Василий Андреевич Сустатов (1792)',
    'Андрей Петрович Сустатов (1761)',
    'Пётр Никитич Сустатов (1736)',
    'Никита Иванович Сустатов (1714)',
    'Иван/эрз Сустат Савельевич (1660)'
  ];

  function findDirect(spec) {
    var m = spec.match(/^(.*?)\s*\((\d{4})\)\s*$/);
    var label = m ? m[1] : spec;
    var year = m ? m[2] : '';
    var tokens = norm(label).split(' ').filter(Boolean);
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      var n = norm(pName(p));
      var okTokens = tokens.every(function (t) { return n.indexOf(t) !== -1; });
      var okYear = !year || String(p.birth || '').indexOf(year) !== -1;
      if (okTokens && okYear) return p;
    }
    return null;
  }

  var DIRECT_IDS = [];
  DIRECT_SPEC.forEach(function (spec) {
    var p = findDirect(spec);
    if (p && DIRECT_IDS.indexOf(p.id) === -1) DIRECT_IDS.push(p.id);
  });
  var DIRECT_SET = {};
  DIRECT_IDS.forEach(function (id) { DIRECT_SET[id] = true; });

  function isDirect(id) { return !!DIRECT_SET[id]; }

  /* ---------- Поколения ---------- */
  var gen = {};
  (function computeGenerations() {
    var roots = P.filter(function (p) { return !p.parents || p.parents.length === 0; });
    roots.forEach(function (p) { gen[p.id] = 0; });
    var frontier = roots.map(function (p) { return p.id; });
    var guard = 0;
    while (frontier.length && guard < P.length + 5) {
      guard++;
      var next = [];
      frontier.forEach(function (id) {
        childrenOf(id).forEach(function (cid) {
          var g = (gen[id] || 0) + 1;
          if (gen[cid] === undefined) { gen[cid] = g; next.push(cid); }
          else if (g > gen[cid]) { gen[cid] = g; next.push(cid); }
        });
      });
      frontier = next;
    }
    P.forEach(function (p) { if (gen[p.id] === undefined) gen[p.id] = 0; });
  })();

  function generationCount() {
    var max = 0;
    P.forEach(function (p) { if (gen[p.id] > max) max = gen[p.id]; });
    return max + 1;
  }

  /* ---------- Источники ---------- */
  var SOURCES = [
    {
      title: 'РГАДА — Российский государственный архив древних актов (Москва)',
      items: [
        'РС 1719 д. Сыресево; РС 1744/1748 д. Камкина — ф. 350, оп. 2, д. 114, лл. 1262–1267',
        'РС 1763 д. Камкина — ф. 350, оп. 2, д. 147'
      ]
    },
    {
      title: 'ЦАНО — Центральный архив Нижегородской области',
      items: [
        'РС 1782 д. Камкина — ф. 60, оп. 239а, д. 15',
        'РС 1811 — ф. 60, оп. 239а, д. 463; РС 1816 — д. 599; РС 1834 — д. 1099; РС 1851 — д. 1601',
        'РС 1858: крестьяне — ф. 60, оп. 233, д. 1969; солдаты — д. 1970',
        'Метрики с. Кошелихи 1855–1918 — ф. 570, оп. 10, д. 142–148',
        'Писцовая книга 1678 (бортные знамёна) — ф. 2013, оп. 602а, д. 22, 37'
      ]
    },
    {
      title: 'ГАНО г. Арзамас — Государственный архив Нижегородской области',
      items: [
        'Метрики с. Павловского 1802–1860 — ф. 127, оп. 1, д. 1–37'
      ]
    },
    {
      title: 'ГАВО г. Владимир — Государственный архив Владимирской области',
      items: [
        'Дело о постройке церкви (прошение Петра Никитина), 1776 — ф. 556, оп. 4, д. 254'
      ]
    },
    {
      title: 'Всероссийское генеалогическое древо (ВГД) и переписка',
      items: [
        'Тема ВГД «Кошелиха (Камкина Мордовская)» — https://forum.vgd.ru/2339/86148/',
        'Личная переписка с модератором Rurikid (ВГД, 2–9.09.2026)'
      ]
    }
  ];

  /* ================= РЕНДЕР ================= */

  function personLink(id) {
    var p = byId[id];
    if (!p) return '<span class="muted">—</span>';
    return '<a href="#" class="plink' + (isDirect(id) ? ' direct' : '') + '" data-person="' + id + '">' +
      esc(pName(p)) + '</a>';
  }

  function linkify(text) {
    return esc(text).replace(/(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener">$1</a>');
  }

  /* ----- Обзор ----- */
  function renderOverview() {
    var confirmed = P.filter(hasSource).length;
    var hypo = P.length - confirmed;
    var cards = [
      { n: P.length, l: 'персон' },
      { n: F.length, l: 'семей' },
      { n: generationCount(), l: 'поколений' },
      { n: confirmed, l: 'подтверждено', cls: 'is-ok' },
      { n: hypo, l: 'гипотез', cls: 'is-hyp' }
    ];
    $('#overviewCards').innerHTML = cards.map(function (c) {
      return '<div class="card ' + (c.cls || '') + '"><div class="num">' + c.n +
        '</div><div class="lbl">' + esc(c.l) + '</div></div>';
    }).join('');

    var directCount = DIRECT_IDS.length;
    var founder = null, earliest = null;
    P.forEach(function (p) {
      var y = parseYear(p.birth);
      if (y === null) return;
      if (!earliest || y < earliest.y) earliest = { y: y, p: p };
    });
    founder = byId['I1'] || earliest && earliest.p;

    var intro = '';
    intro += '<p>Сводка собрана по материалам ревизских сказок (РС), приходских метрик, писцовой книги и архивных дел. ' +
      'Прямая линия Сустатовых прослежена непрерывно от Григория Васильевича Сустатова (1954) вверх до Ивана/эрз Сустата Савельевича (1660) — это ' +
      directCount + ' персон в ' + directCount + ' поколениях подряд.</p>';
    if (founder) {
      intro += '<p>Ранние записи рода восходят к персоне <strong>' + esc(pName(founder)) + '</strong>' +
        (founder.birth ? ' (' + esc(founder.birth) + ')' : '') + '; всего в базе ' + P.length +
        ' персон и ' + F.length + ' брачных союзов, охватывающих ' + generationCount() + ' поколений.</p>';
    }
    intro += '<p>Каждой персоне присвоен статус. <span class="tag tag-ok">✅ подтверждено</span> — в данных указан архивный источник. ' +
      '<span class="tag tag-hyp">❓ гипотеза</span> — источник не указан, сведения требуют проверки. ' +
      'Персоны прямой линии дополнительно отмечены знаком <span class="tag tag-direct">★ прямая линия</span>.</p>';
    $('#overviewIntro').innerHTML = intro;

    // Колонка «подтверждено» — персоны прямой линии с источником.
    var confDirect = DIRECT_IDS.map(function (id) { return byId[id]; }).filter(function (p) { return p && hasSource(p); });
    var confHtml;
    if (confDirect.length) {
      confHtml = '<p class="small muted">Прямая линия, звенья которой опираются на указанный источник (' + confDirect.length + '):</p><ul>' +
        confDirect.map(function (p) {
          return '<li>' + personLink(p.id) + ' <span class="muted">' + esc(yearsLabel(p)) + '</span>' +
            '<span class="src-snip">' + esc(p.source) + '</span></li>';
        }).join('') + '</ul>';
    } else {
      confHtml = '<p class="muted">Прямых персон с явно указанным источником нет.</p>';
    }
    $('#overviewConfirmed').innerHTML = confHtml;

    // Колонка «гипотеза» — звенья прямой линии без источника.
    var hypDirect = DIRECT_IDS.map(function (id) { return byId[id]; }).filter(function (p) { return p && !hasSource(p); });
    var hypHtml = '';
    if (hypDirect.length) {
      hypHtml += '<p class="small muted">Звенья прямой линии без указанного источника (' + hypDirect.length + '):</p><ul>' +
        hypDirect.map(function (p) {
          return '<li>' + personLink(p.id) + ' <span class="muted">' + esc(yearsLabel(p)) + '</span></li>';
        }).join('') + '</ul>';
    }
    hypHtml += '<p class="small muted" style="margin-top:10px">Всего записей без источника в базе: ' + hypo +
      '. Это персоны, для которых связь восстановлена по косвенным данным и нуждается в документальном подтверждении.</p>';
    $('#overviewHypo').innerHTML = hypHtml;
  }

  /* ----- Прямая линия ----- */
  function renderDirect() {
    var lead = $('#directLead');
    if (lead) {
      lead.textContent = 'Прямые предки — ' + DIRECT_IDS.length +
        ' персон. Нажмите на карточку, чтобы открыть подробности (примечание, источник, родители, супруги, дети).';
    }
    var host = $('#directLine');
    if (!host) return;
    var html = DIRECT_IDS.map(function (id, i) {
      var p = byId[id];
      if (!p) return '';
      var st = statusOf(p);
      var src = p.source ? p.source : (p.note ? p.note : 'источник не указан');
      return '<div class="dp-card ' + st + '" data-person="' + id + '" tabindex="0" role="button" ' +
        'aria-label="' + esc(pName(p)) + '">' +
        '<div class="dp-idx">' + (i + 1) + '</div>' +
        '<div class="dp-body">' +
          '<div class="dp-name">' + esc(pName(p)) + '</div>' +
          '<div class="dp-years">' + esc(yearsLabel(p)) + ' · поколение ' + (gen[id] + 1) + '</div>' +
          '<div class="dp-src">' + esc(src) + '</div>' +
        '</div>' +
        '<div class="dp-status">' + badge(p) + '</div>' +
      '</div>';
    }).join('');
    host.innerHTML = html;
  }

  /* ----- Дерево ----- */
  function renderTreeNode(pid, visited) {
    var p = byId[pid];
    if (!p) return '';
    if (visited[pid]) {
      return '<li class="tree-ref"><span data-person="' + pid + '">' + esc(pName(p)) +
        '</span> — смотрите выше в древе</li>';
    }
    visited[pid] = true;

    var kids = childrenOf(pid).filter(function (k) { return byId[k]; });
    var cls = ['tnode'];
    cls.push(statusOf(p) === 'confirmed' ? 'ok' : 'hyp');
    if (isDirect(pid)) cls.push('direct');

    var inner = '<div class="' + cls.join(' ') + '" data-person="' + pid + '" tabindex="0" role="button">' +
      '<span class="tn-name">' + esc(pName(p)) + '</span>' +
      '<span class="tn-years">' + esc(shortYears(p)) + '</span>' +
      (isDirect(pid) ? '<span class="tn-star">★</span>' : '') +
      '<span class="muted" style="font-size:.8rem">' + (statusOf(p) === 'confirmed' ? '✅' : '❓') + '</span>' +
    '</div>';

    var li = '<li>';
    if (kids.length) {
      li += '<div class="tree-row">' +
        '<button type="button" class="toggle-kids" aria-label="Свернуть/раскрыть ветку">–</button>' +
        inner + '</div>';
      li += '<ul>' + kids.map(function (k) { return renderTreeNode(k, visited); }).join('') + '</ul>';
    } else {
      li += '<div class="tree-row">' + inner + '</div>';
    }
    li += '</li>';
    return li;
  }

  function renderTree() {
    var host = $('#treeRoot');
    if (!host) return;
    // Корни: персоны без родителей, у которых есть дети. Плюс основатель.
    var roots = P.filter(function (p) {
      var noParents = !p.parents || p.parents.length === 0;
      return noParents && (childrenOf(p.id).length > 0 || p.id === 'I1');
    });
    roots.sort(function (a, b) {
      if (a.id === 'I1') return -1;
      if (b.id === 'I1') return 1;
      var ya = parseYear(a.birth), yb = parseYear(b.birth);
      return ((ya || 9999) - (yb || 9999)) || pName(a).localeCompare(pName(b), 'ru');
    });

    if (!roots.length) { host.innerHTML = '<p class="muted">Нет данных для построения дерева.</p>'; return; }

    var visited = {};
    var html = '<ul class="tree">' + roots.map(function (r) {
      return renderTreeNode(r.id, visited);
    }).join('') + '</ul>';
    host.innerHTML = html;
  }

  /* ----- Люди ----- */
  function surnameOf(p) {
    var n = pName(p).split(' ')[0] || '';
    return n.replace(/\(.*/, '').trim();
  }

  function populateSurnames() {
    var sel = $('#pSurname');
    if (!sel) return;
    var set = {};
    P.forEach(function (p) { set[surnameOf(p)] = true; });
    var list = Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'ru'); });
    sel.innerHTML = '<option value="">Все фамилии</option>' + list.map(function (s) {
      return '<option value="' + esc(s) + '">' + esc(s) + '</option>';
    }).join('');
  }

  function renderPeople() {
    var body = $('#peopleBody');
    if (!body) return;

    var q = norm(($('#pSearch') || {}).value || '');
    var sur = ($('#pSurname') || {}).value || '';
    var fromRaw = ($('#pYearFrom') || {}).value || '';
    var toRaw = ($('#pYearTo') || {}).value || '';
    var from = fromRaw ? parseInt(fromRaw, 10) : NaN;
    var to = toRaw ? parseInt(toRaw, 10) : NaN;

    var list = P.filter(function (p) {
      if (q && norm(pName(p)).indexOf(q) === -1) return false;
      if (sur && surnameOf(p) !== sur) return false;
      var y = parseYear(p.birth);
      if (!isNaN(from) && (y === null || y < from)) return false;
      if (!isNaN(to) && (y === null || y > to)) return false;
      return true;
    });

    list.sort(function (a, b) {
      var ya = parseYear(a.birth), yb = parseYear(b.birth);
      if (ya !== yb) return (ya === null ? 99999 : ya) - (yb === null ? 99999 : yb);
      return pName(a).localeCompare(pName(b), 'ru');
    });

    body.innerHTML = list.map(function (p) {
      return '<tr class="' + (isDirect(p.id) ? 'direct' : '') + '" data-person="' + p.id + '">' +
        '<td>' + (isDirect(p.id) ? '<span class="star">★</span>' : '') + esc(pName(p)) + '</td>' +
        '<td>' + esc(yearsLabel(p)) + '</td>' +
        '<td>' + (gen[p.id] + 1) + '</td>' +
        '<td>' + badge(p) + '</td>' +
      '</tr>';
    }).join('') || '<tr><td colspan="4" class="muted">Ничего не найдено.</td></tr>';

    var count = $('#peopleCount');
    if (count) count.textContent = 'Показано ' + list.length + ' из ' + P.length + ' персон.';
  }

  /* ----- Хронология ----- */
  function buildEvents() {
    var events = [];
    P.forEach(function (p) {
      var y = parseYear(p.birth);
      if (y) events.push({ y: y, type: 'birth', ids: [p.id], who: pName(p) });
      var dy = parseYear(p.death);
      if (dy) events.push({ y: dy, type: 'death', ids: [p.id], who: pName(p) });
    });
    F.forEach(function (f) {
      var y = parseYear(f.mdate);
      if (!y) return;
      var ids = [f.h, f.w].filter(function (x) { return x && byId[x]; });
      events.push({ y: y, type: 'marr', ids: ids, date: f.mdate });
    });
    events.sort(function (a, b) {
      if (a.y !== b.y) return a.y - b.y;
      var order = { birth: 0, marr: 1, death: 2 };
      return order[a.type] - order[b.type];
    });
    return events;
  }

  var TYPE_LABEL = { birth: 'рождение', marr: 'брак', death: 'смерть' };

  function renderChronology() {
    var host = $('#timeline');
    if (!host) return;
    var events = buildEvents();
    var summary = $('#chronoSummary');
    if (summary) {
      summary.textContent = 'Всего событий: ' + events.length + ' (' +
        events.filter(function (e) { return e.type === 'birth'; }).length + ' рождений, ' +
        events.filter(function (e) { return e.type === 'marr'; }).length + ' браков, ' +
        events.filter(function (e) { return e.type === 'death'; }).length + ' смертей).';
    }

    var groups = {};
    var years = [];
    events.forEach(function (e) {
      if (!groups[e.y]) { groups[e.y] = []; years.push(e.y); }
      groups[e.y].push(e);
    });
    years.sort(function (a, b) { return a - b; });

    host.innerHTML = years.map(function (y) {
      var items = groups[y].map(function (e) {
        var kind = '<span class="tl-kind ' + e.type + '">' + TYPE_LABEL[e.type] + '</span>';
        var who;
        if (e.type === 'marr') {
          var names = e.ids.map(personLink).join(' <span class="muted">⚭</span> ');
          who = (names || '<span class="muted">супруги не указаны</span>') +
            (e.date ? ' <span class="muted">(' + esc(e.date) + ')</span>' : '');
        } else {
          who = e.ids.map(personLink).join(', ');
        }
        return '<div class="tl-ev ' + e.type + '">' + kind + who + '</div>';
      }).join('');
      return '<div class="tl-group"><div class="tl-year">' + y + '</div>' +
        '<div class="tl-events">' + items + '</div></div>';
    }).join('') || '<p class="muted">Нет датированных событий.</p>';
  }

  /* ----- Источники ----- */
  function renderSources() {
    var host = $('#sourcesRoot');
    if (!host) return;
    host.innerHTML = SOURCES.map(function (g) {
      return '<div class="src-group"><h3>' + esc(g.title) + '</h3>' +
        g.items.map(function (it) {
          return '<div class="src-item">' + linkify(it) + '</div>';
        }).join('') + '</div>';
    }).join('');
  }

  /* ----- Карточка персоны (панель) ----- */
  function section(title, inner) {
    return '<div class="panel-sec"><h4>' + title + '</h4>' + inner + '</div>';
  }

  function openPerson(id) {
    var p = byId[id];
    if (!p) return;
    var panel = $('#panel');
    var overlay = $('#overlay');
    var parts = [];

    parts.push('<div class="panel-head"><div><h2>' + esc(pName(p)) + '</h2>' +
      '<div class="panel-years">' + esc(yearsLabel(p)) + '</div></div>' +
      '<button type="button" class="panel-close" id="panelClose" aria-label="Закрыть">×</button></div>');

    parts.push('<div class="panel-badges">' + badge(p) +
      (isDirect(id) ? '<span class="tag tag-direct">★ прямая линия</span>' : '') +
      '<span class="tag tag-gen">поколение ' + (gen[id] + 1) + '</span></div>');

    parts.push(section('Примечание', p.note ? '<p>' + esc(p.note) + '</p>' : '<p class="muted">нет</p>'));
    parts.push(section('Источник', p.source ? '<p>' + linkify(p.source) + '</p>' : '<p class="muted">не указан</p>'));

    var parents = (p.parents || []).map(personLink);
    parts.push(section('Родители', parents.length
      ? '<ul class="rel">' + parents.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'
      : '<p class="muted">не указаны</p>'));

    var sp = spousesOf(p);
    if (sp.length) {
      var li = sp.map(function (s) {
        var name = s.spouseId ? personLink(s.spouseId) : '<span class="muted">не указан(а)</span>';
        var md = s.fam.mdate ? '<span class="muted">брак ' + esc(s.fam.mdate) + '</span>' : '';
        return '<li>' + name + md + '</li>';
      }).join('');
      parts.push(section('Супруги', '<ul class="rel">' + li + '</ul>'));
    } else {
      parts.push(section('Супруги', '<p class="muted">не указаны</p>'));
    }

    var kids = childrenOf(id).filter(function (k) { return byId[k]; });
    parts.push(section('Дети', kids.length
      ? '<ul class="rel">' + kids.map(function (k) { return '<li>' + personLink(k) + '</li>'; }).join('') + '</ul>'
      : '<p class="muted">нет данных</p>'));

    panel.innerHTML = parts.join('');
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    overlay.classList.add('open');
    panel.scrollTop = 0;
  }

  function closePanel() {
    var panel = $('#panel');
    var overlay = $('#overlay');
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    if (!$('#sideNav').classList.contains('open')) overlay.classList.remove('open');
  }

  /* ----- Навигация ----- */
  function switchView(name) {
    $$('.view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + name);
    });
    $$('.side-nav button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === name);
    });
    closeNav();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openNav() {
    $('#sideNav').classList.add('open');
    $('#overlay').classList.add('open');
    $('#navToggle').setAttribute('aria-expanded', 'true');
  }
  function closeNav() {
    $('#sideNav').classList.remove('open');
    $('#navToggle').setAttribute('aria-expanded', 'false');
    if (!$('#panel').classList.contains('open')) $('#overlay').classList.remove('open');
  }

  /* ----- Обработчики ----- */
  function bind() {
    document.addEventListener('click', function (e) {
      var navBtn = e.target.closest('[data-view]');
      if (navBtn) { switchView(navBtn.getAttribute('data-view')); return; }

      var toggle = e.target.closest('.toggle-kids');
      if (toggle) {
        e.stopPropagation();
        var row = toggle.closest('.tree-row');
        var li = row && row.parentNode;
        if (li) {
          var collapsed = li.classList.toggle('tree-collapsed');
          toggle.textContent = collapsed ? '+' : '–';
        }
        return;
      }

      var person = e.target.closest('[data-person]');
      if (person) { e.preventDefault(); openPerson(person.getAttribute('data-person')); return; }

      if (e.target.id === 'panelClose') { closePanel(); return; }

      if (e.target.id === 'overlay') {
        if ($('#sideNav').classList.contains('open')) closeNav();
        else closePanel();
        return;
      }

      if (e.target.closest('#navToggle')) {
        if ($('#sideNav').classList.contains('open')) closeNav(); else openNav();
        return;
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if ($('#sideNav').classList.contains('open')) closeNav();
        else closePanel();
      }
    });

    // Enter/Space на карточках с ролью button.
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var el = document.activeElement;
      if (el && el.hasAttribute && el.hasAttribute('data-person') && el.getAttribute('role') === 'button') {
        e.preventDefault();
        openPerson(el.getAttribute('data-person'));
      }
    });

    var search = $('#pSearch');
    if (search) search.addEventListener('input', renderPeople);
    var sur = $('#pSurname');
    if (sur) sur.addEventListener('change', renderPeople);
    var yf = $('#pYearFrom'); if (yf) yf.addEventListener('input', renderPeople);
    var yt = $('#pYearTo'); if (yt) yt.addEventListener('input', renderPeople);
    var reset = $('#pReset');
    if (reset) reset.addEventListener('click', function () {
      if (search) search.value = '';
      if (sur) sur.value = '';
      if (yf) yf.value = '';
      if (yt) yt.value = '';
      renderPeople();
    });

    var ex = $('#treeExpand');
    if (ex) ex.addEventListener('click', function () {
      $$('#treeRoot li.tree-collapsed').forEach(function (li) { li.classList.remove('tree-collapsed'); });
      $$('#treeRoot .toggle-kids').forEach(function (b) { b.textContent = '–'; });
    });
    var col = $('#treeCollapse');
    if (col) col.addEventListener('click', function () {
      $$('#treeRoot ul.tree > li').forEach(function (li) { li.classList.add('tree-collapsed'); });
      $$('#treeRoot .toggle-kids').forEach(function (b) { b.textContent = '+'; });
    });
  }

  /* ----- Инициализация ----- */
  function init() {
    renderOverview();
    renderDirect();
    renderTree();
    populateSurnames();
    renderPeople();
    renderChronology();
    renderSources();
    bind();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
