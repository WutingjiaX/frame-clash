import {start} from './base.mjs';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const video=process.argv.includes('--video'),old=process.argv.includes('--old');
const {browser,page:p,path}=await start(video?1408:1920,video?880:1200);
const err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if(m.type()==='error')err.push(m.text())});
let ff;
try{
 await p.goto(old?new URL('../v6/test.html',path).href:path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(async({old,video})=>{
    await document.fonts.ready;cancelAnimationFrame(game.raf);game.stepping=true;game.s.volume=0;
    const c=document.createElement('canvas'),w=video?880:1200,h=w;c.width=video?w:w*3;c.height=h;
    const pen=c.getContext('2d',{alpha:false}),view=game.renderer.domElement;
    const title=['游骑兵','重锤','夜隼'],model=['07   /   RANGER','42   /   SIEGE','31   /   INTERCEPTOR'];
    window.render=(id,i,total)=>{
       if(!i){game.cfg.slot=id;game.home()}
       const u=i/total;
       game.t=1+i/30;
       game.orbit.yaw=[-.39,-.49,-.279][id]+u*Math.PI*2;
       game.orbit.pitch=.046+(video?.079*Math.sin(Math.PI*u):0);
       game.orbit.snap=true;game.orbit.zoom=(video?1.115:1.025)+(id===2?.032:0);
       game.appear=0;game.renderLobby(i?1/30:.42);
       const x=video?0:id*w,offset=Math.round(view.width*.658-w/2);
       pen.save();pen.translate(x,0);
       if(!i){
          const bg=document.getElementById('backdrop');
          window.blurBG=document.createElement('canvas');blurBG.width=w;blurBG.height=h;
          const screen=blurBG.getContext('2d');screen.filter=getComputedStyle(bg).filter;
          screen.drawImage(bg,offset,0,w,h,-6,-6,w+12,h+12)
       }
       pen.drawImage(blurBG,0,0);
       pen.drawImage(view,offset,0,w,h,0,0,w,h);
       const fade=pen.createLinearGradient(0,0,0,h);
       fade.addColorStop(0,'#05080dfa');fade.addColorStop(.16,'#05090e00');fade.addColorStop(.76,'#05090e00');fade.addColorStop(.96,'#04090ff3');
       pen.fillStyle=fade;pen.fillRect(0,0,w,h);
       pen.fillStyle='#e8eaed';pen.textBaseline='middle';
       pen.font='700 '+Math.round(w*.033)+'px "PingFang SC",sans-serif';pen.fillText(title[id],.052*w,.938*h);
       pen.fillStyle='#9fadb8';pen.font='600 '+Math.round(w*.021)+'px oxanium,sans-serif';
       pen.textAlign='right';pen.fillText(video?(old?'上一版':'新版'):model[id],w*.95,h*.94);
       pen.fillStyle=['#f55b32','#ecb44a','#dadfe0'][id];pen.fillRect(w*.052,h*.891,w*.044,h*.005);
       pen.fillStyle='#070d14';pen.fillRect(0,0,4,h);pen.restore();
       if(video||id===2)return c.toDataURL('image/jpeg',video?.94:.973).split(',')[1]
    }
 },{video,old});
 if(video)ff=spawn(process.env.FFMPEG||'ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0','-an','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','shots/turn-'+(old?'old':'new')+'.mp4'],{stdio:['pipe','inherit','inherit']});
 const total=video?159:1;
 for(let id=0;id<3;id++){
   for(let i=0;i<total;i++){
     const data=await p.evaluate(({id,i,total})=>window.render(id,i,total),{id,i,total});
     if(!data)continue;
     const bytes=Buffer.from(data,'base64');
     if(video){
        if(i%39===0)fs.writeFileSync('shots/rot'+(old?'old':'new')+'-'+String(id*total+i).padStart(4,'0')+'.jpg',bytes);
        if(!ff.stdin.write(bytes))await once(ff.stdin,'drain')
     }else fs.writeFileSync('shots/garage.jpg',bytes)
   }
   console.log('model',id,'OK')
 }
 if(ff){const done=once(ff,'exit');ff.stdin.end();assert.equal((await done)[0],0)}
 assert.deepEqual(err,[])
}finally{if(ff?.exitCode===null)ff.kill();await browser.close()}
