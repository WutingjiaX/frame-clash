import {start} from './base.mjs';
const setup=id=>({slot:[0,1,2][id],enemy:2,map:[0,2,0][id],mode:0,diff:2});
function command(sim,id){
 const a=sim.player,b=a.target;
 if(sim.t<.45)return {};
 if(id!==2&&!a.received)return {};
 if(!window.started)window.started=sim.t;
 const since=sim.t-window.started;
 const when=id===2?0:.10;
 const press=since>=when&&!window.pressed;
 if(press){window.pressed=true;window.at=sim.t}
 return {dash:press,z:since>=when&&since<.65?-1:0,fire:since>=when,sub:since>.91&&since<.93};
}
const label=process.argv[2];
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';import fs from 'node:fs';import assert from 'node:assert/strict';
const w=1280,h=720,fps=60,source='shots/'+label+'-tmp.mp4',pcm='shots/'+label+'.pcm';
const ff=process.env.FFMPEG||'ffmpeg';
const {browser,page:p,path}=await start(w,h);
const edits=label==='before'?[[0,83,0,130]]:[[0,83,0,130],[1,83,0,124],[2,83,0,115]];
const frames=edits.reduce((n,s)=>n+s[3],0);
let movie,total=0;const err=[];p.on('pageerror',e=>err.push(e));
try{
 await p.context().setOffline(true);
 await p.goto(label==='before'?new URL('../v5/test.html',path).href:path);await p.waitForFunction(()=>window.game);
 await p.evaluate(label=>window.variant=label,label);
 await p.evaluate('window.pilot = '+command.toString());
 await p.evaluate(async ({w,h,duration})=>{
   cancelAnimationFrame(game.raf);game.stepping=true;
   const ctx=new OfflineAudioContext(2,Math.ceil(duration*48000),48000);
   window.offline=ctx;window.playhead=0;
   window.AudioContext=class {
      constructor(){
         return new Proxy(ctx,{get(o,k){
           if(k==='currentTime')return window.playhead;
           if(k==='resume')return ()=>Promise.resolve();
           const v=Reflect.get(o,k,o);
           return typeof v==='function'?v.bind(o):v
         }})
      }
   };
   await document.fonts.ready;
   game.s.volume=83;game.s.music=24;game.s.intro=false;game.s.quality=1;game.s.shake=true;
   game.audio.unlock();game.audio.start();game.audio.start=()=>{};game.audio.stop=()=>{};
   window.layer=document.createElement('canvas');layer.width=w;layer.height=h;window.pen=layer.getContext('2d',{alpha:false});
   window.makeFrame=(i)=>{
      window.playhead=i/60;
      game.audio.tick();game.t+=1/60;game.updateSim(1/60);
      pen.drawImage(game.renderer.domElement,0,0);pen.drawImage(game.hud.el,0,0);
      const old=window.variant==='before';
      const caption=(old?'旧版':'新版')+'   /   '+['游骑兵  ·  第一刀命中后按 S + Shift','重锤  ·  空能量贴墙脱身','夜隼  ·  先手后撤，边退边射'][window.segment];
      pen.save();pen.font='bold 18px "PingFang SC",sans-serif';const bw=pen.measureText(caption).width+33;
      pen.fillStyle='rgba(4,14,26,.88)';pen.fillRect(32,95,bw,38);pen.fillStyle=old?'#e7edf3':'#d5fc4a';pen.fillRect(32,95,4,38);
      pen.fillText(caption,48,120);
      const a=game.sim.player,d=a.p.distanceTo(a.target.p);
      if(window.pressed&&!window.gap&&game.sim.t-window.at>=.25)window.gap=d.toFixed(1);
      pen.fillStyle='rgba(4,14,26,.86)';pen.fillRect(32,138,244,36);
      pen.fillStyle='#f1f8ff';pen.font='bold 16px "PingFang SC",sans-serif';
      pen.fillText(window.gap?'0.25 秒后距离    '+window.gap+' m':window.pressed?'S + Shift     /    J':'双方距离    '+d.toFixed(1)+' m',48,162);
      pen.restore();
      return layer.toDataURL('image/jpeg',.952).split(',')[1]
   }
 },{w,h,duration:frames/fps});
 movie=spawn(ff,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','pipe:0','-an','-preset','fast','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',source],{stdio:['pipe','inherit','inherit']});
 for(const [id,seed,skip,len] of edits){
   await p.evaluate(({id,seed,cfg,skip})=>{
     game.cfg=cfg;game.start();game.sim.reset(seed);game.sim.cd=0;game.input.read=()=>window.pilot(game.sim,id);
     const a=game.sim.player,b=a.target;
     window.started=window.at=window.gap=0;window.pressed=false;
     a.p.set(0,0,id===1?-105:-20);b.p.copy(a.p);b.p.z+=6;
     if(id===1){a.energy=0;a.regenWait=1.5;a.hot=1.5;a.dashCD=.95}
     game.sim.brain=()=>{
       if(game.sim.t<.45)return {};
       const h=b.act;
       return {z:1,meleeTap:!h||h.connected&&h.t/h.len>.37}
     };
     window.segment=id;game.t=skip/60;
     for(let j=0;j<skip*2;j++){game.sim.step(1/120,game.input.read());game.sim.events.length=0}
     game.hud.health=game.sim.player.hp/game.sim.player.max;game.hud.showGuide=0;
   },{id,seed,cfg:setup(id),skip});
   for(let j=0;j<len;j+=3){
      const data=await p.evaluate(({start,num})=>Array.from({length:num},(_,i)=>window.makeFrame(start+i)),{start:total,num:Math.min(3,len-j)});
      for(const b64 of data){
         let frame=Buffer.from(b64,'base64');
         if(total%5===0)fs.writeFileSync('shots/escape'+label+'-'+(total+'').padStart(4,'0')+'.jpg',frame);
         if(!movie.stdin.write(frame))await once(movie.stdin,'drain');total++;
      }
      if(total%120===0)console.log(total,'frames');
   }
   const state=await p.evaluate(()=>({time:game.sim.t,gap:window.gap,taken:game.sim.player.received,hero:game.sim.player.id,damage:game.sim.player.dealt,status:game.sim.result?.win}));
   console.log('segment',id,state);
 }
 const done=once(movie,'exit');movie.stdin.end();assert.equal((await done)[0],0);
 const audio=await p.evaluate(async()=>{
   const track=await offline.startRendering();
   const left=track.getChannelData(0),right=track.getChannelData(1),pcm=new Int16Array(left.length*2);
   for(let j=0;j<left.length;j++){pcm[j*2]=32767*Math.max(-1,Math.min(1,left[j]));pcm[j*2+1]=32767*Math.max(-1,Math.min(1,right[j]))}
   let s='';const bytes=new Uint8Array(pcm.buffer);
   for(let j=0;j<bytes.length;j+=24576)s+=String.fromCharCode(...bytes.subarray(j,j+24576));
   return btoa(s)
 });
 fs.writeFileSync(pcm,Buffer.from(audio,'base64'));
 execFileSync(ff,['-loglevel','error','-y','-i',source,'-f','s16le','-ar','48000','-ac','2','-i',pcm,'-c:v','copy','-c:a','aac','-b:a','192k','-af','afade=t=out:st='+(total/60-.32)+':d=0.32','-movflags','+faststart','-shortest','shots/escape-'+label+'.mp4']);
 console.log('frames',total,'errors',err);assert.deepEqual(err,[]);
}finally{if(movie?.exitCode===null)movie.kill();await browser.close()}
