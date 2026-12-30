import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {units} from '../src/common.js';
import {curtain} from '../src/fireworks.js';

const {page:p,browser,path}=await start(1280,720),errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260))});
try{
 await p.context().setOffline(true);await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(()=>{
    cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;game.s.volume=0;
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;
    const c=canvas.getContext('2d',{willReadFrequently:true});
    window.luminance=()=>{
       c.drawImage(game.renderer.domElement,0,0,320,180);
       const data=c.getImageData(0,0,320,180).data;
       let bright=0,dark=0,color=0;
       for(let i=0;i<data.length;i+=4){
          const a=Math.max(data[i],data[i+1],data[i+2]);
          if(a>204)bright++;if(a<48)dark++;
          if(a>152&&a-Math.min(data[i],data[i+1],data[i+2])>62)color++
       }
       return {bright,dark,color}
    }
 });
 let total=0,panels=0;
 for(const map of [0,1,2,3]){
   for(const id of units.keys()){
      const loss=(id+map)%2===1;
      const data=await p.evaluate(({id,map,loss})=>{
         game.s.quality=map===1?0:map===2?2:1;game.s.shake=id%2===0;
         Object.assign(game.cfg,{mode:0,map,slot:loss?id:3,enemy:loss?3:id});game.start();
         const s=game.sim,[a,b]=loss?[...s.actors].reverse():s.actors;
         b.yaw=.57*id+.62*map;
         // Exercise a wall, an airborne hit and a normal lane.
         const wall=s.cover.find(c=>c.alive&&c.h>6);
         if(wall&&map!==3&&id%2){
            b.p.x=wall.right+2;b.p.z=(wall.near+wall.far)/2;b.yaw=-Math.PI/2-.29
         }else b.p.z=9;
         if(map!==3&&id===6)b.p.y=b.alt=26;
         a.p.z=-16;
         game.updateSim(0);
         b.hp=1;s.damage(a,b,400,id%2?'shell':'slash',b.p.clone(),true);s.checkResult(1/120);
         const snapshot=JSON.stringify(s.result);game.battleEvents(s.drain());
         const shot=game.finale;
         if(!shot||shot.who.b!==b)throw Error('missing final victim');
         let expected=0;
         const samples=[.22,.425,.66,1.1,1.79,2.37].map(t=>{
            game.updateSim(t-expected);expected=t;
            const point=shot.origin.clone().project(game.camera);
            if(!Number.isFinite(point.x+point.y+point.z)||Math.abs(point.x)>.3||Math.abs(point.y)>.66||point.z>1)throw Error('subject framing '+point.toArray());
            if(shot.subject.some(mesh=>mesh.visible!==(t<.48)))throw Error('bad breakup timing');
            if(game.renderer.getContext().getError())throw Error('WebGL error');
            return window.luminance()
         });
         if(snapshot!==JSON.stringify(s.result))throw Error('result mutated during animation');
         return {id,map,loss,parts:shot.armor.length,weapon:shot.weapon,samples}
      },{id,map,loss});
      if(process.argv.includes('--shots'))await p.screenshot({path:'shots/fx-'+map+'-'+id+'-rain.jpg',quality:88});
      console.log(JSON.stringify(data));total++;panels+=data.parts;
      const [pose,,,burst,flowers]=data.samples;
      assert.ok(pose.bright>45,'victim is not lit');
      assert.ok(burst.bright>180&&burst.bright<24000,'lost or clipped fireball');
      assert.ok(flowers.color>120&&flowers.bright>70,'shells missing');
      const end=await p.evaluate(end=>{
         game.updateSim(end-game.finishTime+.01);
         return [game.screen,game.sim.result.win,game.ui.main.style.visibility,getComputedStyle(game.ui.main).visibility]
      },curtain);
      assert.deepEqual(end,['result',!loss,'','visible'])
   }
 }
 assert.ok(panels>0);
 for(const scenario of ['ffa','invasion','rogue','core','timeout']){
    const result=await p.evaluate(scenario=>{
       const cast=scenario==='ffa',defense=scenario==='invasion'||scenario==='core';
       Object.assign(game.cfg,{map:cast?3:0,mode:defense?4:scenario==='rogue'?8:0,slot:3,enemy:1,ally:6,other:2});
       if(cast)game.start(null,{...game.cfg,watch:'ffa'});else game.start();
       const s=game.sim;s.cd=0;
       if(scenario==='invasion'){
          s.beginWave(5);while(s.sent<s.plan.length)s.sendEnemy()
       }
       game.updateSim(0);
       const hit=(a,b)=>{b.inv=0;b.hp=1;s.damage(a,b,999,'bolt',b.p.clone(),true)};
       if(scenario==='timeout')s.timeLeft=0;
       else if(scenario==='core')s.hitCore(9999);
       else if(scenario==='rogue'){s.choose('01');game.ui.close();hit(s.living(1)[0],s.player)}
       else{
          for(const b of s.actors)if(b.team!==0&&s.mother!==b)hit(s.player,b);
          if(s.mother)hit(s.player,s.mother)
       }
       s.checkResult(1/120);game.battleEvents(s.drain());
       for(const t of [.08,.21,.31,.55,.62])game.updateSim(t);
       const shot=game.finale,beat=window.luminance();
       if(game.screen==='battle')game.updateSim(1.08);
       return [scenario,shot?.who.b.pilot||shot?.who.b.st.name||'',game.screen,game.ui.main.className,beat.color]
    },scenario);
    console.log('extra',result);
    assert.equal(result[2],'result');assert.equal(result[3],scenario==='ffa'?'cast-result':'results');
    if(scenario==='invasion')assert.equal(result[1],'感染母体');
    if(scenario==='timeout'||scenario==='core')assert.ok(!result[1]);
    else assert.ok(result[1]&&result[4]>100)
 }
 const memory=await p.evaluate(()=>{
    const out=[];
    for(let i=0;i<9;i++){
       game.start(null,null,false,true);
       const s=game.sim,[a,b]=s.actors;
       game.updateSim(0);s.damage(a,b,600,'slash',b.p.clone(),true);s.checkResult();game.battleEvents(s.drain());
       for(const t of [.18,.39,.47,.56])game.updateSim(t);
       game.home();game.renderLobby(1/60);
       if(game.finale||game.ui.main.style.visibility)throw Error('director leaked');
       const r=game.renderer.info;out.push([r.memory.geometries,r.memory.textures,r.programs.length])
    }
    return out
 });
 console.log('After returning to hangar',JSON.stringify(memory));
 for(const m of memory.slice(3))assert.deepEqual(m,memory[2]);
 assert.deepEqual(errors,[]);
 console.log('PASS',total,'rendered kills, all quality levels, maps, both outcomes and no GPU resource growth')
}finally{await browser.close()}
