import {T,V,clamp,PI,rng} from './common.js';
import {physicsReady} from './rapier.js';
import {CEILING} from './layout.js';
import {Fleet,cruisers} from './fleet.js';
import {intercept,bankPass,crossfire} from './fleetIntercept.js';

export const GENERATOR=0,BATTERY=1,ENGINE=2,HULL=3,REACTOR=4,DOCK=5;
export const stationNames=['护盾发生器','主炮阵列','推进引擎','舰桥','反应堆','补给甲板'];
export const registry=['晨星','赤潮','猎户','黑曜','天琴','夜莺','矢车菊','渡鸦','极光','赤隼','苍狼','鹞鹰','弧光','弯刀','海风','长矛'];
// Local frames match the ship meshes and the boarding gantries (+Z bows).
export const anchors=[[0,7.38,44],[0,9.1,6],[0,2,-45.6],[0,15.6,-18.8],[18.9,10.1,-8],[18.9,6.5,10]];
const sizes=[3.6,4.2,5.8,4.2,3.7];
export const active=u=>u&&!u.dead&&u.hp>0;
export const at=(u,x,y,z)=>V(u.p.x+x*u.face*u.size,u.p.y+y*u.size,u.p.z+z*u.face*u.size);
export const center=b=>b.p.clone().add(V(0,4.1,0));
export const aboard=(a,u)=>a.deck===u.index&&a.latch>=1;
export function anchor(u,section){return at(u,...anchors[section])}
// Home X/Y/Z, hull scale and durability. The 100.5-unit hull spans
// 11–13 chassis heights, 14–15 for relays, and 24 for the flagship.
// Leave room for independent patrol excursions even with engines disabled.
const lanes=[
   [0,25,-250,1.92,16400], [42,16,-59,.88,4626], [-115,34,-101,1,5644],
   [205,44,-64,.96,5018], [-206,18,-124,.92,4860], [131,26,-228,1.2,6116],
   [-117,41,-264,1.12,5096], [224,23,-231,1.04,6428]
];
export function approach(p,u){
   const z=clamp((p.z-u.p.z)/u.size,-44,44)*u.size;
   const hull=Math.hypot(p.x-u.p.x,p.y+4.1-u.p.y,p.z-u.p.z-z)-11*u.size;
   // Include the protruding landing deck, not just the central keel.
   const deck=Math.hypot(p.x-u.p.x-18.9*u.face*u.size,p.y-u.p.y-6.5*u.size,
      Math.max(0,Math.abs(p.z-u.p.z-3*u.face*u.size)-18*u.size))-5*u.size;
   return Math.max(0,Math.min(hull,deck))
}
function hardpoint(u,section){
   const key=1+u.index*6+section;
   const source=u.ship?{port:key,shipId:u.index,section}:{fighterId:u.index};
   return {...source,key:-key,team:u.team,st:{name:u.ship?stationNames[section]:'量产机',moves:[u.ship?'舰炮':'量产机射击'],glow:u.color,ui:u.team?'#ff7867':'#55eaff'},
      p:V(),v:V(),kick:V(),yaw:u.team?PI:0,hp:1,max:1,dead:false,brace:1,airborne:true,
      dealt:0,gauge:0,kills:0,highCombo:0,shots:0,hit:0,weaponDamage:Object.create(null)}
}
function syncShip(u){
   const {ports}=u;
   for(let j=0;j<ports.length;j++){
      const b=ports[j],[x,y,z]=anchors[j];
      b.p.set(u.p.x+x*u.face*u.size,u.p.y+y*u.size-4.1,u.p.z+z*u.face*u.size);
      b.v.copy(u.v);b.team=u.team;b.st.glow=u.color;b.st.ui=u.team?'#ff7867':'#55eaff';
      if(j===HULL||j===DOCK){b.max=u.max;b.hp=u.hp}
      b.dead=!!(u.dead||b.hp<=0);
   }
}
export const nextPort=u=>u.ports[GENERATOR].hp>0?u.ports[GENERATOR]:u.ports[HULL];
export const gunsReady=u=>active(u)&&u.ports[BATTERY].hp>0;
const forward=V(0,0,1);
function sweepSphere(start,end,x,y,z,rx,ry,rz){
   const dx=(end.x-start.x)/rx,dy=(end.y-start.y)/ry,dz=(end.z-start.z)/rz;
   const ox=(start.x-x)/rx,oy=(start.y-y)/ry,oz=(start.z-z)/rz;
   const a=dx*dx+dy*dy+dz*dz,b=ox*dx+oy*dy+oz*dz,c=ox*ox+oy*oy+oz*oz-1;
   if(c<=0)return 0;
   if(b>=0||a===0||b*b<a*c)return Infinity;
   const t=(-b-Math.sqrt(b*b-a*c))/a;
   return t<=1?t:Infinity
}
// One set of contours for pilots and projectiles. Starboard (+X) holds
// the narrow boarding deck. Flagships carry a port hangar and two aft fins.
const hulls=[[0,0,-21,18,8,26],[0,0,9,10,6.1,34],[0,0,34,5.7,4.35,17],
   [18.9,4.63,3,6.55,1.89,21],[0,10,-20,6.7,5.9,9.3]];
