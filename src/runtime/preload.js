import { streaming } from '../resources/bytes.js';
import { planBattle } from './session.js';

// Don't speculate on the first paint or when browsing unit tiles. Warm only
// the selected lineup if the user actually lingers on a launch control.
export function warmOnIntent(app) {
  if (!streaming) return;
  const selector = '[data-act="start"],[data-act="launchMatch"],[data-act="playWatch"]';
  let timer;
  function intent(event) {
    const button = event.target.closest?.(selector);
    if (!button || (event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const net = navigator.connection;
      if (net?.saveData || /2g/.test(net?.effectiveType)) return;
      if (document.hidden || app.screen !== 'home' || app.busy || app.restoring) return;
      if (!button.isConnected || button.disabled || !button.matches(':hover,:focus-visible')) return;
      const act = button.dataset.act;
      const watch = act === 'playWatch';
      if (app.ui.modal !== (watch ? 'watch' : act === 'launchMatch' ? 'match' : '')) return;
      const request = watch ? { watchConfig: app.watchConfig } : {};
      const { resources } = planBattle(app, request);
      // Never commit a scene or select a unit on hover. A failed warm-up may
      // be retried by the real launch, which owns the progress and error UI.
      if (!app.resources.has(resources)) app.resources.prepare(resources).catch(() => {});
    }, 170);
  }
  document.addEventListener('pointerover', intent);
  document.addEventListener('focusin', intent);
}
