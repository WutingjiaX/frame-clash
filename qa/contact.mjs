import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(960,540);
try{
 await page.goto(path);await page.waitForFunction(()=>window.game&&!game.restoring);
 const data=await page.evaluate(()=>{
   cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;
   game.cfg.mode=3;game.start();
   const res=[];
   game.renderer.render=()=>{};game.hud.draw=()=>{};
   for(const fps of [30,60,120])for(const slot of [0,1,2,3,6])for(const style of [{},{z:1},{z:-1},{x:-1}]){
     game.cfg.slot=slot;game.cfg.enemy=(slot+1)%3;game.start();
     const s=game.sim,a=s.player,b=a.target; b.p.z=a.p.z+a.st.reach;
     let opening=true;
     game.input.read=()=>{
       const tap=opening||!!(a.act?.connected&&a.act.t/a.act.len>.53&&!a.meleeBuf);
       opening=false;
       return {meleeTap:tap,...style}
     };
     let hits=0;
     for(let i=0;i<fps*2.1;i++){
        game.updateSim(1/fps);
        if(s.hitCount===hits)continue;
        hits=s.hitCount;
        const rig=game.fx.rigs.get(a.key).rig;
        const blade=rig.blades.find(v=>v.s===((slot===2&&a.act.step%2||slot===6&&!a.act.step)?1:-1));
        const p=b.p.clone();p.y+=4.28;
        const from=blade.base.getWorldPosition(p.clone()),to=blade.tip.getWorldPosition(p.clone());
        const dir=to.clone().sub(from),t=Math.max(0,Math.min(1,p.clone().sub(from).dot(dir)/dir.lengthSq()));
        const error=from.addScaledVector(dir,t).distanceTo(p);
        if(!Number.isFinite(error))throw Error('Invalid pose');
        res.push({fps,slot,style,hits,error});
     }
     if(hits!==a.st.melee.length)throw Error('Incomplete attack '+JSON.stringify({fps,slot,style,hits}));
   }
   return res
 });
 console.log('Contacts',data.length,'Worst',data.sort((a,b)=>b.error-a.error).slice(0,4));
 assert.ok(data[0].error<1.78);
}finally{await browser.close()}