const flagHulls=[...hulls,[-17.5,2.93,6,6.3,5,21],[-10,14,-32,3,8,8],[10,14,-32,3,8,8]];
// Unit sphere in the anisotropically scaled ship frame. The gradient of
// the ellipsoid (not its radius) is the slide normal in world coordinates.
const q=new T.Quaternion(),origin=V();
let half;
physicsReady(api=>{half=new api.Ball(.5)});
export function avoidHull(a,u,prev=a.p,dt=0){
   const p=a.p,s=u.size;
   const reachX=26*s+4,reachZ=56*s+4;
   if(Math.min(p.z,prev.z)>u.p.z+reachZ||Math.max(p.z,prev.z)<u.p.z-reachZ||
      Math.min(p.x,prev.x)>u.p.x+reachX||Math.max(p.x,prev.x)<u.p.x-reachX)return;
   const t0=prev.clone().sub(u.p),end=p.clone().sub(u.p).addScaledVector(u.v,-dt);
   t0.y+=4.1;end.y+=4.1;
   const shape=u.flag?flagHulls:hulls;
   for(let pass=0;pass<4;pass++){
      let time=1,n=null,out=null;
      for(const [ox,oy,oz,w,h,l] of shape){
         const rx=w*s+2.2,ry=h*s+4.5,rz=l*s+2.3,cx=ox*s*u.face,cy=oy*s,cz=oz*s*u.face;
         if(Math.min(t0.x,end.x)>cx+rx||Math.max(t0.x,end.x)<cx-rx||
            Math.min(t0.y,end.y)>cy+ry||Math.max(t0.y,end.y)<cy-ry||
            Math.min(t0.z,end.z)>cz+rz||Math.max(t0.z,end.z)<cz-rz)continue;
         const pos=V((t0.x-cx)/rx,(t0.y-cy)/ry,(t0.z-cz)/rz);
         const d=pos.length();
         if(d<1){
            if(d<1e-5)pos.set(0,1,0);else pos.multiplyScalar(1/d);
            // At a low keel or high mast there may be no vertical escape.
            // Resolve the remaining depth on the arena boundary ellipse.
            const floor=4.1-u.p.y-u.v.y*dt+.01;
            const y=clamp(pos.y,(floor-cy)/ry,(floor+CEILING-.02-cy)/ry);
            if(y!==pos.y){
               const radius=Math.sqrt(Math.max(0,1-y*y)),angle=Math.atan2(pos.x,pos.z);
               pos.set(radius*Math.sin(angle),y,radius*Math.cos(angle))
            }
            out=V(cx+pos.x*rx,cy+pos.y*ry,cz+pos.z*rz);time=0
         }else{
            const motion=V((end.x-t0.x)/rx,(end.y-t0.y)/ry,(end.z-t0.z)/rz);
            if(pos.dot(motion)>=0)continue;
            const hit=half.castShape(pos,q,motion,half,origin,q,origin,0,time,true);
            if(!hit)continue;
            time=hit.time_of_impact;pos.addScaledVector(motion,time)
         }
         n=V(pos.x/rx,pos.y/ry,pos.z/rz).normalize();
         if(out)break
      }
      if(!n)break;
      const rest=end.clone().sub(t0).multiplyScalar(1-time);
      if(out)t0.copy(out);else t0.lerp(end,time);
      t0.addScaledVector(n,.004);
      end.copy(t0).add(rest).addScaledVector(n,-Math.min(0,rest.dot(n)));
      a.v.addScaledVector(n,-Math.min(0,a.v.dot(n)-u.v.dot(n)));
      a.kick.addScaledVector(n,-Math.min(0,a.kick.dot(n)));
      p.copy(end).add(u.p).addScaledVector(u.v,dt);p.y-=4.1
   }
}
// Validate the magnetic approach once in deck coordinates. Both endpoints
// are foot positions in metres, relative to the parent ship.
export function clearDeck(u,from,end){
   const s=u.size;
   for(const [x,y,z,w,h,l] of u.flag?flagHulls:hulls){
      if(sweepSphere(from,end,x*s*u.face,y*s-4.1,z*s*u.face,w*s+2.17,h*s+4.47,l*s+2.27)<=1)return false
   }
   return true
}
// Bend each formation's patrol above or below nearby hulls. Keep the
// derivative so a turn, the engines and the gun lead all follow the same arc.
// The entire wing keeps one high or low lane through overlapping hulls.
function deconflict(q,ships){
   for(const u of ships){
      if(u.wreck>=4)continue;
      const s=u.size,dx=q.p.x-u.p.x,dz=q.p.z-u.p.z;
      const rx=56*s+42,rz=100*s+42;
      if(Math.abs(dx)>=rx||Math.abs(dz)>=rz)continue;
      const d=dx*dx/(rx*rx)+dz*dz/(rz*rz);
      if(d>=1)continue;
      const sign=q.alt>=30?1:-1;
      const gap=u.p.y+sign*((sign<0?12:u.flag?25.5:20)*s+4.5)-q.p.y;
      if(gap*sign<=0)continue;
      const f=clamp((1-d)/.73,0,1),k=f*f*(3-2*f);
      const rate=-2*(dx*(q.v.x-u.v.x)/(rx*rx)+dz*(q.v.z-u.v.z)/(rz*rz))/.73;
      const fade=u.wreck>2?(4-u.wreck)*.5:1;
      q.p.y+=k*gap*fade;
      q.v.y+=(k*(u.v.y-q.v.y)+6*f*(1-f)*rate*gap)*fade-(fade<1?.5*k*gap:0)
   }
}
export class WarFleet extends Fleet{
 constructor(seed){
    super(seed);
    this.armada=true;this.rand=rng(seed^0x8d51);this.ports=[];
    this.ships=this.units.slice(0,cruisers);this.destroyed=[0,0];this.losses=[0,0];
    for(const u of this.ships){
       const i=u.index,k=i>>1,[x,y,z,size,hp]=lanes[k];
       const flag=k===0,face=u.side?-1:1;
       Object.assign(u,{flag,relay:k===5||k===6,face,home:V(x*face,y,z*face),size,progress:0,roll:0,heading:forward.clone().multiplyScalar(face),
         hp,salvo:0,aiClock:0,shock:0,fire:0,name:registry[i],cool:1.5+k*.43});
       u.max=u.hp;
       u.ports=anchors.map((_,j)=>{
          const b=hardpoint(u,j);
          if(j===REACTOR)b.meleeRadius=sizes[j]*size;
          b.hp=b.max=(flag?[5500,1920,1520,u.hp,3910,1]:[480,500,440,u.hp,690,1])[j];
          this.ports.push(b);return b
       })
    }
    this.fighters=this.units.slice(cruisers);
    for(const u of this.fighters)u.gun=hardpoint(u,0);
    this.advance(0)
 }
 advance(t){
    super.advance(t);
    if(!this.ships)return;
    for(const u of this.ships){
       const k=u.index>>1,f=u.face,m=u.progress;
       const orbit=k===0?15:k<4?18:12,angle=m*.081+k*1.81;
       const speed=u.ports[ENGINE].hp&&!u.dead?1:0;
       u.p.copy(u.home);u.p.x+=f*Math.sin(angle)*orbit;
       u.p.y+=Math.sin(m*.11+k)*3;
       u.p.z+=f*Math.sin(m*.092+k)*((k===0)?9:k<4?24:16);
       u.v.set(f*.081*Math.cos(angle)*orbit,.33*Math.cos(m*.11+k),f*.092*Math.cos(m*.092+k)*(k===0?9:k<4?24:16)).multiplyScalar(speed);
       syncShip(u)
    }
    for(const u of this.fighters){
       if(u.run)bankPass(u,t);
       deconflict(u,this.ships);
       const a=u.gun;
       a.p.copy(u.p);a.p.y-=4.1;a.v.copy(u.v);a.team=u.team;a.st.glow=u.color;
       a.st.ui=u.team?'#ff7867':'#55eaff'
    }
 }
 links(team){return this.ships.filter(u=>u.team===team&&u.relay&&active(u)&&u.ports[GENERATOR].hp>0)}
 flag(team){return this.ships.find(u=>u.flag&&u.team===team)}
 count(team){return this.ships.reduce((n,u)=>n+Number(u.team===team&&active(u)),0)}
 // Count surviving hulls in this perspective. Disabled generators,
 // downed fighters and wrecks are independent of flagship immunity.
 guards(u){
    if(!u?.flag)return 0;
    let n=0;
    for(const q of this.ships)if(!q.flag&&q.team===u.team&&active(q))n++;
    return n
 }
 snapshot(){
    const data=super.snapshot();
    data.armada=this.ships.map(u=>[u.progress,...u.ports.map(b=>b.hp).slice(0,5),u.salvo,u.shock,u.wreck||0]);
    data.losses=[...this.losses];data.destroyed=[...this.destroyed];
    data.alerts=this.rounds.map(r=>r.pilot?.key||0);
    data.runs=this.fighters.filter(u=>u.run).map(u=>[u.index,u.run.key,u.run.start,...u.run.offset.toArray()]);
    data.locks=this.units.filter(u=>u.aim?.st&&!u.aim.port).map(u=>[u.index,u.aim.key]);
    return data
 }
 receive(frame,team,actors){
    // Keep port identities stable for shot targets and active melee strings.
    if(this.seed!==frame.seed){
       this.seed=frame.seed;
       const units=new Fleet(this.seed).units;
       for(const u of this.units)if(!u.ship)u.size=units[u.index].size
    }
    for(const u of this.fighters)u.run=null;
    for(const [i,key,start,x,y,z] of frame.runs||[])this.units[i].run={key,start,offset:V(x,y,z)};
    super.receive(frame,team);
    if(actors)for(const [i,key] of frame.locks||[])this.units[i].aim=actors[key-1];
    this.losses=[frame.losses[team],frame.losses[1-team]];this.destroyed=[frame.destroyed[team],frame.destroyed[1-team]];
    frame.armada.forEach(([t,g,b,e,h,r,salvo,shock,wreck],i)=>{
       const u=this.ships[i];u.progress=t;u.salvo=salvo;u.shock=shock;u.wreck=wreck;
       for(const [j,hp] of [g,b,e,h,r].entries())u.ports[j].hp=hp
    });
    for(let i=0;i<this.rounds.length;i++)this.rounds[i].threat=frame.alerts[i];
    this.advance(frame.time)
 }
 interpolate(dt){
    const delta=Math.min(dt,this.serverTime+.05-this.time);
    if(delta>0)for(const u of this.ships)if(active(u)&&u.ports[ENGINE].hp)u.progress+=delta;
    super.interpolate(dt)
 }
 collide(from,to,team,r,hit){
    let {t,target,cover}=hit;
    for(const u of this.ships){
       if(!active(u)||u.team===team)continue;
       const s=u.size;
       if(u.p.x<Math.min(from.x,to.x)-26*s-r||u.p.x>Math.max(from.x,to.x)+26*s+r||
          u.p.z<Math.min(from.z,to.z)-53*s-r||u.p.z>Math.max(from.z,to.z)+53*s+r)continue;
       for(const [x,y,z,w,h,l] of u.flag?flagHulls:hulls){
          const q=sweepSphere(from,to,u.p.x+x*s*u.face,u.p.y+y*s,u.p.z+z*s*u.face,w*s+r,h*s+r,l*s+r);
          if(q<t){t=q;target=u.ports[HULL];cover=null}
       }
       for(const b of u.ports){
          if(b.section===DOCK||!active(b)||b.section===REACTOR&&!u.open)continue;
          const radius=sizes[b.section]*s+r;
          const q=sweepSphere(from,to,b.p.x,b.p.y+4.1,b.p.z,radius,radius,radius);
          if(q<t){t=q;target=b;cover=null}
       }
    }
    if(t===hit.t)return hit;
    return {t,target,cover,point:from.clone().lerp(to,t)}
 }

