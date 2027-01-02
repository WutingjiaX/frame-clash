import kamille from '../assets/kamille-cry.png';
import sensor from '../assets/kamille-sensor.png';
import {ZETA,HINU} from './content/roster.js';
import {raidCutin} from './raidCutin.js';
import sampleURL from '../assets/psycho-sample.webp';
import seedURL from '../assets/seed-awake.webp';
import amuroURL from '../assets/amuro-cutin.webp';
import azURL from '../assets/az-cutin.webp';
import shinnURL from '../assets/shinn-cutin.png';
import shinnSeed from '../assets/shinn-awake.webp';
import kiraURL from '../assets/kira-cutin.png';
import {awakenings} from './awakening.js';
import ntD from '../assets/banagher-ntd.png';
import banagher from '../assets/banagher-cry.png';
import wataruGrip from '../assets/wataru-grip.png';
import wataruCry from '../assets/wataru-cry.png';
import wataruFinal from '../assets/wataru-final.png';
import {units,PT30,SI,SF,RX0,WATARU} from './common.js';

const pilots={
   kamille:{name:'卡缪·维丹',eyeX:.51,eyeY:.39,anchor:.5,scale:1.03},
   banagher:{name:'巴纳吉·林克斯',eyeX:.495,eyeY:.405,anchor:.50,scale:1.01},
   wataru:{name:'战部渡',eyeX:.49,eyeY:.42,anchor:.50,scale:1.01},
   shinn:{name:'真·飞鸟',eyeX:.52,eyeY:.36,anchor:.50,scale:1.02},
   kira:{name:'基拉·大和',eyeX:.54,eyeY:.42,anchor:.54,scale:1.02},
   amuro:{
      name:'阿姆罗·雷',eyeX:.72,eyeY:.275,anchor:.638,scale:1.31,
      sky:['#05132e','#0c328f','#078ec4','#07173c'],
      trails:['#359cffbb','#7ffff185','#e0fcffa1','#46c5ffc0','#030d3599']
   },
   az:{
      name:'雅兹·圣克劳斯',eyeX:.493,eyeY:.275,anchor:.571,scale:1.13,
      sky:['#10102d','#631341','#ed3245','#1d1039'],
      trails:['#ff315bbb','#ffad7685','#fff3c5a1','#ff5166c0','#24082499']
   }
};

const storageKey=id=>'local-arena-cutin-'+id;
function image(src){
   const el=new Image();
   // A large fleet shares the same portrait or animation across several
   // seats. Recover a dropped transfer on that image in the background,
   // without making launch wait for another download or retrying imports.
   if(!/^(data:|blob:)/.test(src)){
      el.addEventListener('error',()=>{el.src=src},{once:true})
   }
   el.src=src;
   return el
}
const ready=img=>img?.complete&&img.naturalWidth>0;
const clamp=v=>Math.min(1,Math.max(0,v));

// Move the light trails independently of the transparent pilot.
function drawPilot(ctx,img,w,h,u,{sky,trails,eyeX,eyeY,anchor,scale}){
   // The helmet close-up already includes a targeting display and a full background.
   if(sky)drawTrails(ctx,w,h,u,sky,trails);
   const width=w*(scale+.058*u),height=width*img.naturalHeight/img.naturalWidth;
   ctx.drawImage(img,w*anchor-width*eyeX,h*.424-height*eyeY,width,height)
}
function drawTrails(ctx,w,h,u,sky,trails){
   ctx.save();
   ctx.scale(w,h);
   const bg=ctx.createLinearGradient(0,0,.93,.64);
   [0,.32,.65,1].forEach((stop,i)=>bg.addColorStop(stop,sky[i]));
   ctx.fillStyle=bg;ctx.fillRect(0,0,1,1);
   for(let i=0;i<92;i++){
      const x=((i*.618+u*(.68+.16*(i%7)))%1.6)-.44;
      const y=(i*.417%1.34)-.08;
      const span=.075+.07*(i%6);
      const trail=new Path2D();trail.moveTo(x,y);
      trail.lineTo(x+span,y-span*.45);trail.lineTo(x+span*.28,y-span*.126+(i%5+1)*.004);
      ctx.fillStyle=trails[i%trails.length];ctx.fill(trail)
   }
   ctx.restore();
}

function portrait(ctx,img,key,w,h,zoom=1,focus=.5,u=0){
   if(key)return drawPilot(ctx,img,w,h,u,pilots[key]);
   const iw=img.naturalWidth,ih=img.naturalHeight;
   const scale=Math.max(w/iw,h/(ih-4))*zoom;
   const sw=w/scale,sh=h/scale;
   ctx.drawImage(img,(iw-sw)*.5,2+(ih-sh-4)*focus,sw,sh,0,0,w,h)
}

