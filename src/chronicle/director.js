import {V,sat,wrap,clamp} from '../common.js';
import {centerOf} from '../simulation/rules.js';
import {redArmorScale} from '../awakening.js';
import {missionTip} from '../campaigns.js';
import {oneYear} from './oneYear.js';
import {conflicts} from './conflicts.js';
import {newtypes} from './newtypes.js';
import {align,stepField} from './resonance.js';

const scripts={...oneYear,...conflicts,...newtypes};
const live=a=>a&&!a.dead&&a.hp>0;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export const terrainFeatures={
 canopy:[26,16,15],sonar:[17,24,19],lifeline:[16,28,13],trail:[32,18,12],
 dakar:[19,34,22],dublin:[28,17,19],torrington:[29,16,10]
};

function flankCover(id){
 const boxes=[],size=terrainFeatures[id];
 if(!size)return boxes;
 const [w,d,h]=size;
 // Waypoints are deliberately in the open apron. Cover still affects
 // projectiles, AI fire, shadows and movement on both flanks.
 for(const sign of [-1,1])for(const k of [-1,1]){
    const x=sign*(k<0?83:88),z=k*47+sign*11;
    boxes.push({id:boxes.length,x,z,w,h,d,kind:0,alive:true,hp:0,breakable:false,
      left:x-w/2,right:x+w/2,near:z-d/2,far:z+d/2})
 }
 return boxes
}

