import {start} from './base.mjs';
const setup=id=>({slot:[2,2,0,1,0,0][id],enemy:[1,1,2,0,1,1][id],map:[0,1,2,0,0,2][id],mode:id===5?1:3,ally:2,other:2,diff:1});
function command(sim,id){
 const t=sim.t,a=sim.player,h=a.act,pulse=x=>t>=x&&t<x+1/120;
 const link=h?.connected&&h.t/h.len>.54&&!a.meleeBuf;
 if(id===4)return {dash:pulse(.665),x:t>.64&&t<.81?1:0,z:t>.91?.98:0,fire:t>.69,ex:t>1.38,meleeTap:pulse(1.88)||link};
 if(id===5)return {up:t<.93||t>2.37&&t<2.81,down:t>2.98&&t<3.4,sub:pulse(.44),dash:pulse(.77)||pulse(1.96)||pulse(3.34),x:t<1.46?.82:t<2.96?-.61:.01,z:t<3.58?.774:.37,fire:true,meleeTap:link,ex:t>2&&a.target&&a.target.p.distanceTo(a.p)<32};
 if(id===0)return {x:t<.58?.9:t<1.04?-.91:t<1.65?.85:-.86,z:t<1.2?.42:.13,
   dash:pulse(.17)||pulse(.77)||pulse(1.47)||pulse(2.06),up:t>.60&&t<1.11,down:t>1.38&&t<1.68,fire:t>.25};
 if(id===1)return {ex:pulse(.2),meleeTap:pulse(.68)||link,dash:pulse(1.89),x:t>1.7?-1:0,up:t>1.87,fire:t>1.87};
 if(id===2)return {x:t<.55?.58:t>1.92?1:0,z:t<.61?.9:0,fire:t<.6||t>2.05,dash:pulse(.18)||pulse(2.07),ex:pulse(.79),meleeTap:link||pulse(1.18),up:t>2.03};
 return {x:t<.5?.5:t>1.93?1:0,z:t<1?.96:0,dash:pulse(.08)||pulse(.78)||pulse(2.04),fire:t<.46||t>2,meleeTap:pulse(1.14)}
}
const label=process.argv[2];
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';import fs from 'node:fs';import assert from 'node:assert/strict';
const w=1280,h=720,fps=60,source='shots/'+label+'-tmp.mp4',pcm='shots/'+label+'.pcm';
const ff=process.env.FFMPEG||'ffmpeg';
const {browser,page:p,path}=await start(w,h);
const edits=label==='before'?[[0,23,0,144],[1,23,0,136]]:[[0,23,0,144],[1,23,0,136],[4,23,0,166],[3,83,0,162],[2,31,0,153],[5,31,0,269]];
const frames=edits.reduce((n,s)=>n+s[3],0);
let movie,total=0;const err=[];p.on('pageerror',e=>err.push(e));
try{
 await p.context().setOffline(true);
 await p.goto(label==='before'?new URL('../v4/test.html',path).href:path);await p.waitForFunction(()=>window.game);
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
      if(window.segment===4&&game.sim.player.riposte>0&&!window.perfect){window.perfect=true;console.log('Precision evade',game.sim.t)}
      game.audio.tick();game.t+=1/60;game.updateSim(1/60);
      pen.drawImage(game.renderer.domElement,0,0);pen.drawImage(game.hud.el,0,0);
      const old=window.variant==='before';
      const caption=(old?'旧版':'新版')+'   /   '+['夜隼  ·  变向与空中冲刺','夜隼  ·  绕后接四连斩','游骑兵  ·  突刺追击','重锤  ·  滑行与打桩','游骑兵  ·  闪避轨道炮与反击','游骑兵  ·  双机协同实战'][window.segment];
      pen.save();pen.font='bold 18px "PingFang SC",sans-serif';const bw=pen.measureText(caption).width+33;
      pen.fillStyle='rgba(4,14,26,.88)';pen.fillRect(32,95,bw,38);pen.fillStyle=old?'#e7edf3':'#d5fc4a';pen.fillRect(32,95,4,38);
      pen.fillText(caption,48,120);pen.restore();
      return layer.toDataURL('image/jpeg',.952).split(',')[1]
   }
 },{w,h,duration:frames/fps});
 movie=spawn(ff,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','pipe:0','-an','-preset','fast','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',source],{stdio:['pipe','inherit','inherit']});
 for(const [id,seed,skip,len] of edits){
   await p.evaluate(({id,seed,cfg,skip})=>{
     game.cfg=cfg;game.start();game.sim.reset(seed);game.sim.cd=0;game.input.read=()=>window.pilot(game.sim,id);
     if(id!==5)game.sim.player.target.p.z=game.sim.player.p.z+[63,22,54,43,36][id];
     if(id===4)game.sim.useEx(game.sim.player.target,game.sim.player,36);

     window.segment=id;game.t=skip/60;
     for(let j=0;j<skip*2;j++){game.sim.step(1/120,game.input.read());game.sim.events.length=0}
     game.hud.health=game.sim.player.hp/game.sim.player.max;game.hud.showGuide=0;
   },{id,seed,cfg:setup(id),skip});
   for(let j=0;j<len;j+=3){
      const data=await p.evaluate(({start,num})=>Array.from({length:num},(_,i)=>window.makeFrame(start+i)),{start:total,num:Math.min(3,len-j)});
      for(const b64 of data){
         let frame=Buffer.from(b64,'base64');
         if(total%5===0)fs.writeFileSync('shots/steel'+label+'-'+(total+'').padStart(4,'0')+'.jpg',frame);
         if(!movie.stdin.write(frame))await once(movie.stdin,'drain');total++;
      }
      if(total%120===0)console.log(total,'frames');
   }
   const state=await p.evaluate(()=>({time:game.sim.t,hero:game.sim.player.id,damage:game.sim.player.dealt,status:game.sim.result?.win}));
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
 execFileSync(ff,['-loglevel','error','-y','-i',source,'-f','s16le','-ar','48000','-ac','2','-i',pcm,'-c:v','copy','-c:a','aac','-b:a','192k','-af','afade=t=out:st='+(total/60-.32)+':d=0.32','-movflags','+faststart','-shortest','shots/steel-'+label+'.mp4']);
 console.log('frames',total,'errors',err);assert.deepEqual(err,[]);
}finally{if(movie?.exitCode===null)movie.kill();await browser.close()}
