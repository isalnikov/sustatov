#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка «исправленного» древа Сустатовых напрямую из свежего экспорта mp.world (GEDCOM).

Источник: tree/export.ged (209 персон, 78 семей).
Выход:
  tree/tree_corrected.json              — структурированные persons/families
  tree/sustatov.ged — нормализованный GEDCOM (читаемые имена, примечания)
  tree/presentation/data.js             — данные для презентации
  tree/presentation/index.html          — обновляется инлайн-блок window.TREE_DATA
"""
import json, re, os, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
SRC  = os.path.join(HERE, 'export.ged')

raw = open(SRC, encoding='utf-8').read().splitlines()

# ---------- разбор GEDCOM на записи ----------
records = []
cur = None
for ln in raw:
    if ln.startswith('0 '):
        if cur: records.append(cur)
        cur = [ln]
    elif cur is not None:
        cur.append(ln)
if cur: records.append(cur)

def split3(ln):
    p = ln.split(' ', 2)
    lvl = int(p[0]) if p and p[0].isdigit() else None
    tag = p[1] if len(p) > 1 else ''
    rest = p[2] if len(p) > 2 else ''
    return lvl, tag, rest

# ---------- индивидуальные ----------
persons = []          # порядок как в файле
xref2n = {}           # GEDCOM xref -> внутренний id (I1..)
by_xref = {}

for rec in records:
    m = re.match(r'0 @([^@]+)@ INDI', rec[0])
    if not m: continue
    xref = m.group(1)
    p = {'xref': xref, 'name_line': '', 'givn': '', 'surn': '', 'marnm': '',
         'sex': '', 'birt': '', 'deat': '', 'dead': False, 'note': '', 'famc': [], 'fams': []}
    ctx = None
    i = 1
    note_started = False
    while i < len(rec):
        lvl, tag, rest = split3(rec[i])
        v = rest.strip()
        if lvl == 1:
            ctx = tag
            if   tag == 'NAME':  p['name_line'] = v
            elif tag == 'SEX':   p['sex'] = v
            elif tag == 'FAMS':  p['fams'].append(re.sub(r'[^A-Za-z0-9]', '', rest.replace('@', '')))
            elif tag == 'FAMC':  p['famc'].append(re.sub(r'[^A-Za-z0-9]', '', rest.replace('@', '')))
            elif tag == 'NOTE':
                p['note'] = v
                note_started = True
            elif tag == 'BIRT': ctx = 'BIRT'
            elif tag == 'DEAT':
                ctx = 'DEAT'
                # Явный признак смерти: DEAT Y без даты (mp.world is_dead).
                p['dead'] = True
        elif lvl == 2:
            if   tag == 'GIVN':  p['givn'] = v
            elif tag == 'SURN':  p['surn'] = v
            elif tag == '_MARNM':p['marnm'] = v
            elif tag == 'DATE':
                if ctx == 'BIRT': p['birt'] = v
                elif ctx == 'DEAT': p['deat'] = v
            elif tag == 'CONC' and note_started:
                p['note'] += rest  # rest сохраняет ведущий пробел
        i += 1
    # фамилия из NAME /.../, если нет тега SURN
    if not p['surn'] and '/' in p['name_line']:
        seg = p['name_line'].split('/')
        if len(seg) >= 2:
            p['surn'] = seg[1].strip()
    persons.append(p)
    by_xref[xref] = p

# внутренние id
for n, p in enumerate(persons, 1):
    p['nid'] = 'I%d' % n
    xref2n[p['xref']] = p['nid']

# ---------- семьи ----------
families = []
xref2fam = {}
for rec in records:
    m = re.match(r'0 @([^@]+)@ FAM', rec[0])
    if not m: continue
    xref = m.group(1)
    f = {'xref': xref, 'h': None, 'w': None, 'ch': [], 'mdate': ''}
    ctx = None
    for ln in rec[1:]:
        lvl, tag, rest = split3(ln)
        v = rest.strip()
        if lvl == 1:
            ctx = tag
            if   tag == 'HUSB': f['h'] = re.sub(r'[^A-Za-z0-9]', '', rest.replace('@', ''))
            elif tag == 'WIFE': f['w'] = re.sub(r'[^A-Za-z0-9]', '', rest.replace('@', ''))
            elif tag == 'CHIL': f['ch'].append(re.sub(r'[^A-Za-z0-9]', '', rest.replace('@', '')))
        elif lvl == 2 and tag == 'DATE' and ctx == 'MARR':
            f['mdate'] = v
    families.append(f)
    xref2fam[xref] = f

# ---------- вывод фамилий (Подпроект 3) ----------
def year_of(d):
    m = re.search(r'(\d{4})', d or '')
    return int(m.group(1)) if m else 9999

PRE_YEAR = 1700  # до этого фамилий не присваиваем (анахронизм)

def fem(s):
    s = (s or '').strip()
    if not s: return s
    if s.endswith(('ов', 'ев', 'ин', 'ын')): return s + 'а'
    if s.endswith(('ий', 'ой')): return s[:-2] + 'ая'
    return s

def fam_name(px):
    p = by_xref.get(px)
    if not p: return ''
    return (p['marnm'] or p['surn'] or '').strip()

father_of, spouses = {}, {}
for f in families:
    for c in f['ch']:
        if f['h']: father_of[c] = f['h']
    if f['h'] and f['w']:
        spouses.setdefault(f['h'], []).append(f['w'])
        spouses.setdefault(f['w'], []).append(f['h'])

derived, presurname = [], []

def pre_surname(p):
    y = year_of(p['birt'])
    return y != 9999 and y <= PRE_YEAR

for p in persons:
    if pre_surname(p) and not (p['surn'] or p['marnm']).strip():
        if 'Фамилия не присваивалась' not in p['note']:
            p['note'] = ((p['note'] + ' | ') if p['note'].strip() else '') + \
                'Фамилия не присваивалась — до распространения фамилий (до ~1700 г.).'
        presurname.append(p)

changed, guard = True, 0
while changed and guard < 10:
    changed, guard = False, guard + 1
    for p in persons:
        if (p['surn'] or p['marnm']).strip() or pre_surname(p):
            continue
        pre = p['name_line'].split('/', 1)[0].strip() or p['name_line']
        fth = father_of.get(p['xref'])
        fname = fam_name(fth) if fth else ''
        hus = next((fam_name(sp) for sp in spouses.get(p['xref'], []) if fam_name(sp)), '')
        new_s, new_m = '', ''
        if p['sex'] == 'F' and hus:
            new_m = fem(hus)
            if fname: new_s = fem(fname)
        elif fname:
            new_s = fem(fname) if p['sex'] == 'F' else fname
        else:
            continue
        if not (new_s or new_m):
            continue
        p['surn'], p['marnm'] = new_s, new_m
        if new_m and new_s:
            kind = 'по мужу (девичья — от отца)'
        elif new_m:
            kind = 'по мужу (девичья неизвестна)'
        else:
            kind = 'от отца (девичья)' if p['sex'] == 'F' else 'от отца'
        p['note'] = ((p['note'] + ' | ') if p['note'].strip() else '') + \
            '❗Фамилия выведена логически (' + kind + '); PROBABLE — требует подтверждения.'
        derived.append({'xref': p['xref'], 'name': pre, 'surname': new_m or new_s,
                        'maiden': new_s if new_m else '', 'kind': kind, 'birth': p['birt']})
        changed = True

# ---------- отображаемое имя ----------
def display_name(p):
    np = p['name_line']
    if '/' in np:
        pre = np.split('/', 1)[0].strip()
    else:
        pre = np.strip()
    pre = re.sub(r'\s+', ' ', pre).strip()
    surn = p['surn'].strip()
    marnm = p['marnm'].strip()
    if marnm:
        return f"{marnm} ({surn}) {pre}".strip() if surn else f"{marnm} {pre}".strip()
    if surn:
        return f"{surn} {pre}".strip()
    return pre

# ---------- GEDCOM-дата → DD.MM.YYYY ----------
MON = {'JAN':1,'FEB':2,'MAR':3,'APR':4,'MAY':5,'JUN':6,'JUL':7,'AUG':8,'SEP':9,'OCT':10,'NOV':11,'DEC':12}
def from_gdate(d):
    d = (d or '').strip()
    m = re.match(r'^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})$', d)
    if m and m.group(2) in MON:
        return f"{int(m.group(1)):02d}.{MON[m.group(2)]:02d}.{m.group(3)}"
    # неполная дата GEDCOM вида «APR 1878» (месяц и год)
    m = re.match(r'^([A-Z]{3})\s+(\d{4})$', d)
    if m and m.group(1) in MON:
        return f"{MON[m.group(1)]:02d}.{m.group(2)}"
    return d

# ---------- разделение примечания на текст и источник ----------
SRC_RE = re.compile(
    r'(Источник[а-я]*\s*:?|РГАДА|РГВИА|РГА\s?ВМФ|ЦАНО|ГАСО|ГАУО|ГАВО|ГАНО|ГАРФ|'
    r'ЦГА\s?СПб|ГКУ\s?ЦАНО|ф\.\s?\w|оп\.\s?\d|ВГД|метрик|писцов\w+ книг|https?://)', re.I)

def split_src(n):
    n = (n or '').strip()
    m = SRC_RE.search(n)
    if not m:
        return n, ''
    note = n[:m.start()].strip(' |;,.').strip()
    note = re.sub(r'[Ии]сточник[а-я]*\s*:?\s*$', '', note).strip(' |;,.').strip()
    note = re.sub(r'[\s(,;|:\-—]+$', '', note).strip()
    src = n[m.start():].strip()
    return note, src

# ---------- сборка выходных структур ----------
persons_out = []
for p in persons:
    parents = []
    if p['famc']:
        fam = xref2fam.get(p['famc'][0])
        if fam:
            if fam['h']: parents.append(xref2n.get(fam['h']))
            if fam['w']: parents.append(xref2n.get(fam['w']))
    parents = [x for x in parents if x]
    fams = [ 'F%d' % (families.index(xref2fam[x]) + 1) for x in p['fams'] if x in xref2fam ]
    note_txt, src_txt = split_src(p['note'])
    persons_out.append({
        'id': p['nid'],
        'name': display_name(p),
        'surn': p['surn'].strip(),
        'marnm': p['marnm'].strip(),
        'given': p['name_line'].split('/', 1)[0].strip(),
        'sex': p['sex'],
        'birth': from_gdate(p['birt']),
        'death': from_gdate(p['deat']),
        'dead': bool(p['dead']),
        'note': note_txt,
        'source': src_txt,
        'parents': parents,
        'fams': fams,
        'xref': p['xref'],
    })

families_out = []
for n, f in enumerate(families, 1):
    ch = [xref2n[x] for x in f['ch'] if x in xref2n]
    ch_sorted = sorted(set(ch), key=lambda cid: year_of(next(x['birth'] for x in persons_out if x['id'] == cid)))
    families_out.append({
        'id': 'F%d' % n,
        'h': xref2n.get(f['h']) if f['h'] else None,
        'w': xref2n.get(f['w']) if f['w'] else None,
        'ch': ch_sorted,
        'mdate': f['mdate'],
    })
    # прописать fams персоне, если GEDCOM не дал (на всякий случай)
    for pid in [families_out[-1]['h'], families_out[-1]['w']]:
        if pid:
            pp = next(x for x in persons_out if x['id'] == pid)
            if families_out[-1]['id'] not in pp['fams']:
                pp['fams'].append(families_out[-1]['id'])

# ---------- дедупликация артефактов mp.world ----------
def find_p(name): return next((p for p in persons_out if p['name'] == name), None)

ow, dp = find_p('Сустатов Игорь Григорьевич'), find_p('Сальников Игорь Григорьевич')
if ow and dp and ow['birth'] == dp['birth']:
    for f in families_out:
        if f['h'] == dp['id']: f['h'] = ow['id']
        if f['w'] == dp['id']: f['w'] = ow['id']
        f['ch'] = [ow['id'] if c == dp['id'] else c for c in f['ch']]
    ow['parents'] = sorted(set(ow['parents'] + dp['parents']))
    persons_out.remove(dp)

# дедуп одинаковых семей по составу
seen = set(); uniq = []
for f in families_out:
    key = (f['h'], f['w'], tuple(sorted(f['ch'])))
    if key in seen:
        continue
    seen.add(key); uniq.append(f)
families_out = uniq

# убрать одиночные (без супруга) семьи, чьи дети целиком есть в семье того же родителя с супругом
drop = set()
for f in families_out:
    ps = ([f['h']] if f['h'] else []) + ([f['w']] if f['w'] else [])
    if len(ps) != 1 or not f['ch']:
        continue
    par = ps[0]; kids = set(f['ch'])
    others = [g for g in families_out if g is not f and par in (g['h'], g['w']) and g['h'] and g['w']]
    if any(kids <= set(g['ch']) for g in others):
        drop.add(f['id'])
families_out = [f for f in families_out if f['id'] not in drop]

# пересборка fams у персон
for p in persons_out:
    p['fams'] = [f['id'] for f in families_out if f['h'] == p['id'] or f['w'] == p['id']]

# перенумерация I*/F*
idmap = {p['id']: 'I%d' % (i + 1) for i, p in enumerate(persons_out)}
for p in persons_out:
    p['parents'] = [idmap[x] for x in p['parents'] if x in idmap]
famap = {f['id']: 'F%d' % (i + 1) for i, f in enumerate(families_out)}
for p in persons_out:
    p['fams'] = [famap[x] for x in p['fams'] if x in famap]
    p['id'] = idmap[p['id']]
for f in families_out:
    f['h'] = idmap.get(f['h']) if f['h'] else None
    f['w'] = idmap.get(f['w']) if f['w'] else None
    f['ch'] = [idmap[x] for x in f['ch'] if x in idmap]
    f['id'] = famap[f['id']]

# ---------- запись JSON ----------
out = {'persons': persons_out, 'families': families_out}
json.dump(out, open(os.path.join(HERE, 'tree_corrected.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)

# ---------- GEDCOM ----------
def gdate(d):
    if not d: return None
    d = str(d).strip()
    m = re.match(r'^(\d{1,2})[.\s](\d{1,2})[.\s](\d{4})$', d)
    if m:
        mon = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][int(m.group(2))-1]
        return f"{int(m.group(1))} {mon} {m.group(3)}"
    return d

lines = ['0 HEAD', '1 SOUR MP World (corrected)', '1 DATE ' + datetime.date.today().strftime('%d %b %Y').upper(),
         '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8']
for p in persons_out:
    lines.append(f"0 @{p['id']}@ INDI")
    for f in p['fams']: lines.append(f"1 FAMS @{f}@")
    if p['parents']:
        fam = next((x for x in families_out if p['id'] in x['ch']), None)
        if fam: lines.append(f"1 FAMC @{fam['id']}@")
    lines.append(f"1 NAME {p['name']}")
    if p['given']: lines.append(f"2 GIVN {p['given']}")
    if p['surn']:  lines.append(f"2 SURN {p['surn']}")
    if p.get('marnm') and p['marnm'] != p['surn']: lines.append(f"2 _MARNM {p['marnm']}")
    lines.append(f"1 SEX {p['sex'] or ('F' if re.search(r'(овна|евна|ична)$', p['given']) else 'M')}")
    b = gdate(p['birth'])
    if b: lines.append('1 BIRT'); lines.append(f'2 DATE {b}')
    d = gdate(p['death'])
    if d: lines.append('1 DEAT'); lines.append(f'2 DATE {d}')
    elif p.get('dead'): lines.append('1 DEAT Y')
    if p['note']: lines.append(f"1 NOTE {p['note']}")
for f in families_out:
    lines.append(f"0 @{f['id']}@ FAM")
    if f['h']: lines.append(f"1 HUSB @{f['h']}@")
    if f['w']: lines.append(f"1 WIFE @{f['w']}@")
    for c in f['ch']: lines.append(f"1 CHIL @{c}@")
    md = gdate(f['mdate'])
    if md: lines.append('1 MARR'); lines.append(f'2 DATE {md}')
lines.append('0 TRLR')
ged = '\n'.join(lines) + '\n'
open(os.path.join(HERE, 'sustatov.ged'), 'w', encoding='utf-8').write(ged)

# ---------- data.js ----------
def pname(p): return p['name']
pers_js = [{'id': p['id'], 'name': p['name'], 'birth': p['birth'] or '', 'death': p['death'] or '',
            'sex': p['sex'] or '', 'note': p['note'], 'source': p['source'],
            'parents': p['parents'], 'fams': p['fams']} for p in persons_out]
fam_js = [{'id': f['id'], 'h': f['h'], 'w': f['w'], 'ch': f['ch'], 'mdate': f['mdate']} for f in families_out]
data_js = 'window.TREE_DATA = ' + json.dumps({'persons': pers_js, 'families': fam_js}, ensure_ascii=False) + ';\n'
os.makedirs(os.path.join(HERE, 'presentation'), exist_ok=True)
open(os.path.join(HERE, 'presentation', 'data.js'), 'w', encoding='utf-8').write(data_js)

# ---------- инлайн в index.html ----------
idx = os.path.join(HERE, 'presentation', 'index.html')
html = open(idx, encoding='utf-8').read()
new_line = 'window.TREE_DATA = ' + json.dumps({'persons': pers_js, 'families': fam_js}, ensure_ascii=False) + ';'
html2, n = re.subn(r'window\.TREE_DATA = \{.*?\};', new_line, html, count=1, flags=re.S)
if n:
    open(idx, 'w', encoding='utf-8').write(html2)

print('persons', len(persons_out), 'families', len(families_out), 'index.html updated:', bool(n))

# ---------- отчёт по фамилиям ----------
def newid(xref):
    return idmap.get(xref2n.get(xref, ''), xref2n.get(xref, xref))

report = [{'id': newid(d_['xref']), 'name': d_['name'], 'surname': d_['surname'],
           'maiden': d_['maiden'], 'kind': d_['kind'], 'birth': d_['birth'],
           'mpworld_id': d_['xref']} for d_ in derived]
json.dump({'derived': report, 'presurname': [p['xref'] for p in presurname]},
          open(os.path.join(HERE, 'surnames.json'), 'w', encoding='utf-8'),
          ensure_ascii=False, indent=1)

rep_path = os.path.join(os.path.dirname(HERE), 'docs', 'surnames.md')
md = ['# Отчёт: вывод фамилий (Подпроект 3)', '',
      f'> Составлено {datetime.date.today().strftime("%d.%m.%Y")} сборщиком `tree/build.py`.',
      f'> Выведено фамилий: **{len(derived)}**. До-фамильный период (без присвоения): **{len(presurname)}** персон.', '',
      'Правила: дети берут фамилию отца; жёны — фамилию по мужу (+ девичья от отца, если известен);',
      'до ~1700 г. фамилии НЕ присваиваются (анахронизм). Все выведенные фамилии — **PROBABLE**.', '',
      '## Выведенные фамилии', '',
      '| ID | Персона (как было) | Фамилия | Девичья | Как выведена |',
      '|---|---|---|---|---|']
for r in sorted(report, key=lambda x: x['id']):
    md.append(f"| {r['id']} | {r['name']} | {r['surname']} | {r['maiden'] or '—'} | {r['kind']} |")
md += ['', '## До-фамильный период (фамилия не присваивалась)', '',
       '| ID | Персона | Год |', '|---|---|---|']
for p in presurname:
    md.append(f"| {newid(p['xref'])} | {p['name_line'].split('/',1)[0].strip()} | {year_of(p['birt']) if year_of(p['birt'])!=9999 else '—'} |")
md.append('')
os.makedirs(os.path.dirname(rep_path), exist_ok=True)
open(rep_path, 'w', encoding='utf-8').write('\n'.join(md) + '\n')
print('выведено фамилий:', len(derived), '| до-фамильных:', len(presurname), '| отчёт:', rep_path)

for nm in ['Сустатов Никита Иванович', 'Сустатов Пётр Никитич', 'Иван Андреевич', 'Сустатова (Королёва) Параскева Фёдоровна',
           'Сальникова (Ботвинина) Агафья', 'Агафия (Ботвинина)']:
    for p in persons_out:
        if p['name'] == nm:
            print(' -', p['name'], p['birth'], '—', p['death'])
