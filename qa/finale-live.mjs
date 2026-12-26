import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {browser,page:p,path}=await start(1440,810,'release'),errors=[];
const base=process.argv[2]||path;
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,230))});
try{
 if(base.startsWith('file:'))await p.context().setOffline(true);
 await p.addInitScript(()=>{
    window.frameTimes=[];window.first=0;window.lastLabel=null;
    const draw=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(label,...p){
       if(this.canvas.id==='hud'){
          if(label==='FINISH'&&!window.first)window.first=performance.now();
          if(window.first&&/脉冲光剑|重型火箭筒/.test(label))window.lastLabel=label;
          if(label==='FINISH')frameTimes.push(performance.now()-window.first)
       }
       return draw.call(this,label,...p)
    }
 });
 for(const map of ['ground','orbit']){
    const url=base+'?view=finale'+(map==='orbit'?'&map=orbit':'');
    await p.goto(url);await p.waitForSelector('#loading',{state:'detached'});
    await p.mouse.click(185,315);
    await p.waitForFunction(()=>window.frameTimes?.at(-1)>620);
    await p.screenshot({path:'shots/finish-'+map+'-plasma.jpg',quality:94});
    await p.waitForFunction(()=>window.frameTimes?.at(-1)>1690);
    await p.screenshot({path:'shots/finish-'+map+'-stars.jpg',quality:94});
    await p.getByText('再看一次',{exact:false}).first().waitFor();
    const stats=await p.evaluate(()=>{
       const deltas=frameTimes.slice(1).map((t,i)=>t-frameTimes[i]).sort((a,b)=>a-b);
       return {frames:frameTimes.length,ms:frameTimes.at(-1),label:window.lastLabel,
          p95:deltas[Math.floor(.95*deltas.length)],max:deltas.at(-1)}
    });
    console.log(map,stats);
    assert.ok(stats.ms>=2730&&stats.frames>22);
    assert.match(stats.label,map==='orbit'?/海牛.*重型火箭筒.*重锤/:/海牛.*脉冲光剑.*重锤/);
    await p.screenshot({path:'shots/finish-'+map+'-again.jpg',quality:90});
    await p.evaluate(()=>{window.first=0;window.frameTimes=[]});
    await p.keyboard.press('Enter');
    await p.waitForFunction(()=>window.frameTimes.at(-1)>275);
    await p.keyboard.press('Enter');
    await p.locator('.results').waitFor();
    assert.ok(await p.evaluate(()=>frameTimes.at(-1)<2000));
    await p.keyboard.press('Escape');await p.locator('.lobby').waitFor();
    assert.equal(await p.evaluate(()=>window.game),undefined);
    console.log('PASS live preview, repeat, skip, hangar',url)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
