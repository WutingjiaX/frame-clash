import {V,clamp,sat,PI} from './common.js';
import {faults,partName,broken,tracking,focusPoint,MOUNT,DRIVE} from './wear.js';
import {stationNames,GENERATOR,BATTERY,ENGINE,HULL,REACTOR,DOCK,gunsReady,approach,active,center} from './warfleet.js';
import {boardingRange,serviceTime,screenReduction} from './armada.js';
import {supporting} from './support.js';
import {canTech} from './simulation/rules.js';

const ice='#75ebff',mint='#79ffd4',coral='#ff735c',gold='#ffc367',dim='#b6cce1',white='#f2faff';
const bg='rgba(3,14,29,.87)',face='-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
const font='oxanium';
const ink=(h,s,x,y,n,c=white,align='left',max=366,outline=0)=>h.text(s,x,y,n,c,align,face,650,outline,max);
const pct=b=>Math.ceil(b.hp*100/b.max);
const isAlly=a=>!a.team;
function brackets(h,x,y,r,color,len=8){
   for(const s of [-1,1])for(const k of [-1,1]){
      const X=x+r*s,Y=y+r*k;
      for(const [c,w] of [['#031224c1',4],[color,2]]){
         h.line(X,Y,X-s*len,Y,c,w);h.line(X,Y,X,Y-k*len,c,w)
      }
   }
}
function tape(h,x,y,w,ratio,c,height=4){
   h.rect(x,y,w,height,'#35465d');h.rect(x,y,w*sat(ratio),height,c)
}

export function targetPart(h,a,b,cam,x,y,lock){
   if(!lock||!b.wear||b.breed||b.down||h.app.input.touch||h.app.sim.watching)return;
   const partKey=h.app.input.usingPad?h.app.input.xbox.label('part'):h.app.input.bindings.label('part');
   const i=a.focus,failed=broken(b,i),lost=b.p.distanceTo(a.p)>tracking(a);
   if(lost){
      ink(h,'光学损坏   /   靠近至 96 m',x,y-16,15,gold,'center',193,4);
      return
   }
   if(i==null||i<0||i>=b.wear.length){
      if(h.app.sim.training||h.app.sim.t<8)ink(h,partKey+'   瞄准部位',x,y-13,13,white,'center',130,3);
      return
   }
   const p=h.project(focusPoint(a,b),cam),color=failed?coral:gold;
   if(!p.behind)brackets(h,p.x,p.y,10,color,5);
   const angle=b.yaw-Math.atan2(a.p.x-b.p.x,a.p.z-b.p.z);
   const covered=(i===MOUNT||i===DRIVE)&&Math.cos(angle)>-.43;
   const status=failed?'已破坏':covered?'需绕后':Math.ceil((1000-b.wear[i])/10)+'%';
   h.bar(x-86,y-32,170,27,bg,5);
   ink(h,partKey+'  '+partName(b,i),x-76,y-19,14,color,'left',103);
   ink(h,status,x+75,y-19,14,white,'right');
   tape(h,x-82,y-5,162,1-b.wear[i]/1000,color,3)
}

export function damagePanel(h,a,sim){
   if(!a.wear||a.dead||h.app.input.touch)return;
   const marks=a.wear.map((n,i)=>({n,i})).filter(o=>o.n>=360).sort((a,b)=>b.n-a.n).slice(0,2);
   if(!marks.length)return;
   const x=44,y=h.h-(180+h.mateOffset(sim))-(a.rack?.cells.filter(Boolean).length||0)*35-marks.length*29;
   for(const [j,{n,i}] of marks.entries()){
      const fail=n===1000,hot=fail?coral:gold,k=y+j*29;
      h.bar(x,k,236,26,bg,4);h.bar(x,k,3,26,hot,4);
      ink(h,partName(a,i),x+14,k+13,14,hot);
      if(!fail){
         tape(h,x+95,k+11,76,1-n*.001,hot);
         ink(h,Math.ceil(100-n/10)+'%',x+224,k+13,14,white,'right')
      }else ink(h,faults[i],x+224,k+13,14,white,'right',142)
   }
}

