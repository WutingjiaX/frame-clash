import {V,clamp,damp,lerp,sat,smoothstep,wrap} from './common.js';
import {centerOf,right} from './battle.js';

// A single simulation for the browser and the account verifier. Coordinates
// are metres in the battle frame. Only the artwork uses cosmetic randomness.
const alive=a=>a&&!a.dead&&a.hp>0;
const yaw=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=(p,max)=>({p,max,hp:max,flash:0});
const names=['先锋机','突击机','后卫机'];
export const interceptionRange=32;
export const scanRadius=38;

function obstacles(id){
 // Keep the high-speed route through the centre clear. The two flanks have
 // different cover on each front. Their Blender models use these same bounds.
 const items=[];
 const put=(x,z,w,d,h,kind,hp)=>items.push({id:items.length,x,z,w,d,h,kind,hp,
    alive:true,breakable:hp>0,left:x-w/2,right:x+w/2,near:z-d/2,far:z+d/2});
 for(const sign of [-1,1]){
    if(id==='medea'){
       put(sign*59,sign*35,23,18,12,0,0);
       put(sign*78,-sign*49,16,15,17,0,0);
       put(sign*22,-sign*12,13,7,5,1,230)
    }else if(id==='trinity'){
       put(sign*89,sign*54,15,19,11,0,0);
       put(sign*79,-sign*58,15,14,8,0,0)
    }else{
       put(sign*66,sign*36,21,15,13,0,0);
       put(sign*35,-sign*15,12,8,4,1,225);
       put(sign*79,-sign*48,16,13,10,0,0)
    }
 }
 return items
}
function release(a){
 a.act=a.down=a.contactInput=null;a.guard=a.sprinting=false;a.kick.setScalar(0);
 for(const k of ['stun','hitStop','launch','fall','dash','retreat','meleeBuf','chain','guardBuffer','pressure','inv','aim','recovery','broken','tech','guardLock'])a[k]=0
}
function setMoving(a,pos,dt){
 const v=pos.clone().sub(a.p).multiplyScalar(1/dt);
 a.v.copy(v);a.p.copy(pos);a.speed=Math.hypot(v.x,v.z);
 a.ground=0;a.alt=pos.y;a.airborne=a.alt>.04;
 a.strafe=0;a.forward=sat(a.speed/a.st.speed);
 a.flashTime=Math.max(0,a.flashTime-dt);a.flash=sat(a.flashTime/.11);
 a.recoilTime=Math.max(0,a.recoilTime-dt);a.recoil=sat(a.recoilTime/.17)
}

