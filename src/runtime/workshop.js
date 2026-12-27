import { HINU } from '../content/roster.js';
import { units } from '../common.js';
import { $ } from '../screens.js';
import { draftStatus } from '../workshop.js';
import { inspectRig, prepareFoundry } from '../foundry.js';
import { save } from './settings.js';
import { deckFor } from '../resources/catalog.js';
import { storeSlot, readSlot } from '../resources/saves.js';

export function dropDraft(app) {
  cancelAnimationFrame(app.calID);
  app.calID = null;
  app.compareModel = false;
  const d = app.draft;
  if (!d) return;
  const active = app.models[app.cfg.slot];
  if (d.avatar !== active) d.avatar.dispose();
  if (d.src !== active?.src) d.src.dispose();
  app.draft = null;
}
export function openModel(app, section = 'asset') {
  if (app.screen !== 'home') return;
  const i = app.cfg.slot,
    cur = app.models[i];
  app.dropDraft();
  app.draft = cur ? { avatar: cur, opts: { ...cur.options }, src: cur.src, files: app.sources[i] } : null;
  app.ui.main.hidden = true;
  app.bgDirty = true;
  app.ui.model(section);
  const rig = app.rig;
  inspectRig(rig, deckFor(i), () => app.rig === rig && app.ui.modal === 'model').catch((err) =>
    console.warn('保留当前机体精度', err)
  );
}
export function prepareGroup(app, files) {
  app.ui.toast('', 0);
  app.importVersion++;
  app.testing = false;
  app.dropDraft();
  app.modelView();
  const order = [app.cfg.slot, ...Array.from(units.keys()).filter((s) => s !== app.cfg.slot)];
  order.sort((a, b) => Number(!!app.models[a]) - Number(!!app.models[b]));
  const picks = files.map((file, i) => ({ slot: order[i], file }));
  app.batch = picks;
  app.ui.main.hidden = false;
  app.ui.multi();
}
export function assignGroup(app, index, slot) {
  if (!app.batch || app.applyingGroup) return;
  const b = app.batch,
    old = b[index].slot,
    other = b.find((x, i) => i !== index && x.slot === slot);
  if (other) other.slot = old;
  b[index].slot = slot;
  app.ui.multi();
}
export async function importer(app, slot) {
  // User-provided avatars keep the light rifle, binders and fins, while
  // stock aircraft use the articulated links of the primary model.
  if (slot === HINU) await prepareFoundry(['nu_reserve']);
  if (!app.tools) {
    const [tools] = await Promise.all([import('../local.js'), prepareFoundry(['pilot_ranger'])]);
    tools.configureTextures(app.renderer);
    app.tools = tools;
  }
  return app.tools;
}
export async function equipGroup(app) {
  const group = app.batch;
  if (!group || app.applyingGroup) return;
  app.applyingGroup = true;
  const id = ++app.importVersion,
    prepared = [];
  let current = '',
    committed = false;
  try {
    for (const { slot, file } of group) {
      current = file.name;
      app.ui.toast('正在读取 ' + (prepared.length + 1) + ' / ' + group.length + '  ·  ' + current, 60000);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (id !== app.importVersion) return;
      const { parseFiles, Avatar, defaults } = await app.importer(slot);
      const src = await parseFiles([file]);
      const item = { src, slot, files: [file], opts: { ...defaults(), label: src.name } };
      prepared.push(item);
      if (id !== app.importVersion) return;
      item.avatar = new Avatar(src, item.opts);
    }
    // Swap only after the complete set has been checked.
    const old = [];
    for (const { slot, files, avatar } of prepared) {
      if (app.models[slot]) old.push(app.models[slot]);
      app.models[slot] = avatar;
      app.sources[slot] = files;
    }
    committed = true;
    app.cfg.slot = prepared[0].slot;
    if (app.cfg.enemy === app.cfg.slot) app.cfg.enemy = prepared[1].slot;
    save('config', app.cfg);
    app.closeModal();
    for (const a of old) {
      a.dispose();
      a.src.dispose();
    }
    try {
      await Promise.all(prepared.map(({ slot, files, opts }) => storeSlot(slot, { files, opts })));
      app.ui.toast('已装配 ' + group.length + ' 台模型，可切换装备槽预演和微调。');
    } catch {
      app.ui.toast('已装配。浏览器存储空间不足或未授权，部分模型下次需要重新导入。', 5500);
    }
  } catch (e) {
    if (id === app.importVersion)
      app.ui.toast('无法导入 ' + current + '。' + (e.message || '请检查文件。').slice(0, 140), 5800);
  } finally {
    if (!committed)
      for (const item of prepared) {
        item.avatar?.dispose();
        item.src.dispose();
      }
    if (id === app.importVersion) app.applyingGroup = false;
  }
}
export async function loadFiles(app, files) {
  if (app.restoring) await app.restored;
  if (app.screen !== 'home' || !files.length || app.applyingGroup) return;
  if (app.ui.modal !== 'model') app.openModel();
  if (files.length > 1 && files.every((f) => /[.](glb|vrm)$/i.test(f.name))) {
    if (files.length > units.length) {
      app.ui.toast(`最多可同时装配 ${units.length} 个单文件模型。`);
      return;
    }
    app.prepareGroup(files);
    return;
  }
  const id = ++app.importVersion;
  app.ui.toast('正在读取本地模型…', 15000);
  try {
    const { parseFiles, Avatar, defaults } = await app.importer();
    const src = await parseFiles(files);
    if (id !== app.importVersion) {
      src.dispose();
      return;
    }
    const opts = defaults();
    opts.label = src.name;
    const avatar = new Avatar(src, opts);
    app.dropDraft();
    app.draft = { src, opts, avatar, files };
    app.orbit.yaw = -0.28;
    app.orbit.zoom = 1;
    app.orbit.pitch = 0;
    app.modelView();
    app.ui.model('space');
    app.ui.toast('模型已载入。校准后点「确认装配」保存。');
  } catch (e) {
    if (id === app.importVersion)
      app.ui.toast('导入失败。' + (e.message || '请检查文件格式和贴图。').slice(0, 154), 5500);
  }
}
export function calibrate(app, key, value, live = false) {
  const d = app.draft;
  if (!d) return;
  d.opts[key] = value;
  if (live && $('cal-' + key)) $('cal-' + key).textContent = value.toFixed(2);
  cancelAnimationFrame(app.calID);
  const go = () => {
    app.calID = null;
    if (app.draft !== d) return;
    const old = d.avatar;
    try {
      const next = new app.tools.Avatar(d.src, d.opts);
      d.avatar = next;
      app.modelView();
      app.appear = 0;
      if (old !== app.models[app.cfg.slot]) old.dispose();
      if (!live) app.ui.model();
      else {
        $('rigType').textContent = next.rigType;
        $('work-status').textContent = draftStatus(app);
      }
    } catch (e) {
      app.ui.toast(e.message);
    }
  };
  if (live) app.calID = requestAnimationFrame(go);
  else go();
}
export async function useModel(app) {
  const slot = app.cfg.slot,
    d = app.draft;
  if (!d) return;
  if (app.calID) {
    cancelAnimationFrame(app.calID);
    app.calID = null;
    app.calibrate('label', d.opts.label);
  }
  d.avatar.name = d.avatar.options.label = (d.opts.label || d.src.name).trim() || d.src.name;
  const prev = app.models[slot];
  app.draft = null;
  app.models[slot] = d.avatar;
  app.sources[slot] = d.files;
  app.closeModal();
  if (prev && prev !== d.avatar) {
    prev.dispose();
    if (prev.src !== d.src) prev.src.dispose();
  }
  try {
    await storeSlot(slot, { files: d.files, opts: d.opts });
    app.ui.toast('已装配并保存在此浏览器。');
  } catch {
    app.ui.toast('装配完成。本次可以使用，浏览器未允许保存，下次需重新导入。', 5400);
  }
}
export async function removeModel(app) {
  const i = app.cfg.slot,
    old = app.models[i];
  app.dropDraft();
  delete app.models[i];
  delete app.sources[i];
  app.closeModal();
  if (old) {
    old.dispose();
    old.src.dispose();
  }
  try {
    await storeSlot(i, null);
    app.ui.toast('已卸下模型，源文件保留在原处。');
  } catch {
    app.ui.toast('当前场次已卸下。');
  }
}
export async function restoreModels(app) {
  for (const i of units.keys()) {
    let record;
    try {
      record = await readSlot(i);
    } catch {
      return;
    }
    if (!record?.files || app.models[i]) continue;
    try {
      const { parseFiles, Avatar } = await app.importer(i);
      const src = await parseFiles(record.files);
      if (app.models[i] || (app.ui.modal === 'model' && app.cfg.slot === i)) {
        src.dispose();
        continue;
      }
      app.sources[i] = record.files;
      app.models[i] = new Avatar(src, record.opts);
      if (app.screen === 'home' && !app.ui.modal) {
        if (app.cfg.slot === i) app.modelView();
        app.ui.lobby();
      }
    } catch {
      app.ui.toast('装备槽 ' + units[i].code + ' 的存档读取失败，可重新导入。');
    }
  }
}
