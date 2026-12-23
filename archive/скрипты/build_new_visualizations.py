#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Генерирует new_tree.html (граф) и isusutov_new.html (SVG-визуализация) по уточнённому древу."""
import json

# ---- данные: id -> person {id,name,dates,cat,father,mother,spouse,note,status}
P = {}
def add(id, name, dates, cat, father, mother, spouse, note, status="c"):
    P[id] = dict(id=id, name=name, dates=dates, cat=cat, father=father, mother=mother,
                 spouse=spouse, note=note, status=status)

# --- ПРЯМАЯ ЛИНИЯ (исправленная) ---
add("D00","Савелий (?)","","direct",None,None,None,"отец Ивана Савельева — реконструкция","h")
add("D01","Иван Савельев","новокрещён, д. Сыресево (1719)","direct","D00",None,None,"РС 1719: «новокрещен Иван Савельев, сын его Никита — 5»","c")
add("D02","Никита Иванович Сустатов","~1714–1715 — †1773","direct","D01",None,"SP02","прибыл из дворцовой д. Сыресевой в Камкину ~1724","c")
add("D03","Пётр Никитич Сустатов","~1740 — †1819","direct","D02","SP02","SP03","","c")
add("D04","Андрей Петрович Сустатов","~1761 — †1811","direct","D03","SP03","SP04","","c")
add("D05","Василий Андреевич Сустатов","~1792","direct","D04","SP04","SP05","ПРЯМАЯ линия (не Иван Андреевич!)","c")
add("D06","Степан Васильевич Сустатов","~1827","direct","D05","SP05","SP06","билетный солдат; брак 09.11.1845","c")
add("D07","Иван Стефанович Сустатов","12.02.1866","direct","D06","SP06","SP07","брак 09.11.1883","c")
add("D08","Василий Иванович Сустатов","30.12.1890 — †1934","direct","D07","SP07","SP08","ПМВ ранен 15.06.1916; брак 30.06.1908","c")
add("D09","Григорий Васильевич Сустатов","19.01.1912 — †10.03.1942","direct","D08","SP08","SP09","987 сп 226 сд, погиб","c")
add("D10","Василий Григорьевич Сустатов","24.01.1930 — †06.10.2004","direct","D09","SP09","SP10","«Кошка»","c")
add("D11","Григорий Васильевич Сустатов","30.08.1954 — †24.12.2020","direct","D10","SP10","SP11","COVID-19, Калининград","c")
add("D12","Игорь Сальников","16.12.1982","direct","D11","SP11",None,"автор GEDCOM","c")

# --- СУПРУГИ ---
add("SP02","Авдотья Васильевна","~1713","spouse",None,None,"D02","старинная той деревни","c")
add("SP03","Аксинья Алексеевна","~1740","spouse",None,None,"D03","из дворцового с. Автодеево","c")
add("SP04","Дарья Ермолаевна","~1760","spouse",None,None,"D04","из д. Теряевы, Ардатовская округа","c")
add("SP05","Ульяна","~1795","spouse",None,None,"D05","","c")
add("SP06","Анна Тимофеевна","~1828","spouse",None,None,"D06","дочь рекрута Тимофея Логиновича","c")
add("SP07","Анна Матвеевна Муянова","24.11.1866","spouse","M01","M02","D07","дочь Матвея Тихоновича Муянова","c")
add("SP08","Параскева Фёдоровна Королёва","12.10.1890","spouse","K02","K03","D08","дочь Фёдора Сидоровича Королёва","c")
add("SP09","Евдокия Абрамова","24.01.1911 — 25.01.1989","spouse","A01","A02","D09","","c")
add("SP10","Александра Ковригина","11.01.1931 — 07.02.2010","spouse","KV01","KV02","D10","с. Б. Болдино","c")
add("SP11","Ольга Сальникова","24.09.1956","spouse",None,None,"D11","(развод)","c")
add("SP12","Людмила Эдуардовна","","spouse",None,None,"D11","вторая жена","c")

