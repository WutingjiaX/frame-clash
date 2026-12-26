import {start} from './base.mjs';
import assert from 'node:assert/strict';
import {units} from '../src/common.js';
import {writeFileSync} from 'node:fs';
const {browser,page,path}=await start(1104,621);
const errors=[],log=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(path+'?view=melee&unit=hinu');
 await page.waitForFunction(()=>window.mxTest&&game.sim?.cfg.meleeDrill===3);
 await page.evaluate(()=>{
    const g=game;g.stepping=true;cancelAnimationFrame(g.raf);
    g.s.volume=g.s.music=0;g.audio.stop();g.s.shake=true;
    g.renderBattle=()=>{};g.hud.draw=()=>{};
 });
 for(const fps of [30,60,120])for(const [slot,st] of units.entries()){
    await page.evaluate(({fps,slot})=>{
       game.start(null,null,false,false,slot);
       for(let k=0;k<fps*.3;k++)game.updateSim(1/fps)
    },{fps,slot});
    const mouse=fps===30;
    if(mouse)await page.mouse.down({button:'right'});else await page.keyboard.down('k');
    const data=await page.evaluate(fps=>{
       const g=game,{T}=mxTest,s=g.sim,a=s.player,b=a.target;
       const rig=g.fx.rigs.get(a.key).rig,victim=g.fx.rigs.get(b.key).rig;
       const quat=node=>node.getWorldQuaternion(new T.Quaternion());
       const arm=rig.arms[0].arm||rig.arms[0],events=[],changes=[];
       let prev=quat(arm),step=-1,miss=0,high=0,prior=0,stop=false,peakHold=0;
       for(let i=0;i<fps*6;i++){
          const old=!!b.down,hp=b.hp;
          g.updateSim(1/fps);
          if(!a.act||a.act.kind!=='slash')throw Error('Uncommanded stop '+i);
          if(old&&b.hp<hp)throw Error('Protected target took damage');
          const now=quat(arm),delta=prev.angleTo(now)*180/Math.PI;
          const angle=quat(victim.body).angleTo(quat(victim.root))*180/Math.PI;
          if(!Number.isFinite(delta+angle))throw Error('Nonfinite pose');
          if(a.act.step!==step){
             if(step>=0)changes.push(+delta.toFixed(2));
             step=a.act.step
          }
          if(stop&&a.hitStop)peakHold=Math.max(peakHold,delta);
          stop=!!a.hitStop;prev=now;
          if(s.hitCount!==prior){
             prior=s.hitCount;
             events.push({frame:i,step,finish:!!b.down,vfx:g.fx.impacts.length,damage:hp-b.hp})
          }
          if(b.reaction&&!b.down)high=Math.max(high,angle);
          if(!a.act.connected&&a.act.t/a.act.len>.64&&g.fx.impacts.length)miss++
       }
       return {fps,slot:a.id,started:a.attackNum,events,changes,peakHold,high,miss}
    },fps);
    if(mouse)await page.mouse.up({button:'right'});else await page.keyboard.up('k');
    const after=await page.evaluate(fps=>{
       for(let i=0;i<fps;i++)game.updateSim(1/fps);
       const a=game.sim.player;return [a.attackNum,a.act?.kind||null,game.fx.impacts.length]
    },fps);
    const name=st.name+' '+fps+' FPS';
    assert.deepEqual(after,[data.started,null,0],name+' buffered an extra swing');
    assert.equal(data.miss,0,name+' contact burst on a miss');
    assert.ok(data.started>=st.melee.length*3,name);
    assert.deepEqual(data.events.slice(0,st.melee.length).map(e=>e.step),st.melee.map((_,i)=>i),name);
    assert.ok(data.events[st.melee.length-1].finish,name+' failed to launch');
    assert.ok(data.events.every(e=>e.damage>0&&e.vfx>=1),name+' missing contact burst');
    assert.ok(data.high>9&&data.peakHold<.2,name+' reaction or hold '+JSON.stringify(data));
    assert.ok(Math.max(...data.changes)<({30:52,60:16,120:5})[fps],name+' blend '+data.changes);
    log.push(data);
    console.log(name,'swings',data.started,'hits',data.events.length,'max switch',Math.max(...data.changes));
 }
 await page.evaluate(()=>game.start(null,null,false,false,3));
 await page.keyboard.press('k');
 const single=await page.evaluate(()=>{
    for(let i=0;i<180;i++)game.updateSim(1/120);
    return [game.sim.player.attackNum,game.sim.hitCount,game.sim.player.act]
 });
 assert.deepEqual(single,[1,1,null]);
 writeFileSync('shots/melee-poses.json',JSON.stringify(log,null,2));
 assert.deepEqual(errors,[])
}finally{await browser.close()}
