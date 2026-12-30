import {levelFor,pilotLevels,PERFECT,localSeats} from './pilotLevels.js';
import {seats} from './simulation/match.js';
import {RAID,raidSpec,raidBosses,raidMap} from './raidData.js';
import {units,arenas} from './common.js';
import {SQUAD,ARMADA,RELAY,TRAINING,sorties,modes,difficulties,watchFormats} from './content/modes.js';
import {operations,campaignOf,campaignDifficulties} from './campaigns.js';
import {earnsXP,earnings,victoryXP} from './career.js';
import {icon,escapeHTML as esc} from './icons.js';
import {formation,sizes,formatSize,teamLimit,counts,soloSeats,soloBadge} from './formation.js';

const routes=[
 ...sorties.map(([id,glyph])=>['config:mode:'+id,modes[id].name,id===TRAINING?modes[id].tag:modes[id].en,glyph]),
 ['campaign','战役模式','CAMPAIGN','pin'],
 ['watch','电子斗蛐蛐','CPU × CPU','play'],
 ['online','联机对战','ONLINE','controls']
];
const btn=(action,label,on=false,cls='')=>`<button type="button" data-act="${action}" class="${cls}${on?' chosen':''}" aria-pressed="${on}">${label}</button>`;
const select=(key,caption,labels,value,watch=false)=>`<select aria-label="${caption}" data-${watch?'watch':'fit'}="${key}">${labels.map((name,i)=>`<option value="${i}"${i===value?' selected':''}>${esc(name)}</option>`).join('')}</select>`;
const pilotSelect=(c,key,badge,watch)=>{
 const n=levelFor(c,key);
 return '<span class="pilot-choice rank-'+n+'">'+select('ai_'+key,badge+' AI 难度',pilotLevels,n,watch)+'</span>'
};
const indexLabel=(number,title)=>`<strong><i>${number}</i>${title}</strong>`;
function panel(ui,active,body,footer,watch,largeLineup){
 const old=ui.layer.querySelector('.sortie-hub'),scroll=old?.querySelector('.hub-scroll')?.scrollTop||0;
 const menu=routes.map(([act,title,sub,glyph])=>btn(act,`${icon(glyph)}<span>${title}<small>${sub}</small></span>${icon('arrow')}`,active===act)).join('');
 ui.dialog(watch?'watch':'match','模式选择','SORTIE',`<nav class="hub-nav" aria-label="作战模式">${menu}</nav>
   <section class="hub-main"><div class="hub-scroll">${body}</div><footer>${footer}</footer></section>`,'sortie-hub matcher'+(watch?' cpu-room':'')+(largeLineup?' large-lineup':''));
 const node=ui.layer.querySelector('.sortie-hub');
 if(old){node.style.animation='none';node.querySelector('.hub-scroll').scrollTop=scroll}
}
function teams(ui,c,watch,group,training){
 const mx=ui.app.loadout;
 const seat=({key,index,team,badge})=>{
   const id=c[key],human=!watch&&key==='slot';
   const caption=badge+' 机体';
   const fit=human?'':select('fit_'+key,badge+' 配装',mx.choices(id).map(o=>o.label),c['fit_'+key]||0,watch);
   return `<div class="hub-seat${human?' own':''}"><b>${badge}</b>${icon(id,'silhouette')}
     ${human?`<span>${esc(ui.name(id))}</span><small>玩家</small>`:select(key,caption,units.map((_,i)=>ui.name(i)),id,watch)+fit+pilotSelect(c,key,badge,watch)}
   </div>`
 };
 const team=(side,i)=>{
   const seats=group.filter(a=>a.team===i);
   if(i&&c.mode===RAID){
     const spec=raidSpec(c);
     return `<aside class="raid-brief" style="--flare:${spec.color}"><b>${spec.name}　/　${spec.code}</b><p>${spec.skills.slice(0,3).join(' · ')}</p><p>${spec.tactic}</p><small>${arenas[raidMap].name}　·　共享增援 ${sizes(c).blue} 次　·　04:00</small><label class="boss-level">Boss 难度 ${select('bossRank','Boss 难度',difficulties,c.bossRank??c.diff,watch)}</label></aside>`
   }
   const changeable=training||c.mode===ARMADA||c.mode===RAID||(watch?c.watch==='free':c.mode<2);
   const name=watch?(i?'红队':'蓝队'):i?(training?'训练目标':'敌方'):'我方';
   const keys=changeable?counts.map(n=>btn((watch?'watchSize':'config')+':'+side+':'+n,n,n===seats.length)).join(''):'';
   const more=changeable&&seats.length<teamLimit?btn((watch?'watchSize':'config')+':'+side+':'+(seats.length+1),icon('add')+'添加'+(watch?name+'机体':i?'敌机':'僚机'),false,'hub-add'):'';
   return `<div class="hub-team ${side}"><div class="hub-size team-size"><b>${name}</b>${keys}</div>${seats.map(seat).join('')}${more}</div>`
 };
 return `<div class="hub-teams">${team('blue',0)}${team('red',1)}</div>`
}
function maps(c,watch){
 return `<div class="arena-grid">${arenas.map((m,i)=>btn((watch?'watchMap:':'config:map:')+i,`<b>${m.name}</b><em>${m.en}</em>`,i===c.map,'stage'+i)).join('')}</div>`
}
export function modeHub(ui,watch=false){
 const c=watch?ui.app.watchConfig:ui.cfg;
 const free=watch?c.watch==='free':c.mode<2;
 const fleet=watch?c.watch==='fleet':c.mode===ARMADA;
 const training=watch?c.watch==='training':c.mode===TRAINING;
 const ffa=watch&&c.watch==='ffa',campaign=watch&&c.watch==='campaign';
 const active=watch?'watch':'config:mode:'+(free?0:c.mode);
 const heading=watch?'电子斗蛐蛐':modes[c.mode].name;
 const desc=watch?'全员由电脑驾驶，观战不获得经验。':training?'按 T 切至「反击」，靶机将按所选 AI 难度作战。':modes[c.mode].desc;
 const tabs=watch?`<div class="hub-tabs">${Object.entries(watchFormats).map(([k,name])=>btn('watch:'+k,name,c.watch===k)).join('')}</div>`:'';
 const raid=c.mode===RAID;
 const map=raid?`<div class="raid-list">${raidBosses.map((b,i)=>btn((watch?'watchSize:boss:':'config:boss:')+i,`<small>0${i+1}</small> <b>${b.name}</b> <span>${i?'区域轰炸':'多向折射'}</span>`,b===raidSpec(c))).join('')}</div>`:fleet?`<div class="hub-orbit"><b>地球圈或巨行星轨道　·　随机</b><span>2 艘旗舰　14 艘护航舰　72 架量产机</span></div>`:
    campaign?select('operation','战役任务',operations.map(m=>campaignOf(m.id).name+' / '+m.name),c.operation,true):maps(c,watch);
 const group=formation(c);
 const special=campaign||ffa;
 const relay=c.mode===RELAY;
 const size=relay?'7 波':raid?sizes(c).blue+' 机':free||fleet?formatSize(sizes(c)):ffa?soloSeats(c).length+' 机':training?formatSize(sizes(c)):'';
 const soloCount=ffa?'<div class="hub-size team-size solo-count"><b>参战机体</b>'+counts.slice(1).map(n=>btn('watchSize:solo:'+n,n,soloSeats(c).length===n)).join('')+'</div>':'';
 const options=relay?`<div class="relay-seats">
   <div><b>挑战机</b>${watch?select('slot','挑战机',units.map((_,j)=>ui.name(j)),c.slot,true)+select('fit_slot','挑战机配装',ui.app.loadout.choices(c.slot).map(o=>o.label),c.fit_slot||0,true)+pilotSelect(c,'slot','挑战机',true):esc(ui.name(c.slot))}</div>
   ${['enemy','other','red3'].map((k,i)=>`<div><b>敌机 0${i+1}</b>第 ${[1,4,7][i]} 波起出现${pilotSelect(c,k,'敌机 '+(i+1),watch)}</div>`).join('')}
   </div><p class="relay-info">每波随机敌机　1 / 1 / 1 / 2 / 2 / 2 / 3　·　波间修复 18%　·　${watch?'电脑自动选取并释放能力':'15 项通用能力 + 3 项机体专属，已选更易再次出现'}</p>`:special?soloCount+`<div class="hub-special">${(campaign?['slot']:soloSeats(c)).map((key,i)=>{
    const tag=soloBadge(i);
    return `<div class="hub-seat"><b>${tag}</b>${icon(c[key],'silhouette')}${select(key,tag+' 机体',units.map((_,j)=>ui.name(j)),c[key],true)}${select('fit_'+key,tag+' 配装',ui.app.loadout.choices(c[key]).map(o=>o.label),c['fit_'+key]||0,true)}${pilotSelect(c,key,tag,true)}</div>`
 }).join('')}</div>`:teams(ui,c,watch,group,training);
 const keys=watch?seats(c.watch,c):localSeats(c).map(s=>s.key);
 const levels=keys.map(k=>levelFor(c,k));
 const levelTools=campaign?'<label>任务难度</label><div class="hub-diff">'+campaignDifficulties.map((name,i)=>btn('watchDiff:'+i,name,c.diff===i)).join('')+'</div>':
    keys.length?'<label>'+(keys.length===1?'AI 难度':'批量设置 AI')+'</label><div class="hub-diff">'+pilotLevels.map((name,i)=>btn((watch?'watchDiff:':'config:diff:')+i,name,levels.every(n=>n===i))).join('')+'</div>':'';
 const hint=levels.includes(PERFECT)?'完美 AI 可读取对手当帧指令':keys.length>1?'每个机位可单独设置难度':'';
 const reward=!watch&&earnsXP(c)?earnings(raid?{...c,diff:c.bossRank??c.diff}:c,{},ui.app.pilots.profile.battles===0):null;
 const xp=watch?'观战不计经验':reward?'完成 +'+reward.xp+' EXP'+(reward.first?'（含首战）':'')+'　胜利再加 '+victoryXP+(relay?'　每波 +12':''):'训练不计经验';
 const body=`<div class="hub-intro${!watch&&Math.max(...Object.values(sizes(c)))<=2?' relaxed':''}"><h2>${heading}</h2><b>${size}</b><span>${desc}</span></div>${tabs}
    <div class="hub-line hub-map-title">${indexLabel('01',raid?'讨伐目标':campaign?'战役任务':'战场')}${!raid&&!fleet&&!campaign&&c.map===3?'<small>零重力 · 舰队交火</small>':''}</div>${map}
    <div class="hub-line">${indexLabel('02',free?'队伍编成':ffa?'自由混战':'出击编成')}
      ${watch&&!relay?btn('shuffle',icon('rotate')+'随机阵容',false,'hub-shuffle'):''}
      ${watch&&free&&c.mode===SQUAD?select('reinforce','增援',['每机一命','每队两次增援'],c.reinforce,true):''}
      ${levelTools}
    </div>${options}`;
 const footer=`<span class="pt-estimate">${xp}${hint?'<small class="rank-tip">'+hint+'</small>':''}</span>${watch?'':btn('close','保存设置')}${btn(watch?'playWatch':'launchMatch',(watch?'开始观战':'出击')+icon('arrow'),false,'accent')}`;
 panel(ui,active,body,footer,watch,!special&&group.some(s=>s.index>=3))
}
