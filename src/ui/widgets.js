import { escapeHTML as esc, icon } from '../icons.js';
export const $ = (s) => document.getElementById(s);
export const button = (fn, inner, cls = '', label = '', pressed) =>
  `<button type="button" data-act="${fn}" class="${cls}"${pressed == null ? '' : ' aria-pressed="' + pressed + '"'} ${label ? 'title="' + esc(label) + '" aria-label="' + esc(label) + '"' : ''}>${inner}</button>`;
export const ib = (type, text, cls = '') => button(type, icon(type), cls + ' square', text);
export const eyebrow = (en, cn) => `<div class="eyebrow"><b>${en}</b><i></i>${cn}</div>`;
export const key = (k) => `<kbd>${k}</kbd>`;
export const close = () => button('close', icon('close'), 'square close', '返回 Esc');
