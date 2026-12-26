import {banners} from './chronicle/banners.js';
import chart from '../assets/uc0079.webp';
import medea from '../assets/medea.webp';
import trinity from '../assets/trinity.webp';
import offensive from '../assets/odessa-final.webp';
import {units} from './common.js';
import {icon,escapeHTML as esc} from './icons.js';
import {campaignDifficulties,missionTime,missionTip,campaigns,chapterNo,episodeLabel,chapterById,missionById,recommended,missionNo,opTime,campaignOf,recordOf,supportFor} from './campaigns.js';

const fronts={...banners,medea,trinity,'odessa-final':offensive};
const stars=n=>`<span class="op-stars" aria-label="${n} 星">${'★'.repeat(n)}<i>${'★'.repeat(3-n)}</i></span>`;
const mark=`<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
 <circle cx="16" cy="16" r="10"/><path d="M17 6C10 10 9 25 17 26M16 6C23 10 23 23 16 26M6 15H26"/>
 <path d="M24 7C38 2 27 16 15 22C2 29 -3 25 7 16"/><circle cx="27" cy="13" r="2.3" fill="currentColor"/></svg>`;
const act=(cmd,body,cls='',label='')=>`<button type="button" class="${cls}" data-act="${cmd}" ${label?'aria-label="'+label+'"':''}>${body}</button>`;
function route(list,m,profile){
 return `<div class="op-route"><svg viewBox="0 0 1200 264" preserveAspectRatio="none" aria-hidden="true">
   <path d="M493 36 Q740 25 826 129 T1144 242" stroke="#c6e9ff54" stroke-dasharray="6 7" fill="none"/>
   <path d="M611 39 Q769 48 826 129 T1044 222" fill="none" stroke="#d7edff" stroke-width="1.55"/>
   <path d="M527 72 Q790 75 835 156 T1123 261" stroke="#fff4" fill="none"/>
   <path d="M707 48l19 8 -20 1 5-4z M906 189l19 11 -20 -3 6-3z" fill="#fff"/></svg>
   ${list.map((op,i)=>act('op:select:'+op.id,`<i></i><span>${missionNo(op)}　${op.en}</span>`,
       'op-point op-dot'+i+(op===m?' chosen':'')+(recordOf(profile,op)?' cleared':''),op.name)).join('')}
 </div>`
}
export class CampaignBoard{
 constructor(app){this.app=app}
 open(id,chapter){
    const a=this.app;
    if(a.restoring){a.restored.then(()=>{if(a.screen==='home'&&!a.ui.modal)this.open(id,chapter)});return}
    if(a.sim?.mission){
       this.slot=a.sim.cfg.slot;this.diff=a.sim.cfg.diff;id=id||a.sim.mission.id;a.home()
    }else{
       if(a.screen!=='home'||a.ui.modal&&a.ui.modal!=='match')return;
       this.slot=a.cfg.slot;
       this.diff=this.diff??a.cfg.diff
    }
    a.input.clear();
    this.op=missionById(id)||recommended(a.pilots.profile,chapterById(chapter)||campaignOf(this.op?.id));
    this.draw()
 }
 changeChapter(direction){
    const index=campaigns.indexOf(campaignOf(this.op.id));
    this.action('chapter',campaigns[(index+direction+campaigns.length)%campaigns.length].id)
 }
 get list(){return campaignOf(this.op.id).missions}
 move(delta){
    const list=this.list;
    this.op=list[(list.indexOf(this.op)+delta+list.length)%list.length];
    this.draw()
 }
 action(cmd,v){
    if(this.app.ui.modal!=='campaign')return;
    if(cmd==='chapter'&&chapterById(v)&&campaignOf(this.op.id).id!==v)this.op=recommended(this.app.pilots.profile,chapterById(v));
    if(cmd==='select')this.op=missionById(v)||this.op;
    if(cmd==='diff')this.diff=+v;
    if(cmd==='slot')this.slot=(this.slot+Number(v)+units.length)%units.length;
    if(cmd==='launch')return this.launch();
    this.draw()
 }
 launch(id){
    const a=this.app;
    if(id){this.op=missionById(id);this.slot=a.cfg.slot;this.diff=a.cfg.diff}
    if(this.op)a.start(null,null,false,false,null,null,{mission:this.op,slot:this.slot,diff:this.diff})
 }
 draw(){
    const a=this.app,ui=a.ui,h=a.pilots,profile=h.profile,m=this.op,c=campaignOf(m.id);
    const list=this.list,log=recordOf(profile,m),supply=supportFor(profile,m);
    const count=list.filter(op=>recordOf(profile,op)).length;
    const earned=list.reduce((n,op)=>n+(recordOf(profile,op)?.stars||0),0);
    const done=count===list.length;
    const kit=a.loadout.code(this.slot);
    const logbook=campaigns.map(ch=>ch.missions.map(op=>recordOf(profile,op)?.stars||0));
    const all=logbook.flat(),sum=all.reduce((a,b)=>a+b,0),clears=all.filter(Boolean).length;
    ui.modal='campaign';ui.layer.className='modal op-layer';
    ui.layer.innerHTML=`<div class="scrim" data-act="close"></div>
    <section role="dialog" aria-label="战役模式" class="op-panel">
     <nav class="op-chapters" aria-label="选择战役">
       <header>${mark}<b>战役模式</b><small>${a.input.usingPad?'LT / RT':'Q / E'}</small></header>
       <div class="op-total"><span>${clears} / ${all.length}　任务</span><b>★ ${sum} / ${all.length*3}</b></div>
       ${campaigns.map((chapter,i)=>{
          const scores=logbook[i],n=scores.reduce((a,b)=>a+b,0);
          return `<button data-act="op:chapter:${chapter.id}" type="button" aria-pressed="${chapter===c}">
             <i>${chapterNo(chapter)}</i><span>${chapter.name}<small>${chapter.era}</small></span>
             <em class="${n?'earned':''}">★ ${n}<u> / ${scores.length*3}</u></em></button>`
       }).join('')}
     </nav>
     <div class="op-page">
     <div class="op-sky ${c.id}${campaigns.indexOf(c)>0?' panorama':''}" style="background-image:url(${fronts[m.id]||chart})">
       ${route(list,m,profile)}
       ${act('close',icon('close'),'square close','返回机库 Esc')}
       <div class="op-hd"><span>${c.era}</span><b>CAMPAIGN　 /　 ${chapterNo(c)}</b></div>
       <h2>${c.name}</h2><p>${c.note}</p>
       <div class="op-progress"><b>${done?'战役完成':count+' / '+list.length+'　任务'}</b><i>★ ${earned} / ${list.length*3}</i>${c.side}　·　${c.unit}</div>
     </div>
     <div class="op-body">
       <div class="op-list">
        <header>任务选择 <small>↑ ↓　自由选关</small></header>
        ${list.map(op=>{
           const r=recordOf(profile,op);
           return act('op:select:'+op.id,`<em>${missionNo(op)}</em><span>${op.name}<small>${op.place}</small></span>${stars(r?.stars||0)}`,
              'op-row'+(op===m?' chosen':''),op.name)
        }).join('')}
       </div>
       <article class="op-brief">
         <header><b>${episodeLabel(m)}　 /　${m.en}</b><span>限时 ${opTime(missionTime(m,this.diff))}${log?'　·　最佳 '+opTime(log.best/1000):''}</span></header>
         <h3>${m.name}</h3><p>${m.brief}</p>
         <div class="op-orders">${m.steps.map(o=>'<b>'+o+'</b>').join('<i>›</i>')}</div>
         <p class="op-tip">${missionTip(m,this.diff)}</p>
         <div class="op-medals">${m.medals.map(text=>`<span><i>★</i> ${text}</span>`).join('')}</div>
       </article>
     </div>
     <footer>
       <div class="op-machine">${act('op:slot:-1','‹','','上一台机体')}<div>${icon(this.slot,'silhouette')}<span><small>出击机体　·　${kit==='000'?'标准武装':kit}</small><b>${esc(ui.name(this.slot))}</b></span></div>${act('op:slot:1','›','','下一台机体')}</div>
       <div class="op-diff" role="group" aria-label="战役难度">${campaignDifficulties.map((v,i)=>act('op:diff:'+i,v,i===this.diff?'chosen':'')).join('')}</div>
       ${act('op:launch',`<span>${log?'再次出击':'出击'}</span><small>ENTER</small>${icon('arrow')}`,'op-launch accent')}
     </footer>
     <div class="op-save"><span>${h.name?esc(h.name)+'　·　账号同步':'游客　·　本机存档'}　 /　 Lv.${h.level}</span>
       <span class="op-advice">${['熟悉任务与操作','留意齐射预警，及时换位','警惕侧袭、觉醒与必杀','王牌 · 极限时窗，推荐高等级驾驶员'][this.diff]}</span>
       <span>${supply?supply+'已抵达　·　初始必杀 +25%':m.gift?'获得两星可为下一关补给 25% 必杀槽':'完成任务可获得驾驶员经验'}</span></div>
    </div></section>`
 }
}
export function debrief(s,profile){
 const m=s.mission,list=campaignOf(m.id).missions;
 const scores=list.map(item=>Math.max(recordOf(profile,item)?.stars||0,item===m?s.result.stars:0));
 const cleared=s.result.win&&scores.every(Boolean);
 const total=scores.reduce((a,b)=>a+b,0),max=list.length*3;
 const next=s.result.win&&!cleared?(list.slice(list.indexOf(m)+1).find(op=>!recordOf(profile,op))||
    list.find(op=>op!==m&&!recordOf(profile,op))):null;
 const future=cleared?campaigns[campaigns.indexOf(campaignOf(m.id))+1]:null;
 return {next,future,cleared,total,max,title:cleared?'战役完成':s.result.win?'任务完成':'任务失败'}
}
export function afterAction(s,summary){
 const r=s.result,m=s.mission;
 const report=s.story?r.report:((r.report?r.report+'　 /　 ':'')+(s.odessa?.asset||'母舰')+'耐久 '+r.carrier+'%　 /　 打断炮击 '+r.denied+' 次'+(r.peak!=null?'　 /　 峰值热量 '+r.peak+'%':''));
 return `<div class="op-debrief">
   ${summary.cleared?`<strong>${summary.total===summary.max?'全星通关':'战役勋章'}　★ ${summary.total} / ${summary.max}</strong>`:''}
   <p>${r.reason}</p>
   <div class="op-medals">${m.medals.map((v,i)=>`<span class="${r.medals[i]?'':'unmet'}"><i>★</i> ${v}</span>`).join('')}</div>
   <small>${report}</small>
 </div>`
}
export function debriefButtons(summary){
 const m=summary.next;
 if(summary.cleared){
    return act('hangar','返回机库','alt')+act('restart','重试本关','alt')+
       (summary.future?act('campaign:'+summary.future.missions[0].id,'下一章 · '+summary.future.name,'alt'):'')+
       act('campaign','战役记录 <kbd>ENTER</kbd>','accent')
 }
 return act('hangar','返回机库','alt')+act('campaign','战役地图','alt')+
   act('restart','重试本关'+(m?'':' <kbd>ENTER</kbd>'),m?'alt':'accent')+
   (m?act('campaign:'+m.id,'下一关 · '+m.name+' <kbd>ENTER</kbd>','accent'):'')
}
