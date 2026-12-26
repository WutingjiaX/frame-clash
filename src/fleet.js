import {V,TAU,rng} from './common.js';

// The fleet has its own clock and random stream. It never enters duel targeting or reserve counts.
export const escorts=72, cruisers=16;
const ms=t=>Math.round(t*1000);
const coords=v=>v.toArray().map(n=>Math.round(n*1000)/1000);
const hue=[0x39cfff,0xff335d];
export class Fleet{
 constructor(seed){
    this.seed=seed;this.rand=rng(seed^0x4754);this.units=[];this.rounds=[];this.time=0;this.tally=0;
    for(let i=0;i<cruisers;i++){
       const team=i%2,ring=i>>3;
       const phase=(i%8-.5)*TAU/8+ring*.37;
       this.add({ship:true,team,phase,orbit:ring?365:218,alt:35+(team?-1:1)*(ring?74:22)+14*Math.sin(i*6.1),
          speed:(team?-1:1)*(ring?.022:.037),size:ring?.81:1,roll:(team?-.13:.13),cool:.14+(i*1.173)%2.8})
    }
    for(let i=0;i<escorts;i++){
       const wing=Math.floor(i/3),team=wing%2,j=i%3;
       const inner=wing<8,angle=(wing%8+.34)*TAU/8;
       const radius=inner?56+wing%3*17:wing<16?126:187;
       this.add({ship:false,team,wing,j,orbit:radius,phase:angle,alt:36+Math.sin(wing*4.32)*(inner?13:47),
         speed:(team?-1:1)*(inner?.38:.19),size:.94+this.rand()*.21,roll:0,cool:.04+this.rand()*2.4})
    }
    this.advance(0);
 }
 add(props){
    this.units.push({...props,index:this.units.length,side:props.team,p:V(),v:V(),hp:props.ship?7:1,dead:0,flash:0,fire:0,color:hue[props.team]})
 }
 // The server owns hits and respawns. Rebuild orbital positions from time instead
 // of serializing 88 transforms and the cyclic references between targeting units.
 snapshot(){
    const hp=[],effects=[];
    for(const u of this.units){
       hp.push(u.dead?0:u.hp);
       if(!u.dead&&(u.fire||u.flash||u.aim||u.ship&&u.lastAim)){
          const last=(u.ship||u.fire)&&u.lastAim;
          effects.push([u.index,ms(u.flash),ms(u.fire),u.aim?.index??-1,u.aim?ms(u.cool):0,
             ...(last?coords(last):[])])
       }
    }
    const rounds=this.rounds.map(r=>[r.source.index,ms(r.age),ms(r.travel),
       ...coords(r.from),...coords(r.to),...(r.source.ship?coords(r.side):[])]);
    return {seed:this.seed,time:this.time,hp,effects,rounds}
 }
 receive(frame,team){
    if(this.seed!==frame.seed)Object.assign(this,new Fleet(frame.seed));
    this.time=this.serverTime=frame.time;
    for(const u of this.units){
       u.team=u.side^team;
       u.color=hue[u.team];u.hp=frame.hp[u.index];u.dead=!u.hp;
       u.aim=u.lastAim=null;u.flash=u.fire=u.cool=0
    }
    for(const [i,flash,fire,aim,cool,x,y,z] of frame.effects){
       const u=this.units[i];u.flash=flash/1000;u.fire=fire/1000;u.cool=cool/1000;
       u.aim=this.units[aim]||null;
       if(x!==undefined)u.lastAim=V(x,y,z)
    }
    this.rounds=frame.rounds.map(([i,age,travel,x,y,z,tx,ty,tz,sx,sy,sz])=>({
       source:this.units[i],age:age/1000,travel:Math.max(.001,travel/1000),
       from:V(x,y,z),to:V(tx,ty,tz),side:V(sx,sy,sz)
    }));
    this.advance(this.time)
 }
 interpolate(dt){
    // Stop predicting on a stalled connection. Never run local weapon or hit logic.
    const delta=Math.min(dt,this.serverTime+.05-this.time);
    if(!(delta>0))return;
    this.time+=delta;this.advance(this.time);
    for(const r of this.rounds)r.age=Math.min(r.travel,r.age+delta)
 }
 advance(t){
    for(const u of this.units){
       const f=u.phase+u.speed*t;
       if(u.ship){
          const x=Math.sin(f),z=Math.cos(f);
          u.p.set(x*u.orbit,u.alt+Math.sin(f*2)*21,z*u.orbit);
          u.v.set(z*u.orbit,42*Math.cos(2*f),-x*u.orbit).multiplyScalar(u.speed);
       }else{
          // Eccentric patrols intersect at different heights. Wingmen bank into the same turn.
          const th=f-u.j*.126,tilt=u.wing*2.398;
          const a=u.orbit+u.j*4,b=u.orbit*(u.wing<8?.39:.84);
          const x=a*Math.cos(th),z=b*Math.sin(th)+u.j*4;
          u.p.set(x,u.alt+Math.sin(th*2+tilt)*10+u.j*3,z).applyAxisAngle(axis,tilt);
          u.v.set(-a*Math.sin(th),20*Math.cos(th*2+tilt),b*Math.cos(th)).multiplyScalar(u.speed).applyAxisAngle(axis,tilt);
          u.roll=.31*Math.sin(th*2)+Math.sign(u.speed)*.24
       }
    }
 }
 step(sim,dt){
    this.time+=dt;this.advance(this.time);
    for(const u of this.units){
       u.flash=Math.max(0,u.flash-dt);u.fire=Math.max(0,u.fire-dt);
       if(u.dead){
          u.dead=Math.max(0,u.dead-dt);
          if(!u.dead){u.hp=u.ship?7:1;u.cool=.37;u.flash=.14}
          continue
       }
       u.cool-=dt;
       if(u.cool>.54)continue;
       if(!u.aim||u.aim.dead){
         let target=null,score=Infinity;
         for(const q of this.units){
            if(q.dead||q.team===u.team||q.ship!==u.ship)continue;
            const d=q.p.distanceToSquared(u.p);
            const priority=d*(.55+this.rand())*(1+(q.v.dot(u.v)>0?.6:0));
            if(priority<score&&d>64){score=priority;target=q}
         }
         u.aim=target
       }
       if(u.cool>0)continue;
       u.cool=u.ship?2.4+this.rand()*2.6:1.55+this.rand()*2.28;
       const target=u.aim;u.aim=null;
       if(!target)continue;
       u.lastAim=target.p.clone();
       const dir=u.v.clone().normalize(),from=u.p.clone().addScaledVector(dir,u.ship?16*u.size:2.2);
       from.y+=u.ship?7.8*u.size:0;
       if(!u.ship)from.copy(u.p).addScaledVector(target.p.clone().sub(u.p).normalize(),2.86);
       const travel=Math.min(1.38,from.distanceTo(target.p)/(u.ship?315:156));
       const to=target.p.clone().addScaledVector(target.v,travel);
       const miss=this.rand()<(u.ship?.21:.63);
       if(miss)to.y+=this.rand()<.5?12:-12;
       const side=dir.cross(axis).normalize();
       this.rounds.push({from,to,side,travel,age:0,source:u,target,miss});
       u.fire=.21;
       if(u.ship)sim.emit('broadside',{pos:from})
    }
    for(let i=this.rounds.length-1;i>=0;i--){
       const r=this.rounds[i];r.age+=dt;
       if(r.age<r.travel)continue;
       this.rounds.splice(i,1);
       const q=r.target;
       if(!q.dead&&!r.miss&&q.p.distanceToSquared(r.to)<(q.ship?700:26))this.hit(sim,q,null)
    }
 }
 hit(sim,q,by){
    q.flash=.18;
    if(--q.hp>0){sim.emit('hullHit',{pos:q.p.clone().addScaledVector(q.v.clone().normalize(),this.rand()*36-18)});return}
    q.dead=q.ship?9:3+this.rand()*3;
    if(by?.isPlayer){
       by.escortKills=(by.escortKills||0)+1;
       if(by===sim.player)this.tally=by.escortKills;
       by.gauge=Math.min(100,by.gauge+3)
    }
    sim.emit('fleetKill',{a:by,pos:q.p.clone(),velocity:q.v.clone(),ship:q.ship})
 }
 // Swept contact: equipment can destroy light units without stealing a shot from the locked opponent.
 sweep(sim,a,from,to,r){
    const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z,d=x*x+y*y+z*z;
    for(let i=cruisers;i<this.units.length;i++){
       const q=this.units[i];if(q.dead||q.team===a.team)continue;
       const dx=q.p.x-from.x,dy=q.p.y-from.y,dz=q.p.z-from.z;
       const u=d?Math.min(1,Math.max(0,(dx*x+dy*y+dz*z)/d)):0;
       if((dx-u*x)**2+(dy-u*y)**2+(dz-u*z)**2<(r+2.47)**2)this.hit(sim,q,a)
    }
 }
}
const axis=V(0,1,0);
