'use strict';

/**
 * Точка входа движка «Корнеслов».
 * @module engine/main
 */

/**
 * Запускает движок и рисует стартовый экран.
 * @return {void}
 */
export function boot() {
  const app = document.getElementById('app');
  if (!app) {
    return;
  }
  app.textContent = '';
  const title = document.createElement('h1');
  title.textContent = 'Корнеслов';
  app.appendChild(title);
}
