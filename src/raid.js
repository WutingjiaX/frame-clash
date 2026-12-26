import {V,PI,TAU,clamp,angleLerp} from './common.js';
import {Battle,centerOf,weaponName,canAim,stopActor} from './battle.js';
import {earn,amplify} from './awakening.js';
import {feedback} from './office.js';
import {attackPower} from './career.js';
import {formation} from './formation.js';
import {RAID,raidMap,raidSpec} from './raidData.js';

// Hardpoints are targetable like a ship, but never take seats or act as pilots.
// All five positions and the muzzle cues share this local coordinate frame.
const sockets=[[0,17,5,5.6],[-11,15,3,4],[11,15,3,4],[0,26,0,4.7],[0,6,1,5.4]];
const fractions=[1,.12,.12,.155,.105];
const alive=a=>a&&!a.dead&&a.hp>0;
const lineTime=(p,a,d)=>clamp(p.clone().sub(a).dot(d)/(d.lengthSq()||1),0,1);
export function exposedTo(q,p){
 if(q.kind==='rocket'||q.kind==='pulse')return p.distanceTo(q.to)<q.width;
 const d=q.to.clone().sub(q.from);
 return p.distanceTo(q.from.clone().addScaledVector(d,lineTime(p,q.from,d)))<q.width+2.4
}
export class Raid extends Battle {
 constructor(config={},seed){
    super({...config,boss:config.boss===1?1:0,mode:RAID,map:raidMap},seed)
 }
 setupActors(c){
    this.raid=true;this.spec=raidSpec(c);
    const squad=formation(c);
    this.reserves=[squad.length,0];this.initialReserves=[...this.reserves];
    this.origin=V(0,0,10);this.heading=PI;this.volley=0;this.next=.48;this.stagger=0;this.pattern=[];
    const hp=Math.round(this.spec.hp*(1+.69*(squad.length-1))*[.8,1,1.16][c.diff]);
    this.parts=sockets.map(([,,,r],section)=>{
       const max=Math.round(hp*fractions[section]),port=section+1;
       return {port,section,shipId:0,key:-port,team:1,hp:max,max,r:r*this.spec.scale,meleeRadius:r*this.spec.scale,dead:false,
          p:V(),v:V(),kick:V(),yaw:PI,brace:1,ground:0,airborne:true,gauge:0,hit:0,highCombo:0,kills:0,dealt:0,
          weaponDamage:{},st:{name:this.spec.parts[section],glow:0xff634d,ui:'#ff795d',moves:this.spec.skills}}
    });
    this.boss=this.parts[0];this.place();
    for(const {index,key,badge} of squad){
       const human=!this.watching&&index<(c.online?c.seats:1);
       const a=this.spawn(c[key],0,[0,-17,17,-9][index],index===3?-75:-58,human);
       Object.assign(a,{badge,tint:'#6adeff',fractures:0});
       this.findTarget(a);a.yaw=Math.atan2(a.target.p.x-a.p.x,a.target.p.z-a.p.z)
    }
    this.player=this.actors[0]
 }
 get phase(){return this.boss.hp<=this.boss.max*.3?3:this.boss.hp<=this.boss.max*.65?2:1}
 get fractures(){return this.parts.slice(1).filter(b=>b.dead).length}
 local(x,y,z){return V(x,y,z).multiplyScalar(this.spec.scale).applyAxisAngle(V(0,1,0),this.heading).add(this.origin)}
 place(dt){
    this.parts.forEach((b,i)=>{
       const [x,y,z]=sockets[i],p=this.local(x,y,z);p.y-=4.1;
       if(dt)b.v.subVectors(p,b.p).divideScalar(dt);
       b.p.copy(p);b.yaw=this.heading
    })
 }
 opponents(a){return a.team?this.living(0):[alive(a.target)?a.target:this.boss].filter(alive)}
 findTarget(a,cycle=false){
    const order=a.isPlayer?[0,1,2,3,4]:[3,1,2,4,0];
    const next=cycle?order.indexOf(a.target?.section)+1:0;
    a.target=order.map((_,i)=>this.parts[order[(next+i)%order.length]]).find(alive)||this.boss
 }
 separate(){
    super.separate();
    // Keep the pilot outside intact armour, including while lunging at it.
    for(const a of this.actors)if(alive(a)){
       for(const b of this.parts)if(alive(b)){
          const d=a.p.clone().sub(b.p),radius=b.r+1.45;
          if(d.lengthSq()>=radius*radius)continue;
          if(d.lengthSq()<1e-8)d.z=-1;
          a.p.copy(b.p).addScaledVector(d.normalize(),radius);
          a.p.y=Math.max(a.ground,a.p.y)
       }
    }
 }
 collide(from,to,team,r=0,pass=false){
    const hit=super.collide(from,to,team,r,pass);
    if(team)return hit;
    const dir=to.clone().sub(from),len=dir.lengthSq();
    for(const b of this.parts)if(alive(b)){
       const delta=centerOf(b).sub(from),rr=(b.r+r)**2;
       const dot=delta.dot(dir),disc=dot*dot-len*(delta.lengthSq()-rr);
       if(disc<0||!len)continue;
       const t=Math.max(0,(dot-Math.sqrt(disc))/len);
       if(dot+Math.sqrt(disc)>=0&&t<=1&&t<hit.t)Object.assign(hit,{t,target:b,cover:null,point:from.clone().lerp(to,t)})
    }
    return hit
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
    if(!['ult','salvo','overShot','singularity','legion','artillery'].includes(kind))a.gauge=Math.min(100,a.gauge+Math.min(amount,500)*.012);
    this.emit('navalHit',{a,b,kind,amount,heavy:amount>=300,pos:pos||centerOf(b)});
    if(a.comboUntil<this.t||!a.comboUntil){a.comboHits=0;a.comboDamage=0}
    a.comboUntil=this.t+1.51;a.comboHits++;a.comboDamage+=amount;a.highCombo=Math.max(a.highCombo,a.comboHits);
    if(a.isPlayer){
       this.comboTarget=b;this.comboTimer=1.51;this.combo=a.comboHits;this.comboDmg=a.comboDamage
    }
    if(b.section&&!b.hp){
       b.dead=true;a.fractures++;
       this.stagger=this.t+2.65;this.next=this.stagger;this.pattern=[];
       this.emit('systemDown',{a,raidPart:b.st.name,pos:centerOf(b)});
       for(const pilot of this.actors)if(pilot.target===b)pilot.target=this.boss
    }
    if(!this.boss.hp){
       a.kills++;this.boss.dead=true;this.pattern=[];
       for(const part of this.parts)this.emit('sunk',{pos:centerOf(part)})
    }
    return true
 }
 brain(a){
    a.bot.pilot=true;
    if(a.down||a.stun||a.fall)return {};
    if(this.t>=this.stagger&&!a.act&&a.target===this.boss&&this.fractures<4)this.findTarget(a);
    const b=a.target,d=b.p.distanceTo(a.p),dy=b.p.y-a.p.y,close=a.st.sword||a.id===2;
    const danger=this.pattern.some(q=>q.fire>this.t&&q.fire<this.t+.31&&exposedTo(q,centerOf(a)));
    const range=close?10:Math.min(44,.65*a.st.range);
    const c={up:dy>3,down:dy< -5,z:d>range+6?1:d<range-10?-.55:0,x:close?0:.38*Math.cos(this.t*.65+a.key),
       dashHeld:d>range+32&&a.sprint>.23};
    if(danger&&this.cfg.diff>0&&!a.act&&a.energy>20&&!a.dashCD){
       c.dash=true;c.x=a.key%2?1:-1;c.z=0
    }
    if(!canAim(a,b))return c;
    if(!a.act&&a.resolve>=100&&!a.fatigue&&!a.awake)c.awaken=true;
    if(!a.act&&a.gauge>=100&&!a.overdrive&&d<(close?32:96))c.ult=true;
    else if(d<14||a.st.sword&&d<a.st.reach)c.melee=true;
    else if(!a.act&&this.t>=(a.bot.skill||0)){
       if(a.st.sword&&!a.ex&&d<=40)c.ex=true;
       else if(!a.sub&&d<97&&(!a.nodes||a.bank>=37&&a.nodes.every(n=>n.state==='dock')))c.sub=true;
       else if(a.st.sf&&!a.rail)c.rail=true;
       else if(!a.ex&&(a.st.sf||[1,3,5,6].includes(a.id))&&a.energy>=a.st.cost&&!a.hot)c.ex=true;
       if(c.sub||c.rail||c.ex){a.bot.skill=this.t+.7;return c}
    }
    if(!c.melee&&!c.ult)c.fire=true;
    return c
 }
 // A cue is immutable once shown. Hit tests and the projected sights use the
 // same endpoints, even if the pilot changes direction or the boss turns.
 volleyAt(live){
    const phase=this.phase,n=this.volley++,siege=this.cfg.boss,scale=this.spec.scale;
    const target=i=>live[(n+i)%live.length];
    const lead=(pilot,dt)=>centerOf(pilot).addScaledVector(pilot.v,dt);
    const cue=(part,kind,from,to,delay,width,power)=>{
       const fire=this.t+delay;
       if(kind==='beam'||kind==='lance'){
          const ray=to.clone().sub(from).normalize().multiplyScalar(210).add(from);
          const wall=this.coverHit(from,ray,width*.35);
          to=wall.cover?from.clone().lerp(ray,wall.t):ray
       }
       this.pattern.push({part,kind,from,to,start:this.t,fire,width,power})
    };
    const arms=()=>[1,2].forEach(i=>{
       if(this.parts[i].dead)return;
       const aim=lead(target(i),.21),from=this.local(i===1?-11:11,siege?14:12,7);
       for(let j=-2-phase;j<=2+phase;j++){
          const r=j*2.4,offset=V(Math.cos(this.heading)*r*2,Math.sin(j*2)*2,-Math.sin(this.heading)*r*2);
          if(siege)cue(i,'rocket',from,aim.clone().add(offset),1.24+.065*j,6,138);
          else cue(i,'beam',from,aim.clone().add(offset),.69+.04*j,.53,106)
       }
    });
    const crown=()=>{
       if(this.parts[3].dead)return;
       const count=siege?20:6+phase*2;
       for(let i=0;i<count;i++){
          const angle=TAU*i/count+n*.52;
          const from=this.local(Math.sin(angle)*(siege?15:28),siege?25:18+12*Math.cos(angle*3),Math.cos(angle)*(siege?15:28));
          const aim=lead(target(i),.13+.04*(i%4));
          if(siege&&i%3!==0)aim.copy(from).add(V(Math.sin(angle)*53,-23,Math.cos(angle)*53));
          else aim.x+=(i%5-2)*4;
          cue(3,'beam',from,aim,.82+i*.045,siege?.92:.62,148)
       }
    };
    const main=()=>{
       const aim=lead(target(0),.25);
       const spread=siege?1:4;
       for(let i=-spread;i<=spread;i++){
          const from=this.local(i*(siege?3.7:.39),siege&&i?14:17,6.1);
          cue(0,'lance',from,aim.clone().add(V(i*(siege?10:5),0,0)),1.35,siege?3.15:1.42,siege?548:345)
       }
    };
    const near=live.some(a=>a.p.distanceTo(this.origin)<25*scale);
    if(near&&!this.parts[4].dead&&n%3===2){
       const p=centerOf(this.parts[4]);cue(4,'pulse',p,p,1.1,25*scale,456)
    }
    const actions=[main];
    if(alive(this.parts[1])||alive(this.parts[2]))actions.push(arms);
    if(alive(this.parts[3]))actions.push(crown);
    actions[(n+1)%actions.length]();
    if(phase>=2&&actions.length>1&&n%2===0)actions[n%actions.length]();
    this.next=this.t+([0,1.92,1.57,1.24][phase]+[.32,0,-.13][this.cfg.diff])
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
    if(live.length&&this.t>=this.stagger){
       const aim=live[this.volley%live.length].p;
       this.heading=angleLerp(this.heading,Math.atan2(aim.x-this.origin.x,aim.z-this.origin.z),dt*1.25);
       if(!this.parts[4].dead){
          this.origin.x=9*Math.sin(this.t*.21);this.origin.z=6+4*Math.cos(this.t*.22);
          this.origin.y=.55+.48*Math.sin(this.t*1.8)
       }
       this.place(dt);
       if(this.t>=this.next)this.volleyAt(live)
    }
    for(const q of this.pattern){
       if(q.done||q.fire>this.t)continue;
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
    const {origin,heading,pattern,stagger}=this;
    return {origin,heading,stagger,pattern,hp:this.parts.map(b=>b.hp)}
 }
 readRaid({origin,heading,pattern,stagger,hp}){
    Object.assign(this,{origin,heading,pattern,stagger});
    this.parts.forEach((b,i)=>{b.hp=hp[i];b.dead=b.hp<=0});this.place()
 }
}
