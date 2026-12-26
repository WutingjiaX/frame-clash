import {units,arenas} from './common.js';
import {icon,fmtTime,escapeHTML as esc} from './icons.js';
import {difficulties} from './battle.js';
import {goal,ROGUE,isBoss} from './rogue.js';

const two=n=>String(n).padStart(2,'0');
const recordKey=diff=>'local-arena-v1-rogue-'+diff;
export function bestWave(diff){
 try{const n=Number(localStorage.getItem(recordKey(diff)));return Number.isSafeInteger(n)&&n>0?n:0}catch{return 0}
}
export function recordClear(sim){
 if(sim.cleared>bestWave(sim.cfg.diff)){
    try{localStorage.setItem(recordKey(sim.cfg.diff),String(sim.cleared))}catch{}
 }
}
export function directRun(url,cfg){
 if(url.get('mode')!=='rogue')return;
 cfg.mode=ROGUE;
 const run=url.get('run')?.match(/^(\d{1,10})-(\d+)-(\d+)-(\d)$/);
 if(run){
    const [seed,slot,map,diff]=run.slice(1).map(Number);
    if(seed<=0xffffffff&&slot<units.length&&map<arenas.length&&diff<difficulties.length){
       Object.assign(cfg,{slot,map,diff});return seed
    }
 }
}
export function runLink(s){
 const url=new URL(location.href);url.search='';url.hash='';
 if(url.pathname==='/arsenal/')url.pathname='/';
 if(s.player)url.searchParams.set('kit',s.player.rack?.code||'000');
 url.searchParams.set('mode','rogue');url.searchParams.set('run',[s.seed,s.cfg.slot,s.cfg.map,s.cfg.diff].join('-'));
 return url.href
}
export function shareRun(ui,s){
 const text=location.protocol==='file:'?String(s.seed):runLink(s);
 const label=location.protocol==='file:'?'本局种子':'同局挑战链接';
 const fallback=()=>window.prompt(label+'，复制后发给朋友',text);
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(()=>ui.toast(label+'已复制'),fallback);
 else {
    const area=document.createElement('textarea');area.value=text;area.style.cssText='position:fixed;left:-999px;top:0';
    document.body.append(area);area.select();let ok=false;
    try{ok=document.execCommand('copy')}catch{}
    area.remove();if(ok)ui.toast(label+'已复制');else fallback()
 }
}
const trim=c=>c.id==='signature'?'special':c.group==='传说'?'gold':(['近战','反制','超限'].includes(c.group)?'red':['防御','补给'].includes(c.group)?'green':'ice');
const color=c=>`class="rg-${trim(c)}"`;
const tag=c=>`<span ${color(c)}>${c.name}${c.rank>1?' ×'+c.rank:''}</span>`;
export function inventory(s,detail=false){
 if(!s.equipped.length)return '';
 return detail?`<div class="rg-gear">${s.equipped.map(c=>`<p ${color(c)}><b>${c.name} ${c.rank>1?'×'+c.rank:''}</b> ${c.text}</p>`).join('')}</div>`
  :`<div class="rg-tags">${s.equipped.map(tag).join('')}</div>`
}
export function progress(wave,done){
 const start=wave<=goal?0:goal+Math.floor((wave-goal-1)/3)*3;
 return `<div class="rg-progress">${Array.from({length:start?3:goal},(_,i)=>{
   const n=start+i+1;
   return `<i class="${isBoss(n)?'boss ':''}${n<=done?'done':n===done+1?'next':''}">${isBoss(n)?'◆':two(n)}</i>`
 }).join('')}</div>`
}
function card(c,index){
 const marks=Number.isFinite(c.limit)&&c.limit>1?Array.from({length:c.limit},(_,i)=>`<i class="${i<c.rank?'filled':''}"></i>`).join(''):'';
 return `<button class="rg-card rg-${trim(c)}" data-act="rgPick:${c.id}">
    <span class="rg-circuit"><span></span>${icon(c.icon)}</span>
    <span class="rg-card-text">
      <span class="rg-class">${c.group}<em>${marks}</em></span>
      <strong>${c.name}</strong>
      <span class="rg-effect">${c.text}</span>
    </span>
    <span class="rg-index"><kbd>${index+1}</kbd>${icon('arrow')}</span>
 </button>`
}
export function draftView(ui,s){
 const next=s.next,p=s.player,won=s.wave>=goal;
 const enemies=next.ids.map((id,i)=>esc(!i&&next.boss?next.boss.name:ui.name(id))).join(' / ');
 const pad=ui.app.input.usingPad,touch=ui.app.input.touch&&!pad;
 ui.modal='draft';ui.layer.className='modal rg-layer';
 ui.layer.innerHTML=`<div class="scrim"></div><section class="rg-dialog" role="dialog" aria-labelledby="rg-title">
    <div class="rg-head"><div>
       <div class="rg-micro">${won?'VICTORY':isBoss(s.wave)?'BOSS DOWN':'WAVE CLEAR'}　/　${two(s.wave)}<span>　·　${fmtTime(s.t)}</span></div>
       <h2 id="rg-title">${won?(s.wave===goal?'九波通关':'无尽 · 第 '+s.wave+' 波肃清'):'选择一项改装'}</h2>
    </div>
    <div class="rg-vitals">
      <span>${esc(ui.name(p.id))}　<b>${p.hp}</b> / ${p.max}</span>
      <i style="--hp:${100*p.hp/p.max}%;--gain:${100*(p.hp+s.waveHeal)/p.max}%"></i>
      <small>${s.waveHeal?'下波修复 +'+s.waveHeal:s.levels.drain?'自动修复停用':'耐久已满'}<em>　·　弹药与推进补满</em></small>
    </div>
    <button class="rg-menu" data-act="pause" title="暂停或退出" aria-label="暂停或退出">${icon('pause')}</button></div>
    ${progress(won?s.wave+1:s.wave,s.cleared)}
    <div class="rg-next"><b>${won?'选卡继续无尽':'第 '+two(next.wave)+' 波'}</b>
      <span>${next.boss?'首领 · ':''}${enemies}</span>
      <small>${won?'可直接结算':isBoss(s.wave)?'首领奖励 · 刷新 +1':next.boss?'超限改装有副作用':'仅本局生效 · 三选一'}</small>
    </div>
    <div class="rg-cards">${s.offer.map(card).join('')}</div>
    <div class="rg-bottom">
      <div class="rg-status">${s.equipped.length?inventory(s):'<span>专属改装最多升到三级</span>'}</div>
      <div class="rg-controls">
        <button data-act="rgRoll" ${s.rerolls?'':'disabled'}>${icon('rotate')} 刷新 · ${s.rerolls} ${touch?'':`<kbd>${pad?'X':'R'}</kbd>`}</button>
        ${won?'<button data-act="rgBank" class="accent">结算战绩</button>':''}
      </div>
    </div>
 </section>`;
 if(!touch)ui.layer.querySelector('.rg-card').focus({preventScroll:true})
}
export function draftKey(ui,code){
 const buttons=[...ui.layer.querySelectorAll('.rg-card,[data-act="rgRoll"]:enabled,[data-act="rgBank"]')];
 const current=buttons.indexOf(document.activeElement);
 if(/^Digit[1-3]$/.test(code))buttons[+code.at(-1)-1].click();
 else if(code==='KeyR')ui.app.command('rgRoll');
 else if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(code)){
    const delta=code==='ArrowLeft'||code==='ArrowUp'?-1:1;
    buttons[(Math.max(0,current)+delta+buttons.length)%buttons.length].focus()
 }else if(code==='Enter'||code==='NumpadEnter'){
    if(document.activeElement?.tagName==='BUTTON')document.activeElement.click();else buttons[0].click()
 }else return false;
 return true
}
export function history(s){
 const n=s.cleared;
 return `<div class="rg-history">
   <strong>${n>goal?'无尽生存':'已清场'}　${n} 波</strong>　·　${difficulties[s.cfg.diff]}最高 ${bestWave(s.cfg.diff)} 波　·　种子 ${s.seed}
   ${inventory(s)}</div>`
}
export function briefing(s){
 return `<div class="rg-brief">
  <h4>${arenas[s.cfg.map].name}　/　第 ${s.wave} 波　/　${difficulties[s.cfg.diff]}</h4>
  <p>${s.lineup.boss?'首领 '+s.lineup.boss.name+' · '+s.lineup.boss.attack+'，离开红圈躲避。':'每三波遭遇首领。第九波取胜后可结算或挑战无尽。'}</p>
  ${inventory(s,true)}
  <small>种子 ${s.seed}　·　最高 ${bestWave(s.cfg.diff)} 波</small></div>`
}