# --- БРАТЬЯ/СЁСТРЫ прямой линии ---
add("S01","Федосья Никитична","~1753","sibling","D02","SP02",None,"сестра Петра","c")
add("S02","Михаил Петрович Сустатов","~1752","sibling","D03","SP03",None,"брат Андрея","c")
add("S03","Марфа Петровна","~1774","sibling","D03","SP03",None,"сестра Андрея","c")
add("S04","Ефим Андреевич","~1778","sibling","D04","SP04",None,"умер молодым","c")
add("S05","Лев Андреевич Сустатов","~1781","sibling","D04","SP04",None,"жена Варвара Васильевна","c")
add("S06","Иван Андреевич Сустатов","~1782 — †1833","sibling","D04","SP04",None,"жена Мавра; брат прямой линии","c")
add("S07","Кондратий Андреевич Сустатов","~1791 — †1847","sibling","D04","SP04",None,"жена Анна Филипповна","c")
add("S08","Акинфий (Аким) Васильевич","~1813","sibling","D05","SP05",None,"брат Степана","c")
add("S09","Матрёна Васильевна","~1821","sibling","D05","SP05",None,"сестра Степана","c")
add("S10","Степан Степанович Сустатов","~1854","sibling","D06","SP06",None,"брат Ивана","c")
add("S11","Фёдор Степанович Сустатов","","sibling","D06","SP06",None,"поручитель 1908","c")
add("S12","Семён Степанович Сустатов","","sibling","D06","SP06",None,"поручитель 1908","c")
add("S13","Алексей Васильевич Сустатов","1913","sibling","D08","SP08",None,"брат Григория","c")
add("S14","Максим Васильевич Сустатов","1917","sibling","D08","SP08",None,"брат Григория","c")
add("S15","Татьяна","1932","sibling","D09","SP09",None,"","c")
add("S16","Анна","1934 — 1953","sibling","D09","SP09",None,"","c")
add("S17","Николай Григорьевич Сустатов","04.10.1936 — 29.10.2018","sibling","D09","SP09",None,"мемуарист","c")
add("S18","Вера","1939","sibling","D09","SP09",None,"","c")
add("S19","Елена Сустатова","01.06.1959","sibling","D10","SP10",None,"муж Дмитрий Ермолин","c")

# --- БОКОВАЯ ВЕТВЬ Ивана Андреевича (потомки брата) ---
add("C01","Иван Иванович Сустатов","~1815","collateral","S06",None,None,"сын Ивана Андреевича; жена Матрёна Фёдоровна","c")
add("C02","Фёдор Иванович Сустатов","~1842","collateral","C01",None,None,"","c")
add("C03","Федот Иванович Сустатов","","collateral","C01",None,None,"","c")
add("C04","Иван Иванович Сустатов","~1847","collateral","C01",None,None,"","c")
add("C05","Иван Иванович Сустатов","~1851","collateral","C01",None,None,"","c")
add("C06","Аверьян Кондратьевич Сустатов","~1827","collateral","S07",None,None,"сын Кондратия","c")

# --- КОРОЛЁВЫ ---
add("K01","Сидор Никифорович Королёв","","spouse_family",None,None,None,"дед Параскевы","c")
add("K02","Фёдор Сидорович Королёв","~1867","spouse_family","K01",None,"K03","отец Параскевы; брак 08.11.1885","c")
add("K03","Анна Ильинична Рыбакова","~1869","spouse_family","K04",None,"K02","д. Большие Лихачи","c")
add("K04","Илья Анисимович Рыбаков","","spouse_family",None,None,None,"д. Большие Лихачи","c")

# --- МУЯНОВЫ ---
add("M01","Матвей Тихонович Муянов","","spouse_family",None,None,"M02","отец Анны Матвеевны","c")
add("M02","Матрона Степановна","","spouse_family",None,None,"M01","","c")

# --- АБРАМОВЫ ---
add("A01","Никита Ермолаевич Абрамов","","spouse_family","A03",None,"A02","отец Евдокии","c")
add("A02","Анна Фёдоровна (Маркина)","— 1948","spouse_family",None,None,"A01","","c")
add("A03","Ермолай Иванович Абрамов","","spouse_family",None,None,None,"дед Евдокии","c")

# --- КОВРИГИНЫ ---
add("KV01","Андрей Ковригин","1895 — 1960","spouse_family","KV03",None,"KV02","","c")
add("KV02","Евдокия Дворникова","1896 — 1978","spouse_family",None,None,"KV01","","c")
add("KV03","Иван Ковригин","1852 — 1937","spouse_family","KV04",None,None,"","c")
add("KV04","Максим Ковригин","","spouse_family",None,None,None,"","c")