// Sample the supplied animation against the cut-in clock. Independent atlas
// playback makes retriggers, pausing and low frame rates deterministic.
const films={
  [ZETA]:{url:sensor,cols:1,frames:1,w:960,h:300,color:'#ff86c1',caption:'生化感应器',label:'KAMILLE BIDAN',time:1.32},
  [RX0]:{url:ntD,cols:1,frames:1,w:1920,h:600,color:'#ff3252',caption:'NT-D · 毁灭模式',label:'BANAGHER LINKS',time:1.45},
  [WATARU]:{url:wataruFinal,cols:1,frames:1,w:750,h:234,color:'#ffe17a',caption:'超魔神龙神号',label:'WATARU',time:1.46},
  [SI]:{url:shinnSeed,cols:7,frames:49,w:498,h:281,color:'#ff5361',caption:'SEED · 赤影',label:'SHINN ASUKA',time:1.96},
  3:{url:sampleURL,cols:5,frames:29,w:448,h:276,color:'#66d9ff',caption:'精神力框架样本',label:'PSYCHO-FRAME',time:1.68},
  [SF]:{url:seedURL,cols:6,frames:33,w:320,h:180,color:'#ffda72',caption:'SEED 觉醒',label:'KIRA YAMATO',time:1.72}
};
const portraits={kamille,banagher,wataru:wataruGrip,amuro:amuroURL,az:azURL,kira:kiraURL,shinn:shinnURL};
const pilotKeys={[ZETA]:'kamille',[RX0]:'banagher',3:'amuro',[PT30]:'az',[SF]:'kira',[SI]:'shinn',[WATARU]:'wataru'};

function drawPanel(hud,shot,u,side=null){
 const {film:f,img,src,a}=shot,c=hud.ctx,cabin=hud.app.cockpit.active;
 const color=f?.color??(a.id===PT30?'#ff5368':a.id===HINU?'#51ffdc':a.st.ui);
 const watching=side!==null;
 const compact=cabin||a.id===SI;
 const w=watching?Math.min(hud.w*.345,hud.h*.56):Math.min(hud.w*(compact?.33:.405),hud.h*(compact?.55:.69)),h=w*((a.st.dragon||a.st.unicorn)?.315:.524);
 const entry=1-(1-clamp(u/.095))**3,exit=clamp((u-.90)/.1)**2;
 const x=w*(entry-exit-1),y=hud.h*(cabin?.17:watching?.135:.108);
 const dy=h*.06,cut=w*.127;
 c.save();
 // Mirror only the panel geometry. Keep the film and seat text readable.
 if(side){c.translate(hud.w,0);c.scale(-1,1)}
 c.translate(x,y);
 c.beginPath();c.moveTo(0,dy);c.lineTo(w,0);c.lineTo(w-cut,h-dy);c.lineTo(0,h);c.closePath();
 c.save();c.clip();
 if(side){c.translate(w,0);c.scale(-1,1)}
 if(f&&ready(img)){
    const frame=Math.min(f.frames-1,Math.floor(clamp((u-.025)/.824)*f.frames));
    const ih=w*f.h/f.w;
    c.drawImage(img,frame%f.cols*f.w+1,Math.floor(frame/f.cols)*f.h+1,f.w-2,f.h-2,0,(h-ih)*.5,w,ih)
 }else if(src)portrait(c,...src,w,h,1.045+.07*u,.5,u);
 else drawTrails(c,w,h,u,pilots.az.sky,pilots.az.trails);
 const shade=c.createLinearGradient(0,.72*h,0,h);
 shade.addColorStop(0,'#03092100');shade.addColorStop(1,'#051129f5');
 hud.rect(0,0,w,h,shade);
 c.restore();c.lineWidth=2.3;c.strokeStyle=color;c.stroke();
 for(const d of [7,14,20])hud.line(w+d,0,w-cut+d,h-dy,color,d===7?4:1);
 c.translate(0,h);c.rotate(-Math.atan(dy/(w-cut)));
 hud.bar(-12,-32,w*.82,36,'#061228f5',11);
 hud.bar(-12,-32,85,36,watching?a.tint:color,11);
 if(side)c.scale(-1,1);
 const dir=side?-1:1;
 const pad=hud.app.input.usingPad&&hud.app.input.xbox;
 const key=shot.awakening?(pad?pad.label('awaken'):hud.app.input.bindings?.label('awaken')??'CTRL'):ultimateKey(pad,shot,hud.app.input.bindings);
 hud.text(watching?a.badge:key,dir*30,-14,18,'#041024','center','oxanium',800,0,54);
 if(src?.[1]){
    const name=pilots[src[1]].name;
    hud.text(name,dir*18,-49,16,'#fff',side?'right':'left',undefined,700,3,w*.55)
 }
 if(shot.awakeName)hud.text(shot.awakeName,dir*(src?.[1]?166:18),-49,16,'#ffd4df',side?'right':'left',undefined,750,3,w*.4);
 const width=w*.792;
 hud.text(shot.name,dir*86,-14,19,'white',side?'right':'left',undefined,750,0,width-96-w*.215);
 const showUnit=watching||!f;
 hud.text(showUnit?units[a.id].name:f.label,dir*width,-14,showUnit?16:13,color,side?'left':'right',showUnit?undefined:'oxanium',700,1,w*.215);
 c.restore();
 return y+h
}

