import {start} from './base.mjs';
const setup=id=>({slot:3,enemy:[1,0,2,1][id],map:[2,0,1,2][id],mode:3,diff:2});
function command(sim,id){
 const t=sim.t;
 const press=time=>t>=time&&t<time+.00832;
 if(id===0)return {sub:press(.41),subHeld:t>.39&&t<.92,x:t>1.04&&t<1.73?.49:0,fire:t>1.36&&t<2.23};
 if(id===1)return {sub:press(.23)||press(.86),subHeld:t<.61,block:t>.77&&t<1.37,x:t>1.4&&t<2.48?-.52:0,fire:t>1.13&&t<2.8};
 if(id===2)return {sub:press(.35),ex:press(.83),dash:press(1.51),z:t>1.47?1:0,meleeTap:t>1.86&&t<2.7&&(!sim.player.act||sim.player.act.connected&&sim.player.act.t/sim.player.act.len>.51)};
 return {sub:press(.15),subHeld:t<.55,ult:press(.99)}
}
const label='blue';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';import fs from 'node:fs';import assert from 'node:assert/strict';
const w=1280,h=720,fps=60,source='shots/'+label+'-tmp.mp4',pcm='shots/'+label+'.pcm';
const ff=process.env.FFMPEG||'ffmpeg';
const {browser,page:p,path}=await start(w,h);
const edits=[[0,32,0,431],[1,97,0,213],[2,83,0,179],[3,33,0,225]];
const frames=edits.reduce((n,s)=>n+s[3],0);
let movie,total=0;const err=[];p.on('pageerror',e=>err.push(e));
try{
 await p.context().setOffline(true);
 await p.goto(path);await p.waitForFunction(()=>window.game);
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
      const caption='海牛高达   /   '+['长按 E    六轮围攻  ·  交叉齐射','F + E    召回结盾  ·  迎击火力','轻按 E    双炮夹击  +  火箭筒突进','E + X    十段照射  +  终击'][window.segment];
      pen.save();pen.font='bold 18px "PingFang SC",sans-serif';const bw=pen.measureText(caption).width+33;
      pen.fillStyle='rgba(4,14,26,.88)';pen.fillRect(32,95,bw,38);pen.fillStyle='#78bdff';pen.fillRect(32,95,4,38);
      pen.fillText(caption,48,120);
      pen.restore();
      return layer.toDataURL('image/jpeg',.952).split(',')[1]
   }
 },{w,h,duration:frames/fps});
 movie=spawn(ff,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','pipe:0','-an','-preset','fast','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',source],{stdio:['pipe','inherit','inherit']});
 for(const [id,seed,skip,len] of edits){
   await p.evaluate(({id,seed,cfg,skip})=>{
     game.cfg=cfg;game.start();game.sim.reset(seed);game.sim.cd=0;game.input.read=()=>window.pilot(game.sim,id);
     const a=game.sim.player,b=a.target;
     a.p.set(0,0,-20);b.p.copy(a.p);b.p.z+=[38,44,35,41][id];
     game.sim.brain=()=>id===1?{fire:game.sim.t>1.03,sub:game.sim.t>.76&&game.sim.t<.77}:id===0?{x:Math.sin(game.sim.t*1.58)*.31}:{};
     window.segment=id;game.t=skip/60;
     for(let j=0;j<skip*2;j++){game.sim.step(1/120,game.input.read());game.sim.events.length=0}
     game.hud.health=game.sim.player.hp/game.sim.player.max;game.hud.showGuide=0;
   },{id,seed,cfg:setup(id),skip});
   for(let j=0;j<len;j+=3){
      const data=await p.evaluate(({start,num})=>Array.from({length:num},(_,i)=>window.makeFrame(start+i)),{start:total,num:Math.min(3,len-j)});
      for(const b64 of data){
         let frame=Buffer.from(b64,'base64');
         if(total%5===0)fs.writeFileSync('shots/'+label+'-'+(total+'').padStart(4,'0')+'.jpg',frame);
         if(!movie.stdin.write(frame))await once(movie.stdin,'drain');total++;
      }
      if(total%120===0)console.log(total,'frames');
   }
   const state=await p.evaluate(()=>({time:game.sim.t,deflect:game.sim.player.deflects,taken:game.sim.player.received,hero:game.sim.player.id,damage:game.sim.player.dealt,status:game.sim.result?.win}));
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
 execFileSync(ff,['-loglevel','error','-y','-i',source,'-f','s16le','-ar','48000','-ac','2','-i',pcm,'-c:v','copy','-c:a','aac','-b:a','192k','-af','afade=t=out:st='+(total/60-.32)+':d=0.32','-movflags','+faststart','-shortest','shots/海牛高达-实机.mp4']);
 console.log('frames',total,'errors',err);assert.deepEqual(err,[]);
}finally{if(movie?.exitCode===null)movie.kill();await browser.close()}