# --- ДРЕВНЯЯ ЛИНИЯ (XVII век, контекст) ---
add("X01","Сыресь Сустатов (мурза)","1596, 1603","xvii",None,None,None,"еделевский мурза; родоначальник","c")
add("X02","Ненашка Сустатов","1671","xvii",None,None,None,"д. Хмелевка","c")
add("X03","Исанка Сустатов","1671","xvii",None,None,None,"д. Хмелевка; сын Алешка","c")
add("X04","Ездайка Сустатов","1671","xvii",None,None,None,"д. Сыресева","c")
add("X05","Итяска Сустатов","†1670","xvii",None,None,None,"д. Баева; убит на Кондарати","c")

# ---- построение childrenOf из father ----
childrenOf = {}
for pid, d in P.items():
    f = d["father"]
    if f and f in P:
        childrenOf.setdefault(f, []).append(pid)

roots = [pid for pid in P if not P[pid]["father"] or P[pid]["father"] not in P]

# ---- layout (leaf-slot) ----
slot = 0
def walk(pid, depth):
    global slot
    d = P[pid]
    d["_depth"] = depth
    kids = childrenOf.get(pid, [])
    if not kids:
        d["_slot"] = d["_min"] = d["_max"] = slot; slot += 1
    else:
        mn, mx = 1e9, -1
        for c in kids:
            walk(c, depth+1)
            mn = min(mn, P[c]["_min"]); mx = max(mx, P[c]["_max"])
        d["_min"] = mn; d["_max"] = mx; d["_slot"] = (mn+mx)/2

for r in roots:
    slot += 1.2
    walk(r, 0)

# spouses positioning
for pid in list(P):
    s = P[pid]["spouse"]
    if s and s in P and "_slot" not in P[s]:
        P[s]["_depth"] = P[pid].get("_depth", 0)
        P[s]["_slot"] = P[pid]["_slot"] + 1.05

iso = [pid for pid in P if "_slot" not in P[pid]]
for i, pid in enumerate(iso):
    P[pid]["_depth"] = 0; P[pid]["_slot"] = slot + i
if iso: slot += len(iso)

for pid in P:
    P[pid]["x"] = P[pid]["_slot"] * 250
    P[pid]["y"] = P[pid]["_depth"] * 88 + 20

maxd = max(P[pid]["_depth"] for pid in P)
W = int((slot + 2) * 250)
H = int((maxd + 1) * 88 + 120)

data = dict(persons=[P[pid] for pid in P], childrenOf=childrenOf, W=W, H=H)
data_js = json.dumps(data, ensure_ascii=False)

# ============ ШАБЛОН ГРАФА ============
def render(title, theme_dark):
    theme = DARK if theme_dark else LIGHT
    return theme.replace("__TITLE__", title).replace("__DATA__", data_js)

