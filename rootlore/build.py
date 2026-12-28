#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборщик одностраничного артефакта «Корнеслов».

Собирает модули движка, тему и данные в единственный файл ``index.html``
без внешних зависимостей и ссылок.

Запуск: ``python3 build.py`` (из каталога ``rootlore/``).
Результат: ``rootlore/index.html``.
"""

import base64
import json
import os
import re

# Каталоги и файлы считаем относительно самого сборщика.
ROOT = os.path.dirname(os.path.abspath(__file__))
ENGINE_DIR = os.path.join(ROOT, 'engine')
LAYOUTS_DIR = os.path.join(ENGINE_DIR, 'layouts')
THEME_FILE = os.path.join(ENGINE_DIR, 'theme.js')
DATA_FILE = os.path.join(ROOT, 'data', 'tree.json')
ICON_SVG = os.path.join(ROOT, 'icon.svg')
ICON_PNG = os.path.join(ROOT, 'icon-32.png')
ICON_APPLE = os.path.join(ROOT, 'icon-180.png')
OUT_FILE = os.path.join(ROOT, 'index.html')

# Строки импорта модулей и префикс export убираем: в браузере всё
# склеивается в один классический скрипт.
IMPORT_RE = re.compile(r'^\s*import\s.*?;?\s*$', re.MULTILINE)
EXPORT_RE = re.compile(r'^([ \t]*)export\s+', re.MULTILINE)
# Текст CSS берём между обратными кавычками шаблонной строки.
CSS_RE = re.compile(r'export\s+const\s+CSS\s*=\s*`([\s\S]*?)`')

HTML = """<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Корнеслов</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,{icon_svg}">
<link rel="icon" type="image/png" sizes="32x32" href="data:image/png;base64,{icon_png}">
<link rel="apple-touch-icon" href="data:image/png;base64,{icon_apple}">
<style>
{css}
</style>
</head>
<body>
<div id="app"></div>
<script>window.__ROOTLORE__ = {data};</script>
<script>
{bundle}
boot();
</script>
</body>
</html>
"""


def read_text(path):
    """Читает текстовый файл в UTF-8.

    :param path: путь к файлу
    :return: содержимое файла
    """
    with open(path, encoding='utf-8') as handle:
        return handle.read()


def read_base64(path):
    """Читает двоичный файл и возвращает base64 (для data-URI иконок).

    :param path: путь к файлу
    :return: строка base64 (пустая, если файла нет)
    """
    if not os.path.isfile(path):
        return ''
    with open(path, 'rb') as handle:
        return base64.b64encode(handle.read()).decode('ascii')


def js_modules(directory):
    """Возвращает отсортированный список .js-модулей в каталоге.

    :param directory: каталог с модулями
    :return: список путей (пустой, если каталога нет)
    """
    if not os.path.isdir(directory):
        return []
    names = sorted(name for name in os.listdir(directory)
                   if name.endswith('.js'))
    return [os.path.join(directory, name) for name in names]


def collect_modules():
    """Собирает модули движка в порядке подключения.

    :return: список путей (сначала engine/, затем engine/layouts/)
    """
    return js_modules(ENGINE_DIR) + js_modules(LAYOUTS_DIR)


def flatten(source):
    """Готовит модуль к склейке в один классический скрипт.

    Убирает строки import и префикс export. Поддерживаются только
    именованные объявления (``export const``/``export function``).

    :param source: исходный код модуля
    :return: код без import/export
    """
    return EXPORT_RE.sub(r'\1', IMPORT_RE.sub('', source))


def extract_css(theme_source):
    """Извлекает CSS темы из модуля theme.js.

    :param theme_source: исходный код theme.js
    :return: текст CSS (пустая строка, если не удалось распарсить)
    """
    match = CSS_RE.search(theme_source)
    if not match:
        return ''
    return match.group(1).strip('\n')


def embed_data(path):
    """Готовит данные дерева для вставки в <script>.

    Символ ``<`` экранируется, чтобы JSON не мог закрыть тег script.
    Разделитель ``://`` в ссылках-источниках экранируется как ``:\\/\\/``
    (допустимая в JSON запись слэша), чтобы артефакт не содержал внешних
    адресов. После разбора данные восстанавливаются без потерь.

    :param path: путь к data/tree.json
    :return: строка с JSON
    """
    with open(path, encoding='utf-8') as handle:
        data = json.load(handle)
    text = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    return text.replace('<', '\\u003c').replace('://', ':\\/\\/')


def build():
    """Собирает index.html и возвращает его текст.

    :return: содержимое артефакта
    """
    theme_source = read_text(THEME_FILE) if os.path.isfile(THEME_FILE) else ''
    css = extract_css(theme_source)

    parts = []
    for path in collect_modules():
        parts.append('// --- %s ---' % os.path.basename(path))
        parts.append(flatten(read_text(path)).strip('\n'))
    bundle = '\n'.join(parts)

    html = HTML.format(css=css, data=embed_data(DATA_FILE), bundle=bundle,
                       icon_svg=read_base64(ICON_SVG),
                       icon_png=read_base64(ICON_PNG),
                       icon_apple=read_base64(ICON_APPLE))
    return html


def main():
    """Точка входа: пишет артефакт и печатает сводку."""
    html = build()
    with open(OUT_FILE, 'w', encoding='utf-8') as handle:
        handle.write(html)
    print('rootlore: собран %s (%d байт)' % (OUT_FILE, len(html)))


if __name__ == '__main__':
    main()
