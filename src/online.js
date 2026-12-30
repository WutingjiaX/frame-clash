import {pilotLevels} from './pilotLevels.js';
import {applyFrame} from './protocol/playback.js';
export {applyFrame,smoothFrame} from './protocol/playback.js';
import {battlefield} from './resources/catalog.js';
import {raidSpec,raidBosses,raidMap} from './raidData.js';
import {ARMADA,RAID} from './content/modes.js';
import {formatSize,roomLayout,roomConfig,fleetPilots,counts,roomBots,sizes} from './formation.js';
import {capacity,used,kitLabel,cleanKit} from './modules.js';
import {arenas,units} from './common.js';
import {escapeHTML as esc} from './icons.js';

const button=(action,label,props='')=>`<button type="button" data-net="${action}" ${props}>${label}</button>`;
const mode=room=>room.raid?'讨伐战 · '+raidSpec(room).name+' '+room.blue+' 机':(room.armada?'舰队决战 ':'自由对战 ')+formatSize(room);
const cpuLabel=(armada,i)=>armada?(i?'红队僚机':'蓝队僚机'):'A'+(i+2)+' 补位';
const roomAI=room=>(room.cpuRanks||[]).map((n,i)=>room.raid&&i+2<=room.members.length?'':cpuLabel(room.armada,i)+' '+pilotLevels[n]).filter(Boolean).join(' · ');
const sizeOptions=counts.map(n=>'<option value="'+n+'">'+n+' 人</option>').join('');
const options=list=>list.map((item,index)=>`<option value="${index}">${item.name}</option>`).join('');
const element=id=>document.getElementById('net-'+id);
// A split deployment can provide a separate API origin at build time.
const pairedHost=()=>location.origin===__HANGAR_ORIGIN__?__ARENA_ORIGIN__:'';
export async function api(action,data,ms=5000){
 const paired=pairedHost();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),ms);
 try{
  const response=await fetch(paired+'/api/'+action,{method:data?'POST':'GET',credentials:paired?'include':'same-origin',cache:'no-store',signal:controller.signal,
   ...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
  if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('此地址没有联机服务，请用联机服务器地址打开游戏。');
  const result=await response.json();if(!response.ok)throw Object.assign(new Error(result.error),{status:response.status});return result;
 }catch(error){if(error.name==='TypeError'||error.name==='AbortError')throw new Error('连接中断，正在重试联机服务…');throw error}
 finally{clearTimeout(timeout)}
}
export class Online{
 constructor(app){
  this.app=app;this.active=false;this.version=0;this.timer=0;
  const layer=app.ui.layer;
  layer.addEventListener('click',event=>{const btn=event.target.closest('[data-net]');if(btn&&!btn.disabled)this.action(btn.dataset.net,btn.dataset.code)});
  layer.addEventListener('submit',event=>{const form=event.target.closest('[data-network-form]');if(form){event.preventDefault();this.action(event.submitter?.value||form.dataset.networkForm)}});
 }
 open(){
  // A separate static entry has no API. Keep the session and match requests on the game server.
  if(pairedHost()){
   location.assign(pairedHost()+'/?view=online'+(this.app.cockpitOn?'&cockpit=1':'')+this.app.loadout.transfer());return
  }
  this.stop();this.active=true;this.data=null;this.lastView='';this.problem='';this.cursor=null;
  if(!/^https?:$/.test(location.protocol)){
   this.app.ui.dialog('online','联机大厅','ONLINE','<p>离线文件可以继续玩单机。要和朋友对战，请用浏览器打开同一个联机服务器地址。</p>');return;
  }
  this.app.ui.dialog('online','联机大厅','ONLINE','<p id="net-status" role="status">正在连接服务器…</p>');this.poll();
 }
 stop(){clearTimeout(this.timer);this.version++;this.active=false;this.pending=false;this.room=null;this.cursor=null}
 close(){if(this.pending)return;if(this.room){this.action('leave');return}this.stop();this.app.ui.lobby()}
 schedule(delay){clearTimeout(this.timer);if(this.active)this.timer=setTimeout(()=>this.poll(),delay)}
 message(text){
  const status=element('status');if(status)status.textContent=text;
  else if(text&&this.problem!==text)this.app.ui.toast(text,3000);
  this.problem=text;
 }
 receive(data){this.app.pilots.accept(data);this.data=data;this.room=data.room;this.message('');this.render();
    if(this.room?.phase==='waiting'&&this.app.resources){
       const plan=this.roomPlan(),key=this.app.resources.key(plan);
       if(this.warming!==key){
          this.warming=key;
          this.app.resources.prepare(plan).catch(()=>{this.warming=null})
       }
    }}
 render(){
  const {app,data,room}=this;
  const view=JSON.stringify(data);if(this.lastView===view&&app.ui.modal==='online')return;
  if(room&&room.phase!=='waiting'&&app.sim?.cfg.online)return;
  if(this.lastView&&data.name&&!room&&element('rooms')&&app.ui.modal==='online'){
   element('rooms').innerHTML=this.roomList();this.lastView=view;return;
  }
  this.lastView=view;let content;
  if(!data.name){
   content=`<p>用机库的驾驶员呼号登录。首次出击可直接注册。请使用游戏专用密码。</p><form data-network-form="login" class="net-form"><label>呼号<input id="net-name" type="text" autocomplete="username" minlength="2" maxlength="20" required></label><label>密码<input id="net-password" type="password" autocomplete="current-password" minlength="8" maxlength="128" required></label><div class="net-actions"><button class="accent" value="login">登录</button><button value="register">注册并登录</button></div></form>`;
  }else if(!room){
   content=`<div class="net-line"><b>驾驶员 · ${esc(data.name)}　Lv.${app.pilots.level}</b>${button('logout','退出账号')}</div><div class="net-form"><label>机体<select id="net-unit">${options(units)}</select></label><label>战场<select id="net-map">${options(arenas)}</select></label><label>赛制<select id="net-format"><option value="free">自由对战</option><option value="fleet">舰队决战</option><option value="raid">讨伐战</option></select></label><label>蓝队人数<select id="net-blue">${sizeOptions}</select></label><label id="net-rival">红队人数<select id="net-red">${sizeOptions}</select></label><label id="net-target">讨伐目标<select id="net-boss">${options(raidBosses)}</select></label><label>驾驶员能力<select id="net-rule"><option value="rated">成长 · 50% 加成</option><option value="fair">公平 · 关闭加成</option></select></label><div class="net-ai" id="net-ai" hidden></div>${button('create','创建房间','class="accent"')}</div><div class="net-mx"><label>配装方案 <select id="net-fit"></select></label><span id="net-gear"></span>${button('fitting','武装工坊')}</div><form data-network-form="join" class="net-line"><label for="net-code">房间码</label><input id="net-code" placeholder="6 位房间码" maxlength="6" required><button value="join">加入房间</button></form><h4>公开房间</h4><div id="net-rooms">${this.roomList()}</div>`;
  }else{
   const self=room.members.find(m=>m.name===data.name),canStart=(room.raid||room.members.length===room.capacity)&&room.members.every(m=>m.ready);
   content=`<div class="net-line"><b class="room-code">${esc(room.code)}</b><span>${mode(room)} · ${arenas[room.map].name} · ${room.fair?'公平对战':'成长 50%'}</span></div><p>把房间码发给朋友，一起加入作战。${room.raid?' 全员准备后即可开始，空位由 CPU 补足。':''}</p>${roomAI(room)?'<p>CPU · '+roomAI(room)+'</p>':''}<ol class="net-members">${room.members.map((m,index)=>`<li><span>${roomLayout(room)[index]?.team?'红':'蓝'}队 · ${esc(m.name)}　Lv.${m.level||1} ${m.name===room.host?'（房主）':''}</span><span>${units[m.unit].name} · ${m.ready?'已准备':'未准备'}<small>${used(cleanKit(m.kit))} 点 · ${esc(kitLabel(m.kit))}</small></span></li>`).join('')}</ol><div class="net-actions">${room.phase==='waiting'?button('ready',self.ready?'取消准备':'准备','class="accent"')+(data.name===room.host?button('start','开始对战',canStart?'':'disabled'):''):'正在进入战场…'}${button('leave','退出房间')}</div>`;
  }
  app.ui.dialog('online',room?'作战房间':'联机大厅',room?`${room.members.length} / ${room.capacity}`:'ONLINE PVP',`<section class="net-panel">${content}<p id="net-status" role="status" aria-live="polite"></p></section>`);
  if(element('unit')){
    const unit=element('unit'),fit=element('fit'),mx=app.loadout;
    const update=()=>{element('gear').textContent=used(fit.value)+' / '+capacity+' 点 · '+kitLabel(fit.value)};
    unit.onchange=()=>{
      const id=+unit.value;
      const fits=mx.choices(id);
      fit.innerHTML=[fits[1],fits[0],...fits.slice(2)]
       .map(({label,code})=>`<option value="${code}">${label} · ${code}</option>`).join('');
      update()
    };
    fit.onchange=update;unit.value=app.cfg.slot;unit.onchange()
  }
  if(element('map')){
    const map=element('map'),rule=element('format'),blue=element('blue'),red=element('red');
    const initial=sizes(app.cfg),rankByMode=new Map();
    map.value=app.cfg.map;
    rule.value=app.cfg.mode===ARMADA?'fleet':app.cfg.mode===RAID?'raid':'free';
    blue.value=initial.blue;red.value=initial.red||1;
    element('boss').value=app.cfg.boss||0;
    let lastRule;
    rule.onchange=blue.onchange=()=>{
       const armada=rule.value==='fleet',raid=rule.value==='raid';
       if((armada||raid)&&!map.disabled)map.dataset.last=map.value;
       if(raid)map.value=String(raidMap);else if(armada)map.value='3';else if(map.disabled)map.value=map.dataset.last;
       map.disabled=armada||raid;
       element('rival').hidden=raid;
       element('target').hidden=!raid;
       if(armada&&!red.disabled)red.dataset.last=red.value;
       if(armada)red.value=blue.value;else if(red.disabled)red.value=red.dataset.last;
       red.disabled=armada;
       const cpu=element('ai'),count=roomBots({armada,raid,blue:Number(blue.value)});
       if(lastRule){
          const saved=rankByMode.get(lastRule)||[];
          cpu.querySelectorAll('select').forEach((el,i)=>saved[i]=Number(el.value));
          rankByMode.set(lastRule,saved)
       }
       lastRule=rule.value;
       const ranks=rankByMode.get(lastRule)||[];
       cpu.hidden=!count;
       cpu.innerHTML=Array.from({length:count},(_,i)=>'<label>'+cpuLabel(armada,i)+' AI<select>'+
          pilotLevels.map((text,n)=>'<option value="'+n+'"'+(n===(ranks[i]??1)?' selected':'')+'>'+text+'</option>').join('')+'</select></label>').join('')
    };
    rule.onchange()
  }
 }
 roomList(){
  return this.data.rooms.length?this.data.rooms.map(r=>`<div class="net-line"><span>${esc(r.code)} · ${esc(r.host)} · ${mode(r)} · ${r.fair?'公平':'成长'} · ${arenas[r.map].name}　${r.members.length}/${r.capacity}${roomAI(r)?' · '+roomAI(r):''}</span>${button('join','加入',`data-code="${esc(r.code)}" ${r.members.length===r.capacity?'disabled':''}`)}</div>`).join(''):'<p>还没有待战房间，创建一个邀请朋友吧。</p>';
 }
 roomPlan(){
   const r=this.room;
   const cfg=roomConfig(r,r.members.map(m=>m.unit));
   const ids=r.armada?fleetPilots(cfg):roomLayout(r).map(({key})=>cfg[key]);
   return battlefield({ids,map:cfg.map,mode:cfg.mode,boss:cfg.boss})
 }
 async poll(){
  const version=this.version,start=performance.now();let delay=1100;
  try{
   if(this.room&&this.room.phase!=='waiting'){
    const app=this.app,first=!app.sim?.cfg.online;
    const input=first||app.ui.modal?{}:app.input.read();
    app.lastCmd=input;
    const packet=await api('sync',{code:this.room.code,after:this.cursor,input,knownDamage:first?-1:app.sim.player.dealt});
    if(version!==this.version)return;
    const self=this.room.members.find(m=>m.name===this.data.name);
    if(first){
     const config=roomConfig(this.room,packet.state.actors.map(actor=>actor.id));
     const ok=await app.launch({networkConfig:{...config,ratings:packet.ratings,fair:packet.fair}});
     if(version!==this.version)return;
     if(!ok)throw Error('战场资源尚未就绪，正在重试');
     for(const member of this.room.members)app.sim.actors[member.key-1].pilot=member.name;
    }
    const events=applyFrame(app.sim,packet,self.key,first);this.cursor=packet.cursor;
    app.battleEvents(events);
    if(packet.result){if(packet.profile)app.pilots.accept({name:this.data.name,profile:packet.profile});app.ui.close();if(!app.finale)app.audio.event({type:'end',result:packet.result},app.sim);return}
    delay=Math.max(0,50-(performance.now()-start));this.message('');
   }else{
    const data=await api('lobby');if(version!==this.version)return;this.receive(data);
    if(!data.name)return;
    if(this.room&&this.room.phase!=='waiting')delay=0;
   }
  }catch(error){
   if(version!==this.version)return;
   if(error.status===401||error.status===409){this.lost(error.message);return}
   this.message(error.message);delay=850;
  }
  if(version===this.version)this.schedule(delay);
 }
 lost(message){this.stop();this.app.home();this.open();this.app.ui.toast(message)}
 async action(action,code){
  if(this.pending||!this.active)return;
  const app=this.app;let path=action,data={};
  if(action==='fitting'&&!this.room&&element('unit')){
    const unit=Number(element('unit').value),chosen=element('fit').value;
    return app.resources.enter(app.resources.hangar(unit,true),()=>{
       this.stop();app.ui.close();
       if(unit!==app.cfg.slot){app.cfg.slot=unit;app.modelView()}
       app.loadout.open(true,false,chosen)
    },'武器工坊')
  }
  if(action==='login'||action==='register'){data={name:element('name').value,password:element('password').value}}
  else if(action!=='logout'){
   path='room/'+action;data.code=this.room?.code||code||element('code')?.value.trim().toUpperCase();
   if(action==='join'||action==='create'){
     data.unit=Number(element('unit').value);data.kit=element('fit').value
   }
   if(action==='create'){
     const value=element('format').value;
     data.fair=element('rule').value==='fair';data.armada=value==='fleet';
     if(value==='raid'){data.raid=true;data.boss=Number(element('boss').value)}
     data.map=data.raid?raidMap:data.armada?3:Number(element('map').value);
     data.blue=Number(element('blue').value);
     data.red=data.raid?0:data.armada?data.blue:Number(element('red').value);
     data.capacity=data.blue+data.red;
     data.cpuRanks=Array.from(element('ai').querySelectorAll('select'),el=>Number(el.value))
   }
   if(action==='ready')data.ready=!this.room.members.find(m=>m.name===this.data.name).ready;
  }
  this.pending=true;clearTimeout(this.timer);const version=++this.version;let success=false;
  try{
   if((action==='ready'&&data.ready||action==='start')&&app.resources){
      this.message('正在准备战场资源…');
      await app.resources.prepare(this.roomPlan());
      if(version!==this.version)return
   }
   const next=await api(path,data);if(version!==this.version)return;
   if(action==='leave'&&app.sim?.cfg.online)app.home();
   this.cursor=null;this.receive(next);success=true;
  }catch(error){if(version===this.version){
   if(action==='leave'&&!error.status){this.stop();app.home();app.ui.toast('已离开联机模式；若仍在对局，服务器将在断线超时后判负。');return}
   if(action==='leave'&&[401,409].includes(error.status)){this.lost(error.message);return}this.message(error.message)
  }}
  finally{if(version===this.version){this.pending=false;if(success||this.data?.name)this.schedule(this.room?.phase==='playing'?0:1000)}}
 }
}
