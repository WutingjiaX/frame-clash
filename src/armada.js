import {RAPTOR} from './content/roster.js';
import {earn,amplify} from './awakening.js';
import {pilotCommand,wantsCut} from './cpu.js';
import {gainBurst,impulseReach,clamp} from './common.js';
import {attackPower} from './career.js';
import {chart,clearFlight,approachDeck} from './boarding.js';
import {resetPosition} from './dynamics.js';
import {seatInfo,weaponName} from './simulation/match.js';
import {ARMADA} from './content/modes.js';
import {fleetPilots} from './formation.js';
import {Battle} from './battle.js';
import {canAim,centerOf,stopActor} from './simulation/rules.js';
import {feedback} from './office.js';
import {restore,failures} from './wear.js';
import {supporting} from './support.js';
import {CEILING} from './layout.js';
import {WarFleet,GENERATOR,REACTOR,DOCK,active,at,approach,nextPort,avoidHull} from './warfleet.js';

export {ARMADA} from './content/modes.js';
export const boardingRange=32,serviceTime=1.35;
const dist=(a,b)=>a.p.distanceTo(b.p);
const bearing=(a,b)=>Math.atan2(b.p.x-a.p.x,b.p.z-a.p.z);
export function admiralty(a){
   return {sunk:a.sunk,disabled:a.disabled,breaches:a.breaches,shipDamage:a.shipDamage,
     sorties:a.deaths+1,escorts:a.escortKills||0,repairs:a.repairs,fractures:a.fractures}
}

