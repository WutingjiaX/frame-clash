import {SQUAD} from './content/modes.js';
import {V,PI,clamp,sat} from './common.js';
import {canAim,centerOf,facing} from './simulation/rules.js';
import {modes,dummies} from './simulation/match.js';
import {groundedPose,downLabel} from './knockdown.js';
import {tracking} from './wear.js';
import {shipSight,targetPart,fleetHUD,damagePanel,fleetLockName} from './tactical.js';
import {fmtTime} from './icons.js';
import {instruments} from './instruments.js';
import {center} from './warfleet.js';
import {velocity,heading as azimuth,radialLabel,viewLabel} from './flightData.js';

const mint='#8effe5',ice='#91ecff',white='#f3feff',orange='#ffcb75',red='#ff7764';
const line='#a0ffefc7',shadow='#031420dc',dim='#99cbd3',numbers='oxanium',face='-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
const label=(h,s,x,y,n,c=white,align='center',max=240)=>h.text(s,x,y,n,c,align,face,650,3,max);
const num=(h,s,x,y,n,c=white,align='center')=>h.text(s,x,y,n,c,align,numbers,650,2.5);

// Collimated marks are projected using the actual world camera. The reticle
// follows the gun axis, independently of harness motion and the target box.
function combiner(h,sim,cam){
   const w=h.w,H=h.h,m=w/2,c=h.ctx,a=sim.player,cabin=h.app.cockpit;
   const pitch=a.pitch||0,co=Math.cos(pitch);
   const aim=V(Math.sin(a.yaw)*co,Math.sin(pitch),Math.cos(a.yaw)*co);
   const {x,y,behind}=h.project(aim.multiplyScalar(80).add(cam.position),cam);
   const color=a.guard?ice:a.hot?orange:mint;
   c.save();
   c.shadowColor='#003136';c.shadowBlur=3;
   const inside=(x,y)=>x>w*.218&&x<w*.782&&y>H*.16&&y<H*.732;
   // Flight path vector, projected separately from the gun. It drifts
   // away from the sight during a boost, deck motion or lateral slip.
   const v=velocity(a);
   if(v?.lengthSq()>9){
      const p=h.project(v.clone().normalize().multiplyScalar(80).add(cam.position),cam);
      if(!p.behind&&inside(p.x,p.y)&&(behind||Math.hypot(x-p.x,y-p.y)>40)){
         h.arc(p.x,p.y,6,shadow,3.3);h.arc(p.x,p.y,6,ice,1.5);
         h.line(p.x,p.y-6,p.x,p.y-12,ice,1.6);
         for(const side of [-1,1])h.line(p.x+6*side,p.y,p.x+15*side,p.y,ice,1.6)
      }
   }
   if(!behind&&inside(x,y)){
      h.disc(x,y,2.8,shadow);h.disc(x,y,1.7,white);
      for(const s of [-1,1]){
         const t=s<0?PI:0;
         h.arc(x,y,14,shadow,4,t-.61,t+.61);h.arc(x,y,14,color,1.65,t-.61,t+.61);
         h.line(x+18*s,y,x+31*s,y,color,1.7);h.line(x+31*s,y,x+36*s,y+5,color,1.6)
      }
      h.line(x,y-24,x,y-14,color,1.5);
      if(a.charge)h.arc(x,y,21,orange,2.4,-PI/2,-PI/2+2*PI*sat(a.charge/.7));
      if(a.act?.kind==='bazooka'){
         const k=sat((a.act.poseT??a.act.t)/a.act.len);
         h.arc(x,y,24,shadow,4,-PI/2,-PI/2+2*PI*k);
         h.arc(x,y,24,orange,2.4,-PI/2,-PI/2+2*PI*k)
      }
   }
   // Heading strip and pitch ladder move with world attitude, not with
   // the enclosure. Avoid drawing the ladder on top of the near target.
   const heading=-cabin.yaw*180/PI,datum=sim.watching||sim.armada?.182:.117;
   const f=H*.5*cam.projectionMatrix.elements[5],Y=H*datum;
   for(let i=Math.floor(heading/5)-5;i<=Math.floor(heading/5)+5;i++){
      const dx=f*Math.tan((i*5-heading)*PI/180);
      const fade=sat((w*.173-Math.abs(dx))/(w*.055));
      if(!fade||Math.abs(dx)<29)continue;
      c.globalAlpha=fade*.87;h.line(m+dx,Y-5,m+dx,Y+(i%2?-1:4),line,1.45);
      if(i%2===0)num(h,String((i*5+3600)%360).padStart(3,'0'),m+dx,Y+15,12,mint)
   }
   c.globalAlpha=1;
   h.poly([m-25,Y-10,m+25,Y-10,m+25,Y+9,m+5,Y+9,m,Y+14,m-5,Y+9,m-25,Y+9],shadow);
   h.poly([m-25,Y-10,m+25,Y-10,m+25,Y+9,m+5,Y+9,m,Y+14,m-5,Y+9,m-25,Y+9],mint,true,1.3);
   num(h,azimuth(cabin.yaw),m,Y,16,mint);
   if(cabin.looking>.16){
      const body=m+clamp(Math.atan2(Math.sin(cabin.yaw-a.yaw),Math.cos(cabin.yaw-a.yaw))*f,-w*.173,w*.173);
      h.poly([body-5,Y-15,body,Y-22,body+5,Y-15],orange);
      label(h,'机首  '+azimuth(a.yaw)+'°',body,Y-32,13,orange)
   }
   c.translate(m,H/2);c.rotate(cabin.bank);
   const elevation=cam.rotation.x*180/PI;
   for(let deg=Math.floor(elevation/10)*10-10;deg<elevation+20;deg+=10){
      const v=f*Math.tan((elevation-deg)*PI/180);
      if(Math.abs(v)>H*.199||Math.abs(deg)>=90)continue;
      c.globalAlpha=.75*sat((H*.21-Math.abs(v))/(H*.075));
      for(const side of [-1,1]){
         const start=w*.125*side,end=start+(.046*w)*side;
         if(deg<0)c.setLineDash([7,5]);
         h.line(start,v,end,v,line,deg===0?2:1.2);c.setLineDash([]);
         h.line(end,v,end,v+Math.sign(deg)*6,line,1.45);
         num(h,deg>0?'+'+deg:deg,end+side*18,v,12,mint)
      }
   }
   c.restore()
}

