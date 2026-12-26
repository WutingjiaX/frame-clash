import {V,clamp,sat} from './common.js';
import {massProperties} from './dynamics.js';

// Only the optional local test range records this trace. Work at simulation
// frequency so a 30 Hz display cannot skip the brake-to-reverse transition.
export function recordDrive(sim,dt){
   const a=sim.player,m=a.motion;
   const d=sim.driveLog??={trace:new Float32Array(240),cursor:0,previous:V(),run:null,last:null};
   const speed=m.velocity.clone().sub(m.support);
   d.trace[d.cursor++%240]=speed.x*Math.sin(a.yaw)+speed.z*Math.cos(a.yaw);
   if(a.dead||a.stun||a.hitStop||a.act||a.dash||a.guard){
      d.run=null;d.previous.setScalar(0);return
   }
   if(!d.run&&m.braking>.05&&d.previous.length()>=a.st.speed*.72){
      d.run={dir:d.previous.clone().normalize(),time:0,coast:0}
   }
   if(d.run){
      const t=d.run,dot=speed.dot(t.dir);
      t.time+=dt;t.coast+=dt*Math.max(0,dot);
      if(dot<.05){d.last=t;d.run=null}
      else if(!m.braking||t.time>.38)d.run=null
   }
   d.previous.copy(speed)
}

const glass='rgba(3,16,32,.83)',rule='#9bd5f436',silver='#b8d2e4',cyan='#55edff',gold='#ffbc58';
const num='barlow-condensed';
export function instruments(h,sim){
   const a=sim.player,{mass}=massProperties(a),m=a.motion;
   const cabin=h.app?.cockpit;
   const x=cabin?.active?Math.round(h.w*.209):45,y=113,w=254,t=sim.driveLog;
   const status=a.down?'失衡':a.hitStop?'命中':a.landing?'落地':a.dash?'冲刺':m.braking>.1?'制动':a.act?'攻击':m.thrust.length()>1?'推进':a.speed>.3?'巡航':sim.fleet?'悬停':'待机';
   const color=m.braking>.1?gold:cyan;
   h.poly([x,y,x+w,y,x+w,y+191,x+w-13,y+204,x,y+204],glass);
   h.rect(x,y,3,31,color);
   h.text(a.st.name,x+15,y+17,17,'#fff','left',undefined,700,0,149);
   h.text(mass.toFixed(1)+' t',x+w-16,y+17,18,silver,'right',num);
   h.line(x+14,y+33,x+w-14,y+33,rule);
   h.text(m.velocity.length().toFixed(1),x+14,y+57,38,'#fff','left',num,700);
   h.text('m/s',x+94,y+63,16,silver,'left',num);
   h.text(status,x+w-16,y+58,16,color,'right');
   const ox=x+15,oy=y+99;
   h.rect(ox,oy-19,w-30,38,'#7cabc30d');
   for(let i=0;i<5;i++)h.rect(ox+i*56,oy-19,1,38,rule);
   h.rect(ox,oy,w-30,1,rule);
   if(t){
      const c=h.ctx;c.beginPath();
      for(let i=0;i<240;i++){
         const n=t.trace[(i+t.cursor)%240],px=ox+i*224/239,py=oy-18*clamp(n/(a.st.speed*1.32),-1,1);
         if(i)c.lineTo(px,py);else c.moveTo(px,py)
      }
      c.strokeStyle=color;c.lineWidth=2;c.stroke()
   }
   h.text('纵向速度 · 近 2 秒',ox,y+132,13,silver);
   h.text(Math.round(Math.abs(a.spin)*180/Math.PI)+' °/s',x+w-16,y+133,17,'#f6fcff','right',num);
   h.text('上次制动',ox,y+155,14,silver);
   const last=t?.last;
   h.text(last?Math.round(last.time*1000)+' ms    '+last.coast.toFixed(2)+' m':'W 加速后松开',x+w-16,y+155,last?19:14,last?gold:silver,'right',last?num:undefined);
   h.line(ox,y+171,x+w-15,y+171,rule);
   h.text('[  ]  切换机体       反斜杠  切换场地',ox,y+187,14,'#d7f5ff');
   if(cabin?.active){
      const b=y+212,shift=cabin.shift,rotation=cabin.twist;
      h.rect(x,b,w,96,glass);
      h.text('头部位移',ox,b+17,15,cyan);
      h.text('相对舱体  /  mm',x+w-15,b+17,13,silver,'right');
      for(const [index,k] of ['x','y','z'].entries()){
         const mid=ox+37+index*75;
         const value=Math.round(shift[k]*1000);
         h.text(['右','上','后'][index],mid-34,b+46,14,silver);
         h.text((value>0?'+':'')+value,mid+21,b+44,21,Math.abs(value)>40?gold:'#fff','right',num);
         h.rect(mid-33,b+60,64,3,rule);
         h.rect(mid-1,b+60,32*value/65,3,cyan)
      }
      const degrees=r=>(Math.round(r*1800/Math.PI)/10).toFixed(1)+'°';
      h.text('俯仰   '+degrees(rotation.x)+'      横滚   '+degrees(rotation.z),ox,b+80,14,silver)
   }
}