export class Armada extends Battle{
 constructor(config={},seed){
    super({...config,map:3,mode:ARMADA,watch:!config.online&&config.watch==='fleet'?'fleet':null},seed)
 }
 // Fleet snapshots already carry the match seed, including on reconnect.
 get earthOrbit(){return (this.fleet.seed&1)===0}
 get orbitName(){return this.earthOrbit?'地球圈':'巨行星轨道'}
 setupActors(cfg){
    this.armada=true;this.edge=370;this.fleet=new WarFleet(this.fleet.seed);
    for(const [i,id] of fleetPilots(cfg).entries()){
       const team=i%2,sign=team?-1:1;
       const human=!this.watching&&i===0||cfg.online&&i<(cfg.seats||2);
       const a=this.spawn(id,team,sign*(i<2?-13:12+i*6),-sign*(i<2?54:76),!!human);
       if(this.watching)Object.assign(a,seatInfo('fleet',i));
       a.p.y=a.alt=i<2?35:45;
       Object.assign(a,{order:-1,deck:-1,latch:0,stay:0,service:0,supplyCD:0,repairs:0,disabled:0,sunk:0,breaches:0,
         shipDamage:0,ace:this.watching?i<2:!human&&(i===1||cfg.online||!team),alertAt:0});
    }
    this.player=this.actors[0];
    for(const a of this.actors){
       a.target=this.nearestWing(a)?.ports[GENERATOR]||this.foe(a);a.yaw=bearing(a,a.target);
       if(!a.isPlayer)this.taskAI(a)
    }
 }
 opponents(a){
    const enemies=super.opponents(a);
    if(a.target?.port&&active(a.target)&&a.target.team!==a.team)enemies.push(a.target);
    return enemies
 }
 foe(a){return nextPort(this.fleet.flag(1-a.team))}
 escortsFor(a){
    return this.fleet.ships.filter(u=>!u.flag&&u.team!==a.team&&active(u)).sort((b,c)=>dist(a,b)-dist(a,c))
 }
 objective(a){
    const wing=this.nearestWing(a);
    return wing?nextPort(wing):this.foe(a)
 }
 nearestWing(a){return this.escortsFor(a)[0]}
 pilots(a){
    return super.opponents(a).sort((b,c)=>dist(a,b)-dist(a,c))
 }
 lock(a,b,remind=true){
    if(!b)return;
    if(a.target?.port||b.port||a.focus>=b.wear?.length)a.focus=-1;
    a.target=b;
    if(remind&&a.isPlayer)this.emit('lock',{a,target:b})
 }
 findTarget(a,cycle=false){
    const old=a.target;
    if(a.deck>=0&&active(this.fleet.ships[a.deck])){
       this.lock(a,this.fleet.ships[a.deck].ports[REACTOR],false);return
    }
    if(!cycle&&old?.port){
       const u=this.fleet.ships[old.shipId];
       if(active(u)){this.lock(a,u.team===a.team?u.ports[DOCK]:nextPort(u),false);return}
       if(u.team!==a.team){this.lock(a,this.objective(a),false);return}
    }
    const candidates=[...this.pilots(a),...this.escortsFor(a).map(nextPort),this.foe(a)].filter(active);
    candidates.sort((b,c)=>dist(a,b)-dist(a,c));
    const i=candidates.findIndex(b=>b===old||b.port&&b.shipId===old?.shipId);
    this.lock(a,candidates[cycle?(i+1)%candidates.length:0],cycle)
 }
 changeOrder(a){
    a.order=(a.order+1)%3;
    let b;
    if(a.order===1){
       const enemies=this.pilots(a);
       b=enemies.find(q=>q.deck===this.fleet.flag(a.team).index)||enemies.find(q=>q.ace)||enemies[0]
    }else if(a.order===2){
       const ships=this.escortsFor(a);
       const link=ships.find(u=>u.relay&&active(u.ports[GENERATOR]));
       if(ships.length)b=nextPort(link||ships[0])
    }
    this.lock(a,b||this.foe(a))
 }
 section(a){
    const u=this.fleet.ships[a.target.shipId];
    const sections=u.ports.slice(0,4).filter(active);
    this.lock(a,sections[(sections.indexOf(a.target)+1)%sections.length])
 }
 taskAI(a){
    const targets=this.pilots(a),base=this.fleet.flag(a.team),flag=this.fleet.flag(1-a.team);
    const boarder=targets.find(b=>b.deck===base.index);
    const intruder=boarder||targets.find(b=>dist(b,base)<135);
    // Keep a raider on escort duty unless the deck is actually contested.
    const breach=!this.fleet.guards(flag)&&!active(flag.ports[GENERATOR])&&(!a.ace||!targets.length);
    const near=targets[0],closing=near&&dist(a,near)<34;
    const damaged=a.hp<a.max*.32||failures(a)>=2;
    const repair=!a.supplyCD&&damaged&&(a.service||!closing&&approach(a.p,base)<212);
    const intercept=a.ace&&(intruder||(near&&dist(a,near)<101?near:null));
    const order=boarder||(repair&&base.ports[DOCK])||
       (!breach&&(intercept||closing&&near))||this.objective(a);
    if(active(order)&&!a.act)this.lock(a,order,false);
    if(a.ace&&a.target===this.player&&intruder&&this.t>a.alertAt){
       this.emit('interceptor',{a,pos:a.p.clone()});a.alertAt=this.t+23
    }
    a.bot.assign=this.t+.81
 }
 brain(a,dt){
    const o=a.bot;
    o.pilot=true;
    if(a.deck>=0)return {melee:true};
    if(this.t>=o.assign||!active(a.target)||a.supplyCD&&a.target.team===a.team)this.taskAI(a);
    const b=a.target;
    if(!active(b))return {};
    const d=dist(a,b),height=b.p.y-a.p.y;
    if(!b.port)return super.brain(a,dt);
    const ship=this.fleet.ships[b.shipId];
    const home=b.team===a.team;
    const board=home||ship.flag&&!this.fleet.guards(ship)&&!ship.ports[GENERATOR].hp&&!a.ace;
    // A human pilot keeps control of the team's shared salvo.
    const salvo=d<128&&!a.down&&!a.stun&&!a.fall&&!a.launch&&!this.fleet.flag(a.team).salvo&&
       !this.actors.some(q=>q.team===a.team&&q.isPlayer);
    if(a.st.dragon&&!board){
       const c=pilotCommand(this,a);
       if(salvo&&canAim(a,b))c.salvo=true;
       return c
    }
    // Do not replay a gun burst or a buffered skill against the next pilot.
    if(o.target!==b.key){o.target=b.key;o.think=0;a.fireBuf=a.meleeBuf=0;a.request=''}
    if(board){
       const close=approach(a.p,ship)<boardingRange;
       return {board:close,z:close?0:1,dashHeld:!close&&d>70&&a.sprint>.18,
          up:!close&&height>7,down:!close&&height< -6,fire:!home&&!close&&d<a.st.range}
    }
    const range=Math.min(a.st.range*.74,a.st.sword?12:a.id===RAPTOR?16:70);
    const run=d>range+33&&a.sprint>.2;
    const c={z:d>range?1:0,x:run?0:Math.cos(this.t*.65)*.55,dashHeld:run,up:height>5,down:height< -5};
    if(a.down||a.stun||a.fall)return {};
    if(this.t<o.think)return {...c,fire:o.fire,melee:o.melee};
    o.think=this.t+[.224,.137,.089][this.cfg.diff];
    o.fire=o.melee=false;
    if(!canAim(a,b))return c;
    if(salvo)c.salvo=true;
    if(d<92&&!a.act&&a.resolve>=100&&!a.awake&&!a.fatigue)c.awaken=true;
    if(!a.act&&wantsCut(a,d)&&!b.down&&!b.retreat)c.rail=true;
    else if(a.st.sword&&!a.act&&a.gauge>=100&&d<=a.st.range&&!b.down&&!b.retreat)c.ult=true;
    else if(a.st.sword&&!a.act&&d<10&&!a.rail)c.rail=true;
    else if(a.st.sword&&d<=a.st.reach||d<14)o.melee=c.melee=true;
    else if(!a.act&&this.t>=o.skill){
       if(a.gauge>=100&&!a.st.sword&&d<95&&!a.overdrive&&(a.id!==RAPTOR||d<32))c.ult=true;
       else if(a.st.sword&&!a.ex&&d<=impulseReach.thrust)c.ex=true;
       else if(!a.sub&&d<97&&(!a.nodes||a.bank>=37&&a.nodes.every(n=>n.state==='dock')))c.sub=true;
       else if(a.st.sf&&!a.rail&&d<146)c.rail=true;
       else if(!a.ex&&(a.st.sf||[1,3,5,6].includes(a.id))&&d<106&&a.energy>=a.st.cost&&!a.hot)c.ex=true;
       if(c.sub||c.ult||c.ex||c.rail){o.skill=this.t+.65;return c}
    }
    if(!c.melee&&d<a.st.range)o.fire=c.fire=true;
    return c
 }
 collide(from,to,team,r=0,pass=false){
    return this.fleet.collide(from,to,team,r,super.collide(from,to,team,r,pass))
 }
 constrain(a,prev=a.p,dt=0){
    const p=a.p;
    if(a.deck>=0&&a.latch>=1){
       const u=this.fleet.ships[a.deck],base=at(u,18.9,6.5,3).addScaledVector(u.v,dt);
       p.x=clamp(p.x,base.x-u.size*5,base.x+u.size*5);
       // The reactor is solid. Stop at blade range instead of crossing its
       // centre and forcing a 180 degree turn on every held forward input.
       const low=-11*u.size+Math.max(5.34,4.32*u.size);
       const forward=u.face*(p.z-base.z);
       p.z=base.z+u.face*clamp(forward,low,u.size*16);p.y=a.ground=base.y;
       if(forward<=low){a.v.z=0;a.kick.z=0}
       a.airborne=false;return
    }
    a.ground=0;
    for(const u of this.fleet.ships)if(active(u)&&u.index!==a.deck)avoidHull(a,u,prev,dt);
    p.x=clamp(p.x,-this.edge,this.edge);p.z=clamp(p.z,-this.edge,this.edge);
    p.y=clamp(p.y,0,CEILING)
 }
 damage(a,b,value,kind,pos,finish=false,incoming=null,guaranteed=false,skinContact=false,emitter){
    if(!b?.port){
       const landed=super.damage(a,b,value,kind,pos,finish,incoming,guaranteed,skinContact,emitter);
       if(b?.dead&&b.deck>=0)this.eject(b);
       return landed
    }
    const u=this.fleet.ships[b.shipId];
    if(a.team===u.team||!active(u))return false;
    if(b.section===REACTOR&&(!u.open||!active(b)))return false;
    const melee=kind==='slash'||kind==='thrust',bonus=kind==='fireSupport'?1:melee?2.1:1.52;
    const coreHP=b.section===REACTOR?b.hp:0;
    const amount=this.fleet.strike(this,b,value*bonus*attackPower(a,kind)*amplify(a,kind),pos,a,kind);
    if(!amount)return false;
    if(melee)stopActor(a,a.act?.pause||.05);
    if(kind==='bolt')a.hit++;
    const name=weaponName(a,kind);
    const chain=coreHP?Math.max(0,amount-coreHP):0;
    a.weaponDamage[name]=(a.weaponDamage[name]||0)+amount-chain;
    if(chain)a.weaponDamage['反应堆殉爆']=(a.weaponDamage['反应堆殉爆']||0)+chain;
    earn(a,Math.min(500,amount)*.012);
    a.dealt+=amount;a.shipDamage+=amount;
    if(a.isPlayer)this.score+=amount;
    if(a.desk&&!kind.startsWith('aux'))feedback(this,a,b,kind,melee?1:kind==='bolt'?0:2);
    if(!['ult','salvo','fireSupport','overShot','singularity','legion','artillery'].includes(kind))gainBurst(a,Math.min(amount,500)*.012,kind);
    return true
 }
 nearbyShip(a){
    const selected=a.target?.port&&this.fleet.ships[a.target.shipId];
    if(selected&&active(selected)&&approach(a.p,selected)<boardingRange)return selected;
    return this.fleet.ships.find(u=>active(u)&&approach(a.p,u)<boardingRange&&(u.flag||u.team!==a.team))
 }
 dock(a,c,dt){
    a.supplyCD=Math.max(0,a.supplyCD-dt);
    const u=c.board&&!a.act&&!a.down&&!a.stun&&!a.dash&&this.nearbyShip(a);
    if(!u){a.service=0;return}
    if(u.team===a.team){
       if(!u.flag||a.supplyCD)return;
       a.service+=dt;
       if(a.service>=serviceTime){
          a.service=0;a.supplyCD=30;a.repairs++;
          restore(a);a.hp=Math.min(a.max,a.hp+Math.round(a.max*.45));
          a.energy=a.st.boost;a.mag=a.st.mag;a.sprint=1;a.reload=a.sub=a.ex=a.hot=0;
          if(a.nodes)a.bank=100;
          this.emit('shipRefit',{a,pos:centerOf(a)})
       }
    }else if(!this.fleet.guards(u)&&u.ports[GENERATOR].hp===0&&a.deckCD<=0){
       if(!chart(a,u)){a.deckCD=.18;return}
       a.deck=u.index;a.latch=0;a.stay=19;a.service=0;
       a.v.add(a.kick);a.kick.setScalar(0);a.act=null;a.guard=false;
       this.lock(a,u.ports[REACTOR]);this.emit('boarding',{a,ship:u.index,pos:centerOf(a)})
    }
 }
 eject(a){
    if(a.latch>=1&&!a.dead)a.v.add(this.fleet.ships[a.deck].v);
    a.deck=-1;a.deckCD=1.32;a.latch=a.stay=0;clearFlight(a);
    if(!a.dead){a.airborne=true;a.v.y=19;a.kick.y=11;this.lock(a,this.objective(a),false)}
 }
 updateActor(a,c,dt){
    a.deckCD=Math.max(0,(a.deckCD||0)-dt);
    if(a.deck>=0){
       const u=this.fleet.ships[a.deck];
       if(!active(u)||c.up||a.stay<=0||a.down){
          this.eject(a)
       }else if(a.latch<1){
          return approachDeck(this,a,u,dt)
       }else{
          a.stay-=dt;
          a.motion.support.copy(u.v);
          a.p.addScaledVector(u.v,dt);a.target=u.ports[REACTOR];
          // A held blade order on a boarding deck closes on the exposed core.
          const approach=c.melee&&dist(a,a.target)>a.st.reach;
          c={...c,up:false,down:false,ex:false,ult:false,dash:false,dashHeld:false,
             z:approach?1:c.z,melee:!approach&&c.melee,
             meleeTap:!approach&&c.meleeTap};
       }
    }
    if(a.deck<0&&!supporting(a)){
       if(c.home){
          if(a.target?.section===DOCK)this.changeOrder(a);
          else this.lock(a,this.fleet.flag(a.team).ports[DOCK])
       }else if(c.order)this.changeOrder(a);
       else if(c.part&&a.target?.port&&a.target.team!==a.team)this.section(a);
       this.dock(a,c,dt);
       if(a.deck>=0)return approachDeck(this,a,this.fleet.ships[a.deck],dt)
    }
    if(c.salvo)this.fleet.request(this,a);
    if(a.target?.team===a.team){
       const dy=c.dash||c.dashHeld||a.dash?0:a.target.p.y-a.p.y;
       c={awaken:c.awaken,x:c.x,z:c.z,up:c.up||c.z>0&&dy>5&&!c.down,down:c.down||c.z>0&&dy< -5&&!c.up,
          block:c.block,dash:c.dash,dashHeld:c.dashHeld,reload:c.reload};
       a.fireBuf=a.meleeBuf=0;a.request='';
    }
    super.updateActor(a,c,dt);
    if(a.deck>=0&&a.latch>=1){
       a.airborne=false;a.v.y=0;a.alt=0
    }
 }
 respawn(a){
    super.respawn(a);a.deck=-1;a.focus=-1;a.service=0;a.latch=0;
    const u=this.fleet.flag(a.team);
    a.p.copy(at(u,a.key>2?-22:22,14,26));a.alt=a.p.y;resetPosition(a);
    a.target=this.objective(a);a.yaw=bearing(a,a.target);
    if(!a.isPlayer)this.taskAI(a);
    const event=this.events.findLast(e=>e.type==='respawn'&&e.a===a);if(event)event.pos=centerOf(a)
 }
 checkResult(){
    if(this.watching&&this.player.dead)this.player=this.living(this.player.team)[0]||this.actors.find(active)||this.player;
    const first=this.fleet.flag(0),second=this.fleet.flag(1),timeout=this.timeLeft<=0;
    if(!timeout&&active(first)&&active(second))return;
    const winner=first.hp===second.hp?null:first.hp>second.hp?0:1;
    const lost=!active(first)?first:!active(second)?second:null;
    this.result={...this.resultStats(winner===0),winner,draw:winner===null,sinking:lost?.index??null,
       armada:admiralty(this.player),timeout};
    this.emit('end',{result:this.result})
 }
}
