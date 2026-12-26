import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1024,640);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.context().setOffline(true);
 await page.goto(path+'?view=beam&unit=hinu');
 await page.waitForFunction(()=>window.game?.sim&&!game.restoring);
 await page.keyboard.press('j');
 await page.waitForFunction(()=>game.audio.weapons?.stage?.loops.size>0);
 const report=await page.evaluate(async()=>{
    const g=game,a=g.audio,s=g.sim;
    cancelAnimationFrame(g.raf);g.stepping=true;g.s.music=0;a.stop();
    const ctx=new OfflineAudioContext(2,48000*5,48000),Audio=window.AudioContext;
    window.AudioContext=function(){return ctx};
    a.ctx=null;g.s.volume=80;a.unlock();window.AudioContext=Audio;
    let t=0;
    a.ctx=new Proxy(ctx,{get(c,k){
       if(k==='currentTime')return t;
       const v=Reflect.get(c,k,c);return typeof v==='function'?v.bind(c):v
    }});
    a.start();s.cd=0;s.player.sprinting=true;s.player.v.z=57;
    const w=a.weapons,stage=w.stage;
    let count=0,peak=0;
    for(let i=0;i<200;i++){
       t=i/60;
       if(i===140)s.player.sprinting=false;
       if(i===152)for(let j=0;j<100;j++)a.event({type:'shoot',a:s.player},s);
       a.drive(s,i>=90);
       peak=Math.max(peak,w.voices.size);count=Math.max(count,stage.loops.size)
    }
    t=3.35;a.stop();
    const output=await ctx.startRendering(),l=output.getChannelData(0);
    const rms=(from,to)=>Math.sqrt(l.subarray(from*48000,to*48000).reduce((x,y)=>x+y*y,0)/((to-from)*48000));
    return {count,peak,tail:rms(4.3,4.9),early:rms(.5,1),late:rms(1.88,2.2),left:stage.loops.size,valid:l.every(Number.isFinite)}
 });
 assert.ok(report.valid&&report.count>=5&&report.count<=9&&report.peak===28);
 assert.ok(report.left===0&&report.early>.018&&report.late>.018&&report.tail<.0001);
 assert.deepEqual(errors,[]);console.log('Sustained drive, cockpit, polyphony and shutdown',report)
}finally{await browser.close()}
