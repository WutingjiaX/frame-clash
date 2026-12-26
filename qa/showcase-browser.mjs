import {start} from './base.mjs';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {units} from '../src/common.js';
const {page:p,browser,path}=await start(1366,768);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))});
mkdirSync('shots/gallery',{recursive:true});
const shot=name=>p.screenshot({path:'shots/gallery/'+name+'.jpg',quality:92});
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:1,music:0,volume:0,intro:false})));
 await p.goto(path+'?view=motion&unit=freedom&take=6');
 await p.waitForFunction(()=>window.game?.demo);
 assert.equal(await p.evaluate(()=>game.demo.index),5);
 await p.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true});
 await p.keyboard.press('Escape');
 let total=0;
 for(const [slot,u] of units.entries()){
    await p.click('[data-act="slot:'+slot+'"]');
    const names=await p.locator('.move-list .move span').allTextContents();
    assert.deepEqual(new Set(names),new Set([...u.moves,...(slot===3?['星环屏障','头部火神炮','右臂机枪','盾内光束炮','盾载四联导弹']:u.sf?['头部机关炮']:[])]));
    await p.click('.nu-launch');
    const title=await p.locator('.nu-demo h2').innerText();
    assert.ok(title.includes(u.name),title);
    const labels=await p.locator('.nu-demo nav i').allTextContents();
    if(slot===3)assert.equal(labels[3],'防御 ;+U');
    const shown=await p.locator('.nu-demo nav span').allTextContents();
    assert.deepEqual([...new Set(shown)],names);
    for(const [i,name] of shown.entries()){
       await p.keyboard.press(String((i+1)%10));
       const result=await p.evaluate(([i,slot])=>{
          const d=game.demo,s=game.sim,a=s.player,take=d.takes[i];
          if(d.index!==i||slot!==a.id)throw Error('Wrong take or pilot');
          d.rate=1;const button=d.buttons[i];
          if(button.scrollWidth>button.clientWidth+2||button.scrollHeight>button.clientHeight+2)throw Error('Overflow '+button.innerText);
          const mid=take.camera==='burst'?228:take.camera==='print'?115:take.camera==='shield'?184:take.camera==='swarm'?202:take.camera==='beam'?105:117;
          while(d.tick<mid&&d.index===i)d.frame(.066667);
          return [a.st.name,take.name]
       },[i,slot]);
       assert.deepEqual(result,[u.name,name]);
       if(slot===3||i===shown.length-1||u.sf||u.pt30)await shot(slot+'-'+i);
       const stats=await p.evaluate(i=>{
          const d=game.demo,a=game.sim.player,take=d.takes[i];
          while(d.index===i&&d.tick<=take.frames)d.frame(.083334);
          return {next:d.index,damage:a.dealt,guard:a.deflects,growth:a.desk?.level,cam:take.camera}
       },i);
       assert.equal(stats.next,(i+1)%shown.length);
       if(stats.cam==='shield')assert.equal(stats.guard,4);
       else assert.ok(stats.damage>0,name);
       if(stats.cam==='growth')assert.equal(stats.growth,1);
       total++
    }
    await p.keyboard.press('ArrowLeft');
    assert.equal(await p.evaluate(()=>game.demo.index),shown.length-1);
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('o');
    assert.equal(await p.evaluate(()=>game.demo.index),shown.indexOf(u.moves[4]));
    if(slot===3||u.pt30){
       await p.keyboard.down(';');await p.keyboard.press(u.pt30?'o':'u');await p.keyboard.up(';');
       assert.equal(await p.evaluate(()=>game.demo.index),u.pt30?5:3)
    }
    if(slot===3||u.sf){
       for(const key of ['g','m']){
          await p.keyboard.press(key);
          assert.equal(await p.evaluate(()=>game.demo.index),6)
       }
       if(slot===3){
          for(const [modifier,key,index] of [['.','j',7],[';','j',8],[';','i',9]]){
             await p.keyboard.down(modifier);await p.keyboard.press(key);await p.keyboard.up(modifier);
             assert.equal(await p.evaluate(()=>game.demo.index),index)
          }
       }
    }
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>game.cfg.slot),slot);
    console.log(slot,u.name,shown.length)
 }
 assert.deepEqual(errors,[]);console.log('PASS',total,'takes')
}finally{await browser.close()}
