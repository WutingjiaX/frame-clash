import {raidSpec,raidBosses,raidMap} from './raidData.js';
import {formatSize,roomLayout,roomUnits,teamLimit} from './formation.js';
import {returnTime} from './shoulderLauncher.js';
import {contactPhase} from './melee.js';
import {capacity,used,kitLabel,cleanKit} from './modules.js';
import {arenas,units,V,clamp,lerp,angleLerp} from './common.js';
import {escapeHTML as esc} from './icons.js';

const button=(action,label,props='')=>`<button type="button" data-net="${action}" ${props}>${label}</button>`;
const mode=room=>room.raid?'讨伐战 · '+raidSpec(room).name+' '+room.blue+' 机':(room.armada?'舰队决战 ':'自由对战 ')+formatSize(room);
const counts=Array.from({length:teamLimit},(_,i)=>i+1);
const matchOptions=counts.flatMap(blue=>counts.map(red=>{
 const size=formatSize({blue,red});
 return `<option value="${blue===red&&blue<=2?blue+red:size}" data-blue="${blue}" data-red="${red}">自由对战 ${size}</option>`
})).join('');
const raids=raidBosses.flatMap((b,i)=>counts.map(n=>`<option value="r${i}${n}" data-blue="${n}" data-red="0">讨伐 · ${b.name} ${n}机</option>`)).join('');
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
function unpack(value,actors){
 if(!value||typeof value!=='object')return value;
 if(value.$v)return V(...value.$v);
 if(value.$port)return actors.ports[value.$port-1];
 if(value.$actor)return actors[value.$actor-1];
 if(Array.isArray(value))return value.map(item=>unpack(item,actors));
 const record={};for(const [key,item] of Object.entries(value))record[key]=unpack(item,actors);return record;
}
export function applyFrame(sim,packet,selfKey,first){
 const state=packet.state,actors=sim.actors,team=state.actors[selfKey-1].team;
 if(sim.raid)actors.ports=sim.parts;
 if(sim.armada)actors.ports=sim.fleet.ports;
 for(const [index,fields] of state.actors.entries()){
  const actor=actors[index],old=actor.p,oldYaw=actor.yaw,wasDead=actor.dead;
  const oldAction=actor.act,number=actor.attackNum,previous=actor.motion;
  Object.assign(actor,unpack(fields,actors));actor.team=fields.team^team;actor.isPlayer=actor.key===selfKey;
  actor.netPos=actor.p;actor.netYaw=actor.yaw;
  // Only the rendered pose trails packets. Never defer input, invulnerability
  // or the authoritative release tick, including on a mid-roll reconnect.
  const h=actor.act;
  if(h?.kind==='slash'||h?.kind==='thrust'){
    const same=!first&&!wasDead&&number===actor.attackNum&&h.kind===oldAction?.kind&&h.step===oldAction.step;
    // An impact packet owns the contact pose. Never blend through a freeze.
    h.poseT=same&&!actor.hitStop?Math.max(h.t-.05,Math.min(h.t,oldAction.poseT??oldAction.t)):h.t
  }
  if(h?.kind==='bazooka'){
    // Draw up to one packet ahead. A delayed packet may finish the
    // mechanical travel, but only the server can produce a round or kick.
    const prev=oldAction?.kind==='bazooka'?oldAction.poseT??oldAction.t:0;
    h.poseT=first||actor.hitStop||wasDead?h.t:Math.max(prev,h.t-.033)
  }
  if(actor.nodes){
    const left=actor.rocketTime;
    actor.poseRocket=!left||first||actor.hitStop||wasDead?left:
       clamp(actor.poseRocket||returnTime,Math.max(0,left-.033),Math.min(returnTime,left+.05))
  }
  if(!actor.down)actor.poseFall=null;
  else if(first||actor.poseFall==null||actor.poseFall<actor.fall||actor.poseFall-actor.fall>.135)actor.poseFall=actor.fall;
  actor.travel=null;
  if(!first&&!wasDead&&!actor.dead&&!actor.hitStop&&old.distanceTo(actor.p)<18){
     if(previous&&fields.motion){
        const span=clamp(state.t-sim.t,.024,.066);
        const delta=actor.p.clone().sub(old),d2=delta.lengthSq();
        // Hermite interpolation of *distance* along a packet segment. Clamp
        // the slopes so braking cannot overshoot a wall or a contact frame.
        const slope=m=>d2<1e-8?0:clamp(m.velocity.dot(delta)*span/d2,0,1.5);
        actor.travel={span,time:0,from:old.clone(),yaw:oldYaw,v0:slope(previous),v1:slope(actor.motion),
           before:previous,after:actor.motion};
        actor.motion={...previous,velocity:previous.velocity.clone(),thrust:previous.thrust.clone(),
           tilt:previous.tilt.clone(),support:previous.support.clone()}
     }
     actor.p=old;actor.yaw=oldYaw
  }else actor.p=actor.p.clone();
 }
 sim.player=actors[selfKey-1];sim.reserves=team?[...state.reserves].reverse():state.reserves;
 for(const key of ['t','timeLeft','cd','halt'])sim[key]=state[key];
 if(sim.raid){
    const {origin,heading,feet}=sim;
    sim.readRaid(unpack(state.raid,actors));
    sim.raidTravel=null;
    if(!first&&!sim.halt&&!packet.result&&origin.distanceTo(sim.origin)<3){
       // Interpolate the body and both foot anchors as a unit. Warnings
       // and damage stay on the latest authoritative frame.
       sim.raidTravel={origin:sim.origin,heading:sim.heading,feet:sim.feet,left:.05};
       Object.assign(sim,{origin,heading,feet});sim.place()
    }
 }
 for(const key of ['shots','drones','zones'])sim[key]=unpack(state[key],actors);
 state.cover.forEach((alive,index)=>{sim.cover[index].alive=alive});
 if(sim.fleet){
  sim.fleet.receive(state.fleet,team);
  sim.fleet.tally=sim.player.escortKills||0;
  if(sim.armada)for(const u of sim.fleet.ships)u.open=actors.some(a=>a.deck===u.index&&a.latch>=1&&!a.dead);
 }
 sim.combo=sim.player.comboHits||0;sim.comboTimer=(sim.player.comboUntil||0)-sim.t;sim.comboDmg=sim.player.comboDamage||0;
 sim.result=packet.result;return unpack(packet.events,actors);
}
export function smoothFrame(sim,dt){
 if(sim.fleet&&!sim.halt)sim.fleet.interpolate(dt);
 const raid=sim.raidTravel;
 if(raid){
    const u=Math.min(1,dt/raid.left);
    sim.origin.lerp(raid.origin,u);sim.heading=angleLerp(sim.heading,raid.heading,u);
    for(const [i,foot] of sim.feet.entries()){
       foot.p.lerp(raid.feet[i].p,u);
       foot.yaw=angleLerp(foot.yaw,raid.feet[i].yaw,u)
    }
    sim.place();
    raid.left-=dt;if(u===1)sim.raidTravel=null
 }
 const weight=1-Math.exp(-dt*38);
 for(const actor of sim.actors)if(actor.netPos){
   const travel=actor.travel;
   if(travel){
      const {from,yaw,before,after,v0,v1,span}=travel;
      const t=Math.min(1,(travel.time+=dt)/span),u=1-t;
      const k=t*t*(3-2*t)+t*u*(u*v0-t*v1);
      actor.p.lerpVectors(from,actor.netPos,k);actor.yaw=angleLerp(yaw,actor.netYaw,t);
      for(const name of ['velocity','support','tilt','thrust'])actor.motion[name].lerpVectors(before[name],after[name],t);
      for(const name of ['compression','braking'])actor.motion[name]=lerp(before[name],after[name],t);
      if(t===1){actor.travel=null;actor.motion=after}
   }else{
      actor.p.lerp(actor.netPos,weight);actor.yaw=angleLerp(actor.yaw,actor.netYaw,weight)
   }
   const h=actor.act;
   if(h?.poseT!=null&&!h.chaseLeft&&!actor.hitStop&&!sim.halt){
      // Advance at most one 50 ms packet. Don't swing through the opponent
      // until the server has decided whether the attack connected.
      const contact=h.kind==='bazooka'?h.len:h.len*contactPhase(h);
      h.poseT=Math.min(h.len,h.t+.05,h.t<contact?contact:Infinity,h.poseT+dt)
   }
   if(actor.poseRocket>0&&!actor.hitStop&&!sim.halt){
      actor.poseRocket=Math.max(0,actor.rocketTime-.05,actor.poseRocket-dt)
   }
   if(actor.down)actor.poseFall=Math.max(actor.fall,actor.poseFall-dt*1.08)
 }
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
 receive(data){this.app.pilots.accept(data);this.data=data;this.room=data.room;this.message('');this.render()}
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
   content=`<div class="net-line"><b>驾驶员 · ${esc(data.name)}　Lv.${app.pilots.level}</b>${button('logout','退出账号')}</div><div class="net-form"><label>机体<select id="net-unit">${options(units)}</select></label><label>战场<select id="net-map">${options(arenas)}</select></label><label>赛制<select id="net-capacity">${matchOptions}<option value="a2">舰队决战 1v1</option><option value="a4">舰队决战 2v2</option>${raids}</select></label><label>驾驶员能力<select id="net-rule"><option value="rated">成长 · 50% 加成</option><option value="fair">公平 · 关闭加成</option></select></label>${button('create','创建房间','class="accent"')}</div><div class="net-mx"><label>配装方案 <select id="net-fit"></select></label><span id="net-gear"></span>${button('fitting','武装工坊')}</div><form data-network-form="join" class="net-line"><label for="net-code">房间码</label><input id="net-code" placeholder="6 位房间码" maxlength="6" required><button value="join">加入房间</button></form><h4>公开房间</h4><div id="net-rooms">${this.roomList()}</div>`;
  }else{
   const self=room.members.find(m=>m.name===data.name),canStart=(room.raid||room.members.length===room.capacity)&&room.members.every(m=>m.ready);
   content=`<div class="net-line"><b class="room-code">${esc(room.code)}</b><span>${mode(room)} · ${arenas[room.map].name} · ${room.fair?'公平对战':'成长 50%'}</span></div><p>把房间码发给朋友，一起加入作战。${room.raid?' 全员准备后即可开始，空位由 CPU 补足。':''}</p><ol class="net-members">${room.members.map((m,index)=>`<li><span>${roomLayout(room)[index]?.team?'红':'蓝'}队 · ${esc(m.name)}　Lv.${m.level||1} ${m.name===room.host?'（房主）':''}</span><span>${units[m.unit].name} · ${m.ready?'已准备':'未准备'}<small>${used(cleanKit(m.kit))} 点 · ${esc(kitLabel(m.kit))}</small></span></li>`).join('')}</ol><div class="net-actions">${room.phase==='waiting'?button('ready',self.ready?'取消准备':'准备','class="accent"')+(data.name===room.host?button('start','开始对战',canStart?'':'disabled'):''):'正在进入战场…'}${button('leave','退出房间')}</div>`;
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
    const map=element('map'),rule=element('capacity');map.value=app.cfg.map;
    rule.onchange=()=>{
       const armada=rule.value.startsWith('a'),raid=rule.value.startsWith('r');
       if((armada||raid)&&!map.disabled)map.dataset.last=map.value;
       if(raid)map.value=String(raidMap);else if(armada)map.value='3';else if(map.disabled)map.value=map.dataset.last;
       map.disabled=armada||raid
    };
    if(app.cfg.mode===6){rule.value='a2';rule.onchange()}
    else if(app.cfg.mode===1)rule.value=app.cfg.blue===2&&app.cfg.red===2?'4':formatSize(app.cfg)
  }
 }
 roomList(){
  return this.data.rooms.length?this.data.rooms.map(r=>`<div class="net-line"><span>${esc(r.code)} · ${esc(r.host)} · ${mode(r)} · ${r.fair?'公平':'成长'} · ${arenas[r.map].name}　${r.members.length}/${r.capacity}</span>${button('join','加入',`data-code="${esc(r.code)}" ${r.members.length===r.capacity?'disabled':''}`)}</div>`).join(''):'<p>还没有待战房间，创建一个邀请朋友吧。</p>';
 }
 async poll(){
  const version=this.version,start=performance.now();let delay=1100;
  try{
   if(this.room&&this.room.phase!=='waiting'){
    const app=this.app,first=!app.sim?.cfg.online;
    const input=first||app.ui.modal?{}:app.input.read();
    app.lastCmd=input;
    const packet=await api('sync',{code:this.room.code,after:this.cursor,input});
    if(version!==this.version)return;
    const self=this.room.members.find(m=>m.name===this.data.name);
    if(first){
     const roster=roomUnits(this.room,packet.state.actors.map(actor=>actor.id));
     app.start({online:true,ratings:packet.ratings,fair:packet.fair,seats:this.room.members.length,boss:this.room.boss,mode:this.room.raid?7:this.room.armada?6:this.room.capacity===2?0:1,map:this.room.map,blue:this.room.blue,red:this.room.red,...roster});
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
    const unit=Number(element('unit').value),chosen=element('fit').value;this.stop();app.ui.close();
    if(unit!==app.cfg.slot){app.cfg.slot=unit;app.modelView()}
    app.loadout.open(true,false,chosen);return
  }
  if(action==='login'||action==='register'){data={name:element('name').value,password:element('password').value}}
  else if(action!=='logout'){
   path='room/'+action;data.code=this.room?.code||code||element('code')?.value.trim().toUpperCase();
   if(action==='join'||action==='create'){
     data.unit=Number(element('unit').value);data.kit=element('fit').value
   }
   if(action==='create'){
     const value=element('capacity').value;
     data.fair=element('rule').value==='fair';data.armada=value.startsWith('a');if(value.startsWith('r')){data.raid=true;data.boss=+value[1]}
     data.map=data.raid?raidMap:data.armada?3:Number(element('map').value);const opt=element('capacity').selectedOptions[0];
     data.blue=Number(opt.dataset.blue||Number(value.at(-1))/2);
     data.red=Number(opt.dataset.red||Number(value.at(-1))/2);
     data.capacity=data.blue+data.red
   }
   if(action==='ready')data.ready=!this.room.members.find(m=>m.name===this.data.name).ready;
  }
  this.pending=true;clearTimeout(this.timer);const version=++this.version;let success=false;
  try{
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
