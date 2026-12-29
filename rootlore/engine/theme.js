'use strict';

/**
 * Тема «Архивная классика»: палитра, типографика и стили.
 *
 * Модуль отдаёт токены для кода (`TOKENS`) и готовый CSS-текст (`CSS`),
 * который сборщик вставляет в `<style>` артефакта.
 * @module engine/theme
 */

/**
 * Токены палитры и типографики (см. спек §2).
 * @type {Object<string, string>}
 */
export const TOKENS = {
  bg: '#F6EFE3',
  surface: '#FFFDF8',
  ink: '#4A3B2A',
  inkMuted: '#8A7358',
  line: '#D8C9AE',
  lineSoft: '#E5D9C2',
  accent: '#A9713F',
  gold: '#C9A227',
  green: '#7C8B6B',
  ok: '#4E7A5A',
  warn: '#B07C2A',
  hyp: '#9A5B4A',
  fontTitle: 'Georgia, "PT Serif", "Times New Roman", serif',
  fontUi: 'system-ui, "Segoe UI", Roboto, sans-serif',
};

/**
 * Готовый CSS темы «Архивная классика».
 * @type {string}
 */
export const CSS = `
:root {
  --bg: #F6EFE3;
  --surface: #FFFDF8;
  --ink: #4A3B2A;
  --ink-muted: #8A7358;
  --line: #D8C9AE;
  --line-soft: #E5D9C2;
  --accent: #A9713F;
  --gold: #C9A227;
  --green: #7C8B6B;
  --ok: #4E7A5A;
  --warn: #B07C2A;
  --hyp: #9A5B4A;
  --font-title: Georgia, "PT Serif", "Times New Roman", serif;
  --font-ui: system-ui, "Segoe UI", Roboto, sans-serif;
  --radius: 14px;
  --shadow: 0 1px 2px rgba(74, 59, 42, 0.10),
    0 6px 18px rgba(74, 59, 42, 0.08);
  --speed: 220ms;
}

/* Тёмная тема: графит и золото (включается атрибутом data-theme). */
[data-theme="dark"] {
  --bg: #23262B;
  --surface: #2C3037;
  --ink: #E8E2D4;
  --ink-muted: #A79E8C;
  --line: #43474F;
  --line-soft: #34383F;
  --accent: #D6B25E;
  --gold: #E0C878;
  --green: #8FA07C;
  --ok: #7FB08D;
  --warn: #D6A44A;
  --hyp: #C9806E;
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.5),
    0 6px 18px rgba(0, 0, 0, 0.35);
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  height: 100%;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 14px;
}

#app {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 18px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}

.logo {
  margin: 0;
  font-family: var(--font-title);
  font-size: 24px;
  font-weight: normal;
  letter-spacing: 0.06em;
  color: var(--accent);
}

.search {
  flex: 1;
  max-width: 360px;
  padding: 7px 12px;
  color: var(--ink);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 999px;
  font-family: var(--font-ui);
  font-size: 14px;
}

.search::placeholder {
  color: var(--ink-muted);
}

.toolbar-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

.button {
  padding: 7px 14px;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  font-family: var(--font-ui);
  font-size: 13px;
  cursor: pointer;
  transition: border-color var(--speed) ease-out,
    color var(--speed) ease-out;
}

.button:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.button.is-active {
  color: var(--surface);
  background: var(--accent);
  border-color: var(--accent);
}

.tabs {
  display: flex;
  gap: 4px;
  padding: 0 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  overflow-x: auto;
}

.tab {
  padding: 10px 16px;
  color: var(--ink-muted);
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  font-family: var(--font-ui);
  font-size: 14px;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--speed) ease-out;
}

.tab:hover {
  color: var(--ink);
}

.tab.is-active {
  color: var(--accent);
  border-bottom-color: var(--accent);
}

.tab.is-disabled {
  color: var(--line);
  cursor: default;
}

.workspace {
  display: flex;
  flex: 1;
  min-height: 0;
}

.canvas {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  background-color: var(--bg);
  background-image: radial-gradient(var(--line-soft) 1px,
    transparent 1px);
  background-size: 24px 24px;
  cursor: grab;
}

.canvas.is-dragging {
  cursor: grabbing;
}

/* Зона приёма GEDCOM: подсветка на всём приложении (drag&drop). */
.is-drop {
  outline: 2px dashed var(--accent);
  outline-offset: -8px;
  background-color: rgba(169, 113, 63, 0.07);
}

.viewport {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  will-change: transform;
}

@keyframes view-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* Плавная смена вида: контейнер сцены проявляется заново. */
.viewport.view-in {
  animation: view-in var(--speed) ease-out backwards;
}

.edges {
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: 1px;
  overflow: visible;
  pointer-events: none;
}

@keyframes edge-draw {
  to {
    stroke-dashoffset: 0;
  }
}

.edge {
  fill: none;
  stroke: var(--accent);
  stroke-width: 1.8;
  stroke-linecap: round;
  opacity: 0.85;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: edge-draw var(--speed) ease-out forwards;
}

.edge-spouse {
  stroke: var(--gold);
  stroke-width: 2;
}

@keyframes node-in {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.node {
  position: absolute;
  padding: 8px 12px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  overflow: hidden;
  cursor: pointer;
  animation: node-in var(--speed) ease-out backwards;
  transition: border-color var(--speed) ease-out,
    opacity var(--speed) ease-out,
    transform var(--speed) ease-out;
}

.node:hover {
  border-color: var(--accent);
}

.node.is-selected {
  z-index: 2;
  border-color: var(--gold);
  box-shadow: 0 0 0 2px var(--gold), var(--shadow);
  transform: scale(1.02);
}

.node.dimmed {
  opacity: 0.25;
}

/* Возможный дубль из загруженного GEDCOM: пунктирная рамка */
.node.is-duplicate {
  outline: 2px dashed var(--accent);
  outline-offset: 3px;
}

.fan-node.is-duplicate {
  stroke: var(--accent);
  stroke-width: 2;
  stroke-dasharray: 5 3;
}

/* Веер предков: сектора-пути и подписи вдоль дуги */
.fan-layer {
  position: absolute;
  overflow: visible;
}

.fan-node {
  fill: var(--surface);
  stroke: var(--line);
  stroke-width: 1;
  cursor: pointer;
  animation: none;
  transition: stroke var(--speed) ease-out, opacity var(--speed) ease-out;
}

.fan-node[data-gen='0'] {
  fill: var(--accent);
  fill-opacity: 0.92;
  stroke: var(--accent);
}

.fan-node[data-gen='1'] { fill-opacity: 1; }
.fan-node[data-gen='2'] { fill-opacity: 0.93; }
.fan-node[data-gen='3'] { fill-opacity: 0.86; }
.fan-node[data-gen='4'] { fill-opacity: 0.79; }
.fan-node[data-gen='5'] { fill-opacity: 0.72; }

.fan-node:hover {
  stroke: var(--accent);
}

.fan-layer .fan-node.is-selected {
  transform: none;
  stroke: var(--gold);
  stroke-width: 2;
}

.fan-node.dimmed {
  opacity: 0.25;
}

.fan-node:focus-visible {
  outline: none;
  stroke: var(--gold);
  stroke-width: 2.5;
}

.fan-label {
  font-family: var(--font-ui);
  font-size: 11px;
  fill: var(--ink);
  pointer-events: none;
  user-select: none;
}

.fan-label[data-gen='0'] {
  font-family: var(--font-title);
  font-size: 12px;
  fill: var(--surface);
}

.fan-label[data-gen='4'],
.fan-label[data-gen='5'] {
  font-size: 10px;
}

.node-name {
  font-family: var(--font-title);
  font-size: 15px;
  line-height: 1.2;
  color: var(--ink);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.node-years {
  margin-top: 2px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--ink-muted);
}

.node-badge {
  position: absolute;
  top: -7px;
  right: -7px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid var(--surface);
  background: var(--hyp);
  color: var(--surface);
  font-size: 11px;
  line-height: 16px;
  text-align: center;
}

.node-badge.is-ok {
  background: var(--ok);
}

.panel {
  width: 300px;
  padding: 18px;
  background: var(--surface);
  border-left: 1px solid var(--line);
  overflow-y: auto;
}

.panel-title {
  margin: 0 0 6px;
  font-family: var(--font-title);
  font-size: 20px;
  font-weight: normal;
  color: var(--ink);
}

.panel-note {
  color: var(--ink-muted);
  line-height: 1.5;
}

.legend {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  background: var(--surface);
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-muted);
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 5px;
}

.legend-swatch {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.legend-swatch.is-ok {
  background: var(--ok);
}

.legend-swatch.is-hyp {
  background: var(--hyp);
}

.legend-swatch.is-spouse {
  background: var(--gold);
}

.zoom {
  display: flex;
  gap: 6px;
  margin-left: auto;
}

.zoom-button {
  width: 30px;
  height: 30px;
  color: var(--ink);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.zoom-button:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.searchbox {
  position: relative;
  flex: 1;
  max-width: 360px;
}

.searchbox .search {
  width: 100%;
  max-width: none;
}

.search-results {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 20;
  margin: 0;
  padding: 4px;
  list-style: none;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  max-height: 320px;
  overflow-y: auto;
}

.search-results[hidden] {
  display: none;
}

.search-hit {
  display: block;
  width: 100%;
  padding: 7px 10px;
  color: var(--ink);
  background: none;
  border: none;
  border-radius: 8px;
  font-family: var(--font-ui);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.search-hit:hover {
  background: var(--bg);
  color: var(--accent);
}

.search-empty {
  padding: 7px 10px;
  color: var(--ink-muted);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding: 8px 18px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  font-size: 13px;
  color: var(--ink-muted);
}

.filters-title {
  font-family: var(--font-title);
  font-size: 15px;
  color: var(--ink);
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.filter-year {
  width: 68px;
  padding: 5px 8px;
  color: var(--ink);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-family: var(--font-ui);
  font-size: 13px;
}

.filter-status {
  padding: 5px 8px;
  color: var(--ink);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-family: var(--font-ui);
  font-size: 13px;
}

.filter-alive {
  display: flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.panel-sub {
  margin: 0 0 8px;
  font-variant-numeric: tabular-nums;
  color: var(--ink-muted);
}

.panel-badge {
  display: inline-block;
  margin-bottom: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--surface);
  background: var(--hyp);
}

.panel-badge.is-ok {
  background: var(--ok);
}

.panel-section {
  margin-bottom: 14px;
}

.panel-heading {
  margin: 0 0 4px;
  font-size: 12px;
  font-weight: normal;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-muted);
}

.panel-text {
  margin: 0;
  line-height: 1.5;
  color: var(--ink);
}

.panel-links {
  margin: 0;
  padding: 0;
  list-style: none;
}

.panel-link {
  display: block;
  width: 100%;
  padding: 3px 0;
  color: var(--accent);
  background: none;
  border: none;
  font-family: var(--font-ui);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.panel-link:hover {
  text-decoration: underline;
}

.panel-empty {
  color: var(--ink-muted);
}

.panel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}

.panel-actions .button[disabled] {
  color: var(--line);
  cursor: default;
}

.panel-actions .button[disabled]:hover {
  border-color: var(--line);
  color: var(--line);
}

.kinship {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 15;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px 14px;
  max-width: calc(100% - 24px);
  padding: 10px 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  transform: translateX(-50%);
}

.kinship[hidden] {
  display: none;
}

.kinship-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kinship-title {
  font-size: 12px;
  color: var(--ink-muted);
}

.kinship-search {
  position: relative;
  flex: none;
  width: 220px;
  max-width: 220px;
}

.kinship-search .search {
  width: 100%;
}

.kinship-label {
  flex: 1 0 100%;
  margin: 0;
  font-family: var(--font-title);
  font-size: 16px;
  color: var(--accent);
}

.upload-input {
  display: none;
}

.report-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(74, 59, 42, 0.35);
}

.report {
  width: 100%;
  max-width: 460px;
  max-height: 80vh;
  padding: 20px;
  overflow-y: auto;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.report-title {
  margin: 0 0 4px;
  font-family: var(--font-title);
  font-size: 20px;
  font-weight: normal;
  color: var(--ink);
}

.report-heading {
  margin: 14px 0 6px;
  font-size: 12px;
  font-weight: normal;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-muted);
}

.report-list {
  margin: 0;
  padding-left: 18px;
  max-height: 220px;
  overflow-y: auto;
  line-height: 1.5;
  color: var(--ink);
}

.report-list.is-error {
  color: var(--hyp);
}

.report-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}

.range {
  width: 130px;
}

.slice-value {
  display: inline-block;
  min-width: 42px;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.layout-group.is-disabled {
  opacity: 0.5;
}

.layout-mode {
  padding: 5px 8px;
  color: var(--ink);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  font-family: var(--font-ui);
  font-size: 13px;
}

.minimap {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 12;
  width: 190px;
  height: 130px;
  overflow: hidden;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  cursor: pointer;
}

.minimap[hidden] {
  display: none;
}

.minimap-svg {
  display: block;
  width: 100%;
  height: 100%;
}

.minimap-node {
  fill: var(--line);
}

.minimap-frame {
  fill: rgba(169, 113, 63, 0.14);
  stroke: var(--accent);
  stroke-width: 1.5;
}

.viewport.lod-compact .node-years,
.viewport.lod-compact .node-badge {
  display: none;
}

.viewport.lod-dot .node {
  padding: 0;
  background: none;
  border: none;
  box-shadow: none;
}

.viewport.lod-dot .node-name,
.viewport.lod-dot .node-years,
.viewport.lod-dot .node-badge {
  display: none;
}

.viewport.lod-dot .node::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 9px;
  height: 9px;
  margin: -4.5px 0 0 -4.5px;
  border-radius: 50%;
  background: var(--accent);
}

.node.is-culled {
  display: none;
}

.stats-grid {
  display: flex;
  gap: 20px;
  margin: 0 0 4px;
}

.stats-cell {
  display: flex;
  flex-direction: column;
}

.stats-value {
  font-family: var(--font-title);
  font-size: 24px;
  color: var(--accent);
}

.stats-caption {
  font-size: 12px;
  color: var(--ink-muted);
}

.stats-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.stats-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 0;
  line-height: 1.6;
}

.stats-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stats-count {
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

/* Доступность: заметная обводка фокуса для клавиатуры. */
:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.node:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}

/* Уважение к системной настройке «меньше движения». */

/* Диалог печати и печатный лист (шаблон постера A0/A1) */
.print-root {
  display: none;
  --bg: #ffffff;
  --surface: #ffffff;
  --ink: #2b2118;
  --ink-muted: #7a654d;
  --line: #b99a6b;
  --line-soft: #e3d7c4;
  --accent: #a9713f;
  --gold: #c9a227;
  --green: #7C8B6B;
  --ok: #4E7A5A;
  --warn: #B07C2A;
  --hyp: #9A5B4A;
}

.print-formats {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 10px;
}

.print-option {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  color: var(--ink);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  cursor: pointer;
}

.print-metrics {
  margin: 8px 0 0;
  padding: 10px 12px;
  color: var(--ink);
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  line-height: 1.5;
  white-space: pre-line;
}

.print-metrics.is-warning {
  color: var(--hyp);
  border-color: var(--hyp);
}

.print-hint {
  color: var(--ink-muted);
  line-height: 1.5;
}

/* Лист-постер: белый фон, рамка, эмблема, заголовок и подписи */
.print-sheet {
  position: relative;
  overflow: hidden;
  background: #fff;
  color: #2b2118;
  font-family: "Linux Libertine O", Georgia, "Times New Roman", serif;
}

.print-frame {
  position: absolute;
  inset: 3mm;
  border: 0.45mm solid #2b2118;
}

.print-frame:after {
  content: "";
  position: absolute;
  inset: 1.4mm;
  border: 0.25mm solid #c9a227;
  pointer-events: none;
}

.print-head {
  position: absolute;
  left: 11mm;
  right: 11mm;
  top: 7mm;
  height: 31mm;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 8mm;
}

.print-brand {
  display: flex;
  align-items: center;
  gap: 6mm;
  min-width: 0;
}

.print-emblem {
  width: 27mm;
  height: 27mm;
  flex: none;
}

.print-titles {
  min-width: 0;
}

.print-kicker {
  margin-bottom: 1mm;
  font-family: "DejaVu Sans", sans-serif;
  font-size: 7.5pt;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: #a9713f;
}

.print-poster-title {
  margin: 0;
  font-family: "Linux Libertine O", Georgia, "Times New Roman", serif;
  font-size: 31pt;
  font-weight: normal;
  letter-spacing: 0.08em;
  line-height: 1;
  color: #2b2118;
}

.print-poster-sub {
  margin-top: 2.4mm;
  font-size: 15pt;
  line-height: 1.1;
  color: #4a3b2a;
}

.print-poster-note {
  margin-top: 1.3mm;
  font-family: "DejaVu Sans", sans-serif;
  font-size: 9pt;
  color: #7a654d;
}

.print-legend {
  flex: none;
  text-align: right;
  font-family: "DejaVu Sans", sans-serif;
  font-size: 8pt;
  line-height: 1.65;
  color: #7a654d;
}

.print-legend-line {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2mm;
}

.print-swatch {
  display: inline-block;
  width: 7mm;
  height: 1.2mm;
  border-radius: 1mm;
}

.print-swatch.brown {
  background: #a9713f;
}

.print-swatch.gold {
  background: #c9a227;
}

.print-rule {
  position: absolute;
  left: 11mm;
  right: 11mm;
  top: 41mm;
  height: 0;
  border-top: 0.5mm solid #2b2118;
}

.print-rule:after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 1.2mm;
  border-top: 0.22mm solid #c9a227;
}

.print-body {
  position: absolute;
  overflow: hidden;
  background: #fff;
}

.print-viewport {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0 !important;
}

.print-gen {
  position: absolute;
  left: 4.2mm;
  width: 4.5mm;
  transform: translateY(-50%);
  font-family: "DejaVu Sans", sans-serif;
  font-size: 8pt;
  text-align: center;
  letter-spacing: 0.03em;
  color: #a9713f;
}

.print-foot {
  position: absolute;
  left: 11mm;
  right: 11mm;
  bottom: 4.5mm;
  display: flex;
  justify-content: space-between;
  font-family: "DejaVu Sans", sans-serif;
  font-size: 7.5pt;
  color: #8a7358;
}


/* Широкий диалог печати с предпросмотром листа */
.print-dialog {
  width: min(1160px, 94vw);
  max-width: none;
  max-height: 92vh;
  padding: 22px 24px 18px;
}

.print-layout {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 22px;
  align-items: start;
  margin-top: 6px;
}

.print-controls .report-heading {
  margin-top: 0;
}

.print-preview-wrap {
  min-width: 0;
}

.print-preview-frame {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 500px;
  max-height: 56vh;
  padding: 12px;
  overflow: hidden;
  background: #ece3d3;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.print-preview-holder {
  position: relative;
  flex: none;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(74, 59, 42, 0.16);
}

.print-root.print-preview {
  display: block;
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  pointer-events: none;
}

.print-preview-note {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-muted);
}

@media (max-width: 900px) {
  .print-layout {
    grid-template-columns: 1fr;
  }

  .print-preview-frame {
    height: 360px;
  }
}

.print-preview-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.print-preview-grid-v {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 0.25mm dashed rgba(169, 113, 63, 0.85);
}

.print-preview-grid-h {
  position: absolute;
  left: 0;
  right: 0;
  border-top: 0.25mm dashed rgba(169, 113, 63, 0.85);
}

.print-preview-tile {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26mm;
  height: 26mm;
  transform: translate(-50%, -50%);
  font-family: "DejaVu Sans", sans-serif;
  font-weight: bold;
  font-size: 14mm;
  line-height: 1;
  color: #fff;
  background: rgba(169, 113, 63, 0.82);
  border-radius: 50%;
}

/* Мозаика A4: каждый лист — вырезка общего постера */
.print-a4-page {
  position: relative;
  overflow: hidden;
  contain: strict;
  background: #fff;
  page-break-after: always;
  break-after: page;
}

.print-a4-page:last-child {
  page-break-after: auto;
  break-after: auto;
}

.print-a4-clip {
  position: absolute;
  inset: 0;
  overflow: hidden;
  contain: strict;
}

.print-a4-clip .print-sheet {
  position: absolute;
}

/* Карточки и связи в стиле постера */
.print-root .node {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 7px 9px;
  background: #fff;
  color: #2b2118;
  border: 0.32mm solid #b99a6b;
  border-radius: 2.2mm;
  box-shadow: none;
  text-align: center;
  overflow: hidden;
  cursor: default;
  animation: none !important;
  transition: none !important;
  transform: none !important;
  opacity: 1 !important;
}

.print-root .node-name {
  font-family: "Linux Libertine O", Georgia, "Times New Roman", serif;
  font-weight: normal;
  line-height: 1.08;
  color: #2b2118;
}

.print-root .node-years {
  font-family: "DejaVu Sans", sans-serif;
  color: #7a654d;
}

.print-root .node-badge {
  display: none !important;
}

.print-root .node.print-focus {
  background: #fbf3e3;
  border-color: #a9713f;
  border-width: 0.55mm;
}

.print-root .node.is-selected {
  transform: none !important;
  box-shadow: none;
  border-color: #a9713f;
}

.print-root .node.dimmed {
  opacity: 1 !important;
}

.print-root .node.is-duplicate {
  outline: none !important;
}

.print-root .node.is-culled {
  display: flex !important;
}

.print-root .edge {
  fill: none;
  stroke: #9a7b52 !important;
  stroke-width: 1.5px !important;
  opacity: 0.9 !important;
  animation: none !important;
  stroke-dashoffset: 0 !important;
  vector-effect: non-scaling-stroke;
}

.print-root .edge-spouse {
  stroke: #c9a227 !important;
  stroke-width: 1.7px !important;
}

.print-root .fan-node {
  transition: none !important;
}

@media print {
  html,
  body {
    height: auto !important;
    margin: 0 !important;
    overflow: visible !important;
    background: #fff !important;
  }

  #app {
    display: none !important;
  }

  .print-root {
    display: block !important;
  }

  .print-root,
  .print-root * {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .print-sheet {
    page-break-after: avoid;
    break-after: avoid;
  }
}

@media (prefers-reduced-motion: reduce) {
  .node,
  .viewport.view-in,
  .edge {
    animation: none;
  }

  .edge {
    stroke-dashoffset: 0;
  }

  .button,
  .tab,
  .node,
  .zoom-button {
    transition: none;
  }
}
`;
