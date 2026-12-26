import {raidHUD} from './raidHUD.js';
import {formatSize,sizes} from './formation.js';
import {follow,downLimit,linkDuration} from './links.js';
import {awakenings,redArmorReduction} from './awakening.js';
import {missionHUD,opening} from './campaignHUD.js';
import {cycleTime} from './career.js';
import {canopy} from './canopy.js';
import {sector} from './flightData.js';
import {instruments} from './instruments.js';
import {feedback,shipSight,shipsRadar,targetPart,fleetHUD,damagePanel} from './tactical.js';
import {broken,SHIELD,MOUNT,tracking} from './wear.js';
import {modules} from './modules.js';
import {statusText} from './auxiliary.js';
import {landAt,fireAt,mountAt,releaseAt} from './support.js';
import {updatePad} from './touch.js';
import {cutRange,impulseReach,V,T,clamp,sat,rand,damp,lerp,smoothstep,PI,TAU,units,arenas} from './common.js';
import {rushBlock,canAim,facing,canTech,techCost,nearbyThreat,escapeCooldown,modes,centerOf,forward,right,dummies} from './battle.js';
import {auxiliaryMoves,barrier} from './showcase.js';
import {fmtTime} from './icons.js';
import {downLabel,total,liftCost,groundedPose} from './knockdown.js';
const lime='#d5fc4a',cyan='#52edff',red='#ff5147',orange='#ffb820',silver='#b5cbe0',white='#ffffff',dark='rgba(3,13,26,.84)',pale='#ecf5ff',thin='#c5e4ff47';
const type='barlow-condensed',digit='oxanium',font='-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
const half=PI/2;
const linkedStrokes={reap:'横斩',reverse:'反刃',vault:'上挑',return:'回身',breaker:'重斩',cross:'斜斩',rise:'反挑'};