function target(h,a,b,sim,cam){
   const lock=b===a.target,friend=b.team===a.team,c=h.ctx,w=h.w,H=h.h;
   const d=b.p.distanceTo(a.p),down=groundedPose(b);
   const p=b.port?center(b):centerOf(b,4.1-down*1.99);
   const local=p.clone().applyMatrix4(cam.matrixWorldInverse);
   const {x,y}=h.project(p,cam);
   const col=b.tint||(friend?ice:orange);
   if(local.z>-.16||x<w*.216||x>w*.784||y<H*.166||y>H*.708){
      if(!lock)return;
      // Point to the nearer edge even with a target exactly behind. Project
      // the bearing on the unit sphere, avoiding 1/z at the camera plane.
      const dx=Math.atan2(local.x,-local.z),dy=-Math.atan2(local.y,Math.hypot(local.x,local.z));
      const t=Math.atan2(dy,dx),u=Math.cos(t),v=Math.sin(t);
      const r=Math.min(w*.251/Math.max(.001,Math.abs(u)),H*(v>0?.178:.285)/Math.max(.001,Math.abs(v)));
      const X=w/2+u*r,Y=H/2+v*r;
      c.save();c.translate(X,Y);c.rotate(t);
      h.poly([13,0,-9,-12,-4,0,-9,12],shadow,true,5);
      h.poly([13,0,-9,-12,-4,0,-9,12],col);c.restore();
      const name=sim.armada?fleetLockName(sim,b)+'  ':'';
      label(h,(local.z>0?'视野后方  ':'目标  ')+name+Math.round(d)+' m',X,Y+22,14,col);
      const radial=radialLabel(a,b);
      if(radial)label(h,radial,X,Y+40,13,white);
      return
   }
   if(b.port&&sim.raid)return;
   if(b.port)return shipSight(h,a,b,sim,cam,radialLabel(a,b));
   if(!lock){
      const y1=clamp(y-11-2250/(d+4),H*.18,H*.67);
      h.poly([x-6,y1-3,x,y1+3,x+6,y1-3],col,true,2);
      if(!b.breed&&(!sim.armada||sim.actors.length<=6))label(h,b.pilot||h.app.ui.name(b.id),x,y1-14,13,col);
      return
   }
   const rotating=!canAim(a,b),cover=!sim.line(a,b),melee=d<=a.st.reach;
   const color=friend?ice:cover||rotating?dim:melee?orange:red;
   const px=H*.5*cam.projectionMatrix.elements[5]*3.95/Math.max(.24,-local.z);
   const r=clamp(px+15,34,H*.144)+h.lockT*50,edge=Math.min(24,r*.295);
   const Y=clamp(y,H*.157+r,H*.706-r);
   c.save();
   if(cover)c.setLineDash([5,4]);
   for(const sx of [-1,1])for(const sy of [-1,1]){
      const X=x+sx*r,yEdge=Y+sy*r;
      for(const [ink,n] of [[shadow,4.1],[color,2.1]]){
         h.line(X,yEdge,X,yEdge-sy*edge,ink,n);h.line(X,yEdge,X-sx*edge,yEdge,ink,n)
      }
      h.line(X-sx*5,yEdge-sy*5,X-sx*5,yEdge-sy*10,white,1)
   }
   c.restore();
   // At saber range the target may fill the canopy. Keep its name above
   // both the bore and the silhouette so the crosshair stays unobstructed.
   const top=clamp(Math.min(Y-r-25,H*.353),H*(sim.armada?.225:.203),H*.61);
   const below=Math.min(Y+r+18,H*.658),X=clamp(x,w*.215+94,w*.785-94);
   h.rect(X-84,top-12,168,24,shadow);
   h.rect(X-84,top-12,3,24,color);
   h.text(b.pilot||h.app.ui.name(b.id),X-73,top+1,15,white,'left',face,650,0,99);
   num(h,Math.ceil(b.hp),X+74,top+1,15,color,'right');
   h.rect(X-84,top+12,168,4,shadow);h.rect(X-84,top+12,168*sat(b.hp/b.max),4,color);
   if(b.heat||b.broken)h.rect(X-84,top+17,168*sat(b.broken?b.broken/b.st.breakTime:b.heat/b.st.stability),3,b.broken?mint:orange);
   targetPart(h,a,b,cam,X,top-13,true);
   let note=cover?'掩体遮挡':d>tracking(a)?'超出锁定距离':rotating?'转向中':melee?(facing(b,a)>1.88?'背击机会':'格斗距离'):d>a.st.range?'射程外':'';
   if(b.down)note=downLabel(b)+' '+b.fall.toFixed(1)+' s';
   else if(b.broken)note='失衡 ×1.3';
   else if(b.exposed)note='问题暴露 +15%';
   const radial=radialLabel(a,b);
   const span=radial?94:34;
   h.rect(X-span,below-11,span*2,22,shadow);
   num(h,Math.round(d)+' m',X-span+34,below+1,15,white);
   if(radial){
      h.rect(X-26,below-7,1,14,line);
      label(h,radial,X+34,below+1,14,mint,'center',108)
   }
   if(note)label(h,note,X,below+24,15,orange);
   if(h.hitT&&h.hitTarget===b){
      const t=sat(h.hitT/.164),k=10+t*8;
      for(const i of [-1,1])for(const j of [-1,1])h.line(x+i*k,y+j*k,x+i*(k+12),y+j*(k+12),h.hitColor,1+3*t)
   }
}