function ultimateKey(pad,shot,pc){
 if(pad)return pad.move(shot.a.st,shot.sword?5:4);
 return pc?.label(shot.sword?'cut':'ult')??(shot.sword?';+O':'O')
}

export class PilotCutin{
 constructor(){
    this.lanes=[[],[]];
    this.films=new Map();this.custom=new Map();
    if(typeof amuroURL==='string'&&amuroURL.startsWith('data:'))this.preload(units.keys());
    for(const [id] of units.entries()){
       try{
          const src=localStorage.getItem(storageKey(id));
          if(/^data:image\/(webp|png);base64,/.test(src))this.custom.set(id,image(src))
       }catch{}
    }
 }
 preload(ids){
    const queue=[];
    for(const id of ids){
       const key=pilotKeys[id],film=films[id];
       if(key)queue.push(this[key]??=image(portraits[key]));
       if(id===WATARU)queue.push(this.cry??=image(wataruCry));
       if(film){
          if(!this.films.has(film))this.films.set(film,image(film.url));
          queue.push(this.films.get(film))
       }
    }
    return Promise.allSettled(queue.map(img=>img.decode?.()))
 }
 source(id){
    if(!this[pilotKeys[id]]&&pilotKeys[id])this.preload([id]);
    const custom=this.custom.get(id);
    if(ready(custom))return [custom,null];
    const key=pilotKeys[id];
    if(key&&ready(this[key]))return [this[key],key]
 }
 // The live finisher camera waits for the local pilot to leave the screen.
 get shot(){return this.lanes[0][0]??null}
 clear(){
    for(const lane of this.lanes)lane.length=0
 }
 event(app,{type,a,name}){
    if(type!=='awaken'&&type!=='ult')return;
    const {sim}=app;
    if(!app.s.cutin||app.finale||sim.result||!a||(!sim.watching&&a!==sim.player))return;
    // Choose by available assets, independent of the browser's decode timing.
    const shot={a,awakening:type==='awaken',name,time:0,wait:0,speed:1};
    if(shot.awakening){
       const film=films[a.id];
       if(!film&&a.id!==PT30)return;
       shot.film=film;
       shot.img=this.films.get(film);
       shot.name=film?.caption??'觉醒 · '+awakenings[a.id][0];
       shot.duration=film?.time??1.2
    }else{
       if(!pilotKeys[a.id]&&!this.custom.has(a.id))return;
       shot.sword=a.id===PT30&&name===a.st.moves[5];
       shot.duration=a.st.unicorn?1.5:a.st.dragon?1.6:shot.sword?.92:1.24
    }
    this.enqueue(shot,sim.watching)
 }
 enqueue(shot,watching){
    const {a,awakening}=shot;
    // Only Az uses the same image for both events. Preserve the two captions
    // together, but never merge her two independent finishers.
    if(a.id===PT30)for(const lane of this.lanes){
       const i=lane.findLastIndex(prev=>prev.a===a);
       if(i<0)continue;
       const prev=lane[i];
       if(prev.awakening===awakening||prev.awakeName)continue;
       const move=awakening?prev:shot;
       move.awakeName=awakening?shot.name:prev.name;
       move.time=Math.min(prev.time,move.duration*.1);
       lane[i]=move;
       return
    }
    if(watching){
       // sim.player is only the camera target. Balance the two screen edges.
       const side=a.team%2,own=this.lanes[side],other=this.lanes[1-side];
       (own.length<=other.length?own:other).push(shot)
    }else{
       // Play the rest of the opener within one beat so a follow-up still
       // lands during its attack. Keep the current film frame continuous.
       const lane=this.lanes[0],prev=lane.at(-1);
       if(prev)prev.speed=Math.max(1,(prev.duration-prev.time)/.62);
       lane.push(shot)
    }
 }
 prepare(shot,dt){
    const id=shot.a.id;
    if(shot.film&&ready(shot.img))return true;
    if(!shot.src){
       // Loading does not spend screen time. Fall back to the static portrait
       // or a caption if an image fails, without blocking the rest of the queue.
       const pending=shot.img??this.custom.get(id)??this[pilotKeys[id]];
       if(pending&&!pending.complete&&shot.wait<.8){shot.wait+=dt;return false}
       shot.src=this.source(id)
    }
    if(id===WATARU&&shot.src?.[1]==='wataru'&&shot.time>.68&&ready(this.cry))shot.src=[this.cry,'wataru'];
    return true
 }
 draw(hud,dt){
    const app=hud.app,{sim}=app;
    if(!app.s.cutin||app.finale||sim.result){this.clear();return}
    let rightBottom=0;
    for(const [side,lane] of this.lanes.entries()){
       while(lane.length){
          const shot=lane[0],{a}=shot;
          if(a.dead||(!sim.watching&&a!==sim.player)||(shot.awakening&&!a.awake)||shot.time>=shot.duration){
             lane.shift();continue
          }
          if(!this.prepare(shot,dt))break;
          const u=shot.time/shot.duration;
          if(sim.watching||shot.awakening||!shot.src){
             const bottom=drawPanel(hud,shot,u,sim.watching?side:null);
             if(side)rightBottom=bottom+24
          }else this.drawUltimate(hud,shot,u);
          // Keep an isolated broadcast at normal speed. At fast-forward, a
          // backlog would otherwise outlive the next pilot's awakening.
          if(sim.watching&&lane.length>1&&app.rate>1)shot.speed=Math.min(app.rate,shot.duration/.65);
          shot.time+=dt*shot.speed;
          break
       }
    }
    // Boss warnings follow the charge clock and must remain visible alongside broadcasts.
    if(sim.raid)raidCutin(hud,sim,rightBottom)
 }
 drawUltimate(hud,shot,u){
    const {a,name,src}=shot,app=hud.app;
    const c=hud.ctx,cabin=app.cockpit.active;
    const compact=cabin||a.st.dragon||a.id===SI&&a.awake;
    const w=Math.min(hud.w*(compact?.34:.478),hud.h*(compact?.58:.87)),h=w/3.02;
    const y=hud.h*(cabin?.158:.169),color=a.id===PT30?'#ff5368':a.id===HINU?'#51ffdc':a.st.ui;
    // Keep the original slide speeds and spend the extra time on the portrait.
    const enter=1-(1-clamp(u/.095))**3,leave=clamp((u-.895)/.105)**2;
    const x=-w*(1-enter+leave),dy=h*.094;
    c.save();
    c.translate(x,y);
    c.beginPath();c.moveTo(0,dy);c.lineTo(w,0);c.lineTo(w-h*.42,h-dy);c.lineTo(0,h);c.closePath();
    c.fillStyle='#07172d';c.fill();
    c.save();c.clip();
    portrait(c,...src,w,h,1.045+.07*u,.5,u);
    const shade=c.createLinearGradient(0,h*(src[1] ? .71 : .47),0,h);
    shade.addColorStop(0,'#03102100');shade.addColorStop(1,'#020813e8');
    hud.rect(0,0,w,h,shade);
    const glint=c.createLinearGradient(w*(u*2.9-.72),0,w*(u*2.9-.3),h*.52);
    glint.addColorStop(0,'#ffffff00');glint.addColorStop(.5,'#ffffff39');glint.addColorStop(1,'#ffffff00');
    hud.rect(0,0,w,h,glint);
    c.restore();
    c.lineWidth=2;c.strokeStyle=color;c.stroke();
    for(let i=1;i<=3;i++)hud.line(w+8*i,0,w-h*.42+8*i,h-dy,color,i===1?5:2);
    c.translate(0,h);c.rotate(-Math.atan(dy/w));
    if(src[1]){
       hud.bar(-12,-60,src[1]==='az'?179:132,28,'#09142aeb',7);
       hud.text(pilots[src[1]].name,14,-46,16,'#ffe9ea','left',undefined,700,0,144)
    }
    if(shot.awakeName){
       const x=src[1]?181:0;
       hud.bar(x,-60,162,28,'#52152eef',7);
       hud.text(shot.awakeName,x+13,-46,16,'#fff','left',undefined,750,0,136)
    }
    hud.bar(-12,-31,w*.51,38,'#040d1af5',9);
    hud.bar(-12,-31,69,38,color,9);
    const box=hud.app?.input?.usingPad&&hud.app.input.xbox;
    hud.text(ultimateKey(box,shot,hud.app?.input?.bindings),24,-11,shot.sword?18:22,'#071427','center','oxanium',800,0,47);
    hud.text(name,66,-11,19,'white','left',undefined,750,0,w*.51-93);
    c.restore()
 }
 settings(ui){
    ui.dialog('cutin','必杀驾驶员立绘','CUT-IN',`
      <div class="option"><span>出击机体</span><select id="pilot-frame" style="font:inherit;padding:.46em 1em;color:#e4faff;background:#102639;border:1px solid #4284a0;cursor:pointer" aria-label="出击机体">${units.map((a,i)=>`<option value="${i}">${a.name}</option>`).join('')}</select></div>
      <canvas width="1200" height="400" id="pilot-crop" style="display:block;width:100%;background:#071527;margin:1em 0"></canvas>
      <div class="option"><label for="pilot-focus">画面上下位置</label><input id="pilot-focus" type="range" min="0" max="100" value="18"></div>
      <p id="pilot-state" role="status"></p>
      <p>选择 JPG、PNG 或 WebP，建议用横图。立绘仅保存在当前浏览器，不会上传。</p>
      <div class="actions"><input id="pilot-pick" type="file" accept="image/jpeg,image/png,image/webp" hidden>
        <button class="alt" id="pilot-add">选图</button><button class="alt" id="pilot-default">恢复默认</button>
        <button class="accent" id="pilot-save">保存</button><button data-act="settings" class="alt">返回</button></div>`,'options');
    const el=k=>ui.layer.querySelector('#pilot-'+k);
    const select=el('frame'),pick=el('pick'),state=el('state'),save=el('save'),focus=el('focus'),canvas=el('crop');
    const ctx=canvas.getContext('2d');
    select.value=String(ui.app.sim?.player?.id??ui.cfg.slot);
    let draft,revision=0;
    const preview=()=>{
       ctx.fillStyle='#071527';ctx.fillRect(0,0,1200,400);
       const id=+select.value,src=draft?[draft,null]:this.source(id);
       if(src)portrait(ctx,...src,1200,400,1,draft?+focus.value/100:.5);
       else{ctx.fillStyle='#90bbde';ctx.font='38px sans-serif';ctx.textAlign='center';ctx.fillText('当前使用机体特写',600,210)}
       focus.disabled=save.disabled=!draft;
       state.textContent=draft?'调整画面后点保存':this.custom.has(id)?'当前使用自定义立绘':src?.[1]?'默认驾驶员 · '+pilots[src[1]].name:'选图后，按 O 时会先显示驾驶员';
    };
    this.preload(units.keys());
    for(const key of Object.values(pilotKeys))if(!this[key].complete){
       this[key].addEventListener('load',()=>{if(canvas.isConnected&&!draft)preview()},{once:true})
    }
    select.onchange=()=>{revision++;draft=null;preview()};
    focus.oninput=preview;
    el('add').onclick=()=>pick.click();
    pick.onchange=async()=>{
       const file=pick.files[0];if(!file)return;
       pick.value='';const ticket=++revision;
       if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16*1024*1024){state.textContent='请选择 16 MB 以内的 JPG、PNG 或 WebP';return}
       const url=URL.createObjectURL(file);
       try{
          const img=image(url);await img.decode();
          if(ticket!==revision)return;
          if(img.naturalHeight<8)throw Error();
          draft=img;focus.value='18';preview()
       }catch{if(ticket===revision)state.textContent='无法读取图片，请重新选择'}finally{URL.revokeObjectURL(url)}
    };
    el('default').onclick=()=>{
       try{
          const id=+select.value;localStorage.removeItem(storageKey(id));this.custom.delete(id);select.onchange()
       }catch{state.textContent='浏览器存储不可用'}
    };
    save.onclick=async()=>{
       if(!draft)return;
       const id=+select.value,ticket=++revision;
       try{
          const url=canvas.toDataURL('image/webp',.93),img=image(url);
          await img.decode();if(ticket!==revision)return;
          localStorage.setItem(storageKey(id),url);this.custom.set(id,img);
          draft=null;preview();state.textContent='已保存 · '+units[id].name
       }catch{state.textContent='保存失败，请检查浏览器可用空间'}
    };
    preview()
 }
}
