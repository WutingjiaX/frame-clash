import {levelSummary} from '../pilotLevels.js';
import { SQUAD, ARMADA, RAID, modes } from '../content/modes.js';
import { button, key } from './widgets.js';
import { debrief, afterAction, debriefButtons } from '../campaignUI.js';
import { raidSpec } from '../raidData.js';
import { escapeHTML as esc, fmtTime } from '../icons.js';
import { campaignOf, missionNo, campaignDifficulties } from '../campaigns.js';
import { formatSize, sizes } from '../formation.js';
import { arenas } from '../common.js';
export function finishPreview(ui) {
  ui.close();
  ui.main.className = 'results';
  ui.main.innerHTML = `<div class="result-inner won"><div class="code">FINAL STRIKE　 /　 终结预演</div>
     <div class="result-buttons">${button('hangar', '返回机库 ' + key('ESC'), 'alt')}${button('restart', '再看一次 ' + key('ENTER'), 'accent')}</div></div>`;
}
export function results(ui, r) {
  const m = ui.app.sim.mission,
    summary = m && debrief(ui.app.sim, ui.app.pilots.profile);
  const c = ui.app.sim.cfg,
    team = (c.mode === SQUAD || c.mode === ARMADA || c.mode === RAID) && !c.online;
  const rows = (r.weapons || [])
    .map(({ unit, name, damage }) => {
      const share = r.damage ? (100 * damage) / r.damage : 0;
      const source = team ? '<small>' + (unit ? '僚机 ' + unit : '主机') + '</small>' : '';
      return `<li><span class="weapon-name">${source}${esc(name)}</span>
         <i class="weapon-track"><i style="width:${share}%"></i></i>
         <b>${damage.toLocaleString('en-US')}</b><span class="weapon-share">${share < 0.1 ? '&lt;0.1' : share.toFixed(1)}%</span></li>`;
    })
    .join('');
  ui.close();
  ui.main.className = 'results';
  ui.main.scrollTop = 0;
  ui.main.innerHTML = `<div class="result-inner ${r.win ? 'won' : 'lost'}${m ? ' op-results' : ''}">
     <div class="code">${m ? campaignOf(m.id).name + '　 /　 ' + missionNo(m) + '　' + m.name : (c.mode < 2 ? '自由对战 ' + formatSize(sizes(c)) : modes[c.mode].tag) + '　 /　 ' + (ui.app.sim.orbitName || arenas[c.map].name)}　 /　 ${c.online ? 'ONLINE PVP' : m ? campaignDifficulties[c.diff] : levelSummary(c)}</div>
     <div class="result-title"><div class="winner">${r.draw ? 'DRAW' : r.win ? 'VICTORY' : 'DEFEAT'}</div>
     <h3>${m ? summary.title : r.draw ? '平局' : r.win ? '作战胜利' : r.timeout ? '时间耗尽' : '作战失败'}</h3></div>${c.online ? `<p>${esc(r.reason)}</p>` : ''}
     ${m ? afterAction(ui.app.sim, summary) : ''}
     ${r.build ? `<p class="armada-report">通过 ${r.cleared}/7 波　${r.build.map(c=>c.name+' Lv.'+c.rank).join('　')}</p>` : ''}
     ${c.mode === RAID ? `<p class="armada-report">${raidSpec(c).name}　部位摧毁 ${r.fractures}/4　剩余耐久 ${r.bossHP}</p>` : ''}
     ${r.armada ? `<p class="armada-report">个人战绩　对舰输出 ${r.armada.shipDamage.toLocaleString('en-US')}　击沉 ${r.armada.sunk}　瘫痪设备 ${r.armada.disabled}　引爆反应堆 ${r.armada.breaches}　击落量产机 ${r.armada.escorts}　破坏部位 ${r.armada.fractures}</p>` : ''}
     <div class="scores">${[
       [team ? '全队击破' : '击破', r.kills],
       [team ? '全队伤害' : '造成伤害', r.damage],
       ['最高连击', r.combo],
       ['射击命中', r.accuracy + '%'],
       ['战斗用时', fmtTime(r.t)]
     ]
       .map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`)
       .join('')}</div>
     <div id="pilot-receipt" aria-live="polite">${ui.app.pilots.report(ui.app.sim)}</div>
     <section class="weapon-report" aria-label="武器伤害明细">
       <div class="weapon-heading"><h4>${team ? '全队武器输出' : '武器输出'}</h4><span>伤害</span><span>占比</span></div>
       ${rows ? `<ol>${rows}</ol>` : '<p>本局未对敌方机体造成伤害</p>'}
     </section>
     <div class="result-buttons">${m ? debriefButtons(summary) : c.online ? button('netLeave', '返回联机大厅 ' + key('ENTER'), 'accent') : button('hangar', '返回机库 ' + key('ESC'), 'alt') + button('restart', '再战一局 ' + key('ENTER'), 'accent')}</div></div>`;
}