function vignette(h){
   const c=h.ctx,w=h.w,H=h.h;
   c.save();
   const g=c.createRadialGradient(w*.5,H*.42,H*.21,w*.5,H*.42,w*.53);
   g.addColorStop(0,'#04223800');g.addColorStop(.58,'#0224370a');
   g.addColorStop(.82,'#05283722');g.addColorStop(1,'#010d1f5c');
   c.fillStyle=g;c.fillRect(0,0,w,H);

   c.restore()
}

function instrumentsHUD(h,sim){
   const a=sim.player,w=h.w,H=h.h,mid=w/2;
   const top=H*.04,right=w*.866;
   if(!sim.watching){
      const clock=sim.training?'TRAINING':fmtTime(Math.ceil(sim.timeLeft));
      label(h,clock,mid,top,sim.training?17:22,sim.timeLeft<30?red:white);
      const task=sim.mission?sim.mission.name:sim.cfg.driveTest?'动力试驾':sim.training?'T   靶机 · '+dummies[sim.dummy]:sim.cfg.online?'联机对战':modes[sim.mode].name;
      const text=sim.mission?(sim.story?.chapter.era||'U.C. 0079'):sim.mode===SQUAD?'增援    '+sim.reserves.join('  /  '):sim.armada?'':sim.fleet?'击落  '+sim.fleet.tally:'';
      label(h,task+'    '+text,right,top,15,mint,'right',218);
      if(h.app.s.fps)num(h,h.app.fps+' FPS',w*.95,top,14,white,'right')
   }
   if(sim.mode===SQUAD){
      const mates=sim.actors.filter(b=>b.team===a.team&&b!==a);
      for(const [i,mate] of mates.entries()){
         const y=H*.148+i*26;
         label(h,'僚机 '+(i+1)+'   '+(mate.dead?(mate.respawn?'增援中':'已击破'):mate.pilot||h.app.ui.name(mate.id)),right,y,15,ice,'right',192);
         h.rect(right-134,y+12,134*sat(mate.hp/mate.max),3,ice)
      }
   }
   if(!sim.story?.restricted&&(a.guard||a.field||a.hot||a.escapeCD||a.heat||a.broken||a.desk)){
      const cue=a.hot?'推进过热':a.field?'屏障  '+a.field.toFixed(1)+' s':a.guard?a.guardTime<.184?'精准格挡':'格挡中':a.broken?'失衡':a.escapeCD?'脱身  '+a.escapeCD.toFixed(1)+' s':a.desk?'共同成长  Lv.'+a.desk.level+'    样本 '+a.desk.samples+'/5':'稳定度';
      label(h,cue,w*.732,H*.681,16,a.hot||a.broken?orange:mint);
      if(a.heat||a.broken){
         h.rect(w*.732-66,H*.681+13,132,4,shadow);
         h.rect(w*.732-66,H*.681+13,132*sat(a.broken?a.broken/a.st.breakTime:a.heat/a.st.stability),4,orange)
      }
   }
}