 strike(sim,b,power,pos,by=null,kind='naval'){
    const u=this.ships[b.shipId];
    if(!active(u)||by?.team===u.team||!(power>0))return 0;
    if(this.guards(u)){u.shock=.34;return 0}
    const g=u.ports[GENERATOR];
    const original=u.hp+g.hp;
    // Shields absorb a single damage budget. A precise hit on the external pin
    // accelerates collapse but cannot multiply the overrun into the hull.
    let n=Math.ceil(power),part=-1;
    if(g.hp){
       const factor=b===g?1.45:1,loss=Math.min(g.hp,Math.round(n*factor));
       g.hp-=loss;n=g.hp?0:Math.max(0,n-Math.ceil(loss/factor));u.shock=.34;
       if(!g.hp)part=GENERATOR
    }
    if(n){
       const core=b.section===REACTOR&&u.open;
       if(b.hp&&(b.section===ENGINE||b.section===BATTERY||core)){
          b.hp=Math.max(0,b.hp-n);
          if(!b.hp)part=b.section
       }
       u.hp=part===REACTOR?0:Math.max(0,u.hp-n);
    }
    const damage=original-u.hp-g.hp;
    u.flash=.17;
    if(part>=0){
       if(by)by.disabled++;
       sim.emit('systemDown',{a:by,voice:kind,ship:u.index,section:part,pos:anchor(u,part)})
    }
    if(!u.hp){
       u.dead=1;u.wreck=.001;u.aim=null;u.fire=0;
       this.destroyed[1-u.team]++;
       if(by)by.sunk++;
       sim.emit('sunk',{a:by,voice:kind,ship:u.index,pos:u.p.clone(),core:part===REACTOR});
       const flag=this.flag(u.team);
       if(!u.flag&&!this.guards(flag))sim.emit('flagExposed',{ship:flag.index,pos:anchor(flag,GENERATOR)})
    }
    syncShip(u);
    if(by&&damage){
       const h=by.act,cut=kind==='slash'||kind==='thrust';
       sim.emit('navalHit',{a:by,b,pos:pos.clone(),amount:damage,kind,screen:!!u.shock,
          ...(cut?{over:!!h?.over,dir:b.p.clone().sub(by.p).normalize(),sweep:h?.step%2?-1:1,stage:h?.step||0,
              finish:!!h?.heavy,heavy:!!h?.heavy,pause:h?.pause||.05,style:h?.style,
              guard:!!u.shock,power:u.shock?.36:h?.heavy?1.51:1.02}:null)});
       if(part===REACTOR)by.breaches++
    }else if(!by)sim.emit('hullHit',{pos:pos.clone()});
    return damage
 }
 launch(sim,u,target,assist=null){
    if(!active(u)||!active(target)||u.team===target.team||u.ship&&!gunsReady(u))return;
    let pilot=target.st&&!target.port?target:null;
    const point=target.st?center(target):target.p.clone();
    const from=u.ship?at(u,0,9.2,24):u.p.clone();
    if(!u.ship)from.addScaledVector(point.clone().sub(from).normalize(),2.86);
    const dir=point.clone().sub(from);
    let travel=clamp(dir.length()/(u.ship?246:156),pilot?(u.ship?.66:.38):.096,1.73);
    const to=point.addScaledVector(target.v,travel*(pilot?(u.ship?.48:.73):1));
    const miss=!pilot&&!assist&&this.rand()<(u.ship?.105:.65);
    if(miss)to.y+=this.rand()<.5?13:-13;
    if(pilot){
       const wall=this.collide(from,to,u.team,.18,{t:Infinity});
       if(wall.target){
          target=wall.target;pilot=null;to.copy(wall.point);
          travel=Math.max(.096,travel*wall.t)
       }
    }
    const capital=target.port||target.ship;
    const side=V(-dir.z,0,dir.x).normalize();
    this.rounds.push({from,to,travel,side,age:0,source:u,target,capital,pilot,threat:pilot?.key,miss,assist,armed:!sim.cd});
    u.lastAim=to.clone();u.fire=.21;
    if(u.ship)sim.emit('broadside',{pos:from,assist:!!assist})
 }
 request(sim,a){
    const u=this.flag(a.team),b=a.target;
    if(!active(b)||b.team===a.team||u.salvo>0||!gunsReady(u))return;
    if(b.port&&this.guards(this.ships[b.shipId]))return;
    u.salvo=22;
    for(const delay of [0,.34,.68])sim.schedule(delay,()=>this.launch(sim,u,b,a));
    sim.emit('order',{a,name:'旗舰齐射  /  三轮集火',pos:center(b)})
 }
 choose(sim,u){
    if(u.ship&&!gunsReady(u))return null;
    if(!u.ship){
       const pilot=intercept(this,sim,u);
       if(pilot)return pilot
    }else if(!sim.cd){
       let nearest=null,range=u.flag?118:84;
       for(const a of sim.actors)if(active(a)&&a.team!==u.team){
          const d=u.p.distanceTo(a.p);
          if(d<range){nearest=a;range=d}
       }
       if(nearest&&this.rand()<(u.flag?.75:.42))return nearest;
    }
    const siege=!u.ship&&u.wing%4>=2&&this.rand()<.44;
    let target=null,score=Infinity;
    for(const q of this.units){
       if(q.dead||q.team===u.team||q.ship!==(u.ship||siege))continue;
       if(this.guards(q))continue;
       const d=q.p.distanceToSquared(u.p);
       const rank=d*(.62+this.rand())*(q.flag?(u.flag?.54:1.04):1);
       if(rank<score&&d>64){score=rank;target=q}
    }
    return target
 }
 hitPilot(sim,r,q,pos){
    const {source:u,assist}=r;
    const a=assist||(u.ship?u.ports[BATTERY]:u.gun);
    const power=assist?210:u.flag?142:u.ship?112:46;
    sim.damage(a,q,power,assist?'fireSupport':u.ship?'naval':'escort',pos,false,r.to.clone().sub(r.from))
 }
 // Light units have no lock slot. Catch them in the same volume as a
 // pilot, without letting a sweeping attack cut through the defending hull.
 sweepArc(sim,a,origin,forward,radius,arc){
    for(const q of this.fighters){
       if(q.dead||q.team===a.team||q.p.distanceToSquared(origin)>radius*radius)continue;
       if(q.p.clone().sub(origin).normalize().dot(forward)<arc)continue;
       if(!this.collide(origin,q.p,a.team,.08,{t:Infinity}).target)this.hit(sim,q,a)
    }
 }
 resolve(sim,r){
    const {target:q,to,source:u,pilot,assist}=r;
    if(r.miss)return;
    if(pilot){
       if(!active(q)||center(q).distanceTo(to)>(assist?14:u.ship?9.8:3.2)){sim.emit('hullHit',{pos:to});return}
       // A moving ship may have entered the line after the shot was fired.
       const wall=this.collide(r.from,center(q),u.team,.18,{t:Infinity});
       if(wall.target){sim.emit('hullHit',{pos:wall.point});return}
       this.hitPilot(sim,r,q,to)
    }else if(r.capital){
       const ship=q.port?this.ships[q.shipId]:q;
       if(!active(ship))return;
       if(assist){
          const b=active(q)?q:ship.ports[HULL];
          sim.damage(assist,b,344,'fireSupport',to)
       }else this.strike(sim,ship.ports[HULL],u.ship?u.flag?151:92:9,to);
    }else if(active(q)&&q.p.distanceToSquared(to)<26)this.hit(sim,q,null)
 }
 hit(sim,q,by){
    if(q.ship)return;
    super.hit(sim,q,by);
    if(q.dead){
       q.run=q.aim=null;
       this.losses[q.team]++
    }
 }
 step(sim,dt){
    this.time+=dt;
    for(const u of this.ships){
       if(!u.dead&&u.ports[ENGINE].hp)u.progress+=dt;
       if(u.wreck)u.wreck+=dt;
       u.open=!this.guards(u)&&sim.actors.some(a=>active(a)&&aboard(a,u));
       u.salvo=Math.max(0,u.salvo-dt);u.shock=Math.max(0,u.shock-dt)
    }
    this.advance(this.time);
    for(const u of this.units){
       u.flash=Math.max(0,u.flash-dt);u.fire=Math.max(0,u.fire-dt);
       if(u.dead){
          if(!u.ship&&active(this.flag(u.team))){
             u.dead=Math.max(0,u.dead-dt);
             if(!u.dead){u.hp=1;u.cool=.51;u.flash=.14}
          }
          continue
       }
       if(u.ship&&!gunsReady(u)){u.aim=null;continue}
       u.cool-=dt;
       if(u.cool>.65)continue;
       if(!active(u.aim))u.aim=this.choose(sim,u);
       if(u.cool>0)continue;
       u.cool=u.ship?3.25+this.rand()*1.7:1.61+this.rand()*2.34;
       const target=u.aim;u.aim=null;
       if(target&&(!sim.cd||!u.ship&&!target.ship&&!target.st))this.launch(sim,u,target)
    }
    for(let i=this.rounds.length-1;i>=0;i--){
       const r=this.rounds[i];
       if(!sim.cd&&r.armed&&crossfire(this,sim,r,r.age+dt)){
          this.rounds.splice(i,1);continue
       }
       r.age+=dt;
       if(r.age<r.travel)continue;
       this.rounds.splice(i,1);
       if(!sim.cd)this.resolve(sim,r)
    }
 }
}
