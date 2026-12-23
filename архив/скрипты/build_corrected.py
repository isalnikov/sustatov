#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Строит исправленный датасет дерева Сустатовых из mp.world-экспорта (mpworld_tree.json)
и применяет правки из ВГД-сверки. Выход:
  tree_corrected.json   — структурированные persons/families
  Древо_Сустатовы_ИСПРАВЛЕННЫЙ.ged
  presentation/data.js  (данные для презентации)
"""
import json, re, os, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
SRC  = os.path.join(HERE, 'mpworld_tree.json')

raw = json.load(open(SRC, encoding='utf-8'))
people_raw = raw['people']   # gid -> {name, datesText}
fam_raw    = raw['fam']      # list of {t, ...}

# ---------- 1. Персоны: разбор имени и дат ----------
def parse_dates(txt):
    txt = (txt or '').strip()
    if not txt: return (None, None)
    txt = txt.replace('???', '').replace('—', '|')
    parts = [p.strip() for p in txt.split('|') if p.strip() and p.strip() != '-']
    if len(parts) >= 2: return (parts[0], parts[1])
    if len(parts) == 1: return (parts[0], None)
    return (None, None)

SURN_RE = re.compile(r'^[А-ЯЁ][а-яё]+(ов|ев|ин|ын|ой|ая|ий|ская|цкий|ко)$', re.U)
def split_name(full):
    full = full.strip()
    if not full: return ('','','')
    toks = full.split()
    surn = ''
    if toks and SURN_RE.match(toks[0].replace('/','')):
        surn = toks[0].replace('/','')
        toks = toks[1:]
    given = ' '.join(toks)
    return surn, given, full

people = {}
for gid, p in people_raw.items():
    b, d = parse_dates(p.get('datesText'))
    surn, given, full = split_name(p['name'])
    people[gid] = {'id': gid, 'name': full, 'surn': surn, 'given': given,
                   'birth': b, 'death': d, 'note': '', 'source': ''}

# ---------- 2. Связи из fam ----------
parents = {}          # gid -> (father, mother) (None возможно)
children = {}         # gid -> [child gid]
spouse_pairs = []     # list of (a,b)
for f in fam_raw:
    if f['t'] == 'c':
        dad, mom, kids = f.get('f'), f.get('m'), f.get('k', [])
        if dad and mom: spouse_pairs.append((dad, mom))
        for k in kids:
            parents[k] = (dad, mom)
            children.setdefault(dad, []).append(k)
            if mom: children.setdefault(mom, []).append(k)
    elif f['t'] == 'u':
        dad, kids = f.get('f'), f.get('k', [])
        for k in kids:
            parents[k] = (dad, None)
            children.setdefault(dad, []).append(k)
    elif f['t'] == 'm':
        spouse_pairs.append((f.get('a'), f.get('b')))

# make sure every person key exists
for gid in people: parents.setdefault(gid, (None, None))

# ---------- 3. Правки по существующим персонам (ключ = текущее имя в mp.world) ----------
def find(name):
    for gid, p in people.items():
        if p['name'] == name: return gid
    return None

FIX = {
 # имя-в-mp.world : dict(правки)
 'Иван Андреевич':            {'birth': '1783', 'note': 'РС 1811: 29 л.; РС 1816: 33 г.; РС 1834: "33 / умер в 1833". Год смерти 1833 подтверждён.',
                               'source': 'ЦАНО ф.60 оп.239А д.463(1811), д.599(1816), д.1099(1834); ВГД тема 86148 стр.15'},
 'Сустатов Степан Степанович':{'birth': '1854', 'note': 'РС 1858 (солдатская): "Степана Васильевича жена Анна Тимофеевна 30; их сын Степан Степанович — 4 года".',
                               'source': 'ЦАНО ф.60 оп.233 д.1970; ВГД 86148 стр.15'},
 'Сустатов Пётр Никитич':     {'birth': '1736', 'note': 'РС 1748: 8 л.; РС 1763: 27; РС 1782: 45. †1819.',
                               'source': 'РГАДА ф.350 оп.2 д.114(1748), д.147(1763); ЦАНО ф.60 оп.239а д.15(1782)'},
 'Сустатов Степан Васильевич':{'death': None, 'note': 'Правка: смерть 1879 не подтверждена источниками (жив в 1858 и 1866 — "билетный солдат").',
                               'source': 'ВГД 86148'},
 'Сустатова (Королёва) Парасковой/Прасковьей Фёдоровна':
                              {'name': 'Сустатова (Королёва) Параскева Фёдоровна',
                               'note': 'Род. 12.10.1890 у Фёдора Сидоровича Королёва и Анны Ильиничны. Брак с Василием Ивановичем 30.06.1908 (17 л.).',
                               'source': 'Метрика рожд. 12.10.1890 и брака 30.06.1908, ЦАНО ф.570 оп.10; ВГД 86148'},
 'Королёв Фёдор':             {'name': 'Королёв Фёдор Сидорович', 'birth': '1867',
                               'note': 'Сын Королёва Сидора Никифоровича. Брак 08.11.1885 с Рыбаковой Анной Ильиничной. Рождение 1866–68 в приходских метриках утрачено — искать в консисторских.',
                               'source': 'Метрика брака 08.11.1885; ВГД, личное сообщение Rurikid'},
 'Рыбакова Анна Ильинична':   {'birth': '1869', 'note': 'Дочь Рыбакова Ильи Анисимовича из д. Большие Лихачи. Брак 08.11.1885.',
                               'source': 'Метрика 08.11.1885; ВГД, личное сообщение Rurikid'},
 'Муянов Матвей Тихонович':   {'birth': '1828', 'note': 'Жена — Матрона Степановна. Дочь Анна Матвеевна род. 24.11.1866.',
                               'source': 'Метрика рожд. 24.11.1866; ВГД 86148'},
}
# применяем правки (ключ — имя персоны в mp.world)
for key, ch in list(FIX.items()):
    gid = find(key)
    if not gid:
        continue
    for field, val in ch.items():
        people[gid][field] = val

# Спец. правки по gid (надёжнее)
g = find('Сустатов Никита Иванович')
if g: people[g].update(note='РС 1744/1748 (РГАДА ф.350 оп.2 д.114): прибыл из дворцовой деревни Сыресевы; Никита Иванов 29, сын Пётр 8. РС 1763 (д.147): 48. †1773 (РС 1782).',
                        source='РГАДА ф.350 оп.2 д.114, д.147; ЦАНО ф.60 оп.239а д.15; ВГД 86148')
g = find('Сустатов Пётр Никитич')
if g: people[g].update(note=people[g].get('note','') + ' В 1776 г. — прошение крестьянина Петра Никитина д. Камкиной о постройке церкви.',
                        source='ГАВО ф.556 оп.4 д.254 (1776); ВГД 86148')
g = find('Авдотья Васильевна')
if g: people[g].update(death=None, note='РС 1763: 50 л. ("старинная той деревни"); РС 1782: 69 л., вдова. Умерла после 1782 г.',
                        source='РС 1763 д.147; РС 1782 ЦАНО ф.60 оп.239а д.15')
g = find('Иван/эрз Сустат Савельевич')
if g: people[g].update(note='РС 1719 д. Сыресево: новокрещен Иван Савельев 85 л. (возраст завышен), сын Никита 5. Умер после 1719 г.',
                        source='РГАДА (РС 1719 д. Сыресево); ВГД 86148')

# ---------- 4. Новые персоны ----------
NEW = []  # (id, name, sex, birth, death, note, source)
def add(id_, name, sex, birth='', death='', note='', source=''):
    surn, given, full = split_name(name)
    people[id_] = {'id': id_, 'name': name, 'surn': surn, 'given': given,
                   'birth': birth or None, 'death': death or None, 'note': note, 'source': source,
                   'sex': sex}
    parents[id_] = (None, None)
    NEW.append(id_)
    return id_

add('N1','Королёв Сидор Никифорович','M','','','Отец Фёдора Сидоровича Королёва.','Метрика брака 08.11.1885; ВГД, личное сообщение Rurikid')
add('N2','Рыбаков Илья Анисимович','M','','','Крестьянин д. Большие Лихачи. Отец Анны Ильиничны.','Метрика брака 08.11.1885; ВГД, личное сообщение Rurikid')
add('N3','Матрона Степановна','F','','','Жена Муянова Матвея Тихоновича; мать Анны Матвеевны.','Метрика рожд. 24.11.1866; ВГД, личное сообщение Rurikid')
add('N4','Тимофей Логинович','M','','','Рекрут. Отец Анны Тимофеевны (жены Степана Васильевича).','Метрика брака 09.11.1845; ВГД, личное сообщение Rurikid')
add('N5','Федосья Никитична','F','1753','','Дочь Никиты Ивановича. РС 1763: 10 л.; РС 1782: 29, выдана замуж в с. Ивановское.','РС 1763 д.147; РС 1782 ЦАНО ф.60 оп.239а д.15; ВГД 86148')
add('N6','Чернышева Татьяна Петровна','F','1870','','2-я жена Ивана Стефановича Сустатова (брак 09.04.1895). Дочь Петра Ивановича.','Метрика брака 09.04.1895; ВГД 86148')
add('N7','Мавра','F','1787','','Жена Ивана Андреевича. РС 1816: 29 л.','РС 1816 ЦАНО ф.60 оп.239А д.599; ВГД 86148')
add('N8','Варвара Ивановна','F','1804','','Дочь Ивана Андреевича. РС 1816: 12 л.','РС 1816; ВГД 86148')
add('N9','Анисья Ивановна','F','1810','','Дочь Ивана Андреевича. РС 1816: 6 л.','РС 1816; ВГД 86148')
add('N10','Варвара','F','1780','','Жена Льва Андреевича. РС 1816: 36 л.','РС 1816; ВГД 86148')
add('N11','Иван Львович','M','1798','','Сын Льва Андреевича. РС 1816: 18 л.','РС 1816; ВГД 86148')
add('N12','Акулина Львовна','F','1804','','Дочь Льва Андреевича. РС 1816: 12 л.','РС 1816; ВГД 86148')
add('N13','Афимья Львовна','F','1809','','Дочь Льва Андреевича. РС 1816: 7 л.','РС 1816; ВГД 86148')
add('N14','Авдотья Львовна','F','1812','','Дочь Льва Андреевича. РС 1816: 4 г.','РС 1816; ВГД 86148')
add('N15','Прасковья Львовна','F','1816','','Дочь Льва Андреевича. РС 1816: 1 мес.','РС 1816; ВГД 86148')
add('N16','Мавра Кондратьевна','F','1816','','Дочь Кондратия Андреевича. РС 1816: 1/2 года.','РС 1816; ВГД 86148')
add('N17','Арина Ильинична','F','1806','','Жена Акима Васильевича. РС 1851: 44 г.','РС 1851 ЦАНО ф.60 оп.239А д.1601; ВГД 86148')
add('N18','Степан Акимович','M','1832','','Сын Акима Васильевича. РС 1851: 18 л.','РС 1851; ВГД 86148')
add('N19','Никита Акимович','M','1855','','Сын Акима Васильевича. РС 1851: 3 г. (1855 г.р.).','РС 1851; ВГД 86148')
add('N20','Мария Степановна','F','1860','','Дочь Степана Васильевича. Брак ~1877 с Костиным Семёном Васильевичем (17 л.).','Метрики, ВГД 86148 стр.17')
add('N21','Александра Степановна','F','1869','','Дочь Степана Васильевича. Брак 1886 с Рябовым Степаном Степановичем (17 л.).','Метрики, ВГД 86148 стр.17')
add('N22','Екатерина Степановна','F','1871','','Дочь Степана Степановича. Брак ~1888 с Александром Фёдоровичем Сустатовым (17 л.).','Метрики, ВГД 86148 стр.17')

# ---------- 5. Новые связи ----------
def link_child(child_id, father_id, mother_id=None):
    parents[child_id] = (father_id, mother_id)
    children.setdefault(father_id, []).append(child_id)
    if mother_id: children.setdefault(mother_id, []).append(child_id)

G = lambda nm: find(nm)
# Королёвы/Рыбаковы
kor_fedor = G('Королёв Фёдор Сидорович') or G('Королёв Фёдор')
ryb_anna  = G('Рыбакова Анна Ильинична')
if kor_fedor: link_child(kor_fedor, 'N1')
if ryb_anna:  link_child(ryb_anna, 'N2')
if kor_fedor and ryb_anna: spouse_pairs.append((kor_fedor, ryb_anna))
# Муяновы
muyan = G('Муянов Матвей Тихонович')
if muyan: spouse_pairs.append((muyan, 'N3'))
# Анна Тимофеевна -> Тимофей Логинович
anna_tim = G('Анна Тимофеевна')
if anna_tim: link_child(anna_tim, 'N4')
# Федосья Никитична -> Никита
nikita = G('Сустатов Никита Иванович')
if nikita: link_child('N5', nikita, G('Авдотья Васильевна'))
# Иван Андреевич
ivan_and = G('Иван Андреевич')
if ivan_and:
    spouse_pairs.append((ivan_and, 'N7'))
    for c in ('N8','N9'): link_child(c, ivan_and, 'N7')
# Лев
lev = G('Лев')
if lev:
    spouse_pairs.append((lev, 'N10'))
    for c in ('N11','N12','N13','N14','N15'): link_child(c, lev, 'N10')
# Кондратий
kondr = G('Сустатов Кондратий Андреевич')
if kondr: link_child('N16', kondr)
# Аким
akim = G('Аким')
if akim:
    spouse_pairs.append((akim, 'N17'))
    for c in ('N18','N19'): link_child(c, akim, 'N17')
# Степан Васильевич
stepan_v = G('Сустатов Степан Васильевич')
if stepan_v:
    for c in ('N20','N21'): link_child(c, stepan_v, G('Анна Тимофеевна'))
# Степан Степанович
stepan_s = G('Сустатов Степан Степанович')
if stepan_s: link_child('N22', stepan_s)
    # также добавить отца Степана Васильевича
if stepan_s and stepan_v: parents[stepan_s] = (stepan_v, G('Анна Тимофеевна'))
# Иван Стефанович + 2-я жена
ivan_st = G('Сустатов Иван Стефанович') or G('Иван Стефанович')
if ivan_st: spouse_pairs.append((ivan_st, 'N6'))

# ---------- 5b. Дедупликация ----------
igar_owner = G('Сустатов Игорь Григорьевич')
igar_dup = G('Сальников Игорь Григорьевич')
if igar_owner and igar_dup:
    def R(x): return igar_owner if x == igar_dup else x
    for k, (f, m) in list(parents.items()):
        parents[k] = (R(f), R(m))
    for k in list(children):
        children[k] = [R(c) for c in children[k]]
        if not children[k]: children.pop(k, None)
    spouse_pairs[:] = [(R(a), R(b)) for (a, b) in spouse_pairs]
    people.pop(igar_dup, None); parents.pop(igar_dup, None)

# ---------- 6. Сборка семей ----------
marriage_dates = {
 frozenset((G('Сустатов Иван Стефанович'), G('Сустатова (Муянова) Анна Матвеевна'))): '09.11.1883',
 frozenset((G('Сустатов Иван Стефанович'), 'N6')): '09.04.1895',
 frozenset((G('Сустатов Василий Иванович'), G('Сустатова (Королёва) Параскева Фёдоровна'))): '30.06.1908',
 frozenset((G('Сустатов Кондратий Андреевич'), None)): '08.11.1807',
 frozenset((G('Сустатов Степан Васильевич'), G('Анна Тимофеевна'))): '09.11.1845',
 frozenset((kor_fedor, ryb_anna)): '08.11.1885',
}
marriage_dates = {k: v for k, v in marriage_dates.items() if None not in k}

def make_pairs():
    pairs = {}
    for a, b in spouse_pairs:
        if not a or not b: continue
        key = tuple(sorted([a, b]))
        pairs[key] = (a, b)
    for cid, (f, m) in parents.items():
        if f and m:
            pairs[tuple(sorted([f, m]))] = (f, m)
    return pairs

pairs = make_pairs()
# карта: персона -> супруг(а) (первый брак; для привязки детей с одним родителем)
spouseOf = {}
for (a, b) in pairs.values():
    spouseOf.setdefault(a, b)
    spouseOf.setdefault(b, a)

families = []
pair_index = {}
for key, (a, b) in pairs.items():
    fam = {'h': a, 'w': b, 'ch': [], 'mdate': marriage_dates.get(frozenset((a, b)), '')}
    families.append(fam); pair_index[key] = fam

def family_for_child(cid):
    f, m = parents.get(cid, (None, None))
    if f and m and tuple(sorted([f, m])) in pair_index:
        return pair_index[tuple(sorted([f, m]))]
    # один родитель известен — привязать к семье с его супругом, если есть
    p = f or m
    if p and p in spouseOf:
        key = tuple(sorted([p, spouseOf[p]]))
        if key in pair_index: return pair_index[key]
    return None

for cid in people:
    fam = family_for_child(cid)
    if fam is not None:
        fam['ch'].append(cid)
    else:
        f, m = parents.get(cid, (None, None))
        if f or m:
            nf = {'h': f, 'w': m, 'ch': [cid], 'mdate': ''}
            families.append(nf); pair_index[tuple(sorted([x for x in (f,m) if x]))] = nf

# сортировка детей по дате рождения + удаление пустых семей без супругов-связи
def bkey(x): return people[x].get('birth') or '9999'
clean = []
for fam in families:
    fam['ch'] = sorted(set(fam['ch']), key=bkey)
    if fam['h'] and fam['w']:
        clean.append(fam)
    elif fam['ch']:
        clean.append(fam)
families = clean
# страховка: убрать ссылки на удалённых персон
families = [f for f in families
            if (not f['h'] or f['h'] in people) and (not f['w'] or f['w'] in people)]
for f in families:
    f['ch'] = [c for c in f['ch'] if c in people]

def name_of(gid): return people[gid]['name'] if gid in people else '?'

# ---------- 7. Экспорт ----------
for idx, fam in enumerate(families, 1):
    fam['gid'] = f'F{idx}'
out = {
 'persons': [{**people[g], 'parents': [x for x in parents[g] if x]} for g in people],
 'families': families,
}
json.dump(out, open(os.path.join(HERE,'tree_corrected.json'),'w',encoding='utf-8'),
          ensure_ascii=False, indent=1)

# --- GEDCOM ---
def gdate(d):
    if not d: return None
    d = str(d).strip()
    m = re.match(r'^(\d{1,2})\.(\d{1,2})\.(\d{4})$', d)
    if m: return f"{int(m.group(1))} {['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][int(m.group(2))-1]} {m.group(3)}"
    return d

gid_map = {}
lines = []
lines.append('0 HEAD')
lines.append('1 SOUR MP World (corrected)')
lines.append('1 DATE ' + datetime.date.today().strftime('%d %b %Y').upper())
lines.append('1 GEDC')
lines.append('2 VERS 5.5.1')
lines.append('2 FORM LINEAGE-LINKED')
lines.append('1 CHAR UTF-8')
i = 0
for gid in people:
    i += 1; gid_map[gid] = f'I{i}'
for idx, fam in enumerate(families, 1):
    fam['gid'] = f'F{idx}'
# FAMC/FAMS
famc = {gid: None for gid in people}
fams = {gid: [] for gid in people}
for fam in families:
    if fam['w']: fams[fam['w']].append(fam['gid'])
    if fam['h']: fams[fam['h']].append(fam['gid'])
    for c in fam['ch']:
        famc[c] = fam['gid']
for gid, p in people.items():
    lines.append(f'0 @{gid_map[gid]}@ INDI')
    if fams[gid]:
        for f in fams[gid]: lines.append(f'1 FAMS @{f}@')
    if famc[gid]: lines.append(f'1 FAMC @{famc[gid]}@')
    nm = p['name']
    lines.append(f'1 NAME {nm}')
    if p.get('given'): lines.append(f'2 GIVN {p["given"]}')
    if p.get('surn'):  lines.append(f'2 SURN {p["surn"]}')
    lines.append(f'1 SEX {p.get("sex") or ("F" if re.search(r"(овна|евна|ична|а$)", p.get("given","")) else "M")}')
    b = gdate(p.get('birth'))
    if b:
        lines.append('1 BIRT'); lines.append(f'2 DATE {b}')
    d = gdate(p.get('death'))
    if d:
        lines.append('1 DEAT'); lines.append(f'2 DATE {d}')
    if p.get('note'):
        lines.append(f'1 NOTE {p["note"]}')
    if p.get('source'):
        lines.append(f'1 SOUR {p["source"]}')
for fam in families:
    lines.append(f'0 @{fam["gid"]}@ FAM')
    if fam['h']: lines.append(f'1 HUSB @{gid_map[fam["h"]]}@')
    if fam['w']: lines.append(f'1 WIFE @{gid_map[fam["w"]]}@')
    for c in fam['ch']: lines.append(f'1 CHIL @{gid_map[c]}@')
    md = gdate(fam.get('mdate'))
    if md:
        lines.append('1 MARR'); lines.append(f'2 DATE {md}')
lines.append('0 TRLR')
ged = '\n'.join(lines) + '\n'
open(os.path.join(HERE,'Древо_Сустатовы_ИСПРАВЛЕННЫЙ.ged'),'w',encoding='utf-8').write(ged)

# --- data.js для презентации ---
pers_js = [{'id': gid_map[g], 'name': people[g]['name'],
            'birth': people[g].get('birth') or '', 'death': people[g].get('death') or '',
            'sex': people[g].get('sex') or '',
            'note': people[g].get('note',''), 'source': people[g].get('source',''),
            'parents': [gid_map[x] for x in parents[g] if x],
            'fams': fams[g]} for g in people]
fam_js = [{'id': f['gid'], 'h': gid_map.get(f['h']) if f['h'] else None,
           'w': gid_map.get(f['w']) if f['w'] else None,
           'ch': [gid_map[c] for c in f['ch']], 'mdate': f.get('mdate','')} for f in families]
os.makedirs(os.path.join(HERE,'presentation'), exist_ok=True)
with open(os.path.join(HERE,'presentation','data.js'),'w',encoding='utf-8') as fh:
    fh.write('window.TREE_DATA = ' + json.dumps({'persons': pers_js, 'families': fam_js}, ensure_ascii=False) + ';\n')

print('persons', len(people), 'families', len(families), 'new', len(NEW))
# показать спорную линию
for nm in ['Иван Савельевич','Никита Иванович /Сустатов/','Сустатов Пётр Никитич',
           'Сустатов Андрей Петрович','Сустатов Василий Андреевич','Сустатов Степан Васильевич',
           'Сустатов Иван Стефанович','Сустатов Василий Иванович','Сустатов Григорий Васильевич']:
    g = find(nm) or G(nm)
    if g: print(' -', people[g]['name'], people[g]['birth'], '—', people[g].get('death'))
