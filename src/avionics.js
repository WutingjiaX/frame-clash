import {T,PI,TAU,clamp,sat} from './common.js';
import {library} from './foundry.js';
import {instrumentInk} from './cabinMaterials.js';
import {partName} from './wear.js';

const sea='#65fbe0',ice='#73e6ff',white='#e8fdff',cool='#8cbcca',amber='#ffc26c',hot='#ff7056';
const font='oxanium, "PingFang SC", "Microsoft YaHei", sans-serif';
const sockets=['Power','Navigation','Ordnance','Climb','Charge'];
// One dynamic atlas, one draw call. Each aperture is a socket in the Blender
// file so real head travel produces the same parallax on text and bezels.
export class Avionics{
 constructor(scene){
    const screen=document.createElement('canvas');
    screen.width=1040;screen.height=720;
    this.c=screen.getContext('2d',{alpha:false});
    const tex=this.texture=new T.CanvasTexture(screen);
    tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;
    const pos=[],uv=[],faces=[];
    for(const [i,id] of sockets.entries()){
       const {position,quaternion,scale}=library('cockpit').nodes.get(id);
       const j=pos.length/3,dial=i>=3;
       const point=(x,y)=>{
          const p=new T.Vector3(x-.5,y-.5,0).multiply(scale).applyQuaternion(quaternion).add(position);
          pos.push(p.x,p.y,p.z);
          uv.push((dial?400+x*120:x*400)/520,1-(i%3+1-y)/3)
       };
       if(dial){
          point(.5,.5);
          for(let k=0;k<=40;k++){
             point(.5+.5*Math.cos(k*TAU/40),.5+.5*Math.sin(k*TAU/40));
             if(k)faces.push(j,j+k,j+k+1)
          }
       }else{
          point(0,0);point(1,0);point(1,1);point(0,1);
          faces.push(j,j+1,j+2,j+2,j+3,j)
       }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(faces);
    const panel=new T.Mesh(g,instrumentInk(tex));
    scene.add(panel)
 }
 text(str,x,y,size,color=white,align='left',max=370){
    const c=this.c;
    c.fillStyle=color;c.font='650 '+size+'px '+font;c.textAlign=align;
    c.fillText(str,x,y,max)
 }
 rect(x,y,w,h,col){this.c.fillStyle=col;this.c.fillRect(x,y,w,h)}
 arc(x,y,r,col,thick=1,start=0,end=TAU){
    const c=this.c;c.beginPath();c.strokeStyle=col;c.lineWidth=thick;c.arc(x,y,r,start,end);c.stroke()
 }
 bar(x,y,w,h,ratio,color,n=1){
    this.rect(x,y,w,h,'#244654');
    this.rect(x,y,w*sat(ratio),h,color);
    for(let i=1;i<n;i++)this.rect(x+w*i/n,y,2,h,'#061827')
 }
 power(a,app){
    const hp=sat(a.hp/a.max),critical=hp<.24;
    const col=critical?hot:hp<.46?amber:sea;
    this.text('AP',12,24,18,col);
    this.text(Math.ceil(a.hp),50,24,37,critical?hot:white,'left',110);
    this.text('/ '+a.max,166,28,16,cool);
    this.text(a.pilot||app.ui.name(a.id),382,22,16,ice,'right',132);
    this.bar(14,47,371,11,hp,col,20);
    // The left MFD reports individual systems. The pilot can distinguish
    // a damaged drive, sensor or mount even when the hull still has AP.
    for(const [i,wear] of (a.wear||[]).entries()){
       const x=14+i%3*126,y=73+Math.floor(i/3)*24,k=1-wear*.001;
       const tint=k<=0?hot:k<.64?amber:ice;
       this.text(partName(a,i),x,y,14,tint,'left',64);
       this.text(k<=0?'失效':Math.ceil(k*100)+'%',x+115,y,14,k<.64?tint:white,'right',49);
       this.bar(x,y+9,115,2.5,k,tint,6)
    }
 }
 navigation(sim,seat){
    const c=this.c,a=sim.player,cos=Math.cos(a.yaw),sin=Math.sin(a.yaw),r=48;
    const range=sim.armada?sim.edge+40:116;
    const air=sim.entry&&!sim.entry.ground?sim.entry:null;
    this.text(air?'VEL   KM/S':'VEL   M/S',13,17,13,ice);
    this.text(air?'ALT   KM':'ALT    M',386,17,13,ice,'right');
    this.text(air?air.speed.toFixed(2):Math.round(seat.prev.length()).toString().padStart(3,'0'),11,48,35);
    this.text((air?air.altitude:a.alt).toFixed(1),389,48,35,white,'right',118);
    const state=air?air.altitude>108?'轨道减速':'大气突入':sim.fleet?(a.latch>=1?'甲板停靠':'轨道飞行'):a.airborne?(a.rising?'爬升':a.v.y<-.5?'下降':'腾空'):'地面';
    this.text(air?state:a.hot?'过热':a.motion?.braking>.3?'制动':a.dash||a.sprinting?'加力':state,13,94,17,a.hot?hot:sea);
    this.text(seat.mass.toFixed(1)+' T',386,94,16,cool,'right');
    this.rect(13,73,108,1.5,'#285563');this.rect(279,73,108,1.5,'#285563');
    // Seat load bars are the measured acceleration, independent of the
    // comfort slider. Show the two horizontal axes beside the scope.
    for(const [x,v] of [[131,seat.load.x],[267,seat.load.z]]){
       this.rect(x,15,3,90,'#1a4656');this.rect(x-3,59,9,2,cool);
       this.rect(x,60,3,-clamp(v*.073,-45,45),Math.abs(v)>410?amber:sea)
    }
    c.save();c.translate(200,60);
    c.beginPath();c.moveTo(0,0);c.arc(0,0,r,-2.38,-.76);c.closePath();
    c.fillStyle='#0d4852';c.fill();
    this.arc(0,0,r,'#5ca2ac',1.3);this.arc(0,0,r*.55,'#2e636f');
    for(let i=0;i<24;i++){
       this.rect(-.6,-r-3,1.2,i%6?3:8,i%6?cool:ice);c.rotate(PI/12)
    }
    this.rect(-.5,-r,1,r*2,'#38747f');this.rect(-r,-.5,r*2,1,'#38747f');
    const dot=(b,col,size,focus=false)=>{
       const x=b.p.x-a.p.x,z=b.p.z-a.p.z;
       const k=clamp(Math.hypot(x,z)*r/range,focus?12:4,r-4)/Math.max(.04,Math.hypot(x,z));
       const u=k*(-x*cos+z*sin),v=-k*(z*cos+x*sin);
       this.rect(u-size,v-size,2*size,2*size,col);
       if(focus)this.arc(u,v,7,white,1.35)
    };
    if(sim.fleet)for(const u of sim.fleet.units){
       if(!u.dead&&u.p&&a.p.distanceToSquared(u.p)<range*range)dot(u,u.team?'#e77963':'#68d5ed',u.ship?2:1.12)
    }
    if(sim.core)dot(sim.core,sea,3.5);
    for(const b of sim.actors)if(!b.dead&&b!==a)dot(b,b.team===a.team?ice:hot,3.5,b===a.target);
    if(a.target?.port)dot(a.target,amber,4,true);
    c.beginPath();c.moveTo(0,-7);c.lineTo(5,5);c.lineTo(0,3);c.lineTo(-5,5);c.closePath();
    c.fillStyle=sea;c.fill();c.restore()
 }
 ordnance(hud,a){
    const rows=hud.weaponRows(a),split=rows.length>6;
    const count=split?Math.ceil(rows.length/2):rows.length,step=116/count;
    for(const [i,[key,name,value,p,live,role]] of rows.entries()){
       const ult=role==='ult',k=ult?amber:live?sea:ice,y=2+(i%count+.5)*step,x=i>=count?200:0;
       if(live)this.rect(x+4,y-step/2,split?192:392,step-1,ult?'#462e14':'#0c4247');
       this.rect(x+7,y-8,39,16,live?k:'#123641');
       this.text(key,x+26,y,14,live?'#031121':k,'center',37);
       this.text(split&&(a.st.sf||a.st.sword)?name.split(' ').at(-1):name,x+51,y,split?13:16,live?k:white,'left',split?93:165);
       if(split)this.bar(x+51,y+8,140,1.5,p,k,5);
       else this.bar(224,y-2,67,4,p,k,5);
       this.text(value,x+(split?192:390),y,split?13:16,k,'right',split?45:92)
    }
 }
 dial(i,a){
    const c=this.c;
    const speed=a.motion?.velocity.y??a.v.y;
    const k=sat(i?a.gauge/100:.5+speed/120);
    const color=i?amber:Math.abs(speed)>41?hot:ice;
    c.save();c.translate(460,60+i*120);
    this.rect(-60,-60,120,120,'#05131e');
    this.arc(0,0,57,'#46778a',1.4);
    this.arc(0,0,50,'#234451',3,PI*.755,PI*2.245);
    this.arc(0,0,50,color,3,PI*.755,PI*(.755+k*1.49));
    c.save();c.rotate(-PI*.75);
    for(let j=0;j<=24;j++){
       this.rect(-.9,-45,1.8,j%4?4:9,j%4?cool:white);c.rotate(PI/16)
    }
    c.restore();
    this.text(i?'SP':'V/S',0,-17,13,cool,'center');
    this.text(i?Math.floor(a.gauge)+'%':(speed>=.5?'+':'')+Math.round(speed),0,4,18,white,'center');
    this.text(i?'必杀':'升降',0,34,13,color,'center');
    c.rotate(PI*1.5*(k-.5));c.beginPath();c.moveTo(-4,-52);c.lineTo(4,-52);c.lineTo(0,-30);
    c.closePath();c.fillStyle=color;c.fill();c.restore()
 }
 draw(app,seat){
    const c=this.c,sim=app.sim,a=sim.player;
    c.setTransform(2,0,0,2,0,0);c.textBaseline='middle';
    for(let i=0;i<3;i++){
       c.save();c.translate(0,120*i);
       const back=c.createLinearGradient(0,0,0,120);
       back.addColorStop(0,'#0a2634');back.addColorStop(.7,'#041520');back.addColorStop(1,'#071b25');
       this.rect(0,0,400,120,back);
       if(i===0)this.power(a,app);
       if(i===1)this.navigation(sim,seat);
       if(i===2)this.ordnance(app.hud,a);
       for(let y=0;y<120;y+=3)this.rect(0,y,400,.5,'#97ffff12');
       const glitch=seat.warning*(.5+.5*Math.sin(51*sim.t+2*i));
       if(glitch>.33){
          this.rect(0,0,400,120,'rgba(0,4,12,'+Math.min(.74,glitch)+')');
          for(let j=0;j<6;j++)this.rect(0,(j*47+Math.floor(sim.t*26)*31)%120,400,2,'#bdefff66');
          this.rect(123,46,154,28,'#43130de8');
          this.text('信号干扰',200,60,18,'#ffd5a0','center',142)
       }
       c.restore()
    }
    this.dial(0,a);this.dial(1,a);
    this.texture.needsUpdate=true
 }
}
