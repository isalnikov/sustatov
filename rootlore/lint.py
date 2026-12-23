#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Офлайн-проверка модулей движка без ESLint.

Запускает ``node --check`` по каждому модулю ``engine/**/*.js`` и
запрещает устаревшее ``var``. Используется, когда нет доступа к npm.

Запуск: ``python3 lint.py`` (из каталога ``rootlore/``).
Выход: код 0 — чисто; 1 — найдены проблемы.
"""

import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
ENGINE_DIR = os.path.join(ROOT, 'engine')
VAR_RE = re.compile(r'(^|[^\w$])var\s')


def js_files(root):
    """Собирает все .js-файлы под каталогом.

    :param root: корневой каталог
    :return: отсортированный список путей
    """
    found = []
    for base, _dirs, names in os.walk(root):
        for name in sorted(names):
            if name.endswith('.js'):
                found.append(os.path.join(base, name))
    return sorted(found)


def lines_with_var(text):
    """Ищет строки кода с ``var`` (комментарии пропускаются).

    :param text: исходный код модуля
    :return: список номеров строк (1-based)
    """
    hits = []
    for number, raw in enumerate(text.splitlines(), start=1):
        line = raw.strip()
        if not line or line.startswith('//') or line.startswith('*'):
            continue
        if VAR_RE.search(line):
            hits.append(number)
    return hits


def main():
    """Точка входа: проверяет синтаксис и запрет var.

    :return: код выхода
    """
    files = js_files(ENGINE_DIR)
    if not files:
        print('lint: модули не найдены в %s' % ENGINE_DIR)
        return 1

    errors = []
    for path in files:
        rel = os.path.relpath(path, ROOT)
        check = subprocess.run(
            ['node', '--check', path],
            capture_output=True, text=True,
        )
        if check.returncode != 0:
            errors.append('%s: ошибка синтаксиса\n%s'
                          % (rel, check.stderr.strip()))
        with open(path, encoding='utf-8') as handle:
            text = handle.read()
        for number in lines_with_var(text):
            errors.append('%s:%d: запрещён var' % (rel, number))

    if errors:
        print('\n'.join(errors))
        return 1

    print('lint: проверено %d модулей, ошибок нет' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main())
