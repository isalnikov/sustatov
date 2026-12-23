#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Проверка текстовых файлов на смешение кириллицы и латиницы внутри русских слов.

Ищет слова, в которых есть И кириллица, И латиница (артефакт вида «Сустatov», «Евдokия»).
Игнорирует легитимные случаи: regex/код, JSON-переводы строк (\\n), аббревиатуры (OCR-, GEDCOM-),
имена файлов с расширением, URL, буквы старой орфографии (ѣ, і, ъ, ѳ, ѵ — не считаются смешением).

Запуск:  python3 scripts/check_mixed_alphabet.py [путь]
Выход:  код 0 — чисто; 1 — найдены «грязные» слова (список в stdout).
"""
import re, os, sys

CYR = re.compile(r'[А-Яа-яЁёІіѢѣѲѳѴѵЪъЬь]')
LAT = re.compile(r'[A-Za-z]')
# Код (.py/.js) по правилу исключён: там допустимы латиница/regex/транслитерации.
EXTS = ('.md', '.txt', '.html', '.json', '.ged', '.css', '.csv')
SKIP_FILES = {'AGENTS.md', 'check_mixed_alphabet.py'}  # содержат примеры «грязных» слов
TOKEN = re.compile(r"[A-Za-zА-Яа-яЁёІіѢѣѲѳѴѵ0-9/_.\-]+")


def is_legit(tok: str) -> bool:
    if any(c in tok for c in '[]()\\'):          # regex/код
        return True
    if '/' in tok:                               # URL/путь/аббревиатура-со-слэшем
        return True
    if re.match(r'^n[А-Яа-яЁё]', tok):           # \n + слово (JSON)
        return True
    if re.match(r'^[A-Za-z]{1,}[.\-][А-Яа-я]', tok):  # OCR-текст, mp.world-экспорт, Y-ДНК
        return True
    if any(x in tok for x in ('A-Z', 'a-z', 'а-я', 'А-Я')):  # диапазоны regex
        return True
    if re.search(r'\.(md|txt|html|json|ged|js|py|css|csv|png|jpg|pdf)$', tok, re.I):  # имя файла
        return True
    if tok in ('IVб',):                          # «поколение IVб» (Roman + литер)
        return True
    return False


def scan(root: str):
    bad = {}
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in ('.git', 'node_modules')]
        for fn in filenames:
            if not fn.endswith(EXTS):
                continue
            if fn in SKIP_FILES:
                continue
            fp = os.path.join(dirpath, fn)
            try:
                text = open(fp, encoding='utf-8').read()
            except Exception:
                continue
            for m in TOKEN.finditer(text):
                tok = m.group(0)
                if CYR.search(tok) and LAT.search(tok) and not is_legit(tok):
                    bad.setdefault(tok, set()).add(fp)
    return bad


if __name__ == '__main__':
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    bad = scan(root)
    if not bad:
        print('OK: смешения кириллицы и латиницы не найдено.')
        sys.exit(0)
    print(f'НАЙДЕНО {len(bad)} «грязных» слов:')
    for tok, files in sorted(bad.items()):
        print(f'  {tok!r}  ->  {", ".join(sorted(files))}')
    sys.exit(1)
