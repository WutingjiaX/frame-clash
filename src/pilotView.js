import {SQUAD} from './content/modes.js';
import {units} from './common.js';
import {escapeHTML as esc} from './icons.js';
import {missionById} from './campaigns.js';
import {modes} from './simulation/match.js';
import {rank,skills,total,maxSkill,pointsPerLevel,effect,rated} from './career.js';

const num=n=>String(n).padStart(2,'0');
const fmt=n=>Math.round((n+1e-9)*100)/100;
const percent=n=>(n>0?'+':'')+fmt(n)+'%';
const width=r=>r.capped?100:100*r.value/r.goal;
const xpText=r=>r.capped?'MAX':r.value+' / '+r.goal;
const btn=(act,name,props='')=>`<button type="button" data-pt="${act}" ${props}>${name}</button>`;
const helmet=`<svg class="pt-helmet" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
 <path d="M14 32V21L20 10 28 6H36L44 10 50 21V32L53 35V44L39 56H25L11 44V35Z" fill="currentColor" fill-opacity=".12"/>
 <path d="M14 28L21 19 30 17H38L50 25M14 32L22 39 28 42H36L43 38 50 32M20 48V42L27 38M44 48V42L37 38M32 6V14M25 47H39M27 51H37"/>
 <path d="M18 29L23 24 32 22 42 24 46 29 39 35H25Z" stroke="none" fill="currentColor"/>
 <path d="M12 24H8V39H11M52 24H56V39H53M4 48H11M53 48H60"/></svg>`;

