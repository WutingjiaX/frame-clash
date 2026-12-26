import {restore} from './wear.js';
import {equip} from './auxiliary.js';
import {Battle,centerOf} from './battle.js';
import {V,clamp} from './common.js';

export const INVASION=4,sectorName='铸脊城 · 炉心区',refitCost=2,repairAmount=450,fireBonus=.22;
const gates=[['北',0,1],['东',-1,0],['南',0,-1],['西',1,0]];
const breeds={
 runner:{name:'冲锋怪',hp:360,speed:17,scrap:1},
 bomb:{name:'自爆怪',hp:250,speed:16,scrap:1},
 heavy:{name:'重甲怪',hp:1120,speed:9,scrap:2},
 brood:{name:'感染母体',hp:4900,speed:7.5,scrap:4}
};
const waves=[
 [[0,'runner'],[0,'runner'],[0,'heavy']],
 [[1,'runner'],[1,'bomb'],[0,'heavy'],[1,'bomb'],[0,'runner']],
 [[2,'heavy'],[3,'runner'],[3,'bomb'],[2,'runner'],[3,'heavy'],[2,'bomb']],
 [[1,'heavy'],[3,'heavy'],[0,'bomb'],[1,'runner'],[0,'bomb'],[3,'runner'],[1,'heavy']],
 [[2,'brood'],[2,'runner'],[0,'heavy'],[1,'bomb'],[3,'runner'],[1,'heavy'],[3,'bomb'],[0,'runner']]
];
export class Invasion extends Battle{
 constructor(config,seed){super({...config,mode:INVASION,map:2},seed)}
 setupActors(cfg){
   this.cover=[{id:0,x:0,z:0,w:5,d:5,h:6,left:-2.5,right:2.5,near:-2.5,far:2.5,alive:true}];
   this.core={p:V(),hp:1800,max:1800};this.parts=0;this.fireLevel=0;this.drops=[];
   this.mother=null;
   this.player=this.spawn(cfg.slot,0,-5,-12,true);this.spawn(cfg.ally,0,9,-8);
   this.beginWave(1)
 }
 beginWave(number){
   this.wave=number;this.phase='assault';this.waveAt=this.t;this.sent=0;
   this.plan=waves[number-1];this.bearings=[...new Set(this.plan.map(([gate])=>gates[gate][0]))].join('、');
   this.sendEnemy();for(const ally of this.living(0))this.findTarget(ally)
 }
 sendEnemy(){
   const [gate,breed]=this.plan[this.sent++],spec=breeds[breed];
   const [direction,dx,dz]=gates[gate],offset=(this.rand()-.5)*15;
   const enemy=this.spawn(0,1,dx*85+dz*offset,dz*85-dx*offset);
   enemy.breed=breed;enemy.pilot=spec.name;enemy.lane=direction;
   enemy.hp=enemy.max=Math.round(spec.hp*(1+.075*(this.wave-1))*[.83,1,1.22][this.cfg.diff]);
   enemy.yaw=Math.atan2(-enemy.p.x,-enemy.p.z);enemy.readyAt=this.t+.6;
   enemy.fuse=0;enemy.windup=0;enemy.rush=0;enemy.wavePulse=this.t+6;enemy.pulse=0;
   if(breed==='brood')this.mother=enemy;
   return enemy
 }
 step(dt,input){if(this.phase!=='refit')super.step(dt,input)}
 brain(actor,dt){return actor.breed?{}:super.brain(actor,dt)}
 damage(attacker,victim,value,...args){
   const dealt=super.damage(attacker,victim,value*(attacker.team===0?1+fireBonus*this.fireLevel:1),...args);
   if(dealt&&victim.dead&&victim.breed)this.drops.push({p:centerOf(victim,2),value:breeds[victim.breed].scrap,age:0});
   return dealt
 }
 hitCore(amount){
   if(!this.core.hp)return;
   this.core.hp=Math.max(0,this.core.hp-Math.round(amount*[.8,1,1.2][this.cfg.diff]));
   if(!this.core.hp)this.cover[0].alive=false;
   this.emit(this.core.hp?'coreHit':'coreLost',{pos:V(0,4,0)})
 }
 updateActor(actor,cmd,dt){
   if(!actor.breed){super.updateActor(actor,cmd,dt);return}
   const prev=actor.p.clone();
   for(const key of ['inv','fall','stun','broken','reaction','flashTime','armorBreak','hitCD','stopGrace','strainHold','strainGrace','exposed'])actor[key]=Math.max(0,actor[key]-dt);
   if(!actor.strainHold)actor.heat=Math.max(0,actor.heat-90*dt);
   actor.p.addScaledVector(actor.kick,dt);actor.kick.multiplyScalar(Math.exp(-8*dt));
   actor.v.y=Math.max(-30,actor.v.y-52*dt);actor.p.y=Math.max(0,actor.p.y+actor.v.y*dt);
   if(!actor.p.y)actor.v.y=0;
   const nearest=actor.target,grounded=nearest&&!nearest.dead&&nearest.p.y<10;
   const aim=actor.breed==='heavy'||actor.breed==='brood'||!grounded?this.core:nearest;
   const delta=aim.p.clone().sub(actor.p);delta.y=0;
   const distance=delta.length();delta.normalize();actor.v.x=actor.v.z=0;
   const walk=(direction,speed)=>{
      actor.v.x=direction.x*speed;actor.v.z=direction.z*speed;actor.yaw=Math.atan2(direction.x,direction.z);
      actor.p.x+=actor.v.x*dt;actor.p.z+=actor.v.z*dt
   };
   if(actor.fuse>0){
      actor.fuse=Math.max(0,actor.fuse-dt);
      if(!actor.fuse){
         this.blast(actor,centerOf(actor),760,17,'rupture');
         if(actor.p.distanceTo(this.core.p)<17)this.hitCore(175);
         actor.dead=true;actor.hp=0
      }
   }else if(actor.pulse>0){
      actor.pulse=Math.max(0,actor.pulse-dt);
      if(!actor.pulse)this.blast(actor,centerOf(actor),530,22,'infection')
   }else if(actor.stun||actor.fall){actor.rush=actor.windup=0}
   else if(actor.breed==='bomb'&&(distance<12||actor.p.length()<12)){
      actor.fuse=1.8;this.emit('warning',{a:actor,pos:centerOf(actor)});
   }else if(actor.breed==='runner'&&actor.rush>0){
      walk(actor.ddir,52);actor.rush-=dt;
      const victim=this.living(0).find(ally=>ally.p.distanceTo(actor.p)<6.5);
      if(victim||actor.p.length()<7.4){
         if(victim)this.damage(actor,victim,330,'slash',centerOf(victim));else this.hitCore(68);
         actor.rush=0
      }
   }else if(actor.windup>0){
      actor.windup=Math.max(0,actor.windup-dt);if(!actor.windup)actor.rush=.54
   }else if(actor.breed==='runner'&&distance<26&&this.t>=actor.readyAt){
      actor.ddir.copy(delta);actor.windup=.38;actor.readyAt=this.t+1.95
   }else if(actor.breed==='brood'&&this.t>=actor.wavePulse&&distance<48){
      actor.pulse=1.15;actor.wavePulse=this.t+(actor.hp<actor.max/2?3.8:5.4)
   }else if((actor.breed==='heavy'||actor.breed==='brood')&&distance<8.3){
      if(this.t>=actor.readyAt){this.hitCore(actor.breed==='heavy'?92:144);actor.readyAt=this.t+1.55}
   }else if(distance>5.3){walk(delta,breeds[actor.breed].speed)}
   this.constrain(actor,prev)
 }
 collect(dt,sweep){
   for(let index=this.drops.length-1;index>=0;index--){
      const drop=this.drops[index];drop.age+=dt;
      if(drop.age>.45)drop.p.lerp(centerOf(this.player,3),1-Math.exp(-3*dt));
      if(sweep||drop.age>1.7||drop.p.distanceTo(centerOf(this.player,3))<2){
         this.parts+=drop.value;this.drops.splice(index,1)
      }
   }
 }
 checkResult(dt){
   const friends=this.living(0),enemies=this.living(1);
   const clear=this.sent===this.plan.length&&!enemies.length;
   if(!friends.length||!this.core.hp||clear&&this.wave===5&&this.mother?.dead){
      this.collect(0,true);
      const win=!!(this.core.hp&&friends.length&&clear);
      this.result={...this.resultStats(win),reason:!this.core.hp?'能源核心被毁':!friends.length?'防卫小队全员阵亡':'感染母体已击破，五波敌袭全部肃清',core:this.core.hp};
      this.emit('end',{result:this.result});return
   }
   if(this.player.dead){const code=this.player.rack?.code;this.transferTo(friends[0]);if(code)equip(this.player,code)}
   this.collect(dt,clear);
   if(clear){this.phase='refit';this.emit('refit');return}
   if(this.sent<this.plan.length&&this.t-this.waveAt>=this.sent*(2.15-.13*this.wave))this.sendEnemy()
 }
 get remaining(){return this.plan.length-this.sent+this.living(1).length}
 get signal(){return this.sent<this.plan.length?gates[this.plan[this.sent][0]][0]+'门将增援':this.mother&&!this.mother.dead?'母体 · '+this.mother.lane+'门':'敌群已全部进场'}
 get fireCost(){return 3+2*this.fireLevel}
 refit(choice){
   if(this.phase!=='refit'||this.result||!['repair','fire','save'].includes(choice))return false;
   if(choice!=='save'){
      const cost=choice==='repair'?refitCost:this.fireCost;
      if(this.parts<cost||choice==='repair'&&this.core.hp===this.core.max)return false;
      this.parts-=cost;
      if(choice==='repair')this.core.hp=Math.min(this.core.max,this.core.hp+repairAmount);else this.fireLevel++
   }
   this.actors=this.actors.filter(actor=>!actor.breed);this.bots=this.bots.filter(actor=>!actor.breed);
   for(const ally of this.living(0)){
      restore(ally,false);ally.hp=Math.min(ally.max,ally.hp+Math.round(ally.max*.10));ally.mag=ally.st.mag;ally.energy=ally.st.boost
   }
   this.beginWave(this.wave+1);return true
 }
}