DARK = """<!DOCTYPE html>
<html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>__TITLE__</title><style>
:root{--bg:#0d1117;--panel:#161b22;--line:#30363d;--text:#e6edf3;--muted:#8b949e;--direct:#3fb950;--sibling:#56d364;--collateral:#58a6ff;--spouse:#ff7b72;--spouse_family:#ffa198;--xvii:#d2a8ff}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text);height:100vh;display:flex;flex-direction:column;overflow:hidden}
header{padding:12px 20px;border-bottom:1px solid var(--line);background:var(--panel);display:flex;flex-wrap:wrap;gap:12px;align-items:center}
header h1{font-size:1.15rem;font-weight:600}header .sub{color:var(--muted);font-size:.8rem}
.toolbar{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto;align-items:center}
.toolbar input{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 12px;color:var(--text);width:200px;font-size:.85rem}
.toolbar button{background:var(--panel);border:1px solid var(--line);color:var(--text);padding:6px 12px;border-radius:8px;cursor:pointer;font-size:.82rem}
.toolbar button:hover{background:var(--line)}.toolbar button.active{background:var(--direct);color:#0d1117;border-color:var(--direct)}
#stage{flex:1;position:relative;overflow:hidden;cursor:grab}#stage.dragging{cursor:grabbing}
.legend{position:absolute;left:12px;bottom:12px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:.72rem;color:var(--muted);display:flex;flex-wrap:wrap;gap:10px;max-width:70%}
.legend span{display:flex;align-items:center;gap:5px}.legend i{width:11px;height:11px;border-radius:3px;display:inline-block}
.node{cursor:pointer}.node rect{stroke-width:1.5}.node:hover rect{filter:brightness(1.15)}.node.dim{opacity:.12}
.node .nm{font-weight:600;font-size:12px;fill:var(--text)}.node .dt{font-size:10px;fill:var(--muted)}
.edge{fill:none;stroke:#30363d;stroke-width:1.3}.edge.marriage{stroke:#7d8590;stroke-dasharray:4 3;stroke-width:1.1}.edge.direct{stroke:var(--direct);stroke-width:2.2}
.modal{display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:100;align-items:center;justify-content:center;padding:20px}
.modal.open{display:flex}.modal .box{background:var(--panel);border:1px solid var(--line);border-radius:14px;max-width:560px;width:100%;max-height:80vh;overflow-y:auto}
.modal .head{padding:16px 20px;border-bottom:1px solid var(--line)}.modal .head h2{font-size:1.1rem}
.modal .close{background:transparent;border:none;color:var(--muted);font-size:1.4rem;cursor:pointer;float:right}
.modal .body{padding:16px 20px}.modal dl{display:grid;grid-template-columns:130px 1fr;gap:5px 12px;font-size:.85rem}
.modal dt{color:var(--muted)}.modal dd{margin:0;word-break:break-word}
</style></head><body>
<header><h1>__TITLE__</h1><span class="sub" id="stats"></span>
<div class="toolbar"><input id="q" placeholder="Поиск…"><button id="bIn">+</button><button id="bOut">−</button><button id="bReset">Сброс</button><button id="bDirect" class="active">Только прямая линия</button><button id="bAll">Все</button></div></header>
<div id="stage"><svg id="svg"></svg><div class="legend">
<span><i style="background:#3fb950"></i> прямая</span><span><i style="background:#56d364"></i> брат/сестра</span><span><i style="background:#58a6ff"></i> боковые</span><span><i style="background:#ff7b72"></i> супруги</span><span><i style="background:#ffa198"></i> родня супругов</span><span><i style="background:#d2a8ff"></i> XVII век</span></div></div>
<div class="modal" id="modal"><div class="box"><div class="head"><button class="close" onclick="closeModal()">×</button><h2 id="mTitle"></h2></div><div class="body" id="mBody"></div></div></div>
<script>
const D=__DATA__;
const P={};D.persons.forEach(p=>P[p.id]=p);
const CAT={direct:'#3fb950',sibling:'#56d364',collateral:'#58a6ff',spouse:'#ff7b72',spouse_family:'#ffa198',xvii:'#d2a8ff'};
const CATL={direct:'прямая линия',sibling:'брат/сестра',collateral:'боковая ветвь',spouse:'супруг(а)',spouse_family:'родня супруга',xvii:'XVII век'};
const CW=250,RH=64;
const svg=document.getElementById('svg');svg.setAttribute('width',D.W);svg.setAttribute('height',D.H);
const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='vp';svg.appendChild(g);
const eG=document.createElementNS('http://www.w3.org/2000/svg','g');g.appendChild(eG);
const nG=document.createElementNS('http://www.w3.org/2000/svg','g');g.appendChild(nG);
function isDirect(id){let t=P[id];while(t){if(t.cat==='direct')return true;t=t.father&&P[t.father]?P[t.father]:null;}return false;}
D.persons.forEach(p=>{const f=p.father;if(f&&P[f]){const l=document.createElementNS('http://www.w3.org/2000/svg','path');
const x1=P[f].x+(CW-40)/2,y1=P[f].y+RH,x2=p.x,y2=p.y;l.setAttribute('d',`M${x1},${y1} C${x1},${(y1+y2)/2} ${x2},${(y1+y2)/2} ${x2},${y2}`);
l.setAttribute('class','edge'+(isDirect(p.id)?' direct':''));eG.appendChild(l);}});
D.persons.forEach(p=>{const s=p.spouse;if(s&&P[s]){const a=p.id<btoa?p.id:s,b=(p.id===a)?s:p.id;
const l=document.createElementNS('http://www.w3.org/2000/svg','path');
const x1=P[a].x+(CW-40)/2,x2=P[b].x+(CW-40)/2,y1=P[a].y+RH/2,y2=P[b].y+RH/2;
l.setAttribute('d',`M${x1},${y1} C${(x1+x2)/2},${y1} ${(x1+x2)/2},${y2} ${x2},${y2}`);
l.setAttribute('class','edge marriage');eG.appendChild(l);}});
const boxW=CW-40;
D.persons.forEach(p=>{const ng=document.createElementNS('http://www.w3.org/2000/svg','g');
ng.setAttribute('class','node');ng.setAttribute('data-id',p.id);ng.setAttribute('transform',`translate(${p.x-boxW/2+20},${p.y})`);
const c=CAT[p.cat]||'#666';const r=document.createElementNS('http://www.w3.org/2000/svg','rect');
r.setAttribute('width',boxW);r.setAttribute('height',RH);r.setAttribute('rx',9);r.setAttribute('ry',9);
r.setAttribute('fill',c+'22');r.setAttribute('stroke',c);if(p.cat==='direct')r.setAttribute('stroke-width',2.5);ng.appendChild(r);
const nm=document.createElementNS('http://www.w3.org/2000/svg','text');nm.setAttribute('x',10);nm.setAttribute('y',18);nm.setAttribute('class','nm');
nm.textContent=p.name.length>36?p.name.slice(0,36)+'…':p.name;ng.appendChild(nm);
const dt=document.createElementNS('http://www.w3.org/2000/svg','text');dt.setAttribute('x',10);dt.setAttribute('y',34);dt.setAttribute('class','dt');
dt.textContent=p.dates||'';ng.appendChild(dt);
const st=document.createElementNS('http://www.w3.org/2000/svg','text');st.setAttribute('x',10);st.setAttribute('y',50);st.setAttribute('class','dt');
st.textContent=CATL[p.cat]+(p.status==='h'?' · HYPOTHESIS':'');ng.appendChild(st);
ng.addEventListener('click',()=>openModal(p.id));nG.appendChild(ng);});
let v={x:40,y:20,k:1};function apply(){g.setAttribute('transform',`translate(${v.x},${v.y}) scale(${v.k})`);}apply();
const stage=document.getElementById('stage');let pan=false,sx,sy;
stage.addEventListener('mousedown',e=>{pan=true;sx=e.clientX-v.x;sy=e.clientY-v.y;stage.classList.add('dragging');});
window.addEventListener('mousemove',e=>{if(!pan)return;v.x=e.clientX-sx;v.y=e.clientY-sy;apply();});
window.addEventListener('mouseup',()=>{pan=false;stage.classList.remove('dragging');});
stage.addEventListener('wheel',e=>{e.preventDefault();v.k=Math.min(3,Math.max(0.2,v.k*(e.deltaY<0?1.1:0.9)));apply();},{passive:false});
document.getElementById('bIn').onclick=()=>{v.k=Math.min(3,v.k*1.2);apply();};
document.getElementById('bOut').onclick=()=>{v.k=Math.max(0.2,v.k/1.2);apply();};
document.getElementById('bReset').onclick=()=>{v={x:40,y:20,k:1};apply();};
let directOnly=true;function setDirect(on){directOnly=on;
document.getElementById('bDirect').classList.toggle('active',on);document.getElementById('bAll').classList.toggle('active',!on);
document.querySelectorAll('.node').forEach(el=>{const p=P[el.getAttribute('data-id')];
el.classList.toggle('dim',on&&!isDirect(p.id)&&p.cat!=='spouse'&&!(p.spouse&&isDirect(p.spouse)));});}
document.getElementById('bDirect').onclick=()=>setDirect(true);
document.getElementById('bAll').onclick=()=>setDirect(false);
document.getElementById('q').oninput=e=>{const q=e.target.value.trim().toLowerCase();
document.querySelectorAll('.node').forEach(el=>{const p=P[el.getAttribute('data-id')];
el.classList.toggle('dim',q&&!(p.name+' '+(p.dates||'')).toLowerCase().includes(q));});};
function openModal(id){const p=P[id];document.getElementById('mTitle').textContent=p.name;
const rel=[];if(p.father&&P[p.father])rel.push(['Отец',P[p.father].name]);
D.persons.forEach(x=>{if(x.father===id)rel.push(['Ребёнок',x.name]);});if(p.spouse&&P[p.spouse])rel.push(['Супруг(а)',P[p.spouse].name]);
document.getElementById('mBody').innerHTML=`<dl><dt>Даты</dt><dd>${p.dates||'—'}</dd><dt>Категория</dt><dd>${CATL[p.cat]}</dd><dt>Примечание</dt><dd>${p.note||'—'}</dd>${rel.map(r=>`<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>`;
document.getElementById('modal').classList.add('open');}
function closeModal(){document.getElementById('modal').classList.remove('open');}
document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal();});
document.getElementById('stats').textContent=D.persons.length+' персон · '+D.persons.filter(p=>p.cat==='direct').length+' в прямой линии';
setDirect(true);
</script></body></html>"""