export function badge(h){
 const p=h.profile,r=rank(p.xp),left=r.budget-total(p.points);
 return `<button type="button" data-act="pilot" class="pt-hub" title="驾驶员档案与能力加点">
 ${helmet}<strong>${esc(h.name||'驾驶员')}</strong><b>Lv.${num(r.level)}</b>${left?`<em>+${left}</em>`:''}
 <i style="--progress:${width(r)}%"></i></button>${!h.name&&h.network?'<button type="button" data-act="pilot:login" class="pt-access">登录<span> / 注册</span></button>':''}`
}
export function authPage(h){
 const reg=h.tab==='register';
 return `<div class="pt-auth">
 <div class="pt-seal">${helmet}<div><small>PILOT ID</small><h4>${reg?'注册呼号':'驾驶员登录'}</h4></div></div>
 <p>登录后，单机和联机使用同一份驾驶员档案。游客进度单独保存在本机。</p>
 <form id="pt-auth">
 <label>驾驶员呼号<input name="name" id="pt-name" autocomplete="username" placeholder="2–20 个字，可用中文" required minlength="2" maxlength="20" value="${esc(h.lastName||'')}"></label>
 <label>游戏密码<input name="password" id="pt-password" type="password" autocomplete="${reg?'new-password':'current-password'}" minlength="8" maxlength="128" placeholder="8–128 位" required></label>
 ${reg?'<label>确认密码<input name="repeat" id="pt-repeat" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label>':''}
 <small>${location.protocol==='http:'?'当前为内网 HTTP，':''}请使用游戏专用密码，勿使用公司密码。</small>
 <div id="pt-status" role="status"></div>
 <button type="submit" id="pt-submit" class="accent">${reg?'注册并登录':'登录'}</button>
 </form><div class="pt-switch">${btn(reg?'login':'register',reg?'已有账号，去登录':'注册新账号')}${btn('build','查看游客档案')}</div></div>`
}
function plot(points){
 const xy=(i,d)=>[156+Math.sin(Math.PI*i/3)*d,148-Math.cos(Math.PI*i/3)*d].map(n=>n.toFixed(2));
 const hex=scale=>skills.map((_,i)=>xy(i,typeof scale==='number'?scale:22+80*scale[i]/maxSkill)).join(' ');
 return `<svg class="pt-chart" viewBox="0 0 312 296" aria-label="驾驶员能力六维图" role="img">
   <g fill="none" stroke="#8dcfff" stroke-opacity=".22">
     ${[22,42,62,82,102].map(n=>`<polygon points="${hex(n)}"/>`).join('')}
     ${skills.map((_,i)=>`<line x1="156" y1="148" x2="${xy(i,102)[0]}" y2="${xy(i,102)[1]}"/>`).join('')}
   </g>
   <polygon points="${hex(points)}" fill="#57e7ff" fill-opacity=".21" stroke="#72edff" stroke-width="2"/>
   ${skills.map(({name},i)=>{
     const [x,y]=xy(i,132),[a,b]=xy(i,22+80*points[i]/maxSkill);
     return `<circle cx="${a}" cy="${b}" r="3.5" fill="${points[i]?'#ddff56':'#88eaff'}"/><text x="${x}" y="${+y+5}" fill="white" text-anchor="middle">${name}</text>`
   }).join('')}</svg>`
}
function identity(h,r){
 const p=h.profile;
 return `<div class="pt-id"><div class="pt-seal">${helmet}<div><small>${h.name?'已登录　/　账号存档':'游客　/　本机存档'}</small>
   <h4 title="${esc(h.name||'本机驾驶员')}">${esc(h.name||'本机驾驶员')}</h4></div></div>
   <div class="pt-level"><b>Lv.${num(r.level)}</b><span>EXP　${xpText(r)}</span></div>
   <div class="pt-xp"><i style="width:${width(r)}%"></i></div>
   ${plot(h.draft)}
   <div class="pt-service"><div>出击 <strong>${p.battles}</strong></div><div>胜利 <strong>${p.wins}</strong></div><div>总经验 <strong>${p.xp}</strong></div></div>
 </div>`
}
function serviceLog(p){
 const rows=p.history.map(r=>{
   const when=new Date(r.at);
   return `<li><strong class="${r.win?'win':''}">${r.draw?'平局':r.win?'胜利':'落败'}</strong>
     <div><b>${(r.online?'联机 · ':'')+(r.mode===SQUAD?'自由对战 '+(r.blue||2)+'v'+(r.red||2):esc(missionById(r.mission)?.name||modes[r.mode]?.name||'出击'))}</b>
     <small>${esc(units[r.slot]?.name||'机体')}　·　${num(when.getMonth()+1)}/${num(when.getDate())}　${num(when.getHours())}:${num(when.getMinutes())}</small></div>
     <span>${r.levels?'升级　':''}+${Number(r.xp)} EXP</span></li>`
 }).join('');
 return `<div class="pt-log"><h4>最近六场出击</h4>${rows?`<ol>${rows}</ol>`:'<p>完成第一场比赛后，这里会记录出战机体、胜负和经验。</p>'}
 <p>完成对战或战役即可获得经验，胜利、提高难度和通过更多波次会获得额外奖励。训练、观战、演示和主动中途退出不发经验。</p></div>`
}
function measure(h,points){
 const i=h.selected,b=units[h.unit],unit=rated(b,points,h.scale),m=unit.aptitude;
 return [b.melee[0]*(m?.strike??1),b.shot*(m?.shoot??1),unit.exCD,1000*(m?.armor??1),unit.speed,unit.turn*180/Math.PI][i]
}
function preview(h){
 const i=h.selected,b=units[h.unit];
 const label=['近战首段威力','主武器基础威力','R 技能冷却','承受 1000 伤害','巡航速度','锁定转速上限'][i];
 const unit=['','',' 秒','',' m/s',' °/s'][i];
 const extra=['含突刺和近战电弧','含炮弹、光束和浮游炮','含换弹、副武器和自选挂件','最终扣血前生效','含飞行和持续冲刺','射击散布 '+percent(-h.draft[i]*2.5*h.scale)][i];
 const before=measure(h,[0,0,0,0,0,0]),after=measure(h,h.draft);
 return `<div class="pt-test"><div>${esc(b.name)}　/　${label}<small>每点 ${percent(skills[i].rate*h.scale)}　·　${extra}</small></div>
 <strong>${fmt(before)}<i>→</i><b>${fmt(after)}${unit}</b></strong></div>`
}
function training(h,r){
 const left=r.budget-total(h.draft),changed=h.dirty;
 const list=skills.map(({name,hint},i)=>{
   const n=h.draft[i],gain=percent(effect(h.draft,i,h.scale));
   return `<div class="pt-stat${i===h.selected?' is-focus':''}${n!==h.profile.points[i]?' is-changed':''}" data-index="${i}">
    ${btn('select:'+i,`<b>${name}</b><div><i style="--fill:${n*100/maxSkill}%"></i><small>${hint} <em>${gain}</em></small></div>`,'class="pt-stat-info" aria-pressed="'+(i===h.selected)+'"')}
    ${btn('minus:'+i,'−','class="pt-step" aria-label="减少'+name+'" '+(!n?'disabled':''))}
    <span><b>${num(n)}</b><small>/ ${maxSkill}</small></span>
    ${btn('plus:'+i,'+','class="pt-step" aria-label="增加'+name+'" '+(!left||n===maxSkill?'disabled':''))}</div>`
 }).join('');
 return `<div class="pt-budget"><div>可分配 <strong>${left}</strong> 点</div>
 <div>${btn('solo','单机','aria-pressed="'+(h.scale===1)+'"')}${btn('versus','联机 50%','aria-pressed="'+(h.scale===.5)+'"')}</div></div>
 <div class="pt-list">${list}</div>${preview(h)}
 <div class="pt-tip">${h.scale===.5?'成长房加成减半，公平房关闭加成。两种房间都能获得经验。':r.capped?'等级已满，战绩和总经验继续累计。可随时免费重分。':h.profile.battles===0?'完成首战额外获得 30 EXP，胜负都能升级。每级 2 点，所有机体共享。':`每升一级获得 ${pointsPerLevel} 点，距下一级还需 ${r.goal-r.value} EXP。可免费重分，保存后下次出击生效。`}</div>
 <div class="pt-actions">${btn('reset','全部重置',total(h.draft)?'':'disabled')}${btn('undo','撤销修改',changed?'':'disabled')}
 ${btn('save','保存加点','class="accent" '+(changed?'':'disabled'))}</div>`
}
export function panel(h){
 const p=h.profile,r=rank(p.xp),history=h.tab==='history';
 return `<div class="pt-grid">${identity(h,r)}
 <div class="pt-details"><div class="pt-tabs">${btn('build','能力加点','aria-pressed="'+!history+'"')}
 ${btn('history','出击记录','aria-pressed="'+history+'"')}
 ${h.network&&!h.app.sim?.cfg.online?btn(h.name?'logout':'login',h.name?'退出账号':'登录 / 注册','class="pt-link"'):''}</div>
 ${history?serviceLog(p):training(h,r)}
 <div id="pt-status" role="status"></div></div></div>`
}
export function report(h,sim,animate){
 const s=sim.payout||{},r=s.receipt||sim.result?.receipt;
 if(!r){
   if(!s.status&&!sim.cfg.online)return '';
   return `<div class="pt-result"><b>驾驶员</b><span>${esc(s.status||'对局提前结束，本局无经验')}</span>${s.retry?btn('retry','重试同步'):''}</div>`
 }
 const level=rank(r.after),old=rank(r.before),free=rank(h.profile.xp).budget-total(h.profile.points);
 const details=['完成 +'+r.base,r.first?'首战 +'+r.first:'',r.bonus?(r.draw?'平局 +':'胜利 +')+r.bonus:'',r.stages?(r.mission?'战役星级 +':'波次 +')+r.stages:'',r.difficulty?'难度 +'+r.difficulty:''].filter(Boolean).join('　');
 return `<div class="pt-result${r.levels?' pt-up':''}${animate?' pt-earn':''}"><div><small>${r.online||s.account?'账号已同步':'本机存档'}　/　驾驶员</small>
 <b>${r.levels?`升级　Lv.${num(old.level)} → ${num(level.level)}`:`Lv.${num(level.level)}`}</b></div>
 <div class="pt-gain"><div><strong>+${r.xp} EXP</strong><span>${xpText(level)}</span></div><div class="pt-xp"><i style="width:${width(level)}%;--previous:${width(old)}%"></i></div>
 <small>${details}</small></div><button type="button" data-act="pilot" class="${free?'accent':'alt'}">${free?'加点　+'+free:'驾驶员档案'}</button></div>`
}
