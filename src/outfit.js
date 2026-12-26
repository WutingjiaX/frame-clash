import {units,clamp} from './common.js';
import {capacity,stock,cleanKit,kitIssue,shareCode,parseCode,modules,inventory,builds,handsFree,automaticKit,recommendations,used,kitLabel} from './modules.js';
import {escapeHTML as esc,icon} from './icons.js';
import {Pod} from './moduleRig.js';
import thumbs from '../assets/foundry/modules.webp';

const slotKey=id=>'local-arena-v1-mx1-'+id;
const labels=['A','B','C'],rails=['左舷','右舷','背部'];
const $=id=>document.getElementById('mx-'+id);
const btn=(key,html,cls='',label='')=>`<button type="button" data-act="mx:${key}" class="${cls}" ${label?'title="'+esc(label)+'" aria-label="'+esc(label)+'"':''}>${html}</button>`;
const free=inventory.filter(d=>d.auto).sort((a,b)=>Number(a.passive)-Number(b.passive));
const manual=inventory.filter(d=>!d.auto);
const label=d=>d.passive?'被动':d.auto?'自动':'主动';
const badge=(d,i)=>d?.auto?label(d)[0]:i+7;
const pic=id=>{
 const i=id.charCodeAt(0)-65;
 return `<i class="mx-img" style="background-position:${(i%5)*25}% ${Math.floor(i/5)*100/(Math.ceil(inventory.length/5)-1)}%"></i>`
};
function saved(id){
 let obj;
 try{obj=JSON.parse(localStorage.getItem(slotKey(id)))}catch{}
 return {index:[0,1,2].includes(obj?.index)?obj.index:0,codes:labels.map((_,i)=>cleanKit(obj?.codes?.[i]))}
}
const swap=(code,index,id)=>{
 const items=[...code],found=items.indexOf(id);
 if(found!==-1&&id!=='0')items[found]=items[index];
 items[index]=id;return items.join('')
};
// Show real socket numbers even after a swap or import.
function combo(code){
 const key=id=>code.indexOf(id)+7,has=ids=>[...ids].every(id=>code.includes(id));
 const build=handsFree.find(([,ids])=>has(ids));
 if(build)return '免按键　'+build[2];
 if(has('EA'))return `中距　${key('E')} 布雷 → ${key('A')} 拉进雷区${has('F')?' → 爆炸后 '+key('F')+' 聚敌':''}`;
 if(has('FG'))return `三机靶场　${key('F')} 聚敌 → ${key('G')} 三重轰击`;
 if(has('AJ'))return `中距　${key('J')} 留标 → ${key('A')} 飞锚 → K 近战 → ${key('J')} 回跃`;
 if(has('JC'))return `中距　${key('J')} 留标 → ${key('C')} 蓄力 → K 突进 → ${key('J')} 回跃`;
 if(has('CF'))return `先按 ${key('F')} 聚拢目标，再按 ${key('C')} 蓄力穿甲`;
 if(has('BD'))return `三机靶场　${key('B')} 分散锁定 → ${key('D')} 连锁闪电`;
 if(has('GB'))return `远距　${key('G')} 逼出闪避 → ${key('B')} 追踪导弹`;
 if(has('BI')&&has('K'))return `${key('B')} 蜂巢齐射，来弹时按 ${key('I')} 反射或 ${key('K')} 干扰`;
 if(has('MNO'))return '全自动　K 挥刀追击，精准闪避回能，低耐久时自动减伤';
 if(has('HL'))return `近距　${key('H')} 震退敌机 → ${key('L')} 修复己方`;
 if(has('DE'))return `中距　${key('E')} 布雷封路 → ${key('D')} 连锁电弧`;
 if(has('HD'))return `近距　${key('H')} 震退追击者 → ${key('D')} 电弧反击`;
 if(has('AM'))return `中距　${key('A')} 拉近 → K 挥刀自动追加电击`;
 if(code!==stock&&[...code].every(k=>k==='0'||modules[k].auto))return '免按键　被动常驻，自动武装在满足条件时触发';
 return ''
}
export class Loadout{
 constructor(app){
   this.app=app;this.data=units.map((_,i)=>saved(i));
   // Port 8081 has a separate storage origin. An explicit hangar transfer
   // is temporary. Never overwrite the destination's presets on navigation.
   this.carried={};this.trial=false;this.drill=1;this.inspection=null;
   const url=new URL(location.href),bag=new URLSearchParams(url.hash.slice(1));
   if(url.searchParams.get('view')==='online'&&bag.has('gear')){
     const codes=bag.get('gear').split('.');
     if(codes.length===units.length&&codes.every(c=>!kitIssue(c))){
       codes.forEach((c,i)=>{if(c!==stock)this.carried[i]=c});
       if(/^\d+$/.test(bag.get('frame'))&&units[+bag.get('frame')])app.cfg.slot=+bag.get('frame');
       history.replaceState(null,'',url.pathname+url.search)
     }
   }
   document.documentElement.style.setProperty('--mx-art','url("'+thumbs+'")');
   const over=e=>{
     const el=e.target.closest('[data-item]');
     if(el&&app.ui.modal==='outfit'&&!el.contains(e.relatedTarget))this.detail(el.dataset.item)
   };
   app.ui.main.addEventListener('pointerover',over);app.ui.main.addEventListener('focusin',over);
   app.ui.main.addEventListener('change',e=>{
     if(e.target===$('preset')&&e.target.value)this.action('preset',e.target.value);
     else if(e.target===$('frame'))this.changeUnit(+e.target.value)
   })
 }
 code(i){const record=this.data[i];return this.carried[i]??record?.codes[record.index]??stock}
 choices(id){
   const codes=[stock,this.code(id),recommendations[id][1],...this.data[id].codes];
   return ['原装','当前','推荐','方案 A','方案 B','方案 C'].map((label,i)=>({label,code:codes[i]}))
 }
 cpu(config,key){
   const list=this.choices(config[key]);
   return list[config['fit_'+key]]?.code??stock
 }
 pilotChoice(config,key,title){
   const selected=config['fit_'+key]||0;
   const entries=this.choices(config[key]).map(({label,code},i)=>
     `<option value="${i}" ${i===selected?'selected':''}>${label}${i?' · '+used(code)+' 点　'+esc(kitLabel(code)):''}</option>`);
   return `<label>${title}<select data-fit="fit_${key}" aria-label="${title}配装" title="${esc(kitLabel(this.cpu(config,key)))}">${entries.join('')}</select></label>`
 }
 transfer(){
   const bag=units.map((_,i)=>this.code(i));
   return '#gear='+bag.join('.')+'&frame='+this.app.cfg.slot
 }
 entry(i){
   const code=this.code(i),n=used(code);
   return `<button type="button" class="mx-entry${n?' fitted':''}" data-act="outfit" title="${esc(kitLabel(code))} · 按 B 配装">
    <span class="mx-badge">${icon('add')}</span><strong>自定义武装</strong>
    ${n?`<span class="mx-mini">${[...code].map((id,j)=>modules[id]?`<span><small>${badge(modules[id],j)}</small>${pic(id)}</span>`:'<span>–</span>').join('')}</span>`:''}
    <b>${n}<small> / ${capacity}</small></b><kbd>B</kbd></button>`
 }
 get draft(){return this.drafts[this.index]}
 set draft(c){this.drafts[this.index]=c}
 get dirty(){return this.drafts.some((v,i)=>v!==this.data[this.id].codes[i])||this.index!==this.data[this.id].index||this.carried[this.id]!=null}
 get preview(){return this.draft.indexOf(this.focus)}
 open(fromOnline=false,resume=false,shared=null){
   const {app}=this;
   if(app.screen!=='home')return;
   if(app.restoring){app.restored.then(()=>{if(app.screen==='home'&&!app.ui.modal)this.open(fromOnline,resume,shared)});return}
   return app.resources.enter(app.resources.hangar(app.cfg.slot,true),()=>this.enterWorkshop(fromOnline,resume,shared),'武器工坊')
 }
 enterWorkshop(fromOnline,resume,shared){
   const {app}=this;
   this.trial=false;
   if(!resume){
     this.online=fromOnline;this.inspect=false;
     this.id=app.cfg.slot;this.index=this.data[this.id].index;
     this.drafts=[...this.data[this.id].codes];this.draft=this.code(this.id);
     if(shared&&!kitIssue(parseCode(shared)))this.draft=parseCode(shared);
     this.current=Math.max(0,this.draft.indexOf('0'));
     this.focus=this.draft.replaceAll('0','')[0]||automaticKit(this.id)[1][0];
     this.origin=app.cfg.slot;
     this.working=new Map()
   }
   this.presets=[recommendations[this.id],...builds];
   app.ui.close();app.ui.modal='outfit';app.ui.main.className='mx-view';app.ui.main.hidden=false;
   app.input.clear();app.bgDirty=true;app.appear=0;this.rotate('front');
   this.render()
 }
 rotate(side){
   const {app}=this;
   app.orbit={yaw:side==='rear'?Math.PI+.31:-.43,pitch:.012,zoom:1.04,snap:true};
   if(side==='rear')app.orbit.yaw=app.view.yaw+Math.PI
 }
 changeUnit(id){
   if(!units[id]||this.id===id)return;
   return this.app.resources.enter(this.app.resources.hangar(id,true),()=>this.applyUnit(id),'装配 '+units[id].name)
 }
 applyUnit(id){
   this.working.set(this.id,{index:this.index,drafts:this.drafts,current:this.current,focus:this.focus});
   const prev=this.working.get(id);
   this.id=this.app.cfg.slot=id;
   this.index=prev?.index??this.data[id].index;this.drafts=prev?.drafts||[...this.data[id].codes];
   if(!prev)this.draft=this.code(id);
   this.current=prev?.current??Math.max(0,this.draft.indexOf('0'));
   this.focus=prev?.focus||this.draft.replaceAll('0','')[0]||automaticKit(id)[1][0];
   this.presets=[recommendations[id],...builds];
   this.app.modelView();this.app.appear=0;this.render()
 }
 close(applied=false){
   const app=this.app,net=this.online;
   this.endInspection();this.online=this.inspect=this.trial=false;
   if(!applied&&app.cfg.slot!==this.origin){app.cfg.slot=this.origin;app.modelView()}
   app.bgDirty=true;app.input.clear();app.ui.lobby();this.rotate('front');app.orbit.zoom=1;
   if(net)app.online.open()
 }
 apply(){
   const app=this.app;
   this.working.set(this.id,{index:this.index,drafts:this.drafts});
   let stored=true;
   for(const [id,{index,drafts}] of this.working){
     const record={index,codes:drafts.map(cleanKit)};
     this.data[id]=record;delete this.carried[id];
     try{localStorage.setItem(slotKey(id),JSON.stringify(record))}catch{stored=false}
   }
   try{localStorage.setItem('local-arena-v1-config',JSON.stringify(app.cfg))}catch{stored=false}
   this.close(true);
   app.ui.toast(stored?app.ui.name(this.id)+' · '+(this.draft===stock?'已恢复原装':'方案 '+labels[this.index]+' 已装备'):'当前页面已装备。浏览器禁用了本地保存。')
 }
 trainingBar(){
   const opts=['近距 7 m','中距 24 m','远距 72 m','三机靶场'];
   const hint=combo(this.draft);
   return `<div class="mx-trial"><div>${opts.map((name,i)=>btn('drill:'+i,name,i===this.drill?'active':'')).join('')}</div>
     ${btn('drill:'+this.drill,icon('rotate')+'重置')}
     <button data-act="hangar">返回工坊 <kbd>Esc</kbd></button>
     <span class="mx-drill-tip">${hint||'按 T 切换靶机行为'}<small>武装冷却 ×3</small></span></div>`
 }
 trialRun(){
   const {app}=this;
   this.trial=true;this.endInspection();
   const keys=[...this.draft].flatMap((id,i)=>modules[id]&&!modules[id].auto?[i+7]:[]);
   const started=app.launch();
   if(started?.then)return started.then(ok=>{if(ok)this.showTrial(keys);else this.trial=false});
   if(!started){this.trial=false;return}
   this.showTrial(keys)
 }
 showTrial(keys){
   const {app}=this;
   app.sim.cd=0;
   app.hud.message((keys.length?'数字键 '+keys.join(' / ')+' 试射':this.draft===stock?'原装训练':'追加武装无需按键')+'　·　Esc 返回工坊',3)
 }
 returnToBench(){
   this.trial=false;this.app.home();this.open(this.online,true)
 }
 action(key,arg){
   const {app}=this;
   if(this.trial&&key==='drill'&&app.screen==='battle'&&!app.ui.modal){
     this.drill=+arg;this.trialRun();return
   }
   if(app.ui.modal!=='outfit')return;
   const code=this.draft;
   switch(key){
     case 'filter':{
       const options=arg==='free'?free:manual;
       this.focus=options.find(d=>code.includes(d.id))?.id||options[0].id;break
     }
     case 'slot':
       this.current=+arg;this.focus=code[+arg]==='0'?this.focus:code[+arg];break;
     case 'equip':{
       const id=arg,old=code.indexOf(id),next=swap(code,this.current,id);
       const msg=kitIssue(next);
       if(msg){this.detail(id);this.notice(msg+'，请先卸下其他武装');return}
       this.focus=id;
       if(old===this.current)this.draft=swap(code,this.current,'0');
       else{
         this.draft=next;
         const empty=next.indexOf('0');if(empty>=0&&old<0)this.current=empty
       }
       break
     }
     case 'remove':this.current=+arg;this.draft=swap(code,+arg,'0');break;
     case 'plan':
       this.index=+arg;this.focus=this.draft.replaceAll('0','')[0]||this.focus;
       this.current=Math.max(0,this.draft.indexOf('0'));break;
     case 'clear':this.draft=stock;this.current=0;break;
     case 'preset':{
       const [name,c,hint]=this.presets[+arg];
       this.draft=c;this.current=Math.max(0,c.indexOf('0'));this.focus=c[0];this.render();
       this.notice(name+'　'+(combo(c)||hint),true);return
     }
     case 'copy':{
       const value=shareCode(this.draft),el=$('code');
       el.value=value;el.focus();el.select();
       const done=()=>this.notice('已复制 '+value+'，其他机体也能使用',true);
       const fallback=()=>{try{if(document.execCommand('copy'))return done()}catch{}this.notice('已选中配装码，按 Ctrl / ⌘ + C 复制',true)};
       if(navigator.clipboard?.writeText)navigator.clipboard.writeText(value).then(done,fallback);
       else fallback();return
     }
     case 'import':{
       const next=parseCode($('code').value),issue=kitIssue(next);if(issue){this.notice(issue);return}
       this.draft=next;this.focus=next.replaceAll('0','')[0]||this.focus;
       this.current=Math.max(0,next.indexOf('0'));this.render();this.notice(combo(next)||'已载入 '+shareCode(next)+'，可试射后再保存',true);return
     }
     case 'inspect':this.inspect=!this.inspect;this.rotate('front');break;
     case 'rear':this.rotate('rear');return;
     case 'reset':this.rotate('front');return;
     case 'apply':this.apply();return;
     case 'trial':this.trialRun();return;
     case 'cancel':this.close();return;
     default:return
   }
   this.render()
 }
 notice(str,ok=false){
   const target=$('notice');if(!target)return;
   target.className=ok?'ok':'warn';target.textContent=str
 }
 detail(id){
   const d=modules[id],el=$('spec');
   if(!el||!d)return;
   this.focus=id;
   const from=this.draft.indexOf(id),excess=used(swap(this.draft,this.current,id))-capacity;
   const action=from===this.current?'点击卸下':from>=0?'与槽位 '+(this.current+1)+' 对调':excess>0?'还需 '+excess+' 点':'点击装入 '+(this.current+1)+' 号槽';
   el.style.setProperty('--tone',d.css);
   el.innerHTML=`<div class="mx-en"><i></i> MX-${id}　/　${d.role}<span class="${excess>0?'over':''}">${action}</span></div>
    <div class="mx-spec-title"><h3>${d.name}</h3><b>${d.cost} 点</b><em>${d.passive?'常驻被动':`${d.auto?'自动触发':'主动'}　${d.range?d.range+' m　':''}冷却 ${d.cd} s`}</em></div><p>${d.tip}</p>`;
   for(const cell of this.app.ui.main.querySelectorAll('[data-item]'))cell.classList.toggle('peek',cell.dataset.item===id)
 }
 render(){
   const {app,id,current}=this,code=this.draft,pts=used(code),n=code.replaceAll('0','').length;
   const slots=[...code].map((key,i)=>{
     const d=modules[key],item=d?`${pic(key)}<span>${d.name}<small>${d.auto?label(d):rails[i]} · ${d.cost} 点</small></span>`:`<span class="vacant">${icon('add')}${rails[i]}空槽</span>`;
     return `<div class="mx-sock ${i===current?'here':''}" style="--tone:${d?.css||'#9cbbcd'}">
      ${btn('slot:'+i,`<kbd>${badge(d,i)}</kbd>${item}`,'socket','选择 '+(i+1)+' 号槽') }
      ${d?btn('remove:'+i,icon('close'),'eject','卸下'+d.name):''}</div>`
   }).join('');
   const handsOff=modules[this.focus].auto;
   const pick=handsOff?this.presets.indexOf(automaticKit(id)):0;
   const cards=(handsOff?free:manual).map(d=>{
     const k=code.indexOf(d.id),excess=used(swap(code,current,d.id))-capacity;
     return `<button type="button" data-act="mx:equip:${d.id}" data-item="${d.id}" aria-label="${d.name}，${label(d)}，${d.cost} 点" aria-pressed="${k>=0}" class="mx-card${k>=0?' in':''}${excess>0?' expensive':''}" style="--tone:${d.css}">
        ${pic(d.id)}<span>${d.name}<small>${d.auto?label(d)+' · ':''}${d.role}</small></span><b>${d.cost}</b>${k>=0?'<em>'+ (k+1)+'</em>':''}</button>`
   }).join('');
   const frame=`<select id="mx-frame" aria-label="选择机体">${units.map((u,j)=>`<option value="${j}" ${j===id?'selected':''}>${esc(app.ui.name(j))}</option>`).join('')}</select>`;
   app.ui.main.innerHTML=`<div class="mx-shade"></div><section class="mx-bench">
     <div class="mx-head"><h2>${icon('logo')}武装工坊</h2>${frame}<div class="mx-tabs">${labels.map((name,i)=>btn('plan:'+i,name,i===this.index?'on':'','方案 '+name)).join('')}</div></div>
     <div class="mx-meter"><div><span>已用点数</span><b>${pts}<small> / ${capacity}</small></b></div>
       <div class="mx-segments">${[...code].map((k,i)=>modules[k]?Array(modules[k].cost).fill(`<i style="background:${modules[k].css}"></i>`).join(''):'').join('')}${'<i></i>'.repeat(capacity-pts)}</div>
       <span>剩余 <b>${capacity-pts}</b></span>
     </div>
     <div class="mx-sockets">${slots}</div>
     <div class="mx-row">
       <div class="mx-filter" role="group" aria-label="按操作方式筛选">
         <button data-act="mx:filter:free" aria-pressed="${handsOff}">免按键 <b>${free.length}</b></button>
         <button data-act="mx:filter:manual" aria-pressed="${!handsOff}">主动 <b>${manual.length}</b></button>
       </div>
       ${btn('preset:'+pick,'一键推荐','mx-auto','推荐 · '+this.presets[pick][0])}
       <select id="mx-preset" aria-label="战术套装"><option value="">战术套装</option>${this.presets.map(([name,c],i)=>`<option value="${i}">${handsFree.includes(this.presets[i])?'免按键 · ':''}${name}　${used(c)} 点</option>`).join('')}</select>
       ${btn('clear','清空','','卸下全部武装')}</div>
     <div class="mx-grid">${cards}</div>
     <div class="mx-code"><span>配装码</span><input type="text" id="mx-code" value="${shareCode(code)}" aria-label="配装码" maxlength="16" spellcheck="false" autocomplete="off">
     ${btn('copy','复制')}${btn('import','载入')}<small>${this.dirty?'草稿未保存':code===this.code(id)?'已装备':'未启用'} · ${n} / 3</small></div>
     <div id="mx-notice" role="status">${this.carried[id]?'已带入本次方案，保存后写入这台设备。':combo(code)||'点选槽位再选武装。被动常驻，自动武装按条件触发。'}</div>
   </section><div class="mx-tools">
     ${btn('inspect',icon('cube')+(this.inspect?'查看整机':'查看武器'),this.inspect?'on':'')}
     ${btn('rear',icon('rotate')+'转身')+btn('reset','复位')+btn('cancel','返回 <kbd>Esc</kbd>','','放弃草稿并返回')}
   </div>
   <div class="mx-viewport"><div class="mx-legend">${this.inspect?'展开演示':'实机预览'}　/　拖动旋转　滚轮缩放</div>
     <section id="mx-spec"></section>
     <footer>${btn('trial',icon('play')+'训练试射','mx-try')+btn('apply',`保存并装备 ${icon('arrow')}`,'mx-save')}</footer>
   </div>`;
   $('code').onfocus=()=>$('code').select();
   $('code').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();this.action('import')}};
   this.detail(this.focus)
 }
 endInspection(){
   this.inspection?.destroy();this.inspection=null;
   this.app.rig.root.visible=true
 }
 update(t){
   if(!this.inspect){if(this.inspection)this.endInspection();return}
   if(this.inspection?.id!==this.focus){
     this.inspection?.destroy();
     this.inspection=new Pod(this.app.lobbyLand.scene,this.focus)
   }
   const p=this.inspection;
   this.app.rig.root.visible=false;
   const v=this.app.view,stage=(1-Math.cos(t*2.51))*.5;
   const long=p.id==='C'||p.id==='M'||p.id==='A';
   const scale=(p.id==='C'?1.77:long?2.11:2.45)/clamp(v.zoom,.69,1.37);
   p.link.rotation.set(.245-v.pitch,v.yaw-.436+.32*Math.sin(t*.91),.115,'YXZ');
   p.link.scale.setScalar(scale);p.pose(Math.min(1,stage*1.56),stage>.65?(stage-.65)*2.86:1);
   p.link.position.set(0,0,-(long?.548:.095)*scale).applyQuaternion(p.link.quaternion).y+=4.4
 }
}