export function fleetLockName(sim,b){
   return b.port?sim.fleet.ships[b.shipId].name+' · '+stationNames[b.section]:b.st.name
}
// An off-camera lock must be distinct from the small arrows for other
// contacts. Work in camera space so a target directly behind stays finite.
export function fleetEdge(h,a,b,sim,cam){
   const v=center(b).applyMatrix4(cam.matrixWorldInverse);
   const dx=Math.atan2(v.x,-v.z),dy=-Math.atan2(v.y,Math.hypot(v.x,v.z));
   const t=Math.atan2(dy,dx),ux=Math.cos(t),uy=Math.sin(t);
   const r=Math.min((h.w*.5-115)/Math.max(.001,Math.abs(ux)),h.h*.31/Math.max(.001,Math.abs(uy)));
   const x=h.w*.5+r*ux,y=h.h*.5+r*uy;
   const c=b.team===a.team?mint:gold;
   h.ctx.save();h.ctx.translate(x,y);h.ctx.rotate(t);
   h.poly([15,0,-9,-12,-4,0,-9,12],bg,true,5);
   h.poly([15,0,-9,-12,-4,0,-9,12],c);
   h.ctx.restore();
   const top=y+(uy>.5?-44:16);
   h.bar(x-101,top,202,27,bg,5);
   ink(h,'锁定  '+fleetLockName(sim,b)+'  '+Math.round(a.p.distanceTo(b.p))+' m',x,top+13,14,c,'center',186)
}
export function shipSight(h,a,b,sim,cam,radial=''){
   const u=sim.fleet.ships[b.shipId],p=center(b),d=p.distanceTo(a.p);
   const pos=h.project(p,cam);
   if(pos.behind||pos.x<14||pos.x>h.w-14||pos.y<14||pos.y>h.h-14){
      if(!sim.wide&&b===a.target)fleetEdge(h,a,b,sim,cam);
      return
   }
   const x=pos.x,y=pos.y,s=b.section,ally=isAlly(b),c=ally?mint:s===REACTOR?gold:coral;
   const g=u.ports[GENERATOR],ratio=b.hp/b.max;
   const radius=clamp(11+910/(d+12),18,74)+h.lockT*62;
   if(!ally&&a.deck<0)for(const k of [GENERATOR,BATTERY,ENGINE,HULL]){
      const target=u.ports[k];if(!active(target)||target===b)continue;
      const q=h.project(center(target),cam);
      if(q.behind||Math.hypot(q.x-x,q.y-y)<radius+9)continue;
      const dx=q.x,dy=q.y;
      h.poly([dx-5,dy,dx,dy-5,dx+5,dy,dx,dy+5],'#06111dc4');
      h.poly([dx-5,dy,dx,dy-5,dx+5,dy,dx,dy+5],gold,true,1.35);
      if(d<93&&Math.abs(dy-y)>26)ink(h,['盾','炮','引','舰'][k],dx+11,dy,13,gold,'left',45,3)
   }
   brackets(h,x,y,radius,c,Math.min(14,radius*.48));
   h.disc(x,y,2.1,white);
   const margin=radial?h.w*.21+115:146;
   const xx=clamp(x,margin,h.w-margin),yy=clamp(y-radius-47,radial?h.h*.21:102,h.h-224);
   h.bar(xx-114,yy,221,36,bg,7);
   h.bar(xx-114,yy,4,36,c,7);
   ink(h,(u.flag?'旗舰':u.relay?'供能舰':'护航舰')+' '+u.name,xx-95,yy+12,14,c,'left',96);
   ink(h,stationNames[s],xx+100,yy+12,14,white,'right',96);
   tape(h,xx-100,yy+25,198,ratio,g.hp&&s===GENERATOR?ice:c,5);
   const outside=d>a.st.range+3;
   const note=ally?'归航':sim.fleet.guards(u)?'无敌':g.hp&&s!==GENERATOR?'护盾拦截':outside?'射程外':s===ENGINE&&u.face*(a.p.z-u.p.z)>-35*u.size?'绕到舰尾':pct(b)+'%';
   const k=clamp(y+radius+18,125,radial?h.h*.66:h.h-169);
   if(radial){
      h.bar(xx-122,k-11,239,22,bg,5);
      h.text(Math.round(d)+' m',xx-111,k+1,14,white,'left',font,650);
      ink(h,radial,xx-51,k+1,13,mint,'left',101);
      ink(h,note,xx+108,k+1,13,ally?mint:outside?gold:c,'right',53);
      return
   }
   h.bar(xx-64,k-11,123,22,bg,5);
   h.text(Math.round(d)+' m',xx-51,k+1,14,white,'left',font,650);
   ink(h,note,xx+53,k+1,13,ally?mint:outside?gold:c,'right',53)
}
function header(h,u,sim){
   const ally=isAlly(u),c=ally?ice:coral,x=ally?h.w/2-369:h.w/2+109,y=24,w=260;
   h.bar(x-3,y-7,w,58,bg,10);h.bar(x-3,y-7,3,58,c,10);
   ink(h,(ally?'我方  ':'敌方  ')+u.name+'  /  '+sim.fleet.count(u.team)+' 艘',x+17,y+7,15,c);
   h.text(pct(u)+'%',x+244,y+7,16,white,'right',font,700);
   tape(h,x+14,y+20,230,u.hp/u.max,c,6);
   const g=u.ports[GENERATOR];
   tape(h,x+12,y+34,129,g.hp/g.max,'#84bdff',3);
   const n=sim.fleet.guards(u);
   ink(h,n?'无敌 · 护航 '+n:g.hp?'护盾 '+pct(g)+'%':'护盾离线',x+242,y+36,12,n||!g.hp?gold:dim,'right',98)
}
export function shipsRadar(h,sim,f,r,x,y,radius,scale){
   const a=sim.player;
   for(const ship of sim.fleet.ships)if(active(ship)){
      const q=ship.p.clone().sub(a.p),v=V(q.dot(r)*scale,-q.dot(f)*scale).clampLength(3,radius-6);
      const sx=x+v.x,sy=y+v.y,k=ship.flag?6.6:ship.relay?4.4:3.6,c=ship.team?coral:ice;
      h.poly([sx-k,sy,sx,sy-k,sx+k,sy,sx,sy+k],c,!ship.flag,1.6);
      if(a.target?.shipId===ship.index)h.arc(sx,sy,k+3,white,1.6)
   }
   // The patrol dots share the fleet map's distance scale. Draw incoming
   // bearings outside the central cluster so they don't hide the pilot.
   for(const u of sim.fleet.fighters)if(!u.dead&&u.run?.key===a.key){
      const q=u.p.clone().sub(a.p),angle=Math.atan2(-q.dot(f),q.dot(r));
      h.arc(x,y,26,bg,6,angle-.21,angle+.21);
      h.arc(x,y,26,gold,3,angle-.18,angle+.18)
   }
}
export function fleetHUD(h,sim,cam){
   const a=sim.player,f=sim.fleet,b=a.target,home=f.flag(0),foe=f.flag(1);
   header(h,home,sim);header(h,foe,sim);
   const x=44,y=99;
   const target=b?.port&&f.ships[b.shipId];
   if(target&&b.team&&a.deck<0){
      const n=f.guards(target);
      h.bar(x,y,216,74,bg,9);
      ink(h,target.name+'   /   舰体 '+pct(target)+'%',x+19,y+15,15,white);
      const list=target.ports;
      for(const [k,name] of ['护盾','舰炮','引擎'].entries()){
         const left=x+17+k*65,device=list[k],c=device.hp?k===b.section?gold:dim:coral;
         ink(h,device.hp?name:'瘫痪',left,y+39,13,c);tape(h,left,y+54,51,device.hp/device.max,c)
      }
      if(n)ink(h,'旗舰无敌   /   剩余 '+n+' 艘护航舰',x+8,y+94,14,gold,'left',219,3)
      else if(sim.screened(a,target))ink(h,'敌机掩护   /   对舰伤害 −'+screenReduction+'%',x+8,y+94,14,gold,'left',219,3)
   }
   if(sim.cd>0)return;
   const mid=h.w/2,base=h.app.cockpit?.active?h.h*.744:h.h-34;
   const pad=h.app.input.usingPad,bind=(name,k)=>pad?h.app.input.xbox.label(name):h.app.input.bindings?.label(name)??k;
   const supply=sim.nearbyShip(a),nav=b?.section===DOCK;
   const boarder=sim.actors.find(q=>q.team&&!q.dead&&q.deck===home.index);
   const counter=a.deck<0&&!a.dead&&!sim.watching&&!supporting(a)&&sim.counterTarget(a);
   if(!a.dead&&boarder){
      h.bar(mid-365,81,253,36,bg,9);
      ink(h,'敌军登舰   /   核心 '+pct(home.ports[REACTOR])+'%   '+bind('home','N')+' 回防',mid-349,96,14,coral,'left',224);
      tape(h,mid-351,108,223,home.ports[REACTOR].hp/home.ports[REACTOR].max,coral,4)
   }
   const assist=target?.team&&f.guards(target)?'目标无敌':!gunsReady(home)?'主炮瘫痪':home.salvo?'齐射 '+Math.ceil(home.salvo)+'s':'旗舰齐射';
   let cue='',tone=gold;
   if(a.deck>=0)cue=a.latch<1?'磁力锚接入  /  正在登舰':'反应堆暴露    '+bind('fire','J')+' / '+bind('melee','K')+' 攻击    '+Math.ceil(a.stay)+' s    '+bind('up','空格')+'脱离';
   else if(counter&&!a.service){
      cue=bind('lock','Tab')+'  反锁来袭敌机   /   '+counter.st.name;tone=coral
   }else if(supply&&supply.team===a.team&&supply.flag){
      cue=a.supplyCD?'补给冷却  '+Math.ceil(a.supplyCD)+' s':'按住 '+bind('board','B')+'   修复部件 · 补充弹药和耐久';tone=mint
   }else if(target?.team&&f.guards(target))cue='先击沉所有护航舰    '+bind('lock','Tab')+' 切换目标';
   else if(supply?.team&&!f.guards(supply)&&supply.ports[0].hp===0)cue=bind('board','B')+'   登舰突袭    /    摧毁反应堆';
   else if(nav){cue=(pad?'前推 + '+bind('dash'):h.app.input.bindings.prompt('W + Shift'))+'  返航     距补给区 '+Math.ceil(Math.max(0,approach(a.p,home)-boardingRange))+' m';tone=mint}
   else if(a.breakthroughUntil>sim.t){cue='已突破掩护   /   对舰全伤害  '+Math.ceil(a.breakthroughUntil-sim.t)+' s';tone=mint}
   else if(target&&target.team&&!target.ports[0].hp)cue='已破盾  /  距登舰区 '+Math.ceil(Math.max(0,approach(a.p,target)-boardingRange))+' m';
   else if(sim.t<9)cue='先击落掩护敌机，再突击护航舰';
   // Keep the return lock visible on the shortcut strip during a recovery
   // or pursuit. The larger prompt shares its row with those actions.
   if(cue&&!a.dead&&!a.down&&!canTech(a)&&!a.escapeWindow&&!a.riposte&&!a.pursueTime&&!a.bindTime){
      const row=h.app.cockpit?.active?base-94:h.h-148;
      h.bar(mid-186,row-16,366,32,bg,6);
      ink(h,cue,mid,row,16,tone,'center',342);
      if(a.service)tape(h,mid-175,row+15,350,a.service/serviceTime,tone,3)
   }
   h.bar(mid-(pad?354:289),base,pad?700:570,33,bg,8);
   const shortcuts=[['T','切换任务'],['Tab',counter?'反锁':'换锁'],['Z',b?.port?'选设备':'选部位'],['Y',assist],['N','返航'],['B','登舰 / 补给']];
   for(const [i,[label,action]] of shortcuts.entries()){
      const key=bind(['dummy','lock','part','salvo','home','board'][i],label);
      const k=mid+(pad?-342+[0,121,217,321,456,553][i]:-276+[0,99,180,259,371,446][i]),w=pad?43:i===1?31:20;
      const c=i===1&&counter?coral:i===3&&(!gunsReady(home)||home.salvo)?dim:ice;
      h.rect(k,base+8,w,20,'#add8ff24');
      h.text(key,k+w*.5,base+19,13,c,'center',font,700,0,w-2);
      ink(h,action,k+w+6,base+19,13,i===1&&counter?coral:white)
   }
   // Mark the one or two pilots actually making an attack pass. Do not
   // flood the target cycle or paint all 72 patrol machines on the HUD.
   for(const u of f.fighters)if(!a.dead&&!u.dead&&u.run?.key===a.key){
      const k=h.project(u.p,cam);
      if(k.behind||k.x<24||k.x>h.w-24||k.y<40||k.y>base-24)continue;
      const radius=clamp(730/Math.max(1,u.p.distanceTo(cam.position)),11,36);
      const aiming=u.aim===a||u.fire>0;
      brackets(h,k.x,k.y,radius,aiming?coral:gold,6);
      if(aiming&&Math.hypot(k.x-mid,k.y-h.h*.5)>90)
         ink(h,'量产机  '+Math.round(u.p.distanceTo(a.p))+' m',k.x,k.y-radius-12,13,coral,'center',108,3)
   }
   for(const r of f.rounds)if(!a.dead&&r.source.ship&&(r.threat===a.key||r.pilot===a)){
      const k=h.project(r.to,cam);
      if(k.behind)continue;
      const ratio=r.age/r.travel;
      h.arc(k.x,k.y,26+22*(1-ratio),coral,3,-PI/2,PI*2*ratio-PI/2);
      ink(h,'舰炮  '+Math.max(0,r.travel-r.age).toFixed(1)+'s',k.x,k.y+57,14,coral,'center',124,4)
   }
}