export function canopy(h,sim,cam,dt){
   const a=sim.player,H=h.h;
   const cabin=h.app.cockpit;
   vignette(h);instrumentsHUD(h,sim);
   if(cabin.looking>.16){
      const x=h.w/2,y=H*.922;
      h.rect(x-162,y-15,324,30,shadow);
      h.rect(x-162,y-15,3,30,mint);
      label(h,viewLabel(cabin.lookX,cabin.lookY,cabin.ventral),x-65,y+1,15,white,'center',180);
      h.rect(x+37,y-9,1,18,line);
      label(h,h.app.input.headDrag?'松开回正':'自由观察',x+98,y+1,14,mint)
   }
   const hint=h.app.cockpit.hint;
   if(hint&&h.w>1000&&!sim.armada&&!sim.watching&&!h.app.input.touch){
      h.ctx.save();h.ctx.globalAlpha=sat(hint*1.5);
      label(h,h.app.input.usingPad?'全周天 · 右摇杆转头':'全周天 · 按住中键或 Alt 转头',h.w*.29,H*.04,14,mint,'center',h.w*.185);
      h.ctx.restore()
   }
   if(sim.cd<.68&&!sim.odessa?.locked&&!sim.story?.restricted){
      combiner(h,sim,cam);
      for(const b of sim.actors)if(!b.dead&&a!==b&&b!==a.target)target(h,a,b,sim,cam);
      if(a.target&&!a.target.dead)target(h,a,a.target,sim,cam)
   }
   if(!sim.watching){
      if(sim.armada)fleetHUD(h,sim,cam);
      if(sim.cfg.driveTest)instruments(h,sim);
      h.ctx.save();h.ctx.translate(h.w*.209-40,Math.min(0,H*.726-H+154));
      if(!sim.story?.restricted){h.modules(a,sim);damagePanel(h,a,sim)}
      h.ctx.restore();
      h.recoveryPrompt(a,sim,H*.702);
      if(!sim.odessa?.locked&&!sim.story?.restricted)h.targeting(sim)
   }
   h.messages(sim,cam,dt)
}
