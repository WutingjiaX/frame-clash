import { readSettings, selectedSlot } from '../src/runtime/selection.js';

// Start the selected unit over the wire while the main bundle is downloading.
// Resolve the URL exclusively from the build manifest, never from query text.
const choices = __HANGAR__;
const { slot } = readSettings('config', { slot: __START_SLOT__ });
const id = selectedSlot(choices, new URLSearchParams(location.search), slot);
const href = choices[id]?.url;
if (href) {
  const preload = document.createElement('link');
  preload.rel = 'preload';
  preload.as = 'fetch';
  preload.crossOrigin = 'anonymous';
  preload.href = href;
  document.head.appendChild(preload);
}

import(__GAME__).catch((error) => {
  console.error(error);
  const panel = document.getElementById('loading');
  if (!panel) return;
  panel.textContent = '连接中断，未能下载游戏。';
  const again = document.createElement('button');
  again.textContent = '重新连接';
  again.onclick = () => location.reload();
  panel.appendChild(again);
});