export function feedback(h,e){
   const {type,a,b}=e;
   if(type==='fracture'&&(a?.isPlayer||b?.isPlayer))h.message((b.isPlayer?'我方':'敌方')+partName(b,e.part)+'损坏',1.66,b.isPlayer?coral:gold);
   if(type==='systemDown'&&a?.isPlayer)h.message((e.raidPart||stationNames[e.section])+'已摧毁',1.28,gold);
   if(type==='flagExposed'){
      const enemy=h.app.sim.fleet.ships[e.ship].team;
      h.message(enemy?'敌方旗舰无敌解除   集火破盾':'我方旗舰无敌解除   回防',2.1,enemy?mint:coral)
   }
   if(type==='interceptor'&&a?.team)h.message('敌方王牌正在拦截',1.6,coral);
   if(type==='boarding'&&a?.team&&h.app.sim.fleet.flag(0).index===e.ship)h.message('我方旗舰遭到登舰突袭',2,coral);
   if(type==='order'&&a?.isPlayer)h.message(e.name,1.23,ice);
   if(type==='shipRefit'&&a?.isPlayer)h.message('补给完成  ·  全部部件修复',1.5,mint);
   if(type==='sunk'&&a?.isPlayer)h.message(e.core?'反应堆殉爆  /  击沉':'击沉敌舰',1.7,gold)
}
