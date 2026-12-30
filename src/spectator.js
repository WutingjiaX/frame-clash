import {pilotLevels,levelFields,pilotSettings} from './pilotLevels.js';
import {readSettings} from './runtime/selection.js';
import {units,arenas} from './common.js';
import {VERSUS,SQUAD,watchMode,watchFormats} from './content/modes.js';
import {seats,weaponResults} from './simulation/match.js';
import {icon,escapeHTML as esc,fmtTime} from './icons.js';
import {modeHub} from './modeHub.js';
import {extraUnits,formatSize,sizes,switchTeamSizes} from './formation.js';

const btn=(action,text,cls='')=>`<button data-act="${action}" class="${cls}">${text}</button>`;
const name=(ui,a)=>esc(ui.name(a.id));
const label=(ui,a)=>`<b style="color:${a.tint}">${a.badge}</b> ${name(ui,a)}`;

export function setup(ui,format,random=false){
 const app=ui.app;
 if(!app.watchConfig){
   const defaults=Object.fromEntries(levelFields.map(k=>[k,2]));
   const saved=readSettings('watch-ai',{...defaults,bossRank:2});
   app.watchConfig={...extraUnits,...app.cfg,mode:VERSUS,blue:1,red:1,alternate_blue:0,alternate_red:0,
     watch:'free',operation:0,reinforce:0,diff:2,ally:3,other:6,...defaults,...pilotSettings(saved),
     bossRank:[0,1,2].includes(saved.bossRank)?saved.bossRank:2}
 }
 const c=app.watchConfig;
 if(format==='1v1'||format==='2v2'){
    switchTeamSizes(c,VERSUS);c.mode=VERSUS;
    c.blue=c.red=+format[0];format='free'
 }
 if(Object.hasOwn(watchFormats,format))c.watch=format;
 if(c.watch!=='campaign')c.diff=Math.min(2,c.diff);
 switchTeamSizes(c,watchMode(c));
 c.mode=watchMode(c);
 const keys=seats(c.watch,c);
 if(random){
    const pool=[];
    for(const key of keys){
       if(!pool.length)pool.push(...units.keys());
       c[key]=pool.splice(Math.floor(Math.random()*pool.length),1)[0]
    }
 }
 try{localStorage.setItem('local-arena-v1-watch-ai',JSON.stringify({...pilotSettings(c),bossRank:c.bossRank}))}catch{}
 modeHub(ui,true);
 ui.layer.querySelectorAll('[data-watch]').forEach(select=>select.onchange=()=>{
    c[select.dataset.watch]=+select.value;
    if(keys.includes(select.dataset.watch)||select.dataset.watch.startsWith('ai_')||select.dataset.watch==='bossRank')setup(ui)
 })
}
const roster=sim=>sim.mission?[sim.player]:sim.actors;
function titleOf(c){
 const title=watchFormats[c.watch]||watchFormats.free;
 if(c.watch==='ffa')return title+' · '+seats('ffa',c).length+' 机';
 if(c.watch==='raid')return title+' · '+sizes(c).blue+' 机';
 if(c.watch==='campaign'||c.watch==='relay')return title;
 return title+'  '+formatSize(sizes(c))
}
export function broadcast(ui,sim){
 const list=ui.castList=roster(sim);
 ui.close();ui.main.className='broadcast';ui.main.scrollTop=0;
 ui.main.innerHTML=`<div class="cast-head"><small title="ECLIPSE-09 / 2026.12.22-r2">E/09</small><span>●　${titleOf(sim.cfg)}${sim.armada?' · '+sim.orbitName:''}</span><strong></strong>${btn('pause',icon('pause')+'暂停')}</div>
   <div class="cast-seats${list.length>8?' cast-large':''}" style="--count:${list.length>8?Math.max(...Object.values(sizes(sim.cfg))):list.length}">
   ${list.map((a,i)=>`<button data-act="camera:${i}" style="--seat:${a.tint};--side:${a.team+1};--slot:${(a.flightIndex??i)+1}" title="跟随 ${a.badge}（${i+1}） · ${pilotLevels[a.aiLevel]??'任务驾驶'}">
     <span>${label(ui,a)}</span><em></em><i></i><small></small></button>`).join('')}</div>
   <div class="cast-foot">${btn('camera:wide','全景')+btn('cockpit','驾驶舱 F2','cast-seat-view')+btn('camera:next','切换跟随')+btn('rate','1×')+btn('lineup','改阵容')}</div>`;
 ui.cards=Array.from(ui.main.querySelectorAll('.cast-seats button'));
 ui.clock=ui.main.querySelector('strong');
 ui.viewButton=ui.main.querySelector('.cast-seat-view');
 ui.wideButton=ui.main.querySelector('[data-act="camera:wide"]');
 updateBoard(ui,sim)
}
function setText(el,value){if(el.textContent!==value)el.textContent=value}
export function updateBoard(ui,sim){
 const prefix=sim.mission?sim.mission.name+' · ':sim.armada?sim.fleet.flag(0).hp+' / '+sim.fleet.flag(1).hp+' · ':'';
 setText(ui.main.querySelector('[data-act="rate"]'),ui.app.rate+'×');
 setText(ui.clock,prefix+(sim.relay?'第 '+sim.wave+' 波 / 7':sim.training?'∞':fmtTime(Math.ceil(sim.timeLeft))));
 ui.cards.forEach((card,i)=>{
    const a=ui.castList[i];
    card.classList.toggle('on',!sim.wide&&sim.player===a);
    if(card.disabled!==a.dead)card.disabled=a.dead;
    if(card.health!==a.hp||a.dead){
       card.health=a.hp;
       setText(card.querySelector('em'),a.dead?a.respawn>0?Math.ceil(a.respawn)+'s':'出局':String(a.hp));
       card.querySelector('i').style.transform='scaleX('+a.hp/a.max+')'
    }
    setText(card.querySelector('small'),'输出 '+a.dealt+'　击破 '+a.kills)
 });
 const cockpit=!!ui.app.cockpit?.active;
 ui.main.classList.toggle('from-seat',cockpit);
 ui.viewButton.classList.toggle('on',cockpit);
 ui.wideButton.classList.toggle('on',!!sim.wide)
}
export function camera(sim,v){
 if(v==='wide'){sim.wide=true;return}
 const list=roster(sim);
 const next=v==='next'?list.slice(list.indexOf(sim.player)+1).concat(list).find(a=>!a.dead):list[+v];
 if(next&&!next.dead){sim.wide=false;sim.player=next}
}
export function standings(ui,sim){
 const {winner,draw,timeout,t}=sim.result,c=sim.cfg;
 const victor=sim.actors.find(a=>a.team===winner);
 const title=sim.relay?(sim.result.win?'挑战成功':'挑战结束')+' · 通过 '+sim.cleared+'/7 波':sim.raid?sim.spec.name+' · '+(sim.result.win?'讨伐成功':'讨伐失败')+'　破坏 '+sim.result.fractures+'/4':sim.mission?(sim.result.win?'任务完成':'任务失败'):draw?'平局':(sim.mode===SQUAD||sim.armada?'AB'[winner]+' 队':label(ui,victor))+' 获胜';
 const rows=(sim.mission?[sim.player]:sim.actors).map(a=>`<details style="--seat:${a.tint}">
    <summary><span>${label(ui,a)} · ${pilotLevels[a.aiLevel]??'任务驾驶'}</span><b>${a.kills}</b><b>${a.dealt}</b><b>${a.hp?Math.max(1,Math.round(100*a.hp/a.max))+'%':'出局'}</b></summary>
    ${weaponResults([a]).map(w=>`<div>${esc(w.name)}<b>${w.damage}</b></div>`).join('')||'<div>未造成伤害</div>'}
    </details>`).join('');
 ui.close();ui.main.className='cast-result';ui.main.scrollTop=0;
 ui.main.innerHTML=`<section class="panel watch-panel"><div class="code">${titleOf(c)}　/　${sim.mission?.name||sim.orbitName||arenas[c.map].name}　/　${fmtTime(t)}</div>
    <h2>${title}</h2>
    <div class="watch-table"><span>参战机体</span><span>击破</span><span>输出</span><span>耐久</span></div>
    ${rows}<p>${timeout?'时间到。':''}点击机体查看各武器输出。</p>
    <div class="watch-modes">${btn('hangar','返回机库')+btn('lineup','改阵容')+btn('restart','再来一局','accent')}</div></section>`
}
