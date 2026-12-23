'use strict';

/**
 * Тема оформления «Корнеслов»: стили и токены.
 * @module engine/theme
 */

/**
 * Готовый CSS темы (пергамент).
 * @type {string}
 */
export const CSS = `
:root {
  --color-bg: #F6EFE3;
  --color-ink: #4A3B2A;
  --color-accent: #A9713F;
  --color-line: #D8C6A8;
  --font-title: Georgia, 'Times New Roman', serif;
  --font-text: Georgia, 'Times New Roman', serif;
  --space: 8px;
}

html,
body {
  margin: 0;
  padding: 0;
  background: var(--color-bg);
  color: var(--color-ink);
  font-family: var(--font-text);
}

#app {
  padding: calc(var(--space) * 4);
}

#app h1 {
  margin: 0;
  color: var(--color-accent);
  font-family: var(--font-title);
  font-weight: normal;
  letter-spacing: 0.05em;
}
`;

/**
 * Токены темы для кода.
 * @type {Object<string, string>}
 */
export const TOKENS = {
  bg: '#F6EFE3',
  ink: '#4A3B2A',
  accent: '#A9713F',
  line: '#D8C6A8',
};
