import {localSeats,validLevel} from '../src/pilotLevels.js';
import {tickRate} from '../src/simulation/clock.js';
import {formation,squadData,validCount,validFleetCount,fleetLimit} from '../src/formation.js';
import {randomBytes} from 'node:crypto';
import {units,arenas} from '../src/common.js';
import {missionById,missionConfig} from '../src/campaigns.js';
import {kitIssue} from '../src/modules.js';
import {credit,earnsXP,validBuild,fresh} from '../src/career.js';
import {requireState} from './matches.mjs';
import {duration,Verifier} from './verify.mjs';

const day=86400000;
const index=(i,n)=>Number.isInteger(i)&&i>=0&&i<n;
const ticket=()=>randomBytes(16).toString('hex');
export class Pilots{
 constructor(db,clock=Date.now){
   this.db=db;this.clock=clock;this.verifier=new Verifier();this.pending=new Map();
   db.exec(`CREATE TABLE IF NOT EXISTS pilot_profiles (
     name TEXT PRIMARY KEY REFERENCES users(name), xp INTEGER NOT NULL DEFAULT 0,
     points TEXT NOT NULL DEFAULT '[0,0,0,0,0,0]', revision INTEGER NOT NULL DEFAULT 0,
     battles INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS pilot_campaigns (
     name TEXT NOT NULL REFERENCES users(name), mission TEXT NOT NULL, stars INTEGER NOT NULL,
     clears INTEGER NOT NULL, best INTEGER NOT NULL, PRIMARY KEY(name,mission));
    CREATE TABLE IF NOT EXISTS pilot_history (
     name TEXT NOT NULL, sortie TEXT NOT NULL, at INTEGER NOT NULL, receipt TEXT NOT NULL,
     PRIMARY KEY(name,sortie));
    CREATE INDEX IF NOT EXISTS pilot_recent ON pilot_history(name,at DESC);
    CREATE TABLE IF NOT EXISTS pilot_flights (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL, config TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS pilot_active ON pilot_flights(name,at DESC);`)
 }
 transaction(fn){
   this.db.exec('BEGIN IMMEDIATE');
   try{const result=fn();this.db.exec('COMMIT');return result}
   catch(error){this.db.exec('ROLLBACK');throw error}
 }
 profile(name){
   const db=this.db;
   const row=db.prepare('SELECT * FROM pilot_profiles WHERE name=?').get(name);
   if(!row){
     db.prepare('INSERT INTO pilot_profiles(name) VALUES(?)').run(name);
     return {name,...fresh()}
   }
   const history=db.prepare('SELECT receipt FROM pilot_history WHERE name=? ORDER BY at DESC,rowid DESC LIMIT 6')
     .all(name).map(r=>JSON.parse(r.receipt));
   const campaigns=Object.fromEntries(db.prepare('SELECT mission,stars,clears,best FROM pilot_campaigns WHERE name=?')
      .all(name).map(({mission,...record})=>[mission,record]));
   return {...row,points:JSON.parse(row.points),history,campaigns}
 }
 save(name,{points,revision}){
   return this.transaction(()=>{
     const current=this.profile(name);
     requireState(revision===current.revision,409,'档案已在其他窗口更新，已重新读取，请重新确认加点');
     requireState(validBuild(points,current.xp),400,'点数不足或单项超过上限');
     this.db.prepare('UPDATE pilot_profiles SET points=?,revision=revision+1 WHERE name=?').run(JSON.stringify(points),name);
     return this.profile(name)
   })
 }
 receipt(name,id){
   const row=this.db.prepare('SELECT receipt FROM pilot_history WHERE name=? AND sortie=?').get(name,id);
   return row?JSON.parse(row.receipt):null
 }
 award(name,id,config,result){
   const prior=this.receipt(name,id);
   if(prior)return prior;
   const {profile,receipt}=credit(this.profile(name),id,config,result,this.clock());
   this.db.prepare('INSERT INTO pilot_history VALUES(?,?,?,?)').run(name,id,receipt.at,JSON.stringify(receipt));
   this.db.prepare('UPDATE pilot_profiles SET xp=?,revision=?,battles=?,wins=? WHERE name=?')
     .run(profile.xp,profile.revision,profile.battles,profile.wins,name);
   if(config.mission&&result.win){
      const {stars,clears,best}=profile.campaigns[config.mission];
      this.db.prepare(`INSERT INTO pilot_campaigns VALUES(?,?,?,?,?) ON CONFLICT(name,mission)
         DO UPDATE SET stars=excluded.stars,clears=excluded.clears,best=excluded.best`)
         .run(name,config.mission,stars,clears,best)
   }
   return receipt
 }
 versus(room,quitter){
   const {sim,winner,members}=room;
   // No credit for an abandoned countdown or empty room. Everyone who stayed
   // through an actual match, even on the losing side, gets a receipt.
   if(quitter&&!(sim.t>=15||sim.actors.some(a=>a.dealt>0)))return Object.create(null);
   return this.transaction(()=>Object.fromEntries(members.filter(m=>m!==quitter).map(m=>{
     const a=sim.actors[m.key-1];
     const cfg={online:true,mode:room.armada?6:sim.mode,blue:room.blue,red:room.red,slot:a.id};
     return [m.name,this.award(m.name,room.sortie,cfg,{win:winner===a.team,draw:winner===null})]
   })))
 }
 launch(name,body){
   const {slot,enemy,ally,other,map,mode,diff,kits,seed,intro}=body;
   requireState(mode!==4&&mode!==5&&earnsXP({mode})&&index(diff,body.mission===undefined?3:4)&&index(map,arenas.length)&&
     [slot,enemy,ally,other].every(unit=>index(unit,units.length))&&typeof intro==='boolean'&&index(seed,2**32)&&
     Array.isArray(kits)&&kits.length<=(mode===6?fleetLimit*2:mode===1?8:4)&&kits.every(code=>!kitIssue(code)),400,'出击参数无效');
   const now=this.clock(),id=ticket(),profile=this.profile(name);
   const config={mode,diff,slot,enemy,ally,other,map,kits,seed,intro,ratings:[profile.points]};
   if(mode===7){
      requireState(index(body.boss,2)&&map===2&&validCount(body.blue)&&body.red===0&&kits.length===body.blue&&
         formation(body).every(({key})=>index(body[key],units.length)),400,'讨伐目标或编队无效');
      Object.assign(config,squadData(body),{boss:body.boss})
   }else if((mode===1||mode===6)&&(body.blue!==undefined||body.red!==undefined)){
      const valid=mode===6?validFleetCount:validCount;
      requireState(valid(body.blue)&&valid(body.red)&&(mode===6?map===3:body.blue+body.red>2),400,'队伍人数无效');
      const seats=formation(body);
      requireState(seats.length===kits.length&&seats.every(({key})=>index(body[key],units.length)),400,'出击编队无效');
      Object.assign(config,squadData(body))
   }else requireState(kits.length<=4,400,'配装数量无效');
   if(body.mission!==undefined){
      const m=missionById(body.mission);
      requireState(m&&mode===0&&map===m.map&&kits.length===1&&typeof body.support==='boolean',400,'战役任务参数无效');
      const expected=missionConfig(profile,m);
      requireState(enemy===expected.enemy&&ally===expected.ally&&other===expected.other,400,'战役编队无效');
      requireState(!body.support||expected.support,409,'没有可用的前线补给');
      config.mission=m.id;config.support=body.support
   }
   const allowed = new Set(config.mission ? [] : localSeats(config).map(s=>'ai_'+s.key));
   for(const k of Object.keys(body).filter(k=>k.startsWith('ai_'))){
      requireState(allowed.has(k)&&validLevel(body[k]),400,'机位 AI 难度无效');
      config[k]=body[k]
   }
   requireState(JSON.stringify(body.points)===JSON.stringify(profile.points),409,'出击前档案已更改，请刷新后重新出击');
   this.db.prepare('DELETE FROM pilot_flights WHERE name=? AND id NOT IN (SELECT id FROM pilot_flights WHERE name=? ORDER BY at DESC,rowid DESC LIMIT 11)').run(name,name);
   this.db.prepare('INSERT INTO pilot_flights VALUES(?,?,?,?)').run(id,name,now,JSON.stringify(config));
   return {id}
 }
 async settle(name,{id,rows}){
   requireState(typeof id==='string'&&/^[a-f0-9]{32}$/.test(id),400,'无效的出击编号');
   const prior=this.receipt(name,id);
   if(prior)return {receipt:prior,profile:this.profile(name)};
   const flight=this.db.prepare('SELECT at,config FROM pilot_flights WHERE id=? AND name=?').get(id,name);
   requireState(flight&&flight.at>=this.clock()-day,410,'这场出击已失效');
   const ticks=duration(rows);
   requireState(ticks,400,'战斗记录不完整');
   requireState(ticks<=((this.clock()-flight.at)/1000+5)*tickRate,425,'战斗时间未同步，稍后自动重试');
   const match=this.pending.get(name);
   if(match&&match.id===id)return match.task;
   requireState(!match,429,'上一场战斗还在结算');
   const cfg=JSON.parse(flight.config);
   const task=this.verifier.verify(cfg,rows).then(result=>{
     requireState(result,422,'战斗记录与服务器不一致，未发放经验');
     return this.transaction(()=>{
       const receipt=this.award(name,id,cfg,result);
       this.db.prepare('DELETE FROM pilot_flights WHERE id=?').run(id);
       return {receipt,profile:this.profile(name)}
     })
   }).finally(()=>this.pending.delete(name));
   this.pending.set(name,{id,task});return task
 }
 clean(){this.db.prepare('DELETE FROM pilot_flights WHERE at < ?').run(this.clock()-day)}
 close(){this.verifier.close()}
}
