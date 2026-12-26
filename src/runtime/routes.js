import { HINU } from '../content/roster.js';
import { units } from '../common.js';
import { campaignOf, missionById, chapterById } from '../campaigns.js';
import { setup } from '../spectator.js';

// Resolve a deep link only after loading the pilot and local customisations.
// An explicit action during restoration has priority over an address-bar link.
export async function route(app, params) {
  const pending = app.waitForStart;
  app.waitForStart = false;
  if (app.screen !== 'home' || app.ui.modal) return;
  if (pending) return app.launch(pending);
  const view = params.get('view'),
    launch = params.get('launch') === '1';
  const chapter = chapterById(view);
  if (chapter) {
    const mission = missionById(params.get('mission'));
    const id = mission && campaignOf(mission.id) === chapter ? mission.id : null;
    if (launch) return app.board.launch(id || chapter.missions[0].id);
    return app.board.open(id, chapter.id);
  }
  switch (view) {
    case 'pilot':
    case 'login':
      return app.pilots.open(view);
    case 'campaign':
      return app.board.open(params.get('mission'));
    case 'reentry':
      return app.board.launch('reentry');
    case 'head':
    case 'detail':
      if (view === 'head' && (app.cfg.slot === HINU || app.rig?.sf || app.rig?.impulse)) return app.openModel('head');
      if (app.rig?.pt || app.rig?.sf) {
        app.ui.study = view === 'head' ? 'visor' : params.get('part');
        return app.openModel('detail');
      }
      break;
    case 'motion':
      return app.playDemo(Number(params.get('take')) - 1);
    case 'armada':
    case 'raid':
    case 'damage':
    case 'xframe':
      await app.launch();
      if (app.sim?.training) {
        app.sim.player.focus = 0;
        app.sim.cd = 0;
      }
      return;
    case 'finale':
      return app.launch({ previewFinish: true });
    case 'physics':
    case 'melee':
    case 'beam':
    case 'cockpit':
    case 'clash': {
      const id = params.get('frame'),
        orbit = params.get('map') === 'orbit';
      const slot = /^[0-9]+$/.test(id) && units[+id] ? +id : app.cfg.slot;
      if (view === 'physics') return app.testDrive(slot, orbit ? 3 : 0);
      if (view === 'melee') return app.launch({ meleeDrill: slot });
      const clash = view === 'clash';
      return app.launch({
        practice: {
          kind: clash ? 'clash' : 'beam',
          slot: id || params.has('unit') ? slot : clash ? 9 : 3,
          map: orbit ? 3 : clash ? 0 : 2,
          ...(clash ? { far: params.get('range') === 'far' } : {})
        }
      });
    }
    case 'recovery':
      if ((await app.launch({ recoveryDrill: true })) !== false)
        app.ui.toast('受身练习　·　T 切换近战陪练 / 静止靶', 1150);
      return;
    case 'loadout':
      return app.loadout.open(false, false, params.get('kit'));
    case 'online':
      return app.online.open();
    case 'modes':
      return app.ui.match();
  }
  if (params.has('watch')) {
    setup(app.ui, params.get('watch'));
    if (launch) return app.command('playWatch');
  } else if (view === 'arsenal' || location.pathname === '/arsenal/') app.openModel();
}
