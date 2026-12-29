import {RAPTOR} from './content/roster.js';
import {gainBurst,impulseReach,V,PI,TAU,clamp} from './common.js';
import {Battle} from './battle.js';
import {centerOf,canAim,stopActor} from './simulation/rules.js';
import {weaponName} from './simulation/match.js';
import {earn,amplify} from './awakening.js';
import {feedback} from './office.js';
import {attackPower} from './career.js';
import {pilotCommand,wantsCut} from './cpu.js';
import {RaidHull} from './raidHull.js';
import {sphereHit} from './physics/queries.js';
import {initWalk,moveRaid} from './raidMotion.js';
import {formation} from './formation.js';
import {RAID,raidMap,raidSpec,discPivot,discPose,chargeTime,drawingScale,armPitch,deployment,shoulderBend,elbowBend} from './raidData.js';

// Hardpoints are targetable like a ship, but never take seats or act as pilots.
// All five positions and the muzzle cues share this local coordinate frame.
const X=V(1,0,0);
const raidPads=[[0,-58],[-17,-58],[17,-58],[-9,-75],[9,-75],[-34,-58],[34,-58],[27,-75]];
const ringAngles=Array.from({length:20},(_,i)=>(i%10-4.5)*.214);
const fractions=[1,.12,.12,.155,.105];
const alive=a=>a&&!a.dead&&a.hp>0;
// Warning AI and damage resolution use the same generous spherical target.
export function exposedTo(q,p){
 if(q.kind==='rocket'||q.kind==='pulse')return p.distanceToSquared(q.to)<q.width*q.width;
 return sphereHit(q.from,q.to,p,q.width+2.4)<=1
}
export class Raid extends Battle {
 constructor(config={},seed){
    super({...config,boss:config.boss===1?1:0,mode:RAID,map:raidMap},seed)
 }
 setupActors(c){
    this.raid=true;this.spec=raidSpec(c);this.hull=new RaidHull(this);
    this.pilotIndex=this.seed&1;this.burstAt=null;this.armAt=-5;this.burstReady=0;
    const squad=formation(c);
    this.reserves=[squad.length,0];this.initialReserves=[...this.reserves];
    this.origin=V(0,0,10);this.heading=PI;this.volley=0;this.next=.48;this.stagger=0;this.pattern=[];
    initWalk(this);
    const hp=Math.round(this.spec.hp*(1+.69*(squad.length-1))*[.8,1,1.16][c.diff]);
    this.parts=this.spec.sockets.map(([,,,r],section)=>{
       const max=Math.round(hp*fractions[section]),port=section+1;
       return {port,section,shipId:0,key:-port,team:1,hp:max,max,r:r*this.spec.scale,meleeRadius:r*this.spec.scale,dead:false,
          p:V(),v:V(),kick:V(),yaw:PI,brace:1,ground:0,airborne:true,gauge:0,hit:0,highCombo:0,kills:0,dealt:0,
          weaponDamage:{},st:{name:this.spec.parts[section],glow:0xff634d,ui:'#ff795d',moves:this.spec.skills}}
    });
    this.boss=this.parts[0];this.place();
    for(const {index,key,badge} of squad){
       const human=!this.watching&&index<(c.online?c.seats:1);
       const a=this.spawn(c[key],0,...raidPads[index],human);
       Object.assign(a,{badge,tint:'#6adeff',fractures:0});
       this.findTarget(a);a.yaw=Math.atan2(a.target.p.x-a.p.x,a.target.p.z-a.p.z)
    }
    this.player=this.actors[0]
 }
 get phase(){return this.boss.hp<=this.boss.max*.3?3:this.boss.hp<=this.boss.max*.65?2:1}
 get fractures(){return this.parts.slice(1).filter(b=>b.dead).length}
 local(x,y,z){return V(x,y,z).multiplyScalar(this.spec.scale).applyAxisAngle(V(0,1,0),this.heading).add(this.origin)}
 socket([x,y,z],part=0,pose=this.deployed,pitch=this.pitch(part)){
    const v=V(x,this.spec.floor-y,z);
    const rotate=([cx,cy,cz],angle)=>{
       const origin=V(part===1?-cx:cx,this.spec.floor-cy,cz);
       v.sub(origin).applyAxisAngle(X,angle).add(origin)
    };
    if(part===1||part===2){
       rotate(this.spec.elbow,pitch*elbowBend);
       rotate(this.spec.arm,pitch*shoulderBend)
    }else if(part===3&&this.cfg.boss){
       const [angle,lift,travel]=discPose(pose);
       rotate(discPivot,angle);v.y+=lift;v.z+=travel
    }
    return this.local(...v.multiplyScalar(drawingScale).toArray())
 }
 get deployed(){return deployment(this.t,this.burstAt)}
 pitch(i){
    const swing=(this.feet[0].p.y-this.feet[1].p.y)*(i===1?1:-1);
    const idle=clamp(this.t-this.armAt-1.2,0,1)*(1-this.deployed);
    return armPitch(i,this.t,this.armAt,this.deployed,this.stagger,!!this.cfg.boss)+swing*.106*idle
 }
 place(dt){
    this.hull.dirty=true;
    this.parts.forEach((b,i)=>{
       const p=this.socket(this.spec.sockets[i],i);p.y-=4.1;
       if(dt)b.v.subVectors(p,b.p).divideScalar(dt);
       b.p.copy(p);b.yaw=this.heading
    })
 }
 opponents(a){return a.team?this.living(0):[alive(a.target)?a.target:this.boss].filter(alive)}
 areaTargets(a,pos,radius,center){
    if(a.team)return super.areaTargets(a,pos,radius,center);
    const closest=this.hull.closest(this,pos,radius);
    return closest?[closest]:[]
 }
 findTarget(a,cycle=false){
    const order=a.isPlayer?[0,1,2,3,4]:[3,1,2,4,0];
    const next=cycle?order.indexOf(a.target?.section)+1:0;
    a.target=order.map((_,i)=>this.parts[order[(next+i)%order.length]]).find(alive)||this.boss
 }
 separate(){
    super.separate();
    // Keep the pilot outside intact armour, including while lunging at it.
    for(const a of this.actors)if(alive(a)&&!a.act?.support){
       for(const b of this.parts)if(alive(b)){
          const d=a.p.clone().sub(b.p),radius=b.r+1.45;
          if(d.lengthSq()>=radius*radius)continue;
          if(d.lengthSq()<1e-8)d.z=-1;
          a.p.copy(b.p).addScaledVector(d.normalize(),radius);
          a.p.y=Math.max(a.ground,a.p.y)
       }
    }
 }
 muzzle(a,side){
    const muzzle=super.muzzle(a,side),chest=centerOf(a,5.1);
    // In a point-blank shot, a long rifle can already poke through a leg.
    return !a.team&&this.hull.trace(this,chest,muzzle,.1)?chest:muzzle
 }
 collide(from,to,team,r=0,pass=false){
    const hit=super.collide(from,to,team,r,pass);
    return team?hit:this.hull.trace(this,from,to,r,hit.t)??hit
 }
 damage(a,b,value,kind,pos,...flags){
    if(!b?.port)return super.damage(a,b,value,kind,pos,...flags);
    if(!alive(b)||!alive(this.boss)||a.team)return false;
    const melee=kind==='slash'||kind==='thrust';
    const plating=b.section?1:this.stagger>this.t?1.6:.65+.13*this.fractures;
    const amount=Math.min(this.boss.hp,b.hp,Math.round(value*attackPower(a,kind)*amplify(a,kind)*plating*(melee?1.38:1)));
    if(!(amount>0))return false;
    this.boss.hp-=amount;
    if(b.section)b.hp-=amount;
    const name=weaponName(a,kind);
    a.weaponDamage[name]=(a.weaponDamage[name]||0)+amount;a.dealt+=amount;
    if(a.isPlayer)this.score+=amount;
    if(kind==='bolt')a.hit++;
    if(melee)stopActor(a,a.act?.pause||.05);
    earn(a,Math.min(500,amount)*.012);
    if(a.desk&&!kind.startsWith('aux'))feedback(this,a,b,kind,melee?1:kind==='bolt'?0:2);
    if(!['ult','salvo','overShot','singularity','legion','artillery'].includes(kind))gainBurst(a,Math.min(amount,500)*.012,kind);
    this.emit('navalHit',{a,b,kind,amount,heavy:amount>=300,pos:pos||centerOf(b)});
    if(a.comboUntil<this.t||!a.comboUntil){a.comboHits=0;a.comboDamage=0}
    a.comboUntil=this.t+1.51;a.comboHits++;a.comboDamage+=amount;a.highCombo=Math.max(a.highCombo,a.comboHits);
    if(a.isPlayer){
       this.comboTarget=b;this.comboTimer=1.51;this.combo=a.comboHits;this.comboDmg=a.comboDamage
    }
    if(b.section&&!b.hp){
       b.dead=true;a.fractures++;
       this.stagger=this.t+2.65;this.next=this.stagger;this.pattern=[];
       this.burstAt=null;this.armAt=-5;this.place();
       this.emit('systemDown',{a,raidPart:b.st.name,pos:centerOf(b)});
       for(const pilot of this.actors)if(pilot.target===b)pilot.target=this.boss
    }
    if(!this.boss.hp){
       a.kills++;this.boss.dead=true;this.burstAt=null;this.pattern=[];
       for(const part of this.parts)this.emit('sunk',{pos:centerOf(part)})
    }
    return true
 }
 inBlast(q,p){return exposedTo(q,p)}
 brain(a){
    a.bot.pilot=true;
    if(a.down||a.stun||a.fall)return {};
    if(this.t>=this.stagger&&!a.act&&a.target===this.boss&&this.fractures<4)this.findTarget(a);
    const b=a.target,d=b.p.distanceTo(a.p),dy=b.p.y-a.p.y,close=a.st.sword||a.id===RAPTOR;
    const window=[0,.18,.31,0][a.aiLevel??1];
    const danger=window>0&&this.pattern.some(q=>q.fire>this.t&&q.fire<this.t+window&&exposedTo(q,centerOf(a)));
    if(a.st.dragon)return pilotCommand(this,a,danger);
    const range=close?10:Math.min(44,.65*a.st.range);
    const c={up:dy>3,down:dy< -5,z:d>range+6?1:d<range-10?-.55:0,x:close?0:.38*Math.cos(this.t*.65+a.key),
       dashHeld:d>range+32&&a.sprint>.23};
    if(danger&&!a.act&&a.energy>20&&!a.dashCD){
       c.dash=true;c.x=a.key%2?1:-1;c.z=0
    }
    if(!canAim(a,b))return c;
    if(!a.act&&a.resolve>=100&&!a.fatigue&&!a.awake)c.awaken=true;
    if(!a.act&&wantsCut(a,d))c.rail=true;
    else if(!a.act&&a.gauge>=100&&!a.overdrive&&d<(a.st.sword?a.st.range:close?32:96))c.ult=true;
    else if(d<14||a.st.sword&&d<a.st.reach)c.melee=true;
    else if(!a.act&&this.t>=(a.bot.skill||0)){
       if(a.st.sword&&!a.ex&&d<=impulseReach.thrust)c.ex=true;
       else if(!a.sub&&d<97&&(!a.nodes||a.bank>=37&&a.nodes.every(n=>n.state==='dock')))c.sub=true;
       else if(a.st.sf&&!a.rail)c.rail=true;
       else if(!a.ex&&(a.st.sf||[1,3,5,6].includes(a.id))&&a.energy>=a.st.cost&&!a.hot)c.ex=true;
       if(c.sub||c.rail||c.ex){a.bot.skill=this.t+[1.3,.7,.52,.22][a.aiLevel??1];return c}
    }
    if(!c.melee&&!c.ult)c.fire=true;
    return c
 }
 // A walking gun keeps the original world-space aim point, never a live
 // pilot reference. The warning and damage test use the same clipped ray.
 aimRay(q){
    const ray=q.to.subVectors(q.aim,q.from).normalize().multiplyScalar(210).add(q.from);
    const wall=this.coverHit(q.from,ray,q.width*.35);
    if(wall.cover)ray.lerp(q.from,1-wall.t)
 }
 volleyAt(live){
    const phase=this.phase,n=this.volley++,siege=this.cfg.boss,scale=this.spec.scale;
    const target=i=>live[(n+i)%live.length];
    const lead=(pilot,dt)=>centerOf(pilot).addScaledVector(pilot.v,dt);
    const cue=(part,kind,from,to,delay,width,power,mount)=>{
       const q={part,kind,from,to,start:this.t,fire:this.t+delay,width,power};
       if(kind==='beam'||kind==='lance'){
          q.aim=to;q.to=V();this.aimRay(q);
       }
       if(mount)q.mount=mount;
       this.pattern.push(q)
    };
    const arms=()=>{
       this.armAt=this.t;
       for(const i of [1,2]){
          if(this.parts[i].dead)continue;
          const aim=lead(target(i),.21),side=i===1?-1:1;
          const muzzle=siege?[174*side,388,75]:[179*side,354,80];
          const from=this.socket(muzzle,i);
          for(let j=-2-phase;j<=2+phase;j++){
             const r=j*2.4,offset=V(Math.cos(this.heading)*r*2,Math.sin(j*2)*2,-Math.sin(this.heading)*r*2);
             if(siege)cue(i,'rocket',from,aim.clone().add(offset),1.24+.065*j,6,138,muzzle);
             else cue(i,'beam',from,aim.clone().add(offset),.69+.04*j,.53,106,muzzle)
          }
       }
    };
    const crown=()=>{
       if(this.parts[3].dead)return;
       const count=siege?20:6+phase*2;
       for(let i=0;i<count;i++){
          const angle=TAU*i/count+n*.52;
          const a=ringAngles[i],side=i<10?-1:1;
          const mount=siege?[side*330*Math.cos(a),405+315*Math.sin(a),-108]:null;
          const from=siege?this.socket(mount,3):
             this.local(Math.sin(angle)*28,18+12*Math.cos(angle*3),Math.cos(angle)*28);
          const aim=lead(target(i),.13+.04*(i%4));
          if(siege&&i%3!==0)aim.copy(from).add(V(side*Math.cos(a)*53,-23,Math.sin(a)*53).applyAxisAngle(V(0,1,0),this.heading));
          else aim.x+=(i%5-2)*4;
          cue(3,'beam',from,aim,.82+i*.045,siege?.92:.62,148,mount)
       }
    };
    const main=()=>{
       const aim=lead(target(0),.25);
       const muzzles=siege?[[-47,392,97],[0,401,98],[47,392,97]]:
          [[-165,108,59],[-99,279,41],[-70,311,91],[0,168,101],[0,204,101],
           [0,258,101],[70,311,91],[99,279,41],[165,108,59]];
       muzzles.forEach((m,i)=>{
          const part=!siege&&[2,5,6].includes(i)?4:0;
          if(this.parts[part].dead)return;
          const offset=(i-(muzzles.length-1)/2)*(siege?10:5);
          cue(part,'lance',this.socket(m),aim.clone().add(V(offset,0,0)),special?chargeTime:1.35,siege?3.15:1.42,siege?548:345,special?null:m)
       });
       if(!special)return;
       this.burstAt=this.t;this.burstReady=this.t+14;
       this.emit('bossStrike',{pos:centerOf(this.boss)});
       if(!alive(this.parts[3]))return;
       // The four elevated barrels come to rest before their cues go live.
       for(const side of [-1,1])for(let j=0;j<2;j++){
          const from=siege?this.socket([side*60,19,-209-47*j],3,1):
             this.local(side*(22+8*j),25-12*j,-16+24*j);
          const goal=lead(target(j),.2).add(V(side*(4+9*j),0,0));
          cue(3,'lance',from,goal,chargeTime+.06*j,1.8,240)
       }
    };
    const near=live.some(a=>a.p.distanceTo(this.origin)<25*scale);
    if(near&&!this.parts[4].dead&&n%3===2){
       const p=centerOf(this.parts[4]);cue(4,'pulse',p,p,1.1,25*scale,456)
    }
    const actions=[main];
    if(alive(this.parts[1])||alive(this.parts[2]))actions.push(arms);
    if(alive(this.parts[3]))actions.push(crown);
    const first=actions[(n+1)%actions.length],special=first===main&&this.t>=this.burstReady;
    first();
    if(!special&&phase>=2&&actions.length>1&&n%2===0)actions[n%actions.length]();
    this.next=this.t+(special?chargeTime+1.3:([0,1.92,1.57,1.24][phase]+[.32,0,-.13][this.cfg.diff]))
 }
 checkResult(dt){
    const live=this.living(0),win=this.boss.dead;
    if(win||this.timeLeft<=0||!this.actors.some(a=>alive(a)||a.respawn>0)){
       this.result={...this.resultStats(win),winner:win?0:1,fractures:this.fractures,bossHP:this.boss.hp};
       this.emit('end',{result:this.result});return
    }
    if(this.player.dead&&live.length){
       if(this.watching)this.player=live[0];
       else if(!this.cfg.online&&this.player.respawn<=0)this.transferTo(live[0])
    }
    moveRaid(this,live,dt);
    this.place(dt);
    if(live.length&&this.t>=this.stagger&&this.t>=this.next)this.volleyAt(live);
    for(const q of this.pattern){
       if(q.done)continue;
       if(q.mount){
          q.from=this.socket(q.mount,q.part);
          if(q.aim)this.aimRay(q)
       }
       if(q.fire>this.t)continue;
       q.done=true;
       if(q.kind==='rocket'||q.kind==='pulse')this.emit('impact',{pos:q.to,kind:'missile',a:this.boss});
       for(const a of live){
          const p=centerOf(a);
          if(a.dead||!exposedTo(q,p))continue;
          const factor=(.4+.125*(this.actors.length-1))*[.7,1,1.23][this.cfg.diff]*(1+.1*(this.phase-1));
          this.damage(this.parts[q.part],a,q.power*factor,q.kind==='lance'?'rail':q.kind==='rocket'?'missile':'bolt',p,false,p.clone().sub(q.from))
       }
    }
    this.pattern=this.pattern.filter(q=>q.fire+.34>this.t)
 }
 snapshot(){
    const {origin,heading,pattern,stagger,burstAt,armAt,pilotIndex,feet}=this;
    const cues=pattern.map(({aim,mount,...cue})=>cue);
    return {origin,heading,stagger,pattern:cues,burstAt,armAt,pilotIndex,feet,hp:this.parts.map(b=>b.hp)}
 }
 readRaid({origin,heading,pattern,stagger,burstAt,armAt,pilotIndex,feet,hp}){
    Object.assign(this,{origin,heading,pattern,stagger,burstAt,armAt,pilotIndex,feet});
    this.parts.forEach((b,i)=>{b.hp=hp[i];b.dead=b.hp<=0});this.place()
 }
}
