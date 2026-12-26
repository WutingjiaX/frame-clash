import {TRAINING,SQUAD} from './content/modes.js';
import {modeHub} from './modeHub.js';
import {formatSize,sizes} from './formation.js';
import {awakenings} from './awakening.js';
import {afterAction,debriefButtons,debrief} from './campaignUI.js';
import {missionNo,campaignOf,campaignDifficulties} from './campaigns.js';
import {units,arenas} from './common.js';
import {drawWorkshop} from './workshop.js';
import {RAID,raidSpec,raidMap} from './raidData.js';
import {ARMADA} from './armada.js';
import {modes,difficulties} from './simulation/match.js';
import {loadoutMoves,auxiliaryMoves} from './showcase.js';
import {icon,escapeHTML as esc,moveIcons,fmtTime} from './icons.js';
export const $=s=>document.getElementById(s);
const button=(fn,inner,cls='',label='')=>`<button type="button" data-act="${fn}" class="${cls}" ${label?'title="'+esc(label)+'" aria-label="'+esc(label)+'"':''}>${inner}</button>`;
const ib=(type,text,cls='')=>button(type,icon(type),cls+' square',text);
const eyebrow=(en,cn)=>`<div class="eyebrow"><b>${en}</b><i></i>${cn}</div>`;
const key=k=>`<kbd>${k}</kbd>`;
const close=()=>button('close',icon('close'),'square close','返回 Esc');
const labels=['主武器','近战格斗','副武器','特殊动作','必杀技'];
const pad=[['移动','W A S D'],['上升飞行','Space'],['快速下降','C'],['闪避 / 冲刺','Shift'],['正面格挡','; / F'],['切换目标','Tab'],['手动装填',','],['全周天驾驶舱','F2 / `'],['转头 / 下视','中键或 Alt 拖动'],['暂停','Esc']];
export class UI{
 constructor(app){
   this.app=app;this.main=$('ui');this.layer=$('overlay');this.timer=0;this.modal='';this.langPad=false;
   document.addEventListener('click',event=>{
      const b=event.target.closest('[data-act]');if(!b||b.disabled)return;
      const [fn,v,t]=b.dataset.act.split(':');this.app.command(fn,v,t)
   });
   document.addEventListener('input',event=>{
      const el=event.target;
      if(el.dataset.fit&&this.modal==='match')this.app.command('config',el.dataset.fit,el.value);
      if(el.dataset.opt)this.app.option(el.dataset.opt,+el.value);
      if(el.dataset.cal)this.app.calibrate(el.dataset.cal,+el.value,true)
   });
   document.addEventListener('pointerover',e=>{
      const b=e.target.closest('button');if(b&&!b.contains(e.relatedTarget))this.app.audio.ui('hover')
   });
 }
 get cfg(){return this.app.cfg}
 get settings(){return this.app.s}
 get user(){return units[this.cfg.slot]}
 name(i){return this.app.models[i]?.name||units[i].name}
 promptKeys(text){
    if(!this.app.input.usingPad)return text;
    const keys={J:'fire',K:'melee',U:'sub',I:'ex',O:'ult',L:'rail',T:'dummy','; + U':'barrier'};
    return text.replace(/; \+ U|\b[JKUIOLT]\b/g,k=>this.app.input.xbox.label(keys[k]))
 }
 toast(text,time=2600,controls=false){
   this.drillPrompt=controls?text:null;
   $('toast').textContent=controls?this.promptKeys(text):text;$('toast').classList.add('show');clearTimeout(this.timer);
   this.timer=setTimeout(()=>$('toast').classList.remove('show'),time)
 }
 moveTip(text,kind,pad){
    if(!pad||text.includes('雷神之兜'))return text;
    const g=k=>this.app.input.xbox.label(k);
    if(kind)return {
       barrier:'召回浮游炮结盾，按 '+g('sub')+' 提前解除。',
       vulcan:'按住连射，消耗推进能量。',
       gatling:text.includes('贴身抢攻')?text:'按住持续射击。',
       shieldBeam:'举盾发射，盾牌损坏后停用。',
       missile:'举盾齐射四枚导弹，独立装填。'
    }[kind]||text;
    return text.replace('. + J',g('gatling')).replace('M 头炮',g('vulcan')+' 头炮')
       .replace('; + J',g('shieldBeam')).replace('; + U',g('barrier')).replace('U 可提前',g('sub')+' 可提前')
       .replace('; + I',g('missile')).replace('长按 O','长按 '+g('ult')).replace('独立键 L','独立键 '+g('rail'))
 }
 refreshMoveKeys(){
    if(this.drillPrompt)$('toast').textContent=this.promptKeys(this.drillPrompt);
    if(this.app.screen==='battle')this.cameraButton();
    if(this.app.screen!=='home')return;
    const desc=this.main.querySelector('.move-desc');
    if(desc)desc.textContent=this.promptKeys(this.user.desc);
    const {usingPad,xbox}=this.app.input,u=this.user;
    const moves=loadoutMoves(u);
    this.main.querySelectorAll('.move-list .move').forEach((el,index)=>{
       const m=moves[index];if(!m)return;
       el.querySelector('kbd').textContent=usingPad?xbox.move(u,m.i,m.kind):m.key;
       el.title=this.moveTip(m.tip||u.tips[m.i],m.kind,usingPad)
    })
 }
 lobby(){
    this.close();this.main.className=this.app.input.touch?'lobby handheld':'lobby';
    const {cfg:c,user:u}=this,model=this.app.models[c.slot],title=esc(this.name(c.slot));
    const cards=units.map((m,i)=>button('slot:'+i,`<div class="tag">${m.code}<i></i></div>${icon(i,'silhouette')}<div class="sel-name">${esc(this.app.models[i]?this.name(i):m.pt30?'凶鸟':m.sword?'剑脉':m.sf?'强自':i===3?'海牛':i===4?'流星':this.name(i))}</div>`,'weapon '+(i===c.slot?'active':''),'装备槽 '+m.code+' · '+this.name(i))).join('');
    const moves=loadoutMoves(u).map(({i,name,key,tip,kind})=>`<div class="move${kind?' auxiliary-move':''}" title="${esc(this.moveTip(tip||u.tips[i],kind,this.app.input.usingPad))}"><div class="move-icon">${icon(moveIcons(i,c.slot))}</div><span>${(u.sf||u.sword)?esc(name).replace(' ',' <br>'):esc(name)}</span><kbd>${this.app.input.usingPad?this.app.input.xbox.move(u,i,kind):key}</kbd></div>`).join('');
    const row=(label,small,big,i,tab)=>button('match:'+tab,`${icon(i)}<div><small>${label}</small><b>${big}</b> <span>${small}</span></div>${icon('down','dd')}`,'select-cell');
    this.main.innerHTML=`
      <div class="shade"></div>
      <header>
       <div class="brand">${icon('logo')}<h1>机动对战</h1><em></em><span>LOCAL <b>PV<span class="smE">E</span></b></span></div>
       <nav><div id="pilot-hub">${this.app.pilots.badge()}</div>${button('help',icon('controls')+'<span>操作指南</span>','square text','操作指南 H')}${button('audio',icon(this.settings.volume?'volume':'mute'),'square','声音 F3')}${ib('fullscreen','全屏')+ib('settings','选项')}</nav>
      </header>
      ${this.app.loadout.entry(c.slot)}
      <main class="loadout" style="--kit:${u.ui}">
       <section class="sortie">
         <div class="loadout-label"><i></i> 武装配置 <span>LOADOUT &nbsp; / &nbsp; 0${c.slot+1}</span></div>
         <h2 class="${title.replace(/\s/g,'').length>6?'smaller':''}" title="${title}">${title}</h2>
         <div class="role"><strong>${u.role}</strong><em>${u.en}</em><span>HP <b>${u.hp}</b></span></div>
         <p class="move-desc">${this.promptKeys(u.desc)}</p>
       </section>
       <section class="slots">${cards}</section>
       <section class="move-list${auxiliaryMoves(u).length?' extended-list':''}${(u.sf||u.sword)?' sf-list':u.office||u.pt30?' office-list':''}">${moves}</section>
       <div class="models">${button('model',icon('cube')+'机体装配台'+icon('arrow'),'model-btn','预览机体、导入与调整本地模型')}
        ${!this.app.input.touch?button('nuDemo:start',icon('play')+'实机演示','model-btn nu-launch'):`<span>${model?esc(model.rigType):(u.office?'自带工位':'原装机体')}</span>`}
       </div>
      </main>
      <div class="orbit">${icon('rotate')}拖动旋转<i></i>${icon('mouse')}滚轮缩放</div>
      <div class="stage-config">
        ${row('模式选择',c.mode<2?formatSize(sizes(c)):modes[c.mode].tag,modes[c.mode].name,'target','mode')}
        ${row(c.mode===RAID?'讨伐目标':'战场','',c.mode===RAID?raidSpec(c).name:c.mode===ARMADA?'轨道战区':arenas[c.map].name,'pin','map')}
        ${row(c.mode===TRAINING?'训练目标':'出击编成',c.mode===TRAINING?'':difficulties[c.diff],c.mode===RAID?sizes(c).blue+' 机协同':c.mode===SQUAD||c.mode===ARMADA?'我方 '+sizes(c).blue+'　敌方 '+sizes(c).red:esc(this.name(c.enemy)),'level','enemy')}
        ${button('start',`<span>出击</span><small>ENTER ${icon('enter')}</small><b>❯❯</b>`,'deploy')}
      </div>
    `;
 }
 battle(){
    this.close();this.main.className=this.app.input.touch?'battle mobile':'battle';
    this.main.innerHTML=button('pause',icon('pause'),'battle-pause','暂停 Esc')+
       button('cockpit','', 'view-seat')+`<div id="touch" class="touch"></div>`;
    this.cameraButton();
    if(this.app.loadout.trial)this.main.insertAdjacentHTML('beforeend',this.app.loadout.trainingBar());
    this.app.input.touchUI()
 }
 cameraButton(){
    const btn=this.main.querySelector('.view-seat');if(!btn)return;
    const on=this.app.cockpitOn;
    btn.setAttribute('aria-pressed',String(on));
    const view=this.app.input.usingPad?this.app.input.xbox.label('view'):'F2';
    btn.title=(on?'切换至第三人称  ':'切换至全周天驾驶舱  ')+view;
    btn.setAttribute('aria-label',btn.title);
    btn.innerHTML=`<svg width="21" height="15" viewBox="0 0 24 17" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M1.5 14.5V7L6 2h12l4.5 5v7H18L16 12H8l-2 2.5Z M8 7.5h8M12 5v5"/></svg><span>${on?'第三人称':'驾驶舱'}</span><kbd>${view}</kbd>`
 }
 close(){
    this.layer.innerHTML='';this.layer.className='';this.modal=''
 }
 dialog(type,name,tag,content,extra=''){
    this.modal=type;this.layer.className='modal';
    this.layer.innerHTML=`<div class="scrim" data-act="close"></div><div class="panel ${extra}">
       <div class="panel-head"><h3>${name}</h3><span>${tag}</span>${close()}</div>
       <div class="panel-body">${content}</div></div>`
 }
 match(){modeHub(this)}
 guide(){
   const i=this.app.sim?.player?.id??this.cfg.slot,u=units[i];
   if(this.app.input.touch){
      const controls=['射击','格斗',i===3?'浮游炮':'副武器','特殊','必杀'];
      const tips=i===3?[
        '点按射击，按住追加蓄能束。按住格挡再射击可发射盾炮。',
        '22 米内突进。按住格斗循环三连斩，挥空也能接。',
        '轻点派两枚，按住派六枚，连续六轮围攻。按住格挡，再点屏障即可召回结盾。松开格挡后仍可移动射击，点收盾提前充能。',
        '发射高爆弹。按住格挡再点导弹，可发射四枚盾载导弹。',
        u.tips[4]
      ]:u.tips;
      this.dialog('help','触控指南','TOUCH',`
        <div class="block">${eyebrow('01','机动与防御')}
          <p>左手拖摇杆移动，右手按住飞行升空，按下降落地。左上方蓝条是耐久，绿条是推进能量。</p>
          <p>点按格斗出一招，按住可连续打多套。挥空能接，被挡会断招。</p>
          <p>点冲刺闪避，向前推摇杆并按住冲刺，自动升降追击锁定目标。紫条耗尽时松开恢复。</p>
          <p>近身时后拉摇杆并点冲刺可快速后撤。近战受击点脱身，过热也能用，冷却 5 秒。击飞后推摇杆点冲刺受身，消耗 16 推进。</p>
          <p>按住格挡防御正面攻击。点切换锁定另一名敌人。训练时点换靶切换静止、移动和反击。</p>
        </div>
        <div class="block">${eyebrow('02',u.name)}
         ${u.moves.map((m,j)=>`<div class="tip"><div class="tip-name">${icon(moveIcons(j,i))}<b>${m}</b>${key(controls[j]||((u.sf||u.sword||u.dragon)?'L':u.pt30?'格挡 + 必杀':'被动'))}</div><p>${tips[j]}</p></div>`).join('')}
        </div>
        <div class="actions">${button('close','知道了','accent')}</div>`,'help');
      return
   }
   const p=this.langPad,box=this.app.input.xbox,g=k=>box.label(k);
   const joyLabels=['左摇杆',g('up'),g('down'),g('dash'),g('block'),g('lock'),g('reload'),g('view'),'右摇杆','Menu'];
   this.dialog('help','操作指南','CONTROLS',`
     <div class="control-grid">
       <div class="block">${eyebrow('01','机动')}
          ${pad.map(([name,k],index)=>`<div class="binding"><span>${name}</span>${p?key(joyLabels[index]):k.split(' ').map(s=>key(s)).join('')}</div>`).join('')}
          <p>点按 ${p?g('dash'):'Shift'} 闪避，长按持续冲刺，可转向和射击。推前 + 冲刺（${p?'左摇杆前推 + '+g('dash'):'W + Shift'}）自动升降追击锁定目标。RUSH 满条可冲 3.5 秒，松开后 3 秒回满。</p>
          <p>24 米内${p?'后拉摇杆 + '+g('dash'):'按 S + Shift 或双击 S'}高速后撤，可边退边射。普通近战受击后按住 ${p?g('block'):'F'} 挡下一刀，或按 ${p?g('dash'):'Shift'} 紧急脱身，过热也能用，冷却 5 秒。</p>
          <p>击飞时方向 + ${p?g('dash'):'Shift'} 受身，消耗 16 推进。倒地时有无敌保护。${p?'摇杆左右侧翻、后拉后撤、'+g('up'):'A / D 侧翻、S 后撤、空格'}升空（8 推进），松开原地起身。稳定值 ${u.stability}。</p>
       </div>
       <div class="block">${eyebrow('02',u.name)}
         ${loadoutMoves(u).map(m=>{
            const label=p?box.move(u,m.i,m.kind):m.kind?m.key:['J / 鼠标左键','K / 鼠标右键'][m.i]||m.key;
            return `<div class="tip"><div class="tip-name">${icon(moveIcons(m.i,i))}<b>${m.name}</b>${key(label)}</div><p>${this.moveTip(m.tip||u.tips[m.i],m.kind,p)}</p></div>`
         }).join('')}
       </div>
     </div>
     <div class="help-mini"><b>部位破坏</b>　${p?g('part'):'Z'} 逐个选择主射落点。头部受损后 96 米外脱锁，左臂失去盾装，右臂精度下降，腿部地速下降。绕后可破坏推进器和浮游挂架。每架同时最多两处故障，倒地和护盾保护期间不会损伤部件。</div>
     <div class="help-mini"><b>舰队决战</b>　${p?g('dummy'):'T'} 轮选旗舰、敌机与供能舰，${p?g('lock'):'Tab'} 切换附近目标，${p?g('part'):'Z'} 选设备。${p?g('salvo'):'Y'} 呼叫三轮齐射。先击沉全部 7 艘护航舰（含 2 艘供能舰），解除旗舰无敌。破盾后距舰体 32 米内按 ${p?g('board'):'B'} 登舰，用 ${p?g('fire'):'J'} 或 ${p?g('melee'):'K'} 打爆反应堆，${p?g('up'):'空格'}脱离。${p?g('home'):'N'} 锁定己方旗舰，靠近后按住 ${p?g('board'):'B'} 补给。</div>
     <div class="help-mini">${p?'组合键先按住 RT，再按对应键。LS / RS 表示按下摇杆。':'机库按 B 打开武装工坊。'}每架机体有 10 点和三个槽位。${p?['aux1','aux2','aux3'].map(g).join(' / '):'数字键 7 / 8 / 9'} 使用追加武装，自动装置会自行触发。预警弧指向来袭方向。命中前冲刺可精准闪避，返还 11 推进，0.85 秒内可选主射增伤 40% 或近战反击。</div>
     <div class="help-mini"><b>${p?g('awaken'):'Ctrl'} 觉醒　${awakenings[i]?.[0]||''}</b>　命中、受击、精准闪避或格挡蓄能。满槽后按 ${p?g('awaken'):'Ctrl'} ${u.dragon?'永久变身':'启动 12 秒'}，独立于 ${p?g('ult'):'O'}。${awakenings[i]?.[2]||''}。</div>
     <div class="help-mini"><b>格斗</b>　按住 ${p?g('melee'):'K'} 循环连段。前推突刺、横移侧斩、空中下降下劈。后拉上挑命中后按 ${p?g('dash'):'Shift'} 追击（20% 冲刺条）。拼刀后再次按 ${p?g('melee'):'K'} 抢攻（15%），或格挡、冲刺脱离。重刃角力时武器重量、前冲速度和冲刺余量影响结果。橙条满后追击增伤 30%。训练中按 ${p?g('dummy'):'T'} 切换靶机。</div>
     <div class="help-mini"><b>对射</b>　迎面交错的步枪光束可以抵消。持续炮击对撞 0.4 秒，火力相当会消散，较强的一束可贯穿。镜像练习使用同型机，双方同步起手。</div>
     <div class="actions">${this.app.screen==='home'?button('clashDrill:blade','练习拼刀','alt')+button('clashDrill:beam','练习对射','alt'):''}${button('helpSwap',p?'查看键鼠操作':'查看手柄操作','alt')}${button('close','知道了','accent')}</div>`,'help')
 }
 settingsPanel(){
   const s={...this.settings,cockpit:this.app.cockpitOn};
   const range=(k,label,min,max,step,val)=>`<div class="option"><label for="${k}">${label}</label><input type="range" id="${k}" data-opt="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}"><b id="value-${k}">${val}</b></div>`;
   const toggle=(k,name)=>`<div class="option"><span>${name}</span>${button('toggle:'+k,`<i></i>${s[k]?'开':'关'}`,'toggle '+(s[k]?'on':''))}</div>`;
   this.dialog('settings','系统选项','OPTIONS',`
    <div class="option"><span>Xbox 手柄</span>${button('padmap','手柄映射','alt')}</div>
    <div class="option"><span>必杀立绘与觉醒演出</span><div class="choices">${button('cutin','选择立绘','alt')}${button('toggle:cutin',s.cutin?'开':'关',s.cutin?'chosen':'')}</div></div>
    ${range('volume','游戏音量',0,100,1,s.volume+'%')}
    ${range('music','战斗音乐',0,100,1,s.music+'%')}
    ${range('ambience','战场环境音',0,100,1,s.ambience+'%')}
    ${range('zoom','战斗视距',.84,1.46,.01,Math.round(s.zoom*100)+'%')}
    <div class="option"><span>画面精度</span><div class="choices">${['流畅','均衡','精细'].map((n,i)=>button('quality:'+i,n,s.quality===i?'chosen':'')).join('')}</div></div>
    ${toggle('adaptive','动态分辨率　·　优先保持 60 帧')}
    ${toggle('cockpit','全周天驾驶舱　F2')}${range('cabinMotion','座舱颠簸',0,150,5,s.cabinMotion+'%')}
    ${toggle('shake','镜头震动')}${toggle('damage','伤害数值')}${toggle('fps','显示帧率')}${toggle('intro','开场镜头')}
    <div class="actions">${button('restoreOptions','恢复默认','alt')}${button('close','完成','accent')}</div>`,'options')
 }
 onlineMenu(){
    this.dialog('pause','联机战斗','LIVE',`<p>比赛仍在进行。主动退出将判本队负。</p><div class="net-actions">${button('resume','继续战斗','accent')}${button('netLeave','认输并退出')}</div>`)
 }
 pause(){
    if(this.app.sim?.mission&&!this.app.sim.watching){
       const s=this.app.sim,m=s.mission;
       this.dialog('pause',m.name,'战役　/　'+missionNo(m),`<p>${m.tip}</p>
       <div class="vlist">${button('resume','继续任务'+key('ESC'),'accent')+button('restart','重试本关')+button('help','操作指南')+button('settings','系统选项')+button('campaign','返回战役地图')+button('hangar','返回机库')}</div>`,'pause');
       return
    }
    if(this.app.sim?.watching){
       this.dialog('pause','观战暂停','CPU × CPU',`<p>点选机体跟随，数字键 1–4 指定视角，Tab 切换，0 查看全景，空格暂停。</p>
       <div class="vlist">${button('resume','继续观战','accent')}${button('restart','重新开始')}${button('lineup','更换阵容')}${button('hangar','返回机库')}</div>`,'pause');
       return
    }
    this.modal='pause';this.layer.className='modal';
    this.layer.innerHTML=`<div class="scrim"></div><div class="panel pause"><div class="panel-head"><h3>战斗暂停</h3><span>PAUSE</span></div>
     <p>${modes[this.cfg.mode].name}　 /　 ${this.cfg.mode===RAID?arenas[raidMap].name:this.cfg.mode===ARMADA?'轨道战区':arenas[this.cfg.map].name}　 /　 ${difficulties[this.cfg.diff]}</p>
     <div class="vlist">${button('resume','继续战斗'+key('ESC'),'accent')}${button('help','操作指南'+icon('controls'))}${button('settings','系统选项'+icon('settings'))}${button('restart','重新开始'+icon('rotate'))}${button('hangar','返回机库'+icon('cube'))}</div></div>`
 }
 finishPreview(){
    this.close();this.main.className='results';
    this.main.innerHTML=`<div class="result-inner won"><div class="code">FINAL STRIKE　 /　 终结预演</div>
     <div class="result-buttons">${button('hangar','返回机库 '+key('ESC'),'alt')}${button('restart','再看一次 '+key('ENTER'),'accent')}</div></div>`
 }
 results(r){
    const m=this.app.sim.mission,summary=m&&debrief(this.app.sim,this.app.pilots.profile);
    const c=this.app.sim.cfg,team=(c.mode===SQUAD||c.mode===ARMADA||c.mode===RAID)&&!c.online;
    const rows=(r.weapons||[]).map(({unit,name,damage})=>{
       const share=r.damage?100*damage/r.damage:0;
       const source=team?'<small>'+(unit?'僚机 '+unit:'主机')+'</small>':'';
       return `<li><span class="weapon-name">${source}${esc(name)}</span>
         <i class="weapon-track"><i style="width:${share}%"></i></i>
         <b>${damage.toLocaleString('en-US')}</b><span class="weapon-share">${share<.1?'&lt;0.1':share.toFixed(1)}%</span></li>`
    }).join('');
    this.close();this.main.className='results';this.main.scrollTop=0;
    this.main.innerHTML=`<div class="result-inner ${r.win?'won':'lost'}${m?' op-results':''}">
     <div class="code">${m?campaignOf(m.id).name+'　 /　 '+missionNo(m)+'　'+m.name:(c.mode<2?'自由对战 '+formatSize(sizes(c)):modes[c.mode].tag)+'　 /　 '+(this.app.sim.orbitName||arenas[c.map].name)}　 /　 ${c.online?'ONLINE PVP':(m?campaignDifficulties:difficulties)[c.diff]}</div>
     <div class="result-title"><div class="winner">${r.draw?'DRAW':r.win?'VICTORY':'DEFEAT'}</div>
     <h3>${m?summary.title:r.draw?'平局':r.win?'作战胜利':r.timeout?'时间耗尽':'作战失败'}</h3></div>${c.online?`<p>${esc(r.reason)}</p>`:''}
     ${m?afterAction(this.app.sim,summary):''}
     ${c.mode===RAID?`<p class="armada-report">${raidSpec(c).name}　部位摧毁 ${r.fractures}/4　剩余耐久 ${r.bossHP}</p>`:''}
     ${r.armada?`<p class="armada-report">个人战绩　对舰输出 ${r.armada.shipDamage.toLocaleString('en-US')}　击沉 ${r.armada.sunk}　瘫痪设备 ${r.armada.disabled}　引爆反应堆 ${r.armada.breaches}　击落量产机 ${r.armada.escorts}　破坏部位 ${r.armada.fractures}</p>`:''}
     <div class="scores">${[[team?'全队击破':'击破',r.kills],[team?'全队伤害':'造成伤害',r.damage],['最高连击',r.combo],['射击命中',r.accuracy+'%'],['战斗用时',fmtTime(r.t)]].map(([n,v])=>`<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>
     <div id="pilot-receipt" aria-live="polite">${this.app.pilots.report(this.app.sim)}</div>
     <section class="weapon-report" aria-label="武器伤害明细">
       <div class="weapon-heading"><h4>${team?'全队武器输出':'武器输出'}</h4><span>伤害</span><span>占比</span></div>
       ${rows?`<ol>${rows}</ol>`:'<p>本局未对敌方机体造成伤害</p>'}
     </section>
     <div class="result-buttons">${m?debriefButtons(summary):c.online?button('netLeave','返回联机大厅 '+key('ENTER'),'accent'):button('hangar','返回机库 '+key('ESC'),'alt')+button('restart','再战一局 '+key('ENTER'),'accent')}</div></div>`
 }
 multi(){
    const group=this.app.batch;
    const rows=group.map(({slot,file},i)=>`<div class="block multi-row">
      <div class="file-info"><b title="${esc(file.name)}">${esc(file.name)}</b><span>${(file.size/1048576).toFixed(2)} MB</span></div>
      <div class="choices">${units.map((u,k)=>button('assign:'+i+':'+k,u.code+'　'+u.name,slot===k?'chosen':'')).join('')}</div>
      ${this.app.models[slot]?'<p>将替换 '+esc(this.app.models[slot].name)+'，原文件保留。</p>':''}
    </div>`).join('');
    this.dialog('group','批量装配','LOCAL MODELS',rows+`<p>为每一台模型选择武装。选择已分配的槽位时，两个模型会互换位置。装配后可分别调整朝向和关节。</p>
     <div class="actions">${button('close','取消','alt')}${button('equipGroup','装配 '+group.length+' 台','accent')}</div>`,'group-import')
 }

 model(section=this.workSection){drawWorkshop(this,section)}
}
