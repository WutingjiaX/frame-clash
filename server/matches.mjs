import {validCount,roomUnits} from '../src/formation.js';
import {rank} from '../src/career.js';
import {kitIssue,stock} from '../src/modules.js';
import {randomBytes} from 'node:crypto';
import {arenas,units} from '../src/common.js';
import {Raid} from '../src/raid.js';
import {raidMap,raidBosses} from '../src/raidData.js';
import {Armada,admiralty} from '../src/armada.js';
import {Battle,weaponResults} from '../src/battle.js';

export function requireState(condition,status,message){
 if(!condition)throw Object.assign(new Error(message),{status});
}
const taps=['awaken','part','order','home','salvo','dash','lock','sub','ex','rail','ult','reload','fireTap','meleeTap','aux1','aux2','aux3'];
const held=['board','dashHeld','up','down','fire','melee','block','subHeld','assist','vulcan'];
const axis=value=>Number.isFinite(value)?Math.min(1,Math.max(-1,value)):0;
const empty=()=>Object.create(null);
const round=value=>Math.round(value*1000)/1000;
const skip=new Set(['contactInput','pressure','weaponDamage','bot','planes','st','isPlayer','meleeSource','dodgeOrigin','comboEnemy','sprintX','sprintZ','dashHold']);
function pack(value){
 if(value==null||typeof value!=='object')return typeof value==='number'?round(value):value;
 if(value.st&&value.port&&value.shipId!=null)return {$port:value.port};
 if(value.st&&value.key)return {$actor:value.key};
 if(value.isVector3)return {$v:[round(value.x),round(value.y),round(value.z)]};
 if(Array.isArray(value))return value.map(pack);
 const record={};
 for(const [key,field] of Object.entries(value))if(!skip.has(key))record[key]=pack(field);
 return record;
}
function snapshot(sim){
 return {t:sim.t,cd:sim.cd,halt:sim.halt,timeLeft:sim.timeLeft,reserves:[...sim.reserves],
  ...(sim.raid?{raid:pack(sim.snapshot())}:{}),
  ...(sim.fleet?{fleet:sim.fleet.snapshot()}:{}),
  cover:sim.cover.map(c=>c.alive),actors:sim.actors.map(actor=>{
   const fields={};for(const [key,value] of Object.entries(actor))if(!skip.has(key))fields[key]=pack(value);
   return fields;
  }),shots:pack(sim.shots),drones:pack(sim.drones),zones:pack(sim.zones)};
}

