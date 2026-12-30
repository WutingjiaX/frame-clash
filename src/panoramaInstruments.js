import {velocity} from './flightData.js';
import {T,TAU,clamp,sat} from './common.js';

const aqua='#79f5e2',ice='#92e6ff',white='#f0fcff',muted='#a3c7d5',dim='#659fb4';
const amber='#ffc36e',hot='#ff7255',line='#98edff94';
const font='oxanium,"PingFang SC","Microsoft YaHei",sans-serif';
const width=232,height=452;
const digits=v=>String(Math.round(v)).padStart(3,'0');
const signed=v=>(v>.049?'+':'')+(Math.abs(v)<.05?'0.0':v.toFixed(1));

// Two apertures in one texture. They are sampled on the spherical display,
// not on the flat front glass or on the HUD over the pilot's hands.
export class PanoramaInstruments{
 constructor(){
    const plane=document.createElement('canvas');
    plane.width=width*4;plane.height=height*2;
    this.c=plane.getContext('2d');
    this.c.scale(2,2);this.c.textBaseline='middle';
    const texture=this.texture=new T.CanvasTexture(plane);
    texture.colorSpace=T.SRGBColorSpace;
    texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
    this.rotation=new T.Matrix4();this.quaternion=new T.Quaternion()
 }
 text(value,x,y,size,color=white,align='left',max=212){
    const c=this.c;c.fillStyle=color;c.textAlign=align;
    c.font='650 '+size+'px '+font;
    c.shadowColor='#001320';c.shadowBlur=5;
    c.fillText(value,x,y,max);c.shadowBlur=0
 }
 box(x,y,w,h,color){
    this.c.fillStyle=color;this.c.fillRect(x,y,w,h)
 }
 path(points,color,stroke=0){
    const c=this.c;c.beginPath();
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    if(stroke){c.strokeStyle=color;c.lineWidth=stroke;c.stroke()}
    else{c.closePath();c.fillStyle=color;c.fill()}
 }
 arc(x,y,r,color,weight=1,from=0,to=TAU){
    const c=this.c;c.strokeStyle=color;c.lineWidth=weight;
    c.beginPath();c.arc(x,y,r,from,to);c.stroke()
 }
 gauge(x,y,w,h,q,color,n=1){
    const step=w/n;
    for(let j=0;j<n;j++){
       const k=sat(q*n-j),left=x+step*j,span=step-(n>1?2:0);
       this.box(left,y,span,h,'#85dbff35');
       if(k>0)this.box(left,y,k*span,h,color)
    }
 }
 panel(x,y,w,h,reverse=false){
    const c=this.c;
    c.save();
    if(reverse){c.translate(x*2+w,0);c.scale(-1,1)}
    const g=c.createLinearGradient(x,y,x+w,y);
    g.addColorStop(0,'#061929dc');g.addColorStop(.79,'#011326ce');g.addColorStop(1,'#02122089');
    this.path([x,y+12,x+12,y,x+w,y,x+w,y+h-11,x+w-11,y+h,x,y+h],g);
    this.path([x,y+h,x,y+12,x+12,y,x+w,y],line,1.1);
    this.path([x+w-40,y+h,x+w-11,y+h,x+w,y+h-11,x+w,y+h-24],line,1);
    this.box(x-1,y+20,2.2,16,ice);
    c.restore()
 }
 flight(a,sim,seat){
    const air=sim.entry&&!sim.entry.ground?sim.entry:null;
    const v=velocity(a),speed=air?air.speed*1000:v.length();
    const mode=a.hot?'过热':a.dash||a.sprinting?'加力':a.motion?.braking>.3?'制动':
       sim.entry&&!sim.entry.ground?sim.entry.altitude<108?'突入':'轨道减速':sim.fleet?a.latch>=1?'甲板停靠':'轨道飞行':a.airborne?v.y<-.5?'下降':a.rising?'爬升':'腾空':'地面';
    const danger=a.hp/a.max<.27;
    this.panel(5,9,209,80);
    this.text(a.st.en,18,23,13,ice,'left',110);
    this.text(mode,199,24,14,a.hot?hot:aqua,'right');
    this.text('AP',18,52,16,danger?hot:aqua);
    this.text(Math.ceil(a.hp),51,50,30,danger?hot:white);
    this.text('/ '+a.max,199,54,15,muted,'right',67);
    this.gauge(18,72,184,6,a.hp/a.max,danger?hot:aqua,20);

    // A fixed centre index and a scrolling velocity tape. The pointer
    // remains stable while the numbers pass it, even during a boost.
    const c=this.c,mid=197;
    const fade=c.createLinearGradient(0,106,0,288);
    fade.addColorStop(0,'#04182a00');fade.addColorStop(.23,'#04182ab7');
    fade.addColorStop(.66,'#04182ac9');fade.addColorStop(1,'#04182a00');
    this.box(13,106,193,182,fade);
    for(let j=Math.floor(speed/5)-6;j<=Math.ceil(speed/5)+6;j++){
       if(j<0)continue;
       const off=(speed-j*5)*3.22,y=mid+off;
       if(Math.abs(off)>90)continue;
       c.globalAlpha=sat((91-Math.abs(off))/27);
       const x=209-(off/90)**2*10;
       this.box(x-(j%2?7:13),y,j%2?7:13,1.35,ice);
       if(j%2===0&&Math.abs(off)>12)this.text(air?(j*.005).toFixed(2):j*5,x-17,y,13,ice,'right')
    }
    c.globalAlpha=1;
    this.text(air?'对地':'速度',25,155,16,ice);this.text(air?'KM/S':'M/S',78,155,14,ice);
    this.text(air?air.speed.toFixed(2):digits(speed),22,196,55,white,'left',126);
    this.path([143,192,174,192,184,197,174,202,143,202],aqua,1.7);
    this.path([212,197,225,190,225,204],aqua);
    this.text('载荷',25,233,13,muted);
    this.text((seat.load.length()/9.81).toFixed(1)+' G',78,233,15,white,'left',72);
    this.panel(6,281,205,66);
    this.text(sim.entry&&!sim.entry.ground?'突入高度':sim.fleet?'相对高度':'高度',19,299,14,ice);
    this.text(sim.entry&&!sim.entry.ground?sim.entry.altitude.toFixed(1)+' km':a.alt.toFixed(1)+' m',198,298,20,white,'right',102);
    this.text(air?'热负荷':'升降',19,329,14,muted);
    this.text(air?air.heat.toFixed(0)+'%':signed(v.y)+' m/s',198,329,16,(air?air.heat>78:v.y< -22)?amber:white,'right');
    this.panel(6,357,205,80);
    for(const [j,name,val] of [[0,'推进',a.energy/a.st.boost],[1,'冲刺',a.sprint]]){
       const y=374+36*j,color=val<.18?amber:j?ice:aqua;
       this.text(name,19,y,14,color);this.text(Math.round(sat(val)*100)+'%',198,y,16,white,'right');
       this.gauge(19,y+12,181,4.7,val,color,j?12:1)
    }
 }
 scope(a,sim,yaw){
    const c=this.c,r=73,range=sim.armada?sim.edge+40:116;
    this.panel(10,4,217,202,true);
    this.text('方位雷达',23,18,14,ice);
    this.text(range+' m',211,18,14,white,'right');
    c.save();c.translate(120,116);
    const bg=c.createRadialGradient(0,0,2,0,0,r+9);
    bg.addColorStop(0,'#06172cea');bg.addColorStop(.86,'#052537e3');bg.addColorStop(1,'#01142a6e');
    c.fillStyle=bg;c.beginPath();c.arc(0,0,r+9,0,TAU);c.fill();
    c.beginPath();c.moveTo(0,0);c.arc(0,0,r,-2.352,-.79);c.closePath();
    c.fillStyle='#52ecfb35';c.fill();
    this.arc(0,0,r,'#91dfffe8',1.25);this.arc(0,0,r*.5,'#7adcffba',.95);
    for(let j=0;j<48;j++){
       const k=j%12===0?10:j%3?3:6;
       this.box(-.65,-r-3,1.3,k,j%3?dim:ice);c.rotate(TAU/48)
    }
    this.box(-r,-.5,2*r,1,'#93e4fa55');this.box(-.5,-r,1,2*r,'#93e4fa55');
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const dot=(b,color,size,focus=false)=>{
       const x=b.p.x-a.p.x,z=b.p.z-a.p.z,d=Math.hypot(x,z);
       if(!focus&&d>range)return;
       const k=clamp(d*r/range,focus?13:4,r-4)/Math.max(d,.04);
       const u=k*(-x*cos+z*sin),v=-k*(z*cos+x*sin);
       if(focus)this.arc(u,v,8,white,1.65);
       if(b.ship){
          const k=b.flag?5.7:3.9;
          this.path([u-k,v-2.7,u+k,v-2.7,u+k+1.5,v,u+k,v+2.7,u-k,v+2.7,u-k-1.5,v,u-k,v-2.7],color,1.45)
       }else this.path([u,v-size,u+size,v,u,v+size,u-size,v],color);
       if(focus&&Math.abs(b.p.y-a.p.y)>4){
          const sign=Math.sign(b.p.y-a.p.y);
          this.path([u-4,v-11*sign,u,v-15*sign,u+4,v-11*sign],color,1.5)
       }
    };
    if(sim.fleet)for(const b of sim.fleet.units)if(!b.dead&&b.p)dot(b,b.team===a.team?ice:amber,b.ship?3.1:1.4);
    for(const b of sim.actors)if(!b.dead&&b!==a)dot(b,b.team===a.team?ice:b.tint||hot,4,b===a.target);
    if(sim.story?.nav)for(const n of sim.story.waypoints)if(!n.done)dot({p:n.at},n===sim.story.nav?aqua:dim,5,n===sim.story.nav);
    if(a.target?.port)dot(a.target,amber,4,true);
    if(sim.core)dot(sim.core,aqua,4.5);
    c.rotate(yaw-a.yaw);
    this.path([0,-9,6,6,0,3,-6,6],aqua);
    this.path([-4,-r+10,0,-r+3,4,-r+10],aqua,1.6);
    c.restore()
 }
 objective(app,d){
    const {field:f,nav:n}=d;
    this.panel(10,221,217,216,true);
    this.text(f?f.shield?'光压监视':'改轨推力':n?'航线引导':'主动声呐',24,239,15,ice);
    const rows=f?f.shield?[
       ['屏障强度',Math.round(f.integrity*100)+'%',f.integrity],
       ['同步次数',f.aligned+' / 3',f.aligned/3],
       ['峰值强度',Math.round(f.pressure*100)+'%',f.pressure],
       ['输入',f.holding?'屏障展开':'解除',f.strength]
    ]:[
       ['改轨',Math.floor(f.thrust*100)+'%',f.thrust],
       ['推力',Math.round(f.strength*100)+'%',f.strength/1.58],
       ['热负荷',Math.ceil(f.heat*100)+'%',f.heat],
       ['辅助舰队',Math.min(3,Math.floor(f.thrust*4))+' / 3',Math.floor(f.thrust*4)/3]
    ]:n?[
       ['目标',n.label,1],['航段',String(n.i+1)+' / '+d.waypoints.length,(n.i+1)/d.waypoints.length],
       ['距离',Math.ceil(Math.hypot(n.at.x-d.p.p.x,n.at.z-d.p.p.z))+' m',n.inside?1:.23],
       ['接入',n.inside?'范围内':'接近中',n.seconds?n.hold/n.seconds:Number(n.inside)]
    ]:[['信号',Math.floor(d.pulse*100)+'%',d.pulse],['回波',d.group+' / 2',d.group/2]];
    rows.forEach(([name,value,x],i)=>{
       const y=271+i*44,col=name==='热负荷'&&x>=.7?amber:aqua;
       this.text(name,23,y,15,white);this.text(value,214,y,16,col,'right',102);
       this.gauge(23,y+14,189,3.6,sat(x),col,12)
    })
 }
 weapons(app,a){
    this.panel(10,221,217,216,true);
    this.text('武器管制',24,239,15,ice);
    this.text(a.guard?'格挡':a.hot?'过热':'FCS',210,239,14,a.hot?hot:aqua,'right');
    const rows=app.hud.weaponRows(a),step=180/rows.length;
    for(const [j,[key,name,value,q,live,role]] of rows.entries()){
       const y=252+(j+.5)*step,ult=role==='ult',col=ult?amber:live?aqua:q<.99?muted:ice;
       if(live)this.box(19,y-step/2,201,step-1,ult?'#ffb25627':'#42dfa120');
       this.text(key,37,y,13,col,'center',36);
       this.text((a.st.sf||a.st.sword)?name.split(' ').at(-1):name,59,y,step<20?13:14,live?col:white,'left',93);
       this.text(value,212,y,14,col,'right',57);
       this.gauge(59,y+step/2-2,153,step<20?1:2,q,col,10)
    }
 }
 thermal(app,e){
    this.panel(8,54,215,241,true);
    const warm=e.altitude>39;
    const full=e.film>=.97;
    const key=app.input.usingPad?app.input.xbox.label('block'):app.input.bindings.label('block');
    const ink=e.heat>78?hot:aqua;
    this.text('突入监视',24,74,15,ice);
    this.text('THERMAL',208,74,12,muted,'right');
    this.text('热负荷',24,105,15,white);
    this.text(Math.round(e.heat)+'%',208,104,20,ink,'right');
    this.gauge(24,122,184,5,e.heat/100,ink,15);
    this.text('耐热膜',24,154,15,white);
    this.text(Math.round(e.film*100)+'%',208,153,20,full?aqua:amber,'right');
    this.gauge(24,172,184,5,e.film,full?aqua:amber,15);
    this.text(warm?full?'保持 '+key+' 冷却':'按住 '+key+' 展膜':'热峰已过',116,208,17,warm&&!full?amber:aqua,'center');
    this.text('航道偏差',24,249,14,muted);
    this.text(signed(e.drift*17)+' m',208,249,16,Math.abs(e.drift)>.48?amber:aqua,'right');
    this.box(24,271,184,2,dim);
    this.box(88,269,56,6,aqua);
    this.box(114+e.drift*55,263,4,18,white)
 }
 draw(app,deck){
    const c=this.c,sim=app.sim,a=sim.player;
    c.clearRect(0,0,2*width,height);
    this.flight(a,sim,deck.seat);
    c.save();c.translate(width,0);
    if(sim.entry?.solo&&!sim.entry.ground)this.thermal(app,sim.entry);
    else{
       this.scope(a,sim,deck.yaw);
       if(sim.story?.restricted)this.objective(app,sim.story);
       else this.weapons(app,a)
    }
    c.restore();
    this.texture.needsUpdate=true;
    const u=deck.panel.material.uniforms;
    const q=this.quaternion.copy(deck.rail.quaternion).multiply(deck.eye.quaternion).invert();
    u.face.value.setFromMatrix4(this.rotation.makeRotationFromQuaternion(q));
    const f=app.camera.projectionMatrix.elements;
    u.focal.value.set(f[0],f[5]);
    u.aspect.value=app.camera.aspect
 }
}
