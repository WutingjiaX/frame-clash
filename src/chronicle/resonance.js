import {V,damp,clamp,wrap,sat} from '../common.js';

export function align(d,p,c,dt){
 const f=d.field;
 p.v.multiplyScalar(Math.exp(-dt*8));p.p.addScaledVector(p.v,dt);
 if(f){
    const force=f.strength*(f.shield?.7:1);
    p.p.set(f.origin.x-f.cursor*5.3,f.origin.y+.27*Math.sin(f.elapsed*3.7)*force,
       f.origin.z+force*(f.shield?-1.24:1.1)+.05*Math.sin(f.elapsed*33)*force);
    p.guard=!!(f.shield&&f.holding);p.strafe=f.speed||0;p.forward=f.shield?0:force;
    const delta=f.center.clone().sub(p.p);
    p.yaw+=clamp(wrap(Math.atan2(delta.x,delta.z)-p.yaw),-4*dt,4*dt);
    p.pitch=damp(p.pitch,.133,6,dt)
 }
 p.flashTime=Math.max(0,p.flashTime-dt);p.flash=sat(p.flashTime/.1);
 p.speed=Math.hypot(p.v.x,p.v.z)
}

export function beginField(d,shield){
 const s=d.s,p=d.p;
 d.disarm();
 d.field={shield,required:s.cfg.diff,center:p.p.clone().add(V(0,8,26)),origin:p.p.clone(),yaw:p.yaw,
    width:[.42,.345,.28,.245][s.cfg.diff],speed:0,reach:4,pressure:0,inBand:true,heat:0,elapsed:0,thrust:0,cursor:0,goal:0,integrity:1,aligned:0,peaks:0,hot:0,overheated:false,strength:0};
 d.go(2,shield?'按住 F 展开屏障。用 A / D 跟随蓝色窗口，守住三次光压！':'按住 W 顶住岩体，Shift 增推。用 A / D 修正偏移！');
 d.clock(shield?16:[31,22,19]);
 s.emit('resonance',{a:p,shield})
}

// Model the player's lateral input as acceleration and damping. Shield
// pressure is sampled on the three crests, never from browser wall time.
export function stepField(d,dt){
 const f=d.field,c=d.s.flight,p=d.p;
 f.elapsed+=dt;
 const t=f.elapsed,x=clamp(c.x||0,-1,1);
 const {shield}=f;
 f.goal=shield?Math.sin(t*1.17)*.52+Math.sin(t*.79)*.16:0;
 f.speed=damp(f.speed||0,x*(shield?1.63:1.54)+(shield?0:Math.sin(t*1.07)*.71+.21*Math.cos(t*2.6)),6,dt);
 f.cursor=clamp(f.cursor+f.speed*dt,-1,1);
 const error=Math.abs(f.cursor-f.goal);
 f.inBand=error<=f.width;
 if(shield){
    const raised=!!c.block;
    f.strength=damp(f.strength,raised?1:0,7,dt);
    const crest=4+5*f.peaks;
    f.pressure=Math.exp(-(Math.min(Math.abs(t-4),Math.abs(t-9),Math.abs(t-14))**2)*4);
    f.holding=raised;f.reach=Math.max(0,crest-t);
    const loss=raised?(f.inBand?-.02:.018):.148;
    f.integrity=sat(f.integrity-loss*dt);
    if(f.peaks<3&&t>=crest){
       const perfect=raised&&f.strength>.86&&f.inBand;
       if(perfect){f.aligned++;f.integrity=sat(f.integrity+.135)}
       else f.integrity=sat(f.integrity-(raised?.18:.39));
       f.peaks++;f.lastPeak={at:t,perfect};
       d.s.emit('surge',{a:p,perfect,pos:f.center.clone()})
    }
    if(!f.integrity)return d.fail('屏障崩溃。按住 F 不松开，等峰值来临时用 A / D 把指针放在蓝区。');
    d.order(f.peaks+' / 3',raised?'屏障强度 '+Math.round(f.integrity*100)+'%　·　跟随蓝区':'按住 F　·　屏障正在失去同步');
    if(!d.left&&f.aligned<f.required)return d.fail('光束穿透了未对准的屏障。本难度至少要同步 '+f.required+' 次。按住 F，在倒计时归零时把指针留在蓝区。');
    if(!d.left)d.win(f.integrity>=.7,f.aligned===3,'屏障强度 '+Math.round(f.integrity*100)+'%　　峰值同步 '+f.aligned+' / 3','rainbow',3.8);
    return
 }
 const pushing=c.z>0,boost=pushing&&(c.dash||c.dashHeld)&&!f.hot;
 f.heat=sat(f.heat+dt*(boost?.205:-.308));
 if(f.heat===1&&!f.hot){
    f.hot=2.52;f.overheated=true;
    d.s.say('推进器过热！保持 W，松开 Shift 等待恢复。','警报',2.4,'overheat')
 }
 f.hot=Math.max(0,f.hot-dt);
 f.holding=pushing;f.boost=boost;
 const force=pushing?(f.hot?.38:boost?1.58:1)*(f.inBand?1:.27):0;
 f.strength=damp(f.strength,force,3.5,dt);
 const allies=.11*Math.min(3,Math.floor(f.thrust*4));
 f.thrust=sat(f.thrust+dt*(f.strength*(1+allies)-.065)/13.8);
 p.sprint=1-f.heat;p.sprinting=!!boost;
 d.order(d.left.toFixed(1)+' s','改轨 '+Math.floor(f.thrust*100)+'%　·　'+(f.hot?'过热冷却':'A / D 修正偏移'));
 if(f.thrust===1)return d.win(!f.overheated,d.left>=6,'推进器'+(f.overheated?'曾过热':'未过热')+'　　提前 '+d.left.toFixed(1)+' 秒改轨','axis',3.78);
 if(!d.left)d.fail('未能越过临界轨道。保持 W，用 A / D 修正，蓝区内分段按 Shift 增推。')
}