// Every decision, including manual defusing, timed artillery and the two
// resonance sequences, runs on the same 120 Hz clock as the pilot verifier.
export class Director{
 constructor(s,chapter){
    const m=s.mission;
    this.s=s;this.p=s.player;this.id=m.id;this.chapter=chapter;this.script=scripts[m.id];
    this.radio=chapter.unit;this.orbit=m.map===3;this.hazards=[];this.impacts=0;
    this.landings=this.airKills=this.purpleKills=0;this.stage=0;this.bonus=[false,false];this.hitLog={};this.siege=false;
    this.title=m.steps[0];this.hint=m.tip;this.count='01 / 03';
    s.cover=flankCover(m.id);
    if(s.fleet){
       // Only the cruisers in the outer orbit exchange ambient fire. They
       // never supply the kills or hit points required by an objective.
       s.fleet.units.length=['detonation','escape','industrial'].includes(m.id)?0:12
    }
    this.height=this.orbit?30:0;
    s.base.p.set(0,this.height+7,-90)
 }
 start(){
    this.script.start(this);
    if(this.nav)this.p.yaw=heading(this.p.p,this.nav.at)
 }
 get age(){return this.s.t-this.s.stageAt}
 get health(){return this.p.hp/this.p.max}
 get integrity(){return this.s.base.hp/this.s.base.max}
 get living(){return this.s.bots.filter(live)}
 get left(){return Math.max(0,(this.until||0)-this.s.t)}
 get done(){return !this.s.bots.some(live)}
 get restricted(){return !!(this.field||this.scene||this.nav||this.scanning)}
 get aim(){return this.nav?.at||this.field?.center||this.scene?.focus}
 clock(seconds){
    this.until=this.s.t+(Array.isArray(seconds)?seconds[this.s.combatRank]*(this.s.cfg.diff===3?.9:1):seconds);
    this.duration=this.until-this.s.t
 }
 go(stage,message,title){
    this.stage=stage;
    this.title=title||this.s.mission.steps[stage];
    this.count='0'+(stage+1)+' / 03';
    this.s.setStage(this.title,message);
    this.hint=message
 }
 order(count,hint){this.count=count;this.hint=hint}
 defend(name,hp=3600,x=0,z=-90,y=this.height+8){
    this.asset=name;this.siege=true;
    const base=this.s.base;base.p.set(x,y,z);base.hp=base.max=hp
 }
 deploy(slot,name,x,z,hp,opts={}){
    const {model,y=this.height,ace=false,battery=!!this.asset}=opts;
    const b=this.s.enemy(slot,name,x,z,y,hp,model?'section':opts.jet?'jet':undefined);
    b.ace=ace;
    if(model){b.fix=b.p.clone();b.model=model}
    if(ace){b.badge='长';b.tint='#ff6550'}
    if(model||opts.key){b.priority=true;b.badge='靶';b.tint='#ffca61'}
    if(battery)b.attackAt=this.s.t+4+(b.key%3)*1.94;
    else b.attackAt=0;
    if(opts.purple){b.team=2;b.elite=true;b.tint='#ca89ff';b.badge='新'}
    if(!this.nav&&(!live(this.p.target)||opts.focus))this.p.target=b;
    return b
 }
 screen(count,hp=840,label='拦截机',battery=!!this.asset){
    return Array.from({length:count},(_,i)=>{
       const x=(i-(count-1)/2)*39,z=45+10*(i%2),y=this.orbit?25+i*6:0;
       return this.deploy(i%3,label,x,z,hp,{y,battery})
    })
 }
 site(name,model,x,z,hp,extra={}){
    return this.deploy(0,name,x,z,hp,{model,battery:false,...extra})
 }
 ring(name,model,n,hp,r=38,rate=.55,offset=0){
    return Array.from({length:n},(_,i)=>{
       const track={r,rate,phase:offset+Math.PI*2*i/n,z:20};
       const a=this.site(name,model,0,0,hp);
       a.track=track;this.move(a,0);a.anchor.copy(a.p);return a
    })
 }
 // Non-humanoid contacts use ordinary armour, weapon and scoring rules.
 // Only their motion comes from the parent assembly or ballistic path.
 move(a,dt){
    const old=a.p.clone(),t=this.s.t-a.timeIn,q=a.track;
    if(q){
       const angle=q.phase+t*q.rate;
       a.p.set(q.r*Math.sin(angle),29+12*Math.cos(angle*2.2),q.z+q.r*Math.cos(angle))
    }else if(a.fallPath){
       const u=sat(t/a.fallPath.time);
       a.p.lerpVectors(a.anchor,a.fallPath.to,u)
    }else if(a.drop){
       const u=sat(t/a.drop);
       a.p.set(a.anchor.x+3*Math.sin(3*u),a.anchor.y*(1-u),a.anchor.z-26*u);
       if(u===1){
          a.drop=0;a.attackAt=this.s.t+3.8;a.airborne=false;a.badge='陆';
          this.breach(495+this.landings++*[0,135,205,280][this.s.cfg.diff],a.p);this.s.emit('landing',{a,pos:a.p.clone(),speed:7})
       }
    }else a.p.copy(a.fix);
    if(dt>0)a.v.copy(a.p).sub(old).multiplyScalar(1/dt);
    a.yaw=heading(a.p,this.p.p);a.alt=a.p.y;a.speed=Math.hypot(a.v.x,a.v.z);
    a.flashTime=Math.max(0,a.flashTime-dt);a.flash=sat(a.flashTime/.11);
    a.recoilTime=Math.max(0,a.recoilTime-dt);a.recoil=sat(a.recoilTime/.24);
    a.reaction=Math.max(0,a.reaction-dt)
 }
 // The armour bows towards the player. Leave enough clearance at the
 // waist for a saber to connect without the pilot entering the gun deck.
 constrain(p){
    if(this.id!=='ironwall'&&this.id!=='torrington')return;
    const bow=this.id==='ironwall'?40:44;
    const limit=bow-12.1+Math.min(9,Math.max(0,Math.abs(p.p.x)-31)*.63);
    if(p.p.z>limit){
       p.p.z=limit;p.v.z=Math.min(0,p.v.z);p.kick.z=Math.min(0,p.kick.z)
    }
 }
 priority(){
    const live=this.living;
    if(this.id==='crossfire')return live.find(a=>a.team===1&&a.priority)||live.find(a=>a.team===1);
    if(this.id==='canopy')return live.filter(a=>a.drop).sort((a,b)=>a.p.y-b.p.y)[0];
    if(this.id==='tempest')return live.filter(a=>a.fallPath).sort((a,b)=>(a.fallPath.time+a.timeIn)-(b.fallPath.time+b.timeIn))[0];
    return live.find(a=>a.priority&&!a.lit&&!a.sealed)
 }
 focus(){
    const b=this.priority();
    if(b)this.p.target=b
 }
 factor(a,b,value){
    if(this.scene||this.field)return 0;
    if(!a.isPlayer){
       // The command unit breaks off the flank duel before it can be
       // finished by ambient rivals. The player must intercept it.
       if(b===this.lead&&a.team===2&&b.hp<=b.max*.45)return 0;
       return a.team===2?.66:1
    }
    if(b.solar&&!b.sealed&&!b.lit&&this.p.p.distanceTo(b.p)>b.markRange){
       if(this.s.t>=(this.warnAt||0)){
          this.warnAt=this.s.t+2.5;
          this.s.say('距离过远！'+missionTip(this.s.mission,this.s.cfg.diff),'火控',2.4)
       }
       b.deflected=this.s.t;return 0
    }
    if(b.sealed||b.lit||b.bubble&&this.p.p.distanceTo(b.p)>32){
       if(this.s.t>=(this.warnAt||0)){
          this.warnAt=this.s.t+2.5;
          this.s.say(b.bubble?'屏障弹开了远射。进入 32 米内再攻击！':b.solar?'等待聚焦，先离开金色光圈。':'护盾尚在，先摧毁金色目标！','火控',2)
       }
       b.deflected=this.s.t;
       return 0
    }
    return 1
 }
 breach(loss,point){
    const b=this.s.base;
    b.hp=Math.max(0,b.hp-loss);b.flash=.47;
    this.s.emit('hullHit',{pos:(point||b.p).clone()})
 }
 refit(frac=.1){
    const p=this.p;
    p.hp=Math.min(p.max,p.hp+Math.round(p.max*frac*[1,1,.72,.4][this.s.cfg.diff]));p.mag=p.st.mag;
    p.energy=p.st.boost;p.sprint=1;p.reload=p.hot=0
 }
 disarm(){
    const s=this.s,p=this.p;
    this.tracking=null;
    this.hazards=this.hazards.filter(h=>h.kind!=='salvo');
    s.zones=[];s.shots=[];s.scheduled=[];s.drones=[];
    p.act=p.down=p.contactInput=p.target=null;p.guard=p.sprinting=false;
    p.kick.setScalar(0);p.v.multiplyScalar(.27);
    for(const key of ['chain','stun','hitStop','launch','fall','dash','retreat','meleeBuf','comboWait','guardBuffer','recovery','inv','aim','charge','guardLock','broken','tech','brace','hot','inputGrace'])p[key]=0;
    p.request='';p.energy=p.st.boost;p.sprint=1
 }
 route(kind,points,label,seconds=0,radius=15){
    this.disarm();
    this.routeAt=this.s.t;this.longest=0;this.visited=0;
    this.waypoints=points.map(([x,z],i)=>({at:V(x,this.height+3.8,z),i,kind,radius,label,seconds,hold:0,inside:false}));
    this.nav=this.waypoints[0];this.onLeg=this.s.t
 }
 steer(a,c,dt){
    const nav=this.nav;
    if(this.scene||this.field){align(this,a,c,dt);return {}}
    if(this.scanning)return {x:c.x,z:c.z,dash:c.dash,dashHeld:c.dashHeld,block:c.block};
    if(!nav)return c;
    const gap=distance(nav.at,a.p),delta=gap>2?wrap(heading(a.p,nav.at)-a.yaw):0;
    a.yaw+=clamp(delta,-dt*4.6,dt*4.6);
    const brake=nav.seconds>0?sat((gap-5)/16):1;
    const z=c.z>0?c.z*brake*sat(Math.cos(delta)):c.z;
    const dash=gap>26&&Math.abs(delta)<.65;
    if(!dash&&a.dash>0){a.dash=0;a.v.multiplyScalar(.45)}
    // Do not bind the shield to a held interaction key until the pilot
    // enters its circle. A held F should not slow travel to the next point.
    return {x:c.x,z,up:this.orbit&&a.p.y<this.height-4,down:this.orbit&&a.p.y>this.height+4,dash:dash&&c.dash,dashHeld:dash&&c.dashHeld,block:c.block&&nav.inside&&!!nav.seconds}
 }
 follow(dt){
    const n=this.nav,p=this.p,s=this.s;
    n.inside=distance(p.p,n.at)<=n.radius;
    if(!n.inside)n.hold=0;
    else if(n.seconds)n.hold=clamp(n.hold+dt*(s.flight.block&&!p.stun?1:-1.65),0,n.seconds);
    if(!n.inside||n.hold<n.seconds)return false;
    this.visited++;this.longest=Math.max(this.longest,s.t-this.onLeg);this.onLeg=s.t;
    n.done=s.t;this.nav=this.waypoints[this.visited];
    s.emit('linkUp',{pos:n.at.clone()});
    if(n.kind==='trail')p.sprint=1;
    if(!this.nav){this.routeTime=s.t-this.routeAt;p.guard=false;p.v.multiplyScalar(.47)}
    return !this.nav
 }
 warn(kind,from,to,r,delay,power,line=false){
    const t=this.s.t;
    this.hazards.push({kind,from:from.clone(),to:to.clone(),r,start:t,end:t+delay,power,line});
    if((this.alarmAt||0)<=t){this.alarmAt=t+.75;this.s.emit('bossStrike')}
 }
 volley(kind,from,r=6,spread=0,delay=1.55,power=390){
    const to=centerOf(this.p),a=heading(from,to);
    for(const i of spread?[-1,0,1]:[0]){
       const angle=a+i*spread;
       const hit=from.clone().add(V(Math.sin(angle)*300,0,Math.cos(angle)*300));
       this.warn(kind,from,hit,r,delay,power,true)
    }
 }
 impact(h){
    const p=this.p,s=this.s;
    let gap=distance(p.p,h.to);
    if(h.line){
       const d=h.to.clone().sub(h.from);d.y=0;
       const k=sat(p.p.clone().sub(h.from).dot(d)/d.lengthSq());
       gap=distance(p.p,h.from.clone().addScaledVector(d,k))
    }
    // A locked danger lane extends through all flight levels. The HUD and
    // the projected floor/rail use the same horizontal radius as this test.
    if(gap>h.r||p.inv||p.down||p.dash)return;
    this.impacts++;this.hitLog[h.kind]=(this.hitLog[h.kind]||0)+1;
    const difficulty=[.72,1,1.23,1.48][s.cfg.diff];
    const loss=Math.min(p.hp,Math.ceil(h.power*(p.guard?.23:1)*difficulty*(p.st.aptitude?.armor||1)*redArmorScale(p)));
    const raw=Math.min(p.hp,Math.ceil(h.power*difficulty));
    if(p.guard)p.defense.guards++;
    p.defense.saved+=Math.max(0,raw-loss);
    p.hp-=loss;p.received+=loss;p.flashTime=.15;
    s.emit('storyHit',{a:p,pos:centerOf(p),dir:h.to.clone().sub(h.from).normalize(),
       power:sat(loss/600)+.27,amount:loss,heavy:loss>=400,guard:!!p.guard});
    if(!p.hp){p.dead=true;p.deaths++;s.emit('fleetKill',{pos:centerOf(p),velocity:p.v.clone(),ship:false})}
 }
 // Track a patch of ground, not buttons or the player's current target.
 // The barrage commits to the old position. A lateral dash breaks the fix.
 counterBattery(){
    const {s,p}=this,rank=s.cfg.diff;
    if(!rank||this.restricted||p.down||this.done){
       this.tracking=null;return
    }
    const radius=[0,11,13,15][rank];
    if(!this.tracking||distance(p.p,this.tracking)>radius){
       this.tracking=p.p.clone();this.fixAt=s.t;this.salvoCount=0;return
    }
    if(p.stun||s.t-this.fixAt<[0,4.2,3.3,2.8][rank]||this.hazards.some(h=>!h.fired&&h.kind!=='solar'))return;
    const at=centerOf(p);
    this.warn('salvo',at.clone().add(V(this.salvoCount%2?-75:75,75,60)),at,radius,
       [0,1.85,1.55,1.35][rank],510+Math.min(3,this.salvoCount)*180);
    this.fixAt=s.t;this.salvoCount++
 }
 rain(kind,period=3,r=10,delay=1.43){
    const s=this.s;
    if(s.t<this.next)return;
    const q=centerOf(this.p);
    this.warn(kind,q.clone().add(V(kind==='torpedo'?84:16,kind==='torpedo'?-4:103,52)),q,r,delay,335);
    this.next=s.t+period
 }
 win(a,b,report,scene='signal',duration=1.5){
    if(this.scene||this.s.result)return;
    this.bonus=[a,b];this.report=report;
    this.scene={key:scene,duration,t:this.s.t,focus:centerOf(this.p).add(V(0,4,48)),origin:this.field?.origin};
    this.hazards=[];this.s.salvos=[];this.siege=false;this.field=this.nav=null;
    this.disarm();this.s.emit('resolved',{a:this.p,key:scene})
 }
 fail(text){if(!this.s.result)this.s.finish(false,text)}
 update(dt){
    const {s,p}=this;
    if(this.scene){
       if(s.t-this.scene.t>=this.scene.duration)s.finish(true,s.mission.success);
       return
    }
    if(this.siege)s.siege(dt);
    for(let i=this.hazards.length-1;i>=0;i--){
       const h=this.hazards[i];
       if(!h.fired&&s.t>=h.end){
          h.fired=true;this.impact(h);
          if(!h.line)s.emit('hullHit',{pos:h.to.clone()});
          else s.emit('broadside',{pos:h.from.clone()})
       }
       if(s.t>=h.end+.39)this.hazards.splice(i,1)
    }
    if(p.dead)return this.fail('机体被击破。'+missionTip(s.mission,s.cfg.diff));
    if(!s.base.hp)return this.fail((this.asset||'防线')+'失守。'+missionTip(s.mission,s.cfg.diff));
    if(!s.timeLeft)return this.fail('作战窗口关闭。'+missionTip(s.mission,s.cfg.diff));
    if(this.field)return stepField(this,dt);
    this.script.tick(this,dt);
    if(!s.result)this.counterBattery()
 }
}