export class HUD{
 constructor(app){
    this.app=app;this.el=document.getElementById('hud');this.ctx=this.el.getContext('2d');this.resize();this.reset()
 }
 reset(){
   this.mxHint='';this.mxUntil=0;
   this.warnAt=0;this.scanAt=0;this.threat=null;this.time=0;this.damage=[];this.note='';this.noteT=0;this.alertT=0;this.special='';this.hitT=0;this.redT=0;this.impactFrom=0;this.kick=0;this.health=1;this.lockT=0;this.flash=0;this.showGuide=8.4;this.bigMsg='';this.bigTime=0;this.cutT=0;this.ready=this.cutReady=false;this.endTime=0
 }
 resize(){
   const pixel=Math.min(window.devicePixelRatio,2);
   this.el.width=Math.ceil(innerWidth*pixel);this.el.height=Math.ceil(innerHeight*pixel);
   const scale=this.app.input.touch?clamp(Math.min(innerWidth,innerHeight)/620,.6,1):clamp(Math.min(innerHeight/850,innerWidth/1400),.45,2.8);
   this.w=innerWidth/scale;this.h=innerHeight/scale;this.scale=scale;
   this.ctx.setTransform(scale*pixel,0,0,scale*pixel,0,0)
 }
 clear(){this.ctx.clearRect(0,0,this.w,this.h)}
 text(str,x,y,size,color=white,align='left',face=font,weight=600,out=0,max=500){
    const c=this.ctx;c.font=weight+' '+size+'px '+face;c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;
    if(out){c.strokeStyle='rgba(2,9,19,.81)';c.lineJoin='round';c.lineWidth=out;c.strokeText(str,x,y,max)}
    c.fillText(str,x,y,max)
 }
 rect(x,y,w,h,color){const c=this.ctx;c.fillStyle=color;c.fillRect(x,y,w,h)}
 line(x,y,X,Y,color,width=1){const c=this.ctx;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=width;c.strokeStyle=color;c.stroke()}
 poly(points,color,stroke=false,w=1){
   const c=this.ctx;c.beginPath();c.moveTo(points[0],points[1]);
   for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.closePath();
   if(stroke){c.strokeStyle=color;c.lineWidth=w;c.stroke()}else{c.fillStyle=color;c.fill()}
 }
 bar(x,y,w,h,color,s=h*.34){
   this.poly([x+s,y,x+w+s,y,x+w,y+h,x,y+h],color)
 }
 arc(x,y,r,col,width=2,start=0,end=TAU){
   const c=this.ctx;c.beginPath();c.arc(x,y,r,start,end);c.strokeStyle=col;c.lineWidth=width;c.stroke()
 }
 disc(x,y,r,col){
   const c=this.ctx;c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=col;c.fill()
 }
 project(p,cam){
   const pos=p.clone().project(cam),behind=pos.z>=1;
   return {x:(1+(behind?-1:1)*pos.x)*this.w*.5,y:(1-(behind?-1:1)*pos.y)*this.h*.5,behind}
 }
 message(s,t=1.1,color=lime){this.note=s;this.noteT=t;this.noteCol=color}
 event(e){
   const {a,b,type}=e;
   feedback(this,e);
   if(type==='storyHit'){
      this.redT=e.guard?.079:.31;this.impactFrom=Math.atan2(-e.dir.x,-e.dir.z);
      this.impactAmount=e.amount;this.impactPower=e.power;this.guarded=e.guard;return
   }
   if(type==='navalHit'&&a.isPlayer)return this.event({...e,type:'damage',guard:e.screen,power:e.power??.4,heavy:!!e.heavy});
   if(type==='auxHint'&&a.isPlayer){this.mxHint=e.msg;this.mxUntil=this.time+1.52;return}
   if(type==='aux'){
      if(a.isPlayer&&e.stage==='prime')this.mxUntil=0;
      return
   }
   if(type==='damage'){
      if(a.isPlayer||a.tint){
         this.hitT=.164;this.hitPower=e.power;this.hitColor=e.guard?cyan:e.heavy?orange:white;
         this.hitTarget=b;
         if(this.app.s.damage){
           const before=this.damage.at(-1);
           if(before&&before.b===b&&before.t<.079){
              before.amount+=e.amount;before.t=.023
           }else this.damage.push({b,p:e.pos.clone(),amount:e.amount,t:0,dx:rand(45,106),dy:rand(-34,0),color:e.guard?cyan:e.finish||e.kind==='slash'?orange:white})
         }
      }
      if(b.isPlayer){
         this.redT=e.guard?.079:.31;
         // A direct shell applies force along the shooter's current
         // bearing. The pilot sees the strike on the actual side hit,
         // even if the shooter has crossed behind during flight.
         const x=e.pos?.x-b.p.x,z=e.pos?.z-b.p.z;
         const contact=this.app.cockpit?.active&&(e.kind==='shell'||e.kind==='mortar')&&x*x+z*z>.04;
         this.impactFrom=contact?Math.atan2(x,z):Math.atan2(-e.dir.x,-e.dir.z);
         if(this.app.cockpit?.active){
            // Drop the cached ETA as soon as a hit lands. The next scan can
            // still point out a different shell in the same salvo.
            this.threat=null;this.scanAt=0
         }
         this.impactAmount=e.amount;this.impactPower=e.power;this.guarded=e.guard
      }
   }
   if(type==='blast'&&e.kind==='stamp'&&a.isPlayer)this.message('盖章！',.51,orange);
   if(type==='growth'&&!a.team&&!a.tint)this.message('共同成长  ·  全队耐久 +120',1.4,lime);
   if(type==='rework'&&a.isPlayer)this.message('没盖着！返工 0.8 秒',.86,orange);
   if(type==='damage'&&b.isPlayer&&a.desk&&e.kind==='slash')this.message('问题暴露  ·  受伤 +15%',1.1,orange);
   if(type==='damage'&&a.isPlayer&&e.kind==='facts')this.message('数据说话  ·  '+e.amount,.9,cyan);
   if(type==='awaken')this.message((a.tint?a.badge+' 觉醒':a.isPlayer?'觉醒':a.team?'敌方觉醒':'友军觉醒')+'  /  '+awakenings[a.id][0]+(a.st.sword?'　减伤 '+redArmorReduction*100+'%':''),1.25,a.tint||(a.team?red:cyan));
   if(type==='awakeDenied'&&a.isPlayer)this.message(a.fatigue?'大小周结束 · 疲劳':a.resolve<100?'觉醒充能  '+Math.floor(a.resolve)+'%':'恢复行动后可觉醒',.68,orange);
   if(type==='awakeEnd'&&a.isPlayer)this.message(a.fatigue?'大小周结束 · 疲劳 3 秒':'觉醒结束',.82,silver);
   if(type==='evade'&&a.isPlayer)this.message('精准闪避  /  推进 +11',.67,cyan);
   if(type==='arrayInfo'&&a.isPlayer)this.message(e.name,.61,orange);
   if(type==='shoot'&&a.isPlayer&&e.charged)this.message('反击射击  ×1.4',.43,cyan);
   if(type==='damage'&&a.isPlayer&&e.punish)this.message('失衡追击  ×1.3',.36,lime);
   if(type==='damage'&&e.limit&&(a.isPlayer||b.isPlayer))this.message('倒地保护',.62,orange);
   const pov=this.app.sim?.player;
   if(pov&&(pov===a||pov===b)){
      const win=e.winner===pov;
      if(type==='clash')this.message(e.heavy?'重刃角力':'拼刀',.37,orange);
      if(type==='unbind')this.message(e.repeat?'拼刀 · 震开':e.winner?(win?'压制成功':'架势被破'):'拼刀 · 弹开',.48,e.winner?(win?lime:red):orange);
      if(type==='beamClash'&&!e.instant)this.message('光束对撞',.4,cyan);
      if(type==='beamBreak')this.message(e.interrupted?'对撞中断':e.winner?(win?'光束贯穿':'光束被压制'):'光束抵消',.54,e.winner?(win?lime:red):cyan)
   }
   if(type==='cross'&&(a.isPlayer||b.isPlayer))this.message('高速交错',.5,cyan);
   if(type==='pursue'&&a.isPlayer)this.message('空中追击',.53,cyan);
   if(type==='damage'&&a.isPlayer&&e.rear)this.message('背击',.46,orange);
   if(type==='damage'&&e.broken&&b.isPlayer)this.message('机体失衡',b.st.breakTime,red);
   if(type==='transfer')this.cutT=.18;
   if(type==='style' &&a.isPlayer)this.message(({dive:'俯冲下劈',lift:'上挑斩',flank:'侧移斩',counter:'反击斩',stab:'突刺'})[e.style],.72,cyan);
   if(type==='fleetKill'&&a?.isPlayer)this.message('击落敌方量产机  ·  必杀 +3%',.55,cyan);
   if(type==='lock'){this.lockT=.26}
   if(type==='dash'&&a.isPlayer){
      this.kick=.364;
      if(e.tech)this.message(a.desk?'转椅受身':'空中受身',.42,cyan);
      else if(e.retreat)this.message(e.emergency?'紧急脱身':'高速后撤',.49,e.emergency?lime:cyan)
   }
   if(type==='parry'&&b.isPlayer)this.message('精准格挡',.88,cyan);
   if(type==='break'&&b.isPlayer)this.message('防御崩解',1,red);
   if(type==='empty'&&a.isPlayer)this.message('推进过热',1.32,orange);
   if((type==='sub'||type==='ex')&&a.isPlayer&&!(type==='sub'&&a.nodes&&a.awake>11.96))this.message(e.name,.82,a.st.ui);
   if(type==='ult'){
     this.special=(a.tint?a.badge+' · ':a.isPlayer?'必杀技  /  ':a.team?'敌方必杀  /  ':'友军必杀  /  ')+e.name;
     this.alertT=1.556;this.alertCol=a.tint||(a.team?red:lime);this.flash=.173
   }
   if(type==='dummy')this.message('靶机  /  '+dummies[e.mode],1.22);
   if(type==='transfer')this.message('已接管僚机',1.864);
   if(type==='kill'){
      if(a.isPlayer)this.message('击破  ·  '+(b.pilot||this.app.ui.name(b.id)),1.561);
      if(a.isPlayer||b.isPlayer)this.flash=.205
   }
   if(type==='start'){this.bigMsg='GO';this.bigTime=.716}
 }
 background(a,cam){
    const c=this.ctx,w=this.w,h=this.h;
    const edge=c.createLinearGradient(0,0,0,h);
    edge.addColorStop(0,'#02122596');edge.addColorStop(.17,'#06192a00');edge.addColorStop(.76,'#000b1900');edge.addColorStop(1,'#010a19b0');
    c.fillStyle=edge;c.fillRect(0,0,w,h);
    if(this.redT>0||a.hp/a.max<.22){
       const fade=this.redT>0?this.redT*1.5:.108+.035*Math.sin(this.time*5);
       const danger=c.createRadialGradient(w/2,h/2,h*.369,w/2,h/2,w*.55);
       danger.addColorStop(0,'#ff170000');danger.addColorStop(1,'rgba(255,30,15,'+fade+')');
       c.fillStyle=danger;c.fillRect(0,0,w,h)
    }
    if(this.redT>0){
       const view=cam.getWorldDirection(V());
       const angle=Math.atan2(view.x,view.z)-this.impactFrom-PI/2;
       const r=h*(.25+.07*sat(this.redT/.31));
       c.save();c.globalAlpha=sat(this.redT*6);
       for(let j=-1;j<=1;j++){
          const u=angle+j*.18;
          this.arc(w/2,h/2,r,u===angle?'#25161bd9':'#1903098f',10,u-.081,u+.081);
          this.arc(w/2,h/2,r,this.guarded?cyan:j?red:'#ffae69',4+this.impactPower*2,u-.081,u+.081)
       }
       c.restore()
    }
    if(this.kick>0){
       c.save();c.translate(w/2,h/2);c.scale(w/h,1);
       c.globalAlpha=sat(this.kick*1.23);
       for(let j=0;j<64;j++){
          const a=j*TAU/64+Math.sin(j)*.037,px=Math.cos(a),py=Math.sin(a),start=.288+.179*sat(Math.sin(j*6783+this.time*17)*.5+.5);
          this.line(px*h*start,py*h*start,px*h*.73,py*h*.73,'#cff8ff',.8+1.08*Math.sin(j*634.18))
       }
       c.restore()
    }
    if(this.flash>0){c.save();c.globalAlpha=this.flash;this.rect(0,0,w,h,'#f7ffed');c.restore()}
 }
 info(sim){
    const a=sim.player,w=this.w,h=this.h,mode=modes[sim.mode];
    const x=81,y=32;
    this.text(sim.mission?sim.mission.name:sim.cfg.driveTest?'动力试驾':sim.cfg.online?'联机对战':mode.name,x,y+5,20,white,'left',font,700,3);
    this.text(sim.mission?(sim.story?.chapter.era||'U.C. 0079')+'　/　'+sim.mission.place:(sim.orbitName||arenas[sim.cfg.map].name)+'   /   '+(sim.training?(this.app.input.usingPad?this.app.input.xbox.label('dummy'):'T')+' 切换靶机 · '+dummies[sim.dummy]:sim.mode===1?formatSize(sizes(sim.cfg)):mode.tag),x,y+32,15,pale,'left',font,600,2);
    if(sim.mode===1){
       for(let i=0;i<2;i++){
          this.text(i?'敌方增援':'我方增援',x+2,94+i*23,14,pale,'left',font,600,3);
          for(let k=0;k<2;k++)this.bar(x+77+k*31,87+i*23,26,13,k<sim.reserves[i]?i?red:cyan:'#293651b3')
       }
    }
    if(sim.fleet&&!sim.armada&&!sim.mission)this.text('量产机击落   '+sim.fleet.tally,x,sim.mode===1?144:90,14,cyan,'left',font,650,2);
    if(sim.training&&!sim.cfg.driveTest&&!this.app.loadout.trial)
       this.text('反斜杠  动力试驾',x,sim.fleet?113:91,14,cyan,'left',font,600,2);
    if(this.app.s.fps)this.text(this.app.fps+' FPS',w-113,20,16,pale,'center',type,600,3);
    const cw=w*.5;
    this.poly([cw-98,0,cw+98,0,cw+74,62,cw-74,62],dark);
    this.bar(cw-72,62,144,2,sim.timeLeft<30?red:cyan);
    this.text(sim.training?'∞':fmtTime(Math.ceil(sim.timeLeft)),cw,32,sim.training?49:41,sim.timeLeft<30?red:white,'center',type,700);
    const ratio=Number.isFinite(sim.timeLeft)?sim.timeLeft/(sim.mission?.seconds||mode.seconds):1;
    for(const s of [-1,1]){
       this.rect(cw+s*103,21,s*104,2,'#d2e6ff56');this.rect(cw+s*103,21,s*104*ratio,white);
       for(let j=0;j<3;j++)this.line(cw+s*(97+6*j),36,cw+s*(101+6*j),27,'#e7edff91',2)
    }
    if(sim.mode===1||sim.core||sim.raid){
       const mates=sim.actors.filter(b=>b.team===a.team&&b!==a);
       for(const [i,mate] of mates.entries()){
          const y=h-151-40*(i+1);
          this.bar(42,y,234,34,dark);
          this.text('僚机 '+(i+1),58,y+16,14,cyan);
          this.text(mate.dead?(mate.respawn>0?'增援中':'已击破'):mate.pilot||this.app.ui.name(mate.id),121,y+16,15,white,'left',font,600,0,132);
          this.bar(45,y+34,220,4,'#19344c');
          if(mate.hp)this.bar(45,y+34,220*mate.hp/mate.max,4,cyan)
       }
    }
    const posY=h-131;
    this.poly([35,h-97,70,h-142,279,h-142,291,h-131,382,h-131,360,h-41,35,h-41],dark);
    this.poly([35,h-97,70,h-142,279,h-142,291,h-131,382,h-131,360,h-41,35,h-41],thin,true,1.3);
    this.text('HP',53,h-82,18,silver,'left',type,700);
    this.text(Math.ceil(a.hp),87,h-96,59,a.hp<a.max*.22?red:white,'left',type,700);
    this.text('/ '+a.max,213,h-87,22,silver,'left',type,600);
    this.text(a.st.code,339,h-98,29,a.st.ui,'center',digit,700);
    this.bar(50,h-65,290,13,'#e7edff26');
    this.bar(50,h-65,290*this.health,13,'#dd8f3d');
    if(a.hp>0)this.bar(50,h-65,290*a.hp/a.max,13,a.hp/a.max>.4?cyan:a.hp/a.max>.22?orange:red);
    for(let j=1;j<10;j++)this.line(50+j*29,h-52,54+j*29,h-65,dark,2);
    this.text(a.pilot||this.app.ui.name(a.id),86,h-128,14,pale,'left',font,700,0,185);
    if(a.heat>0||a.broken){
       this.bar(50,h-48,290,4,'#172330');
       this.bar(50,h-48,290*(a.broken?a.broken/a.st.breakTime:a.heat/a.st.stability),4,a.broken?red:orange)
    }
    this.recoveryPrompt(a,sim,h-143);
    if(sim.entry?.solo&&!sim.entry.ground)return;
    // Central flight energy
    const f=a.energy/a.st.boost,e=a.hot>0?red:f<.245?orange:cyan;
    const lift=sim.armada?9:0;
    this.bar(cw-190,h-76-lift,364,47,'#021121d9',16);
    const meter=(label,y,value,color)=>{
       y-=lift;
       this.text(label,cw-159,y,16,color,'left',type,700);
       this.bar(cw-86,y-4,198,8,'#c2ddf238');
       if(value)this.bar(cw-86,y-4,198*value,8,color);
       for(let i=1;i<5;i++)this.line(cw-86+i*39.6,y+4,cw-83+i*39.6,y-4,'#02172ebf',2);
       this.text(Math.ceil(value*100),cw+154,y,18,white,'right',type,700)
    };
    meter(a.hot?'OVERHEAT':'BOOST',h-63,f,e);
    meter(!a.sprint?'RELEASE':a.sprinting?'RUSH  »':'RUSH',h-43,a.sprint,a.sprint<.2?orange:lime);
    if(a.airborne&&!(sim.entry&&!sim.entry.ground))this.text('ALT  '+a.p.y.toFixed(1)+'  M',cw,h-88-lift,16,pale,'center',digit,700,3);
    if(a.guard)this.text(a.guardTime<.184?'PARRY':'GUARD',cw,h-119,23,cyan,'center',digit,700,3)
 }
 recoveryPrompt(a,sim,base){
    const h=base+143,cw=this.w/2;
    const pad=this.app.input.usingPad,touch=this.app.input.touch;
    const key=pad?this.app.input.xbox.label('dash'):touch?'冲刺':'Shift';
    const prompt=a.escapeWindow&&!a.escapeCD&&!a.act&&!a.dash;
    if(!a.dead&&canTech(a)){
       const y=h-143;
       this.bar(cw-133,y-18,266,35,cyan);
       this.text('方向 + '+key+'  受身  −'+techCost,cw,y,18,dark,'center',font,800)
    }else if(!a.dead&&a.down&&(!prompt||!a.launch)){
       const y=h-143,d=a.down;
       const side=pad?'摇杆左右 / 后拉':touch?'摇杆左右 / 后拉':'A / D 侧翻   S 后撤';
       const lift=a.hot||a.energy<liftCost?'':(pad?'   '+this.app.input.xbox.label('up'):touch?'   飞行':'   空格')+' 升空';
       const label=downLabel(a);
       this.bar(cw-185,y-20,370,42,dark);
       this.text(d.move?label:side+lift,cw,y-1,17,pale,'center',font,750);
       this.rect(cw-185,y+19,370*sat(a.fall/total),3,cyan);
       if(!d.move)this.text(label+'   '+a.fall.toFixed(1)+' s',cw,y-36,18,cyan,'center',font,750,3)
    }else if(!a.dead&&prompt){
       const y=h-143;
       this.bar(cw-115,y-18,220,35,lime);
       this.text(key+'   紧急脱身',cw,y,20,dark,'center',font,800)
    }else if(!a.dead&&a.escapeCD){
       const progress=1-a.escapeCD/escapeCooldown;
       this.text('脱身   '+a.escapeCD.toFixed(1)+' s',cw-127,h-92,15,silver,'center',font,650,3);
       this.rect(cw-168,h-81,82,3,dark);this.rect(cw-168,h-81,82*progress,3,cyan)
    }else if(!a.dead&&!a.sprinting&&!a.dashCD&&a.energy>=19&&!a.hot&&!a.guard&&!a.act&&!a.stun&&nearbyThreat(a,sim.actors)){
       this.text((pad?'后拉 + '+key:touch?'后拉 + 冲刺':'S + Shift')+'   高速后撤',cw,h-119,17,cyan,'center',font,700,3)
    }
 }
 mateOffset(sim){
   return sim.mode===1||sim.core||sim.raid?40*sim.actors.filter(q=>q.team===sim.player.team&&q!==sim.player).length:0
 }
 modules(a,sim){
   if(!a.rack)return;
   const b=a.target,pad=this.app.input.usingPad;
   const base=this.h-162-this.mateOffset(sim);
   let row=0;
   for(let i=2;i>=0;i--){
     const m=a.rack.cells[i];if(!m)continue;
     const d=modules[m.id],live=!!m.phase,cd=m.cd>0&&!live;
     const x=48+row*4,y=base-35*(++row);
     const range=!d.auto&&d.range>0&&b&&!b.dead&&b.p.distanceTo(a.p)>d.range;
     const color=cd?silver:d.css,key=d.passive?'被':d.auto?'自':pad?this.app.input.xbox.label('aux'+(i+1)):String(i+7);
     const status=a.rack.queued===i?'已预输入':live?statusText[m.phase]+' '+m.left.toFixed(1):cd?m.cd.toFixed(1)+'s':d.passive?'常驻':d.auto?'自动':range?d.range+' m':a.rack.lock>.26?'切换中':'就绪';
     this.bar(x,y,227,31,dark,6);
     this.bar(x+5,y+4,26,22,cd?'#536479ab':color,4);
     this.text(key,x+20,y+16,15,cd?white:'#07101f','center',d.auto||pad?font:digit,750);
     this.text(d.name,x+43,y+16,15,cd?silver:white,'left',font,650,0,91);
     this.text(status,x+219,y+16,14,cd?silver:range&&!live?orange:color,'right',font,650,0,89);
     if(sim.training&&a.weaponDamage[d.name]){
       this.bar(x+230,y,87,31,dark,6);
       this.text('伤害',x+242,y+16,12,silver);
       this.text(a.weaponDamage[d.name],x+311,y+16,16,white,'right',digit,700,0,40)
     }
     this.bar(x+1,y+29,224*Math.max(0,cd?1-m.cd/cycleTime(a,d.cd):1),2,color,1);
   }
   if(this.mxUntil>this.time)this.text(this.mxHint,51,base-row*35-16,16,orange,'left',font,670,3,326)
 }
 weaponRows(a){
    const u=a.st.dragon&&a.awake?{...a.st,moves:a.st.ascended}:a.st,app=this.app,cmd=app.lastCmd||{},pad=app.input.usingPad;
    const link=a.comboWait>0&&a.chain>0&&a.chain<u.melee.length;
    const swing=a.act?.kind==='slash';
    const status=swing?(a.act.blocked?'被挡':(a.act.step+1)+' / '+u.melee.length):
       link?'接 '+(a.chain+1)+' 段':a.hot||a.pursuitLock||a.energy<u.cost?'近身':Math.round(u.reach*(u.sword&&a.awake?1.35:1))+' m';
    const key=(action,k)=>pad?app.input.xbox.label(action):k;
    const distance=a.target?a.p.distanceTo(a.target.p):0;
    const ready=a.gauge>=99.99;
    const rows=[
      [key('fire','J'),u.moves[0],a.reload?'装填':a.mag+' / '+u.mag,a.reload?1-a.reload/u.reload:a.mag/u.mag,!!cmd.fire&&!(a.nodes&&(cmd.block||cmd.assist))],
      [key('melee','K'),u.moves[1],status,link&&!swing?a.comboWait/.72:1,swing||link||!!a.meleeBuf],
      [key('sub','U'),u.moves[2],a.sub?a.sub.toFixed(1)+'s':'就绪',1-a.sub/u.subCD,a.sub>u.subCD-.36],
      [key('ex','I'),u.moves[3],a.ex?a.ex.toFixed(1)+'s':a.id===2&&distance>48?'超距':'就绪',1-a.ex/u.exCD,a.ex>u.exCD-.36],
      [key('ult','O'),u.moves[4],a.overdrive?a.overdrive.toFixed(1)+'s':Math.floor(a.gauge)+'%',a.overdrive?a.overdrive/5:a.gauge/100,a.overdrive||ready,'ult']
    ];
    if(a.desk){
       const d=a.desk;
       rows[0][1]+='  v'+d.version;
       if(a.target?.exposed)rows[1][2]='暴露 '+a.target.exposed.toFixed(1);
       rows.push(['被动',u.moves[5],'Lv.'+d.level+'  '+(d.level===3?'已满':d.skills.length+'/3'),d.level===3?1:d.skills.length/3,d.level===3,'passive'])
    }
    if(a.nodes){
       const guard=a.nodes[0].state==='guard',away=a.nodes.filter(n=>n.state==='hunt').length;
       const bank=Math.floor(a.bank)+'%';
       rows[2]=[key('sub','U'),u.moves[2],guard?'收盾':away?away+' 炮':broken(a,MOUNT)?'4 炮 '+bank:bank,a.bank/100,away>0];
       if(a.awake)rows.splice(3,0,['自动','精神共振',a.sidestep?'闪避':a.prism?'三炮防御':'警戒',a.awake/12,true,'aux']);
       else rows.splice(3,0,[key('barrier',barrier.key),barrier.name,a.field?a.field.toFixed(1)+'s':guard?'回防中':a.bank<15?'充能':'就绪',a.field?a.field/5.5:a.bank/100,guard,'aux']);
       if(a.charge)rows[0][3]=a.charge/.7;
       if(a.act?.kind==='bazooka'){
          const progress=(a.act.poseT??a.act.t)/a.act.len;
          rows[4]=[key('ex','I'),u.moves[3],'架肩',progress,true]
       }
    }
    if(u.sword){
       const h=a.act,stroke=linkedStrokes[h?.form];
       if(a.awake&&!swing&&!link)rows[1][2]='合刀 '+status;
       if(stroke&&!h.over&&!h.blocked)rows[1][2]=(h.step+1)+' '+stroke;
       if(a.act?.spin||a.act?.knife||a.act?.over){rows[1][2]=a.act.spin?'连结':a.act.knife?'短刀':'突贯';rows[1][4]=false}
       if(ready&&a.target){
          const blocked=rushBlock(app.sim,a,a.target);
          if(blocked){rows[4][2]=blocked;rows[4][4]=false}
       }
       if(h?.chaseLeft)rows[4][2]='追击';
       else if(h?.over){
          const windup=h.dock?'蓄力':'回旋';
          rows[4][2]=h.form==='cleave'?(h.t>=h.contact*h.len?'纵劈':windup):stroke||'连斩'
       }
       if(a.act?.assault)rows[3][2]=a.act.step?'上挑':a.act.form?'直贯':'突刺';
       else if(!a.ex&&distance>impulseReach.thrust)rows[3][2]=impulseReach.thrust+' m';
       if(cmd.assist)rows[0][4]=false
    }
    if(u.sf||u.sword||u.dragon){
       rows.splice(2,0,[key('rail','L'),u.moves[5],a.rail?a.rail.toFixed(1)+'s':u.sword&&distance>impulseReach.spin?impulseReach.spin+' m':u.sword&&a.awake?'横扫':'就绪',1-a.rail/(u.dragon&&a.awake?6:u.railCD),u.dragon?a.act?.dragon===5:a.railPose>0]);
       if(a.wings){rows[3][2]=(a.multi?'多锁 ':'')+a.wings.toFixed(1)+'s';rows[3][4]=true}
       if(a.join)rows[0][3]=sat(a.join/.72)
    }
    if(u.pt30){
       const inRange=a.target&&distance<=cutRange,charged=a.cutGauge>=99.99;
       const value=a.act?.over||a.act?.kind==='overdriveCut'?'斩击中':charged&&!inRange?cutRange+' m':Math.floor(a.cutGauge)+'%';
       rows.push([pad?app.input.xbox.move(u,5):';+O',u.moves[5],value,a.cutGauge/100,charged&&inRange,'ult'])
    }
    for(const m of auxiliaryMoves(units[a.id])){
       const head=m.kind==='vulcan',arm=m.kind==='gatling',beam=m.kind==='shieldBeam';
       const k=key(m.kind,m.key);
       const cd=head?a.headGun:arm?a.gatling:beam?a.guardBeam:a.silo;
       const disabled=!head&&!arm&&broken(a,SHIELD);
       if(u.dragon){
          rows.push([k,a.awake?u.ascended[6]:m.name,cd?cd.toFixed(1)+'s':'就绪',1-cd/u.thunderCD,a.act?.dragon===6,'aux']);continue
       }
       if(u.sword&&arm){
          const status=a.act?.knife?(a.act.blocked?'被挡':['拔刀','回钩','斜切','贯刺'][a.act.step]):cd?cd.toFixed(1)+'s':distance>impulseReach.knife?impulseReach.knife+' m':'就绪';
          rows.push([k,m.name,status,1-cd/1.45,!!a.act?.knife,'aux']);continue
       }
       const low=head?(u.sf||u.sword?a.hot||a.energy<2:a.energy<=2):arm?a.energy<3:beam&&a.energy<15;
       const short=head&&(u.sf||u.sword)&&distance>=70;
       const rapid=head||arm;
       const value=disabled?'损坏':cd?(rapid?'连射':cd.toFixed(1)+'s'):low?'缺能':short?'70 m':'就绪';
       const q=disabled||!cd&&(low||short)?0:rapid?1:1-cd/cycleTime(a,beam?1.32:6);
       rows.push([k,m.name,value,q,!disabled&&cd>0&&(rapid||q<.08),'aux'])
    }
    return rows
 }
 awakening(a,cabin){
    if(!awakenings[a.id]||a.dead)return;
    const [name,tint]=awakenings[a.id],active=a.awake>0,full=a.resolve>=100;
    const accent=a.fatigue?orange:active||full?(a.nodes?'#69adff':'#'+tint.toString(16).padStart(6,'0')):silver;
    const x=cabin?this.w*.61:this.w-334,y=cabin?this.h*.076:this.h-37;
    const f=active?a.awake/12:a.fatigue?a.fatigue/3:a.resolve/100;
    this.bar(x,y,217,32,'#041425ed',8);
    this.bar(x+9,y+5,45,19,active||full?accent:'#284258',4);
    this.text(this.app.input.usingPad?this.app.input.xbox.label('awaken'):'CTRL',x+31,y+15,14,active||full?'#071423':white,'center',digit,800,0,46);
    this.text(a.fatigue?'疲劳':active?name:full?'觉醒就绪':'觉醒',x+65,y+14,15,accent,'left',font,750,0,94);
    this.text(active&&a.st.dragon?'常驻':active?a.awake.toFixed(1)+'s':a.fatigue?a.fatigue.toFixed(1)+'s':Math.floor(a.resolve)+'%',x+202,y+15,16,white,'right',digit,700);
    for(let i=0;i<12;i++)this.rect(x+9+i*16.6,y+27,14,3,i<12*f?accent:'#33485a')
 }
 weapons(a){
    const w=this.w,h=this.h,c=this.ctx,u=a.st,rows=this.weaponRows(a);
    const step=rows.length>7?36:42,base=h-42-step*rows.length;
    c.save();
    if(a.desk){
       const d=a.desk;
       this.text('样本 '+(d.sampleKey===a.target?.key?d.samples:0)+'/5',w-48,base-17,15,cyan,'right',font,700,3)
    }
    if(a.nodes){
       const x=w-293;
       this.bar(x,base-30,253,26,dark,7);
       for(let j=0;j<6;j++)this.bar(x+14+j*14,base-22,11,10,a.nodes[j].state==='hunt'?orange:a.bank>j*16.66?u.ui:silver,3);
       this.text('浮游炮电量  '+Math.floor(a.bank)+'%',x+242,base-17,14,pale,'right',font,650,0,135)
    }
    for(const [i,[k,name,value,amt,used,role]] of rows.entries()){
       const ult=role==='ult',charged=ult&&used,aux=role==='aux';
       const x=w-300-i*Math.min(6,36/(rows.length-1)),y=base+i*step;
       const col=charged?lime:ult?orange:aux?'#82e9ce':u.ui;
       const inside=charged?dark:col;
       this.bar(x,y,264,step-4,charged?'#d5fc4ad9':used?'#164c5fe0':dark,10);
       this.bar(x+2,y,4,step-5,col,10);
       this.bar(x+6,y+step-8,251*sat(amt),2,inside,0);
       const mid=y+step/2-3;
       this.rect(x+17,mid-10,44,20,charged?dark:'#ddefff23');
       this.text(k,x+39,mid+1,k.length>2?14:16,charged?lime:pale,'center',k.length>2?font:digit,700,0,41);
       if((u.sf||u.sword)&&name.includes(' ')){
          const [model,title]=name.split(' ');
          this.text(model,x+69,y+10,10,col,'left',type,700,0,113);
          this.text(title,x+69,y+24,14,charged?dark:pale,'left',font,650,0,118)
       }else this.text(name,x+69,mid,15,charged?dark:amt<1&&i!==0?silver:pale,'left',font,650,0,118);
       this.text(value,x+251,mid+1,i===0||ult?20:14,charged?dark:amt<1&&i!==0?silver:col,'right',i===0||ult?type:font,700,0,61);
    }
    c.restore()
 }
 mobileInfo(sim,cam,pad){
    const a=sim.player,c=this.ctx,{left,right,top}=pad.geometry;
    const width=this.w*this.scale,mid=(width+left-right)/2;
    const x=left+46,y=top;
    const size=Math.min(166,width-right-x-122);
    const timer=Math.max(mid,x+size+34);
    const f=sat(a.energy/a.st.boost),health=a.hp/a.max;
    c.save();c.scale(1/this.scale,1/this.scale);
    this.bar(x,y,size-4,40,'#061628c9',5);
    this.text(a.pilot||this.app.ui.name(a.id),x+9,y+11,11,a.st.ui,'left',font,700,0,size-59);
    this.text(Math.ceil(a.hp),x+size-10,y+11,18,white,'right',type,700);
    this.rect(x+8,y+21,size-18,5,'#8bbadc5e');
    this.rect(x+8,y+21,(size-18)*this.health,5,orange);
    this.rect(x+8,y+21,(size-18)*health,5,health<.22?red:health<.4?orange:cyan);
    this.rect(x+8,y+28,size-18,3,'#8bbadc5e');
    this.rect(x+8,y+28,(size-18)*f,3,a.hot?red:lime);
    this.rect(x+8,y+33,size-18,3,'#8bbadc5e');
    this.rect(x+8,y+33,(size-18)*a.sprint,3,a.sprint<.2?orange:'#a8adff');
    if(a.heat>0)this.rect(x+8,y+37,(size-18)*sat(a.heat/a.st.stability),2,orange);
    const mode=sim.cfg.online?'联机 '+modes[sim.mode].tag:sim.training?dummies[sim.dummy]+'靶':modes[sim.mode].name;
    this.bar(timer-31,y,57,40,'#061628c9',5);
    this.text(sim.training?'∞':fmtTime(Math.ceil(sim.timeLeft)),timer,y+12,21,sim.timeLeft<30?red:white,'center',type,700);
    this.text(mode,timer,y+30,10,pale,'center',font,600);
    if(sim.mode===1){
       this.text('友军 '+sim.living(a.team).length+'  增援 '+sim.reserves.join(' / '),x,y+(a.desk?66:51),10,white,'left',font,600,3)
    }
    if(sim.fleet)this.text('量产机击落 '+sim.fleet.tally,x,y+(sim.mode===1?66:51)+(a.desk?15:0),10,cyan,'left',font,650,2);
    if(this.app.s.fps)this.text(this.app.fps+' FPS',left,y+52,11,white,'left',type,700,2);
    c.save();c.translate(width-right-27,y+27);c.scale(.36,.36);this.radar(sim,cam,0,0);c.restore();
    if(a.desk){
       const d=a.desk;
       this.text('v'+d.version+'    样本 '+(d.sampleKey===a.target?.key?d.samples:0)+'/5    成长 Lv.'+d.level,x+5,y+51,11,lime,'left',font,700,3)
    }
    const emergency=a.escapeWindow&&!a.escapeCD&&!a.act&&!a.dash;
    const msg=canTech(a)?'摇杆 + 冲刺  ·  受身  −'+techCost:emergency?'按冲刺脱身':!a.sprint?'松开冲刺恢复':a.hot?'推进过热':a.guard?a.guardTime<.184?'精准格挡':'格挡中':a.sprinting?'高速冲刺':a.escapeCD?'脱身冷却 '+a.escapeCD.toFixed(1)+'s':!a.dashCD&&a.energy>=19&&nearbyThreat(a,sim.actors)?'后拉 + 冲刺  ·  后撤':'';
    if(msg&&!a.dead)this.text(msg,mid,this.mobileLine*this.scale,12,emergency?lime:cyan,'center',font,700,3);
    c.restore();
    updatePad(pad,a,sim.training,canTech(a))
 }
 radar(sim,cam,x=this.w-113,y=112){
    const a=sim.player,r=73,c=this.ctx;
    this.disc(x,y,r,'#07172eb0');this.arc(x,y,r,'#cfefff96',1.2);this.arc(x,y,r-4,'#b2e4ff42',1);
    this.arc(x,y,r*.51,'#d1f2ff4a',1.2);
    for(let i=0;i<24;i++){
      const v=i/24*TAU,dx=Math.cos(v),dy=Math.sin(v);
      this.line(x+dx*r,y+dy*r,x+dx*(r-(i%6?3:10)),y+dy*(r-(i%6?3:10)),'#dff5ffa8',i%6?1:2)
    }
    const f=cam.getWorldDirection(V());f.y=0;f.normalize();
    const rr=V(-f.z,0,f.x);
    if(sim.core){
       const offset=sim.core.p.clone().sub(a.p),dot=V(offset.dot(rr)*.54,-offset.dot(f)*.54).clampLength(0,r-7),cx=x+dot.x,cy=y+dot.y;
       this.poly([cx,cy-8,cx+7,cy,cx,cy+8,cx-7,cy],cyan,true,3);
       for(const [name,dx,dz] of [['北',0,1],['东',-1,0],['南',0,-1],['西',1,0]]){
          const direction=V(dx,0,dz);this.text(name,x+direction.dot(rr)*(r+8),y-direction.dot(f)*(r+8),12,sim.bearings.includes(name)?orange:silver,'center',font,700,3)
       }
    }
    this.poly([x-39,y-58,x+39,y-58,x,y],'#8ae6ff1c');
    this.poly([x,y-9,x+6,y+6,x,y+3,x-6,y+6],cyan);
    const radarScale=sim.armada?r/(sim.edge+40):.54;
    if(sim.raid){
       const q=sim.boss.p.clone().sub(a.p),pt=V(q.dot(rr)*radarScale,-q.dot(f)*radarScale).clampLength(10,r-8);
       this.disc(x+pt.x,y+pt.y,6,red);this.arc(x+pt.x,y+pt.y,9,white,1.5)
    }
    if(sim.armada)shipsRadar(this,sim,f,rr,x,y,r,radarScale);
    if(sim.fleet)for(const u of sim.fleet.units){
       if(u.dead||u.ship)continue;
       const p=u.p.clone().sub(a.p);if(p.lengthSq()>12100)continue;
       this.disc(x+p.dot(rr)*radarScale,y-p.dot(f)*radarScale,1.85,u.team?'#ff8c79ba':'#6eeaffb0')
    }
    for(const p of sim.actors){
       if(p.dead||p===a)continue;
       const q=p.p.clone().sub(a.p),k=radarScale,pt=V(q.dot(rr)*k,-q.dot(f)*k).clampLength(10,r-5);
       const x1=pt.x+x,y1=pt.y+y;
       this.disc(x1,y1,5,p.team?red:cyan);
       if(p===a.target)this.arc(x1,y1,8.2,white,1.6)
    }
 }
 marker(a,b,sim,cam){
    if(b.port&&sim.raid)return;
    if(b.port)return shipSight(this,a,b,sim,cam);
    const height=groundedPose(b);
    const lock=!sim.wide&&b===a.target,{x,y,behind}=this.project(centerOf(b,4.1-height*1.99),cam),d=a.p.distanceTo(b.p);
    if(behind||x<15||x>this.w-15||y<12||y>this.h-20){
       const dx=x-this.w/2,dy=y-this.h/2;
       const u=clamp(1/Math.max(Math.abs(dx)/(this.w*.459),Math.abs(dy)/(this.h*.381)),.000001,1);
       const X=this.w/2+dx*u,Y=this.h/2+dy*u,theta=Math.atan2(dy,dx),c=this.ctx;
       c.save();c.translate(X,Y);c.rotate(theta);
       this.poly([10,0,-8,-9,-4,0,-8,9],b.tint||(b.team?red:cyan));c.restore();return
    }
    const top=this.project(centerOf(b,8-height*2.66),cam);
    const px=Math.max(28,Math.hypot(top.x-x,top.y-y)),w=lock?145:101,c=this.ctx;
    const obstructed=lock&&!sim.line(a,b),melee=d<=a.st.reach*(a.st.sword&&a.awake?1.35:1);
    const rotating=lock&&!canAim(a,b);
    const color=b.tint||( !b.team?cyan:rotating?'#b5cbe0':obstructed?'#e5dacc':melee?orange:red);
    const near=px>109;const radius=clamp(px*.97+13,42,122)+this.lockT*123;
    if(lock){
       c.save();c.translate(x,y);c.rotate(this.lockT*2.14);
       if(obstructed)c.setLineDash([5,6]);
       if(!near)this.arc(0,0,radius,'#20130b66',2.6);
       if(!near)this.arc(0,0,radius,'#fffef5ab',1.16);
       for(let j=0;j<4;j++){
          if(near&&j%2===1){c.rotate(half);continue}
          this.arc(0,0,radius-1.8,'#260e1582',5.56,-.397,.397);
          this.arc(0,0,radius-1.8,color,3.56,-.398,.398);
          this.poly([radius-10,0,radius+4,-5.3,radius+4,5.3],color);
          this.line(radius+9,0,radius+15,0,white,1.6);
          c.rotate(half)
       }
       c.restore();
       const below=near?Math.min(this.h-150,this.project(centerOf(b,.1),cam).y+18):y+radius+15;
       this.bar(x-31,below-10,57,21,'#021021cf');
       this.text(Math.floor(d)+' m',x,below+1,16,white,'center',type,700);
       const rear=melee&&facing(b,a)>1.88;
       if(obstructed||rotating||melee||d>a.st.range){
          this.text(obstructed?'掩体遮挡':d>tracking(a)?'超出锁定距离':rotating?'转向中':rear?'背击机会':melee?'格斗距离':'射程外',x,below+25,14,obstructed?white:orange,'center',font,700,3)
       }
       if(this.hitT>0&&this.hitTarget===b)for(let i=0;i<4;i++){
          const ax=Math.cos(i*half+.789),ay=Math.sin(i*half+.789);
          const t=sat(this.hitT/.164),inner=8+13*t*t,outer=inner+(11+11*this.hitPower)*Math.sqrt(t);
          this.line(x+ax*inner,y+ay*inner,x+ax*outer,y+ay*outer,'#231006bd',6);
          this.line(x+ax*inner,y+ay*inner,x+ax*outer,y+ay*outer,this.hitColor,3.4)

       }
    }
    const yy=clamp(near?top.y-42:y-(lock?radius:px)-39,70,this.h-114);
    if(!b.exposed&&!b.broken)targetPart(this,a,b,cam,x,yy,lock);
    if(lock&&b.down){
       this.text(downLabel(b)+'  '+b.fall.toFixed(1)+' s',x,yy-15,16,cyan,'center',font,700,3);
       this.bar(x-w/2-3,yy+31,w*sat(b.fall/total),4,cyan)
    }else if(lock&&b.exposed&&!b.broken)this.text('问题暴露  +15%  '+b.exposed.toFixed(1)+'s',x,yy-15,16,orange,'center',font,700,3);
    this.bar(x-w/2-3,yy-3,w,27,'#041025d6',7);
    this.text(b.badge||(b.ace?'ACE':b.team?(sim.cfg.online?'敌':'CPU'):'友'),x-w/2+9,yy+11,13,color,'left',type,700,0,22);
    this.text(b.pilot||this.app.ui.name(b.id),x-w/2+35,yy+11,lock?15:13,white,'left',font,600,0,lock?73:58);
    if(lock)this.text(b.hp,x+w/2-5,yy+11,15,silver,'right',type,700);
    this.bar(x-w/2-3,yy+24,w,6,'#111b2e87');
    this.bar(x-w/2-3,yy+24,w*b.hp/b.max,6,b.tint||(b.team?red:cyan));
    if(lock&&(b.heat>0||b.broken)){
       this.bar(x-w/2-3,yy+31,w,5,'#121621c9');
       this.bar(x-w/2-3,yy+31,w*(b.broken?b.broken/b.st.breakTime:b.heat/b.st.stability),5,b.broken?lime:orange);
       if(b.broken)this.text('失衡  ×1.3',x,yy-14,18,lime,'center',font,700,4)
    }
 }