export class Odessa{
 constructor(s){
    this.id=s.mission.id;s.cover=obstacles(this.id);
    this.convoy=this.id==='medea';this.trio=this.id==='trinity';this.final=this.id==='odessa-final';
    this.asset=this.convoy?'运输队':this.trio?'白色基地':'移动指挥部';
    s.base=point(V(0,9,-91),this.trio?3000:3900);
    this.strikes=0;this.evaded=0;this.round=0;
    if(this.convoy){
       this.planes=[-1,0,1].map((k,i)=>({...point(V(28*k,26+4*i,79+13*Math.abs(k)),1180),index:i}));
       this.progress=0;this.integrity(s);this.supports=0;
       for(let i=0;i<3;i++){
          const a=s.enemy(i===1?2:0,'飞行踏板突击机',[-44,8,47][i],[42,26,51][i],[26,28,31][i],1210);
          a.platform=true;a.sortie=i;a.attackAt=3.5+i*2.06;a.badge='空'
       }
       s.setStage('ambush','米迪亚编队发出求救信号。按 Tab 锁定即将开火的敌机！')
    }else if(this.trio){
       this.wing=[0,1,2].map(i=>this.pilot(s,i,(i-1)*19,29+i*17,[3710,3420,3340][i]));
       this.form(s)
    }else{
       this.scout=V(-7,14,9);this.trace=0;this.scanned=false;this.locked=false;
       s.player.p.z=-71;
       s.setStage('trace','发现从敌矿区起飞的联邦机。按住 W 跟上，进入 38 米内截获通信。')
    }
 }
 pilot(s,i,x,z,hp){
    const b=s.enemy([1,2,0][i],names[i],x,z,0,hp);
    b.badge=['Ⅰ','Ⅱ','Ⅲ'][i];b.elite=i+1;b.ace=i===1;
    return b
 }
 get count(){return this.planes?.filter(alive).length||0}
 integrity(s){
    if(!this.convoy)return;
    s.base.hp=this.planes.reduce((n,b)=>n+b.hp,0);
    s.base.max=this.planes.reduce((n,b)=>n+b.max,0);
    s.base.p.copy((this.planes.find(alive)||this.planes[1]).p)
 }
 aim(s,b){
    if(!this.convoy)return s.base;
    const live=this.planes.filter(alive);
    return live.length?live[(b.sortie+this.supports++)%live.length]:s.base
 }
 checks(s){
    if(this.convoy)return [this.count===3,s.base.hp>=s.base.max*.8];
    if(this.trio)return [!this.strikes,s.t<=60];
    return [this.scanned,this.margin>=6]
 }
 summary(){
    if(this.convoy)return '运输机抵达 '+(this.progress>=1?this.count:0)+' / 3';
    if(this.trio)return '避开突击 '+this.evaded+' 次　 /　 被命中 '+this.strikes+' 次';
    return (this.scanned?'通信已截获':'未截获通信')+(this.cut?'　 /　 提前 '+this.margin.toFixed(1)+' 秒截断':'')
 }
 // The skiff follows a curved pass above the transports. Damaged machines
 // fall off and use the ordinary ground AI with their remaining hit points.
 fly(s,b,dt){
    const j=b.sortie,t=s.t;
    if(b.hp<b.max*.62||t>18.5+j*2.41){
       b.platform=false;b.v.y=-8;b.stun=.21;b.airborne=true;
       s.emit('fleetKill',{pos:b.p.clone(),velocity:b.v.clone(),ship:false});
       return false
    }
    const x=b.anchor.x+Math.cos(t*.31+j)*14-14*Math.cos(j);
    const y=b.anchor.y+Math.sin(t*.91+j)*3.6;
    const z=b.anchor.z-t*2.2+Math.sin(t*.43)*11;
    setMoving(b,V(x,y,z),dt);
    const to=b.windup?b.mark.p:centerOf(s.player);
    b.yaw+=clamp(wrap(yaw(b.p,to)-b.yaw),-dt*2.75,dt*2.75);
    b.pitch=Math.atan2(to.y-b.p.y-5,horizontal(b.p,to));
    b.aim=.51;
    if(!b.windup&&t>=b.nextShot){
       b.nextShot=t+3.7+j*.19;b.recoilTime=.17;
       const from=s.muzzle(b),v=to.clone().addScaledVector(s.player.v,.21).sub(from).normalize().multiplyScalar(120);
       s.shots.push({a:b,b:s.player,key:++s.lastID,p:from,v,type:'bolt',dmg:182,age:0,life:2.2,radius:.51,gravity:0});
       s.emit('shoot',{a:b,pos:from.clone()})
    }
    return true
 }
 escort(s,dt){
    const empty=s.living(1).length===0;
    if((this.progress>=.32||empty)&&s.stage==='ambush'){
       for(let i=0;i<3;i++){
          const b=s.enemy(0,'多普追击机',i%2?-32:26,83,32,497,'jet');
          b.attackAt=s.t+3.1+i*1.36;b.sortie=2-i
       }
       s.setStage('pursuit','敌机从后方俯冲！截住多普编队，保护正在下降的运输机。')
    }else if(s.stage==='pursuit'&&(empty||this.progress>.77)){
       s.setStage('landing',empty?'航道安全。米迪亚全速进场。':'进入最后进场航段！保护剩余的米迪亚。')
    }
    this.progress=sat(this.progress+dt*(empty&&s.stage==='landing'?7.1:1)/55);
    const u=this.progress;
    for(const b of this.planes){
       b.flash=Math.max(0,b.flash-dt);
       if(!alive(b)){b.lostAt??=s.t;continue}
       const i=b.index,k=i-1;
       b.p.set(k*(28+4*u)+4*Math.sin(u*6.283),3.5+(22.5+4*i)*(1-smoothstep(u,.4,1)),
          lerp(79+13*Math.abs(k),-71-8*Math.abs(k),u));
    }
    this.integrity(s);
    if(u>=1)s.finish(true,s.mission.success)
 }
 // Freeze a line in world space at the start of each attack. All surviving
 // members follow this one path. Moving after the warning spoils their aim.
 form(s){
    const p=s.player.p;
    this.round++;
    const approach=this.round===1?V(0,0,-1):V(Math.sin(this.round*2.34),0,Math.cos(this.round*2.34));
    const aim=V(clamp(p.x,-69,69),0,clamp(p.z,-69,69));
    if(aim.dot(approach)<-16&&this.round>1)approach.negate();
    const start=aim.clone().addScaledVector(approach,-51);
    start.set(clamp(start.x,-64,64),0,clamp(start.z,-64,64));
    if(horizontal(start,aim)<23)start.copy(aim).multiplyScalar(.22);
    const dir=aim.clone().sub(start).normalize();
    const end=aim.clone().addScaledVector(dir,49);
    end.set(clamp(end.x,-91,91),0,clamp(end.z,-91,91));
    const len=horizontal(start,end);
    const ready=s.t+(this.round===1?2.84:3.55);
    this.train={start,end,dir,aim,ready,began:s.t,len,span:len/[50,62,72,76][s.cfg.diff],gap:.65};
    for(const [j,a] of this.wing.entries()){
       release(a);a.windup=0;a.attackAt=0;
       const berth=start.clone().addScaledVector(dir,-j*13.5);
       berth.set(clamp(berth.x,-94,94),1.55,clamp(berth.z,-94,94));
       const exit=end.clone().addScaledVector(dir,-j*Math.min(12,len*.12));
       a.run={from:a.p.clone(),berth,exit,at:ready+j*this.train.gap,touched:false};
    }
    s.setStage('lineup','三机正在列队！等红线固定，按 A 或 D 加 Shift 横向闪开。')
 }
 sweep(s,a,dt){
    const r=a.run,plan=this.train,p=s.player;
    const age=s.t-r.at,launch=plan.ready-plan.began;
    const u=sat(age/plan.span);
    const forming=age<0;
    const pos=forming?r.from.clone().lerp(r.berth,smoothstep(s.t-plan.began,0,launch*.88)):
       r.berth.clone().lerp(r.exit,smoothstep(u,0,1));
    pos.y=1.55+.34*Math.sin(7*s.t+a.elite);
    if(forming)pos.y=lerp(r.from.y,pos.y,smoothstep(s.t-plan.began,0,launch*.89));
    setMoving(a,pos,dt);
    if(forming){
       a.yaw+=clamp(wrap(yaw(r.berth,plan.end)-a.yaw),-4*dt,4*dt);return
    }
    a.yaw=yaw(r.berth,plan.end);
    const toward=p.p.clone().sub(a.p),ahead=toward.dot(plan.dir);
    if(ahead<21&&!a.act&&u<.94){
       a.chain=0;s.slash(a,p,7,{});a.act.len=.61;
       s.emit('rush',{a,pos:centerOf(a)})
    }
    if(a.act)a.act.t=Math.min(a.act.len,a.act.t+dt);
    const d=horizontal(p.p,a.p);
    if(!r.touched&&d<8.2&&Math.abs(toward.y)<7.8){
       r.touched=true;
       if(a.act)a.act.t=a.act.len*.46;
       const hit=!p.inv&&!p.dash&&s.damage(a,p,970,'slash',centerOf(p),false,plan.dir);
       if(hit&&!p.guard)this.strikes++;else this.evaded++
    }
    if(!r.touched&&(ahead< -7||u>=1)){r.touched=true;this.evaded++}
    if(u>=1){a.act=null;a.v.setScalar(0)}
 }
 assault(s){
    if(this.wing.some(a=>!alive(a)))return s.finish(true,s.mission.success);
    const q=this.train;
    if(q&&s.stage==='lineup'&&s.t>=q.ready)s.setStage('rush','连携突击！避开整条攻击线，第三机过去再追。');
    if(q&&s.t>=q.ready+2*q.gap+q.span+.18){
       this.train=null;
       for(const [j,a] of this.wing.entries()){
          a.run=null;a.act=null;a.exposed=4.6;a.attackAt=s.t+3.94+j*1.18;
          a.v.copy(q.dir).multiplyScalar(10-j*3)
       }
       this.again=s.t+9.8;
       s.player.gauge=Math.min(100,s.player.gauge+10);
       s.setStage('break','队形散开，推进器正在冷却！抓住机会，集中火力击破一机。')
    }else if(!q&&s.t>=this.again)this.form(s)
 }
 follow(s,dt){
    const u=sat(s.t/18);
    this.scout.set(-7+15*Math.sin(5.5*u),14+Math.sin(3.8*u)*3,9+86*u);
    const d=horizontal(s.player.p,this.scout);
    this.distance=d;
    if(d<=scanRadius)this.trace=sat(this.trace+dt/3.35);
    if(this.trace<1&&u<1)return;
    this.scanned=this.trace>=1;
    if(this.scanned){
       s.player.gauge=Math.min(100,s.player.gauge+22)
    }else{
       const tank=s.enemy(1,'突破战车',-28,49,0,830,'tank');tank.attackAt=s.t+4
    }
    this.wing=[this.pilot(s,0,-41,58,1870),this.pilot(s,1,49,65,1770)];
    if(this.scanned)for(const b of this.wing)b.attackAt=s.t+9+b.elite;
    this.battleAt=s.t;
    s.setStage('offense',this.scanned?'内应已被拘捕，必杀槽增加 22%。迎击残余两机，掩护移动指挥部！':'失去目标。敌人已有准备，前线出现增援战车！');
    for(const a of s.actors)s.findTarget(a)
 }
 launch(s){
    const p=s.player;
    this.locked=true;this.flight=0;
    this.window=[21,17,13,12][s.cfg.diff];this.left=this.window;this.margin=0;
    s.scheduled=[];s.shots=[];s.salvos=[];s.zones=[];s.drones=[];
    for(const b of s.living(1)){b.windup=0;b.attackAt=0;b.retire=true;release(b);b.v.set(b.p.x>=0?23:-23,0,19);b.yaw=Math.atan2(b.v.x,b.v.z)}
    this.silo=p.p.x>=0?-94:94;
    const a=this.missile=s.enemy(0,'核导弹',this.silo,98,9,1,'warhead');
    a.badge='截';a.tint='#ffc16c';a.attackAt=0;a.yaw=Math.PI;
    release(p);p.target=a;p.energy=p.st.boost;p.hot=0;p.sprint=1;
    s.emit('lock',{a:p,target:a});s.emit('launchAlarm',{a:p,pos:a.p.clone()});
    s.setStage('interdict','核导弹升空！按住 W 和 Shift 追上去，32 米内按 K 截断弹头！')
 }
 // During interception, steer the nose toward the selected contact. W and
 // Shift still drive distance. A late cut must physically reach the missile.
 pursuit(s,p,c,dt){
    const b=this.missile;
    if(this.cut){
       if(p.act)p.act.t=Math.min(p.act.len,p.act.t+dt*.5);
       p.v.multiplyScalar(Math.exp(-dt*3));p.p.addScaledVector(p.v,dt);
       return
    }
    const previous=p.p.clone(),delta=b.p.clone().sub(p.p),d=delta.length();
    const target=yaw(p.p,b.p),err=wrap(target-p.yaw);
    p.yaw+=clamp(err,-dt*4.8,dt*4.8);
    p.pitch=damp(p.pitch,Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),6,dt);
    p.target=b;
    const press=c.melee||c.meleeTap,boost=!!c.dashHeld&&p.sprint>.01;
    if(press&&!p.act&&d<=interceptionRange&&Math.abs(err)<.92){
       p.chain=0;s.slash(p,b,7,{});
       p.act.t=-.11;p.act.len=.64;
       s.emit('rush',{a:p,pos:centerOf(p)})
    }
    const go=c.z>0||boost;
    const speed=p.act?clamp((d-5.5)*12,-16,106):go?clamp((d-7)*2.65,-5,p.st.speed*(boost?1.94:1.11)):0;
    const goal=delta.normalize().multiplyScalar(speed);
    if(go||p.act){
       goal.addScaledVector(b.v,sat((26-d)/14));
       // Lift away from the refinery before crossing the first line of roofs.
       // A lateral input still uses the ordinary swept hull and arena bounds.
       if(d>38&&p.p.y<17)goal.y=Math.max(goal.y,Math.min(21,(17-p.p.y)*3))
    }
    if(!p.act){
       goal.addScaledVector(V(Math.cos(p.yaw),0,-Math.sin(p.yaw)),(c.x||0)*21);
       goal.y+=c.up?16:c.down?-16:0
    }
    p.v.lerp(goal,1-Math.exp(-dt*(p.act?24:8)));
    p.p.addScaledVector(p.v,dt);p.p.y=clamp(p.p.y,.3,67);
    s.constrain(p,previous);
    p.p.y=Math.max(p.ground,p.p.y);
    p.sprinting=boost&&d>12;p.airborne=true;p.alt=p.p.y-p.ground;
    p.forward=go||p.act?1:0;p.speed=Math.hypot(p.v.x,p.v.z);
    p.sprint=sat(p.sprint+(c.dashHeld?(boost?-.26:0):.42)*dt);
    if(p.act){
       const h=p.act;h.t+=dt;
       if(h.t>=.051&&!h.played){
          s.emit('swing',{a:p,step:h.step,pos:centerOf(p),style:h.style});h.played=true
       }
       if(h.t>=h.len*h.contact&&p.p.distanceTo(b.p)<9.75){
          this.cut={at:s.t,point:centerOf(b),side:Math.sign(right(b.yaw).dot(b.p.clone().sub(p.p)))||1,v:b.v.clone(),yaw:b.yaw,pitch:b.pitch};
          this.margin=this.left;b.dead=true;b.hp=0;p.target=null;h.connected=true;
          p.v.multiplyScalar(.31).addScaledVector(right(b.yaw),-this.cut.side*9.2);p.sprinting=false;s.halt=.11;
          s.emit('impact',{a:p,pos:centerOf(b),kind:'slash'});s.emit('sever',{a:p,pos:centerOf(b)});
          s.setStage('clear','确认弹头分离。全军继续推进！')
       }else if(h.t>h.len)p.act=null
    }
 }
 advanceMissile(s,b,dt){
    this.left=Math.max(0,this.left-dt);
    const u=this.flight=sat(1-this.left/this.window);
    const next=V(this.silo*(1-u),9+Math.sin(u*Math.PI)*51,98-189*u);
    setMoving(b,next,dt);
    b.yaw=Math.atan2(b.v.x,b.v.z);b.pitch=-Math.atan2(b.v.y,Math.hypot(b.v.x,b.v.z))
 }
 step(s,dt){
    if(this.convoy)return this.escort(s,dt);
    if(this.trio)return this.assault(s);
    if(s.stage==='trace')return this.follow(s,dt);
    if(s.stage==='offense'){
       const elapsed=s.t-this.battleAt,foes=this.wing.filter(alive).length;
       const broken=!foes||(foes===1&&elapsed>=13)||(elapsed>=34&&s.player.dealt>=1050);
       if(broken&&!this.detected){
          this.detected=s.t;
          s.say('矿区出现高热源，注意远侧发射阵地！','警报',2.1)
       }
       if(this.detected&&s.t-this.detected>=2.05&&!s.player.act?.support)this.launch(s);
       return
    }
    if(this.cut){
       if(s.t-this.cut.at>=1.84)s.finish(true,s.mission.success)
    }else if(this.left<=0){
       s.base.hp=0;
       s.finish(false,'未能及时截断导弹。升空警报一响就按住 W 和 Shift 追击，距离 32 米内按住 K。')
    }
 }
}