LIGHT = """<!DOCTYPE html>
<html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>__TITLE__</title><style>
:root{--bg:#f4f7f2;--panel:#ffffff;--line:#c5d4bc;--text:#1a2e1a;--muted:#5a6f5a;--direct:#1b5e20;--sibling:#2e7d32;--collateral:#1565c0;--spouse:#ad1457;--spouse_family:#c2185b;--xvii:#5e35b1}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text);height:100vh;display:flex;flex-direction:column;overflow:hidden}
header{padding:14px 22px;background:linear-gradient(135deg,#1b4332,#2d6a4f 50%,#40916c);color:#fff;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
header h1{font-size:1.15rem;font-weight:600}header .sub{opacity:.88;font-size:.8rem}
.toolbar{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto;align-items:center}
.toolbar input{background:#fff;border:1px solid var(--line);border-radius:8px;padding:6px 12px;color:var(--text);width:200px;font-size:.85rem}
.toolbar button{background:#fff;border:1px solid var(--line);color:var(--text);padding:6px 12px;border-radius:8px;cursor:pointer;font-size:.82rem}
.toolbar button:hover{background:var(--direct);color:#fff}.toolbar button.active{background:var(--direct);color:#fff}
#stage{flex:1;position:relative;overflow:hidden;cursor:grab}#stage.dragging{cursor:grabbing}
.legend{position:absolute;left:12px;bottom:12px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:.72rem;color:var(--muted);display:flex;flex-wrap:wrap;gap:10px;box-shadow:0 2px 12px rgba(0,0,0,.08)}
.legend span{display:flex;align-items:center;gap:5px}.legend i{width:11px;height:11px;border-radius:3px;display:inline-block}
.node{cursor:pointer}.node rect{stroke-width:1.5}.node:hover rect{filter:brightness(1.03)}.node.dim{opacity:.12}
.node .nm{font-weight:600;font-size:12px;fill:var(--text)}.node .dt{font-size:10px;fill:var(--muted)}
.edge{fill:none;stroke:#90a4ae;stroke-width:1.3}.edge.marriage{stroke:#b0bec5;stroke-dasharray:4 3;stroke-width:1.1}.edge.direct{stroke:var(--direct);stroke-width:2.2}
.modal{display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100;align-items:center;justify-content:center;padding:20px}
.modal.open{display:flex}.modal .box{background:#fff;border-radius:14px;max-width:560px;width:100%;max-height:80vh;overflow-y:auto;box-shadow:0 8px 40px rgba(0,0,0,.2)}
.modal .head{padding:16px 20px;background:linear-gradient(135deg,#2d6a4f,#40916c);color:#fff;border-radius:14px 14px 0 0}.modal .head h2{font-size:1.1rem}
.modal .close{background:rgba(255,255,255,.2);border:none;color:#fff;font-size:1.4rem;cursor:pointer;float:right;border-radius:50%;width:30px;height:30px;line-height:1}
.modal .body{padding:16px 20px}.modal dl{display:grid;grid-template-columns:130px 1fr;gap:5px 12px;font-size:.85rem}
.modal dt{color:var(--muted)}.modal dd{margin:0;word-break:break-word}
</style></head><body>
<header><h1>__TITLE__</h1><span class="sub" id="stats"></span>
<div class="toolbar"><input id="q" placeholder="Поиск…"><button id="bIn">+</button><button id="bOut">−</button><button id="bReset">Сброс</button><button id="bDirect" class="active">Только прямая линия</button><button id="bAll">Все</button></div></header>
<div id="stage"><svg id="svg"></svg><div class="legend">
<span><i style="background:#c8e6c9;border:2px solid #1b5e20"></i> прямая</span><span><i style="background:#e8f5e9"></i> брат/сестра</span><span><i style="background:#e3f2fd"></i> боковые</span><span><i style="background:#fce4ec"></i> супруги</span><span><i style="background:#f8bbd0"></i> родня супругов</span><span><i style="background:#ede7f6"></i> XVII век</span></div></div>
<div class="modal" id="modal"><div class="box"><div class="head"><button class="close" onclick="closeModal()">×</button><h2 id="mTitle"></h2></div><div class="body" id="mBody"></div></div></div>
<script>
const D=__DATA__;
const P={};D.persons.forEach(p=>P[p.id]=p);
const CAT={direct:'#1b5e20',sibling:'#2e7d32',collateral:'#1565c0',spouse:'#ad1457',spouse_family:'#c2185b',xvii:'#5e35b1'};
const CATL={direct:'прямая линия',sibling:'брат/сестра',collateral:'боковая ветвь',spouse:'супруг(а)',spouse_family:'родня супруга',xvii:'XVII век'};
const CW=250,RH=64;
const svg=document.getElementById('svg');svg.setAttribute('width',D.W);svg.setAttribute('height',D.H);
const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='vp';svg.appendChild(g);
const eG=document.createElementNS('http://www.w3.org/2000/svg','g');g.appendChild(eG);
const nG=document.createElementNS('http://www.w3.org/2000/svg','g');g.appendChild(nG);
function isDirect(id){let t=P[id];while(t){if(t.cat==='direct')return true;t=t.father&&P[t.father]?P[t.father]:null;}return false;}
D.persons.forEach(p=>{const f=p.father;if(f&&P[f]){const l=document.createElementNS('http://www.w3.org/2000/svg','path');
const x1=P[f].x+(CW-40)/2,y1=P[f].y+RH,x2=p.x,y2=p.y;l.setAttribute('d',`M${x1},${y1} C${x1},${(y1+y2)/2} ${x2},${(y1+y2)/2} ${x2},${y2}`);
l.setAttribute('class','edge'+(isDirect(p.id)?' direct':''));eG.appendChild(l);}});
D.persons.forEach(p=>{const s=p.spouse;if(s&&P[s]&&p.id<s){const a=p.id,b=s;
const l=document.createElementNS('http://www.w3.org/2000/svg','path');
const x1=P[a].x+(CW-40)/2,x2=P[b].x+(CW-40)/2,y1=P[a].y+RH/2,y2=P[b].y+RH/2;
l.setAttribute('d',`M${x1},${y1} C${(x1+x2)/2},${y1} ${(x1+x2)/2},${y2} ${x2},${y2}`);
l.setAttribute('class','edge marriage');eG.appendChild(l);}});
const boxW=CW-40;
D.persons.forEach(p=>{const ng=document.createElementNS('http://www.w3.org/2000/svg','g');
ng.setAttribute('class','node');ng.setAttribute('data-id',p.id);ng.setAttribute('transform',`translate(${p.x-boxW/2+20},${p.y})`);
const c=CAT[p.cat]||'#666';const r=document.createElementNS('http://www.w3.org/2000/svg','rect');
r.setAttribute('width',boxW);r.setAttribute('height',RH);r.setAttribute('rx',9);r.setAttribute('ry',9);
r.setAttribute('fill',c+'22');r.setAttribute('stroke',c);if(p.cat==='direct')r.setAttribute('stroke-width',2.5);ng.appendChild(r);
const nm=document.createElementNS('http://www.w3.org/2000/svg','text');nm.setAttribute('x',10);nm.setAttribute('y',18);nm.setAttribute('class','nm');
nm.textContent=p.name.length>36?p.name.slice(0,36)+'…':p.name;ng.appendChild(nm);
const dt=document.createElementNS('http://www.w3.org/2000/svg','text');dt.setAttribute('x',10);dt.setAttribute('y',34);dt.setAttribute('class','dt');
dt.textContent=p.dates||'';ng.appendChild(dt);
const st=document.createElementNS('http://www.w3.org/2000/svg','text');st.setAttribute('x',10);st.setAttribute('y',50);st.setAttribute('class','dt');
st.textContent=CATL[p.cat]+(p.status==='h'?' · HYPOTHESIS':'');ng.appendChild(st);
ng.addEventListener('click',()=>openModal(p.id));nG.appendChild(ng);});
let v={x:40,y:20,k:1};function apply(){g.setAttribute('transform',`translate(${v.x},${v.y}) scale(${v.k})`);}apply();
const stage=document.getElementById('stage');let pan=false,sx,sy;
stage.addEventListener('mousedown',e=>{pan=true;sx=e.clientX-v.x;sy=e.clientY-v.y;stage.classList.add('dragging');});
window.addEventListener('mousemove',e=>{if(!pan)return;v.x=e.clientX-sx;v.y=e.clientY-sy;apply();});
window.addEventListener('mouseup',()=>{pan=false;stage.classList.remove('dragging');});
stage.addEventListener('wheel',e=>{e.preventDefault();v.k=Math.min(3,Math.max(0.2,v.k*(e.deltaY<0?1.1:0.9)));apply();},{passive:false});
document.getElementById('bIn').onclick=()=>{v.k=Math.min(3,v.k*1.2);apply();};
document.getElementById('bOut').onclick=()=>{v.k=Math.max(0.2,v.k/1.2);apply();};
document.getElementById('bReset').onclick=()=>{v={x:40,y:20,k:1};apply();};
let directOnly=true;function setDirect(on){directOnly=on;
document.getElementById('bDirect').classList.toggle('active',on);document.getElementById('bAll').classList.toggle('active',!on);
document.querySelectorAll('.node').forEach(el=>{const p=P[el.getAttribute('data-id')];
el.classList.toggle('dim',on&&!isDirect(p.id)&&p.cat!=='spouse'&&!(p.spouse&&isDirect(p.spouse)));});}
document.getElementById('bDirect').onclick=()=>setDirect(true);
document.getElementById('bAll').onclick=()=>setDirect(false);
document.getElementById('q').oninput=e=>{const q=e.target.value.trim().toLowerCase();
document.querySelectorAll('.node').forEach(el=>{const p=P[el.getAttribute('data-id')];
el.classList.toggle('dim',q&&!(p.name+' '+(p.dates||'')).toLowerCase().includes(q));});};
function openModal(id){const p=P[id];document.getElementById('mTitle').textContent=p.name;
const rel=[];if(p.father&&P[p.father])rel.push(['Отец',P[p.father].name]);
D.persons.forEach(x=>{if(x.father===id)rel.push(['Ребёнок',x.name]);});if(p.spouse&&P[p.spouse])rel.push(['Супруг(а)',P[p.spouse].name]);
document.getElementById('mBody').innerHTML=`<dl><dt>Даты</dt><dd>${p.dates||'—'}</dd><dt>Категория</dt><dd>${CATL[p.cat]}</dd><dt>Примечание</dt><dd>${p.note||'—'}</dd>${rel.map(r=>`<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>`;
document.getElementById('modal').classList.add('open');}
function closeModal(){document.getElementById('modal').classList.remove('open');}
document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal();});
document.getElementById('stats').textContent=D.persons.length+' персон · '+D.persons.filter(p=>p.cat==='direct').length+' в прямой линии';
setDirect(true);
</script></body></html>"""

with open("/home/igor/cursorwork/sustatov/opencode/new_tree.html", "w", encoding="utf-8") as f:
    f.write(render("Род Сустатовых — обновлённое древо", True))

with open("/home/igor/cursorwork/sustatov/opencode/isusutov_new.html", "w", encoding="utf-8") as f:
    f.write(render("Род Сустатовых — SVG-визуализация (уточнённая)", False))

print("Всего персон:", len(P))
print("Прямая линия:", sum(1 for p in P.values() if p["cat"]=="direct"))
print("Создано: new_tree.html, isusutov_new.html")