export class Rooms{
 constructor(clock=Date.now,pilots=null){this.clock=clock;this.pilots=pilots;this.rooms=new Map();this.byUser=new Map()}
 info(room){return {...(room.raid?{raid:true,boss:room.boss}:{}),...(room.armada?{armada:true}:{}),code:room.code,capacity:room.capacity,blue:room.blue,red:room.red,fair:room.fair,map:room.map,phase:room.phase,host:room.members[0].name,
  members:room.members.map(({name,unit,ready,key,kit,level})=>({name,unit,ready,key,kit,level}))}}
 lobby(name){
  const room=this.byUser.get(name);
  if(room)room.members.find(m=>m.name===name).seen=this.clock();
  return {name,room:room?this.info(room):null,rooms:[...this.rooms.values()].filter(r=>r.phase==='waiting').map(r=>this.info(r))};
 }
 member(name,code){
  const room=this.byUser.get(name);
  requireState(room&&room.code===code,409,'你已不在这个房间');
  const member=room.members.find(m=>m.name===name);member.seen=this.clock();return {room,member};
 }
 enter(name,action,{code,unit,map,capacity,blue=capacity/2,red=capacity/2,kit=stock,armada=false,raid=false,boss=0,fair=false}){
  requireState(!this.byUser.has(name),409,'请先退出当前房间');
  requireState(Number.isInteger(unit)&&unit>=0&&unit<units.length,400,'机体无效');
  const issue=kitIssue(kit);requireState(!issue,400,issue);
  let room;
  if(action==='create'){
   requireState(this.rooms.size<128,503,'房间已达上限');
   requireState(typeof raid==='boolean'&&(!raid||!armada&&map===raidMap&&Number.isInteger(boss)&&!!raidBosses[boss]),400,'讨伐目标无效');
   requireState(validCount(blue)&&(raid?red===0:validCount(red))&&blue+red===capacity&&(!armada||blue===red&&blue<=2)&&Number.isInteger(map)&&map>=0&&map<arenas.length,400,'模式或战场无效');
   do{code=randomBytes(3).toString('hex').toUpperCase()}while(this.rooms.has(code));
   requireState(typeof armada==='boolean'&&(!armada||map===3),400,'舰队决战仅支持轨道战场');
   requireState(typeof fair==='boolean',400,'驾驶员规则无效');
   room={code,capacity,blue,red,armada,raid,boss,map,phase:'waiting',fair,members:[]};this.rooms.set(code,room);
  }else{
   room=this.rooms.get(code);requireState(room,404,'房间不存在');
   requireState(room.phase==='waiting'&&room.members.length<room.capacity,409,'房间已满或已经开战');
  }
  room.members.push({name,unit,kit,level:this.pilots?rank(this.pilots.profile(name).xp).level:1,ready:false,seen:this.clock(),input:empty()});this.byUser.set(name,room);
  return this.lobby(name);
 }
 change(name,action,data){
  if(action==='create'||action==='join')return this.enter(name,action,data);
  const {room,member}=this.member(name,data.code);
  if(action==='leave'){this.remove(room,member);return this.lobby(name)}
  requireState(room.phase==='waiting',409,'房间不在准备阶段');
  if(action==='ready'){
   requireState(typeof data.ready==='boolean',400,'准备状态无效');member.ready=data.ready;
  }else if(action==='start'){
   requireState(room.members[0]===member,403,'只有房主可以开始');
   requireState((room.raid||room.members.length===room.capacity)&&room.members.every(m=>m.ready),409,'请等待满员且全员准备');
   const roster=roomUnits(room,room.members.map(m=>m.unit));
   const Match=room.raid?Raid:room.armada?Armada:Battle;
   const ratings=room.members.map(m=>{
     const p=this.pilots?.profile(m.name);if(p)m.level=rank(p.xp).level;
     return p?.points||null
   });
   room.sortie=randomBytes(16).toString('hex');
   room.sim=new Match({online:true,fair:room.fair,ratings,seats:room.members.length,boss:room.boss,kits:room.members.map(m=>m.kit),mode:room.raid?7:room.capacity===2?0:1,map:room.map,blue:room.blue,red:room.red,...roster});
   room.phase='playing';room.events=[];room.cursor=0;room.frame=null;
   room.members.forEach((m,index)=>{m.key=room.sim.actors[index].key;m.seen=this.clock()});
  }else requireState(false,404,'未知操作');
  return this.lobby(name);
 }
 finish(room,winner,reason,quitter){
  if(room.phase!=='playing')return;
  room.phase='finished';room.winner=winner;room.reason=reason;room.frame=null;room.quitter=quitter;
  this.reward(room)
 }
 reward(room){
  if(!this.pilots||room.receipts)return;
  try{room.receipts=this.pilots.versus(room,room.quitter)}
  catch(error){console.error('Pilot settlement deferred',error.code)}
 }
 remove(room,member){
  if(room.phase==='playing')this.finish(room,1-room.sim.actors[member.key-1].team,member.name+' 离开了战斗',member);
  this.byUser.delete(member.name);room.members.splice(room.members.indexOf(member),1);
  if(!room.members.length)this.rooms.delete(room.code);
  else if(room.phase==='waiting')room.members.forEach(m=>{m.ready=false});
 }
 sweep(){for(const room of this.rooms.values())for(const member of [...room.members]){
  if(this.clock()-member.seen>(room.phase==='playing'?30000:120000))this.remove(room,member);
 }}
 step(){
  for(const room of this.rooms.values()){
   if(room.phase!=='playing')continue;
   const sim=room.sim,pilots=empty();
   for(const member of room.members){
    if(this.clock()-(member.inputAt??0)>500)member.input=empty();
    pilots[member.key]={...member.input};
    if(sim.halt<=0)for(const key of taps)delete member.input[key];
   }
   sim.step(1/120,{},pilots);room.frame=null;
   for(const event of sim.drain())if(event.type!=='end')room.events.push([++room.cursor,pack(event)]);
   if(room.events.length>256)room.events.splice(0,room.events.length-256);
   if(sim.result)this.finish(room,sim.result.winner,sim.result.timeout?'时间耗尽':sim.raid?(sim.result.win?'讨伐成功':'小队全灭'):sim.armada?'旗舰沉没':'一方机体已被全部击破');
  }
 }
 sync(name,{code,input,after}){
  const {room,member}=this.member(name,code);
  requireState(room.sim,409,'战斗尚未开始');
  if(room.phase==='playing'&&input&&typeof input==='object'){
   member.inputAt=this.clock();
   for(const key of ['x','z'])member.input[key]=axis(input[key]);
   for(const key of held)member.input[key]=input[key]===true;
   for(const key of taps)if(input[key]===true)member.input[key]=true;
  }
  room.frame??=snapshot(room.sim);
  const actor=room.sim.actors[member.key-1];
  if(room.phase==='finished')this.reward(room);
  const receipt=room.receipts&&Object.hasOwn(room.receipts,name)?room.receipts[name]:undefined;
  const result=room.phase==='finished'?{receipt,draw:room.winner===null,win:room.winner===actor.team,reason:room.reason,
   ...(room.raid?{fractures:room.sim.fractures,bossHP:room.sim.boss.hp}:{}),
   ...(room.armada?{armada:admiralty(actor),sinking:room.sim.result?.sinking??null}:{}),
   timeout:!!room.sim.result?.timeout,t:room.sim.t,kills:actor.kills,damage:actor.dealt,weapons:weaponResults([actor]),combo:actor.highCombo,
   accuracy:actor.shots?Math.round(100*actor.hit/actor.shots):0}:null;
  return {state:room.frame,result,...(after==null?{ratings:room.sim.cfg.ratings,fair:room.fair}:{}),
   ...(receipt?{profile:this.pilots.profile(name)}:{}),cursor:room.cursor,events:Number.isSafeInteger(after)?room.events.filter(([id])=>id>after).map(([,event])=>event):[]};
 }
}