 messages(sim,cam,dt){
   const w=this.w,h=this.h,c=this.ctx,a=sim.player;
   if(this.app.s.damage)for(let i=this.damage.length-1;i>=0;i--){
      const d=this.damage[i];d.t+=dt;
      if(d.t>.77){this.damage.splice(i,1);continue}
      const pos=this.project(d.p,cam);if(pos.behind)continue;
      const alpha=sat((.77-d.t)*3.11);
      c.save();c.globalAlpha=alpha;
      this.text(d.amount,pos.x+d.dx+36*d.t,pos.y+d.dy-99*d.t,32+8*Math.max(0,1-6.33*d.t),d.color,'center',type,700,3.46);
      c.restore()
   }
   if(sim.combo>=2&&sim.comboTimer>0){
      c.save();c.globalAlpha=sat(sim.comboTimer*4.11);const cockpit=this.app.cockpit?.active,x=cockpit?w*.731:w-(this.app.input.touch?73:126),y=h*(this.app.input.touch?.27:.362),k=1+.131*this.hitT/.164;
      c.translate(x,y);c.scale(k,k);c.transform(1,0,-.126,1,0,0);
      this.text(sim.combo,-4,0,56,white,'right',type,700,4);
      this.text('HIT',5,6,24,lime,'left',type,700,3);
      this.text(sim.comboDmg+'  DMG',0,41,21,white,'center',type,700,3);c.restore()
   }
   const link=follow(a,a.target,sim.t);
   if(link&&!a.dead&&!a.stun&&!a.down){
      const x=this.app.cockpit?.active?w*.731:w-(this.app.input.touch?73:126);
      const y=h*(this.app.input.touch?.27:.362)+(sim.combo>=2&&sim.comboTimer>0?70:0);
      const color=link.count>=downLimit-1?orange:cyan;
      const label=link.mixed?'倒地值 '+link.count+'/'+downLimit+'   '+Math.round(link.scale*100)+'%':
         a.target.launch?'击飞追击':a.target.stun?'追击窗口':'命中衔接';
      this.text(label,x,y,15,color,'center',font,700,3);
      this.rect(x-54,y+10,108,3,dark);
      this.rect(x-54,y+10,108*sat((link.until-sim.t)/linkDuration),3,color)
   }
   if(this.redT>0){
      const theta=-this.impactFrom+(this.app.cockpit?.active?this.app.cockpit.yaw:this.app.chase.yaw)-half;
      this.arc(w/2,h/2,147,red,7,theta-.256,theta+.256);
      if(this.app.cockpit?.active){
         c.save();c.globalAlpha=sat(this.redT*8);
         this.arc(w/2,h/2,155,red,2,theta-.39,theta+.39);
         const simultaneous=!sim.watching&&!sim.cd&&!a.inv&&this.threat?.at>sim.t;
         this.bearingCue(theta,sector(theta+half)+'受击',red,0,this.impactAmount,simultaneous);
         c.restore()
      }
   }
   const cannon=a.gauge>=100&&!this.ready,cut=a.st.pt30&&a.cutGauge>=100&&!this.cutReady;
   if(!sim.watching&&!sim.training&&(cut||cannon)){
      const input=this.app.input;
      const name=cut&&cannon?'双必杀就绪':cut?'分子剑就绪':a.st.pt30?'黑洞炮就绪':'必杀就绪';
      const key=input.usingPad?input.xbox.move(a.st,cut?5:4):cut?';+O':'O';
      this.message(input.touch||cut&&cannon?name:name+'  /  '+key,1.35)
   }
   this.ready=a.gauge>=100;this.cutReady=a.st.pt30&&a.cutGauge>=100;
   if(this.noteT>0){
      c.save();c.globalAlpha=sat(this.noteT*4.4);
      const x=w/2,y=this.app.input.touch?this.mobileLine-36:h*(this.app.cockpit?.active?.738:.771);this.bar(x-113,y-15,217,31,'#020e20bd');
      this.text(this.note,x,y,16,this.noteCol,'center',font,700,0,199);c.restore()
   }
   if(a.act?.support&&a.act.t<releaseAt){
      const t=a.act.t,x=w/2,y=this.app.input.touch?this.mobileAlert:109;
      const label=t<landAt?(t<.21?'光子骨架  /  投影':t<.53?'内构成形  /  装甲打印':t<.77?'外甲闭合  /  表面处理':'涂装固化  /  同步'):t<mountAt?'冲击弹开  /  架炮':'目标锁定  /  无敌蓄力';
      this.bar(x-130,y-17,260,35,dark);
      this.bar(x-130,y+16,260*sat(t/fireAt),3,cyan);
      this.text(t<fireAt?label:'超绝米加粒子炮  /  发射',x,y,17,t<fireAt?cyan:white,'center',font,700)
   }else if(this.alertT>0){
      const x=w/2,y=this.app.input.touch?this.mobileAlert:109;c.save();c.globalAlpha=sat(this.alertT*3.7);
      this.bar(x-156,y-19,300,41,dark);this.bar(x-156,y+20,300,3,this.alertCol);this.text(this.special,x,y+1,19,this.alertCol,'center',font,700);c.restore()
   }
   if(a.dead&&a.respawn>0){
      this.text('出击倒计时　'+a.respawn.toFixed(1),w/2,h*.55,26,white,'center',font,700,4)
   }
   if(this.bigTime>0||sim.cd>0){
      const v=sim.cd>0?(sim.cd>1.23?'READY':sim.cd>.63?'2':'1'):this.bigMsg;
      c.save();c.translate(w/2,h*.435);c.transform(1,0,-.123,1,0,0);
      c.globalAlpha=sim.cd>0?1:sat(this.bigTime*3.4);const go=v==='GO',western=go||sim.cd>0;
      this.bar(-175,-46,324,98,'#031326ab',26);
      this.line(-252,1,-174,1,white,2);this.line(167,1,253,1,white,2);
      this.text(v,0,0,western?85:31,go?lime:white,'center',western?type:font,700);c.restore()
   }
   if(!this.app.cockpit?.active&&!sim.armada&&!sim.mission&&!sim.watching&&sim.t<this.showGuide&&!this.app.input.touch&&this.w>1030){
       let msg=this.app.input.usingPad?['up','dash','fire','melee'].map((k,i)=>this.app.input.xbox.label(k)+' '+['飞行','点按闪避 · 长按冲刺','射击','格斗'][i]).join('   ')+'   Menu 暂停':'WASD 移动   Space 飞行   Shift 点按闪避 · 长按冲刺   S+Shift 后撤   H 按键';
       if(sim.cd>.23)msg=sim.cfg.online?'联机同步 · 准备出击':'按 Enter 跳过开场';
       c.save();c.globalAlpha=sat(this.showGuide-sim.t);
       this.text(msg,w/2,h-17,13.6,pale,'center',font,600,2.5,538);c.restore()
   }
 }
 // Keep text off the reticle and the central recovery controls. Stack
 // the two readouts over the radar when the next round is already inbound.
 bearingCue(theta,word,color,eta,amount,stacked){
    const x=this.w*.861,y=this.h*(stacked?(eta?.121:.081):.104),c=this.ctx;
    const tint=color===red?'#ffb3a4':'#ffda8a';
    this.rect(x-106,y-13,212,26,color===red?'#420f19f2':'#321904f2');
    this.rect(x-106,y+12,212*(eta?sat(eta/.49):1),2,color);
    c.save();c.translate(x-89,y);c.rotate(theta);
    this.poly([8,0,-6,-6,-3,0,-6,6],tint);c.restore();
    this.text(word,x-71,y,15,tint,'left',font,700,0,eta?167:97);
    if(amount)this.text('−'+amount,x+95,y,16,white,'right',digit,700,0,67)
 }
 targeting(sim){
    const a=sim.player,c=this.ctx;
    if(a.dead||sim.cd)return;
    if(!a.bladeBind&&(a.riposte||a.bindTime||a.pursueTime)&&!(a.escapeWindow&&!a.escapeCD)&&!a.stun&&!a.down){
       const input=this.app.input,x=this.w*.5,y=input.touch?this.mobileLine-60:this.app.cockpit?.active?this.h*.646:this.h-148;
       const key=(k,label)=>input.usingPad?input.xbox.label(k):label;
       const dash=key('dash','Shift'),blade=key('melee','K'),gun=key('fire','J');
       const [prompt,ratio]=a.bindTime?[a.sprint<.15?dash+' 脱离':blade+' 抢攻   /   '+dash+' 脱离',a.bindTime/.30]:
          a.pursueTime?[a.sprint<.2?'追击 · 冲刺不足':dash+' 空中追击',a.pursueTime/.4]:
          ['反击   '+gun+'  /  '+blade,a.riposte/.85];
       this.text(prompt,x,y-12,16,cyan,'center',font,700,3);
       this.rect(x-52,y,104,4,dark);this.rect(x-52,y,104*ratio,4,cyan)
    }
    if(sim.t>=this.scanAt){
       this.threat=sim.incoming(a);this.scanAt=sim.t+.023;
       if(this.threat)this.threat.at=sim.t+this.threat.eta
    }
    const threat=this.threat;
    if(!threat||a.inv||threat.at<=sim.t)return;
    const {origin,label}=threat,eta=threat.at-sim.t;
    if(this.time>this.warnAt&&label!=='射击'){
       this.app.audio.event({type:'warning',a,pos:origin},sim);this.warnAt=this.time+.58
    }
    const theta=(this.app.cockpit?.active?this.app.cockpit.yaw:this.app.chase.yaw)-Math.atan2(origin.x-a.p.x,origin.z-a.p.z)-half;
    const color=eta<.15?red:orange;
    const x=this.w/2,y=this.h/2,rad=157+eta*112;
    c.save();c.translate(x,y);c.rotate(theta);
    this.arc(0,0,rad,dark,7,-.138,.138);
    this.arc(0,0,rad,color,4,-.136,.136);
    this.poly([rad-12,0,rad-2,-6,rad-2,6],color);
    c.restore();
    const dx=Math.cos(theta)*(rad+25),dy=Math.sin(theta)*(rad+25);
    if(this.app.cockpit?.active){
       this.bearingCue(theta,sector(theta+half)+' '+label+'   '+eta.toFixed(2)+' s',color,eta,0,this.redT>0)
    }else this.text(label,x+dx,y+dy,15,color,'center',font,700,4)
 }
 finishShot(sim,shot){
    if(shot.hud)return shot.hud(this,sim);
    const {a,b}=shot.who,c=this.ctx,t=shot.clock.value,w=this.w,h=this.h;
    const bar=Math.min(h*.074,66),gold='#ffd592';
    const name=x=>x.pilot||this.app.ui.name(x.id);
    const win=sim.watching||sim.result.win;
    const accent=sim.result.draw?silver:win?gold:'#ff8062';
    const title=sim.result.draw?'DRAW':win?'FINISH':'DOWN';
    const f=smoothstep(t,0,.15),wide=smoothstep(t,.37,.62);
    c.save();
    this.rect(0,0,w,f*bar,'#03070efa');this.rect(0,h-bar*f,w,bar*f,'#03070efa');
    c.translate(w*.5,bar*.51);c.globalAlpha=f;
    const k=Math.min(1,bar/57);
    c.scale(k,k);
    for(const side of [-1,1]){
       c.save();c.scale(side,1);
       const l=68+93*wide;
       this.line(61,0,l,0,accent,1.45);
       for(let i=0;i<3;i++)this.line(l+7+i*6,4,l+11+i*6,-4,accent,2.1);
       c.restore()
    }
    c.transform(1,0,-.18,1,0,0);
    this.text(title,0,1,32,accent,'center',type,700);
    c.restore();
    c.save();c.globalAlpha=smoothstep(t,.34,.63);
    const mid=h-bar*.48;
    const label=shot.weapon?('  /  '+shot.weapon+'  /  '):'   ›   ';
    this.text(name(a)+label+name(b),w*.5,mid,18*k,'#eef5ff','center',font,600,0,w*.68);
    this.text('ENTER  跳过',w-29,mid,14*k,'#9da4b4','right',font,500);
    c.restore()
 }
 draw(sim,cam,dt){
    this.clear();if(this.app.finale)return this.finishShot(sim,this.app.finale);
    const a=sim.player;
    this.time+=dt;
    for(const k of ['cutT','hitT','redT','lockT','flash','noteT','kick','alertT','bigTime'])this[k]=Math.max(0,this[k]-dt);
    this.health=damp(this.health,a.hp/a.max,3.27,dt);
    const cabin=this.app.cockpit?.active;
    if(sim.mission&&sim.cd>0)return opening(this,sim,cabin);
    if(sim.story?.scene&&!sim.result)return missionHUD(this,sim,cam,cabin);
    if(!cabin)this.background(a,cam);
    if(sim.result){
       this.endTime+=dt;
       const u=smoothstep(this.endTime,0,.46),v=sim.watching&&!sim.mission&&!sim.raid||sim.result.win;
       this.rect(0,0,this.w,u*68,'#040b16ec');this.rect(0,this.h-68*u,this.w,u*68,'#040b16ec');
       this.text(sim.mission?v?'CLEAR':'FAILED':sim.result.draw?'DRAW':v?'FINISH':'DOWN',this.w/2,38,31,v?lime:red,'center',type,700,3);return
    }
    if(cabin)canopy(this,sim,cam,dt);
    else{
    if(sim.wide&&sim.cd<.68)this.marker(a,a,sim,cam);
    if(sim.cd<.68)for(const b of sim.actors)if(!b.dead&&!b.retire&&a!==b&&b!==a.target)this.marker(a,b,sim,cam);
    if(sim.cd<.68&&a.target&&!a.target.dead&&!sim.odessa?.locked)this.marker(a,a.target,sim,cam);
    if(sim.watching){
       if(sim.raid)raidHUD(this,sim,cam);
       if(sim.mission&&!sim.wide)missionHUD(this,sim,cam,cabin);
       this.mobileAlert=80/this.scale;this.mobileLine=this.h-116/this.scale;
       this.messages(sim,cam,dt);return
    }
    const pad=this.app.input.padUI;
    if(pad){
       const {top,bottom}=pad.geometry;
       this.mobileLine=this.w<this.h?(this.h-(bottom+14)/this.scale):this.h-26/this.scale;
       this.mobileAlert=(top+76)/this.scale;
       this.mobileInfo(sim,cam,pad)
    }else{
       this.info(sim);
       if(!sim.odessa?.locked&&!sim.story?.restricted&&(!sim.entry?.solo||sim.entry.ground)){this.weapons(a);this.modules(a,sim);this.radar(sim,cam)}
    }
    if(!pad){
       if(sim.armada)fleetHUD(this,sim,cam);
       if(sim.cfg.driveTest)instruments(this,sim);
       damagePanel(this,a,sim)
    }
    if(!sim.odessa?.locked&&!sim.story?.restricted)this.targeting(sim);
    this.messages(sim,cam,dt)
    }
    if(sim.raid)raidHUD(this,sim,cam);
    this.app.ultimateView?.frame(this);
    if(!sim.cd&&!sim.watching&&!sim.story?.restricted&&!sim.entry?.solo&&!sim.odessa?.locked)this.awakening(a,cabin);
    if(sim.mission)missionHUD(this,sim,cam,cabin);
    if(sim.core){
       const core=this.project(centerOf(sim.core,7.5),cam);
       if(!core.behind&&core.y>95&&core.y<this.h-135)this.text('◇ 能源核心',core.x,core.y,14,cyan,'center',font,700,3);
       const armed=sim.actors.reduce((soonest,enemy)=>!enemy.dead&&enemy.fuse>0&&(!soonest||enemy.fuse<soonest.fuse)?enemy:soonest,null);
       if(armed){const y=this.app.input.touch?this.mobileAlert+32:174;
          this.bar(this.w/2-127,y-17,246,34,'#591324ec');
          this.text(`⚠ 自爆倒计时 ${armed.fuse.toFixed(1)}s　撤出红圈`,this.w/2,y,16,white,'center',font,700)
       }
    }
    if(this.cutT>0)this.rect(0,0,this.w,this.h,'rgba(3,11,20,'+sat(this.cutT/.16)+')')
 }
}
