// Capture the game's final poses after procedural aim, blending and recoil.
// The Blender check uses head-local matrices so it needs no gameplay code.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {start} from './base.mjs';

const {page,browser,path}=await start(1280,720);
const samples=[];
try{
 await page.context().setOffline(true);
 await page.goto(path+'?unit=hinu&view=motion');
 await page.waitForFunction(()=>window.game?.demo&&!game.restoring);
 await page.evaluate(()=>{
    cancelAnimationFrame(game.raf);game.stepping=true;
    game.s.volume=game.s.music=0
 });
 const count=await page.locator('.nu-demo nav button').count();
 assert.ok(count>=6);
 for(let i=0;i<count;i++){
    await page.keyboard.press(String((i+1)%10));
    const frames=await page.evaluate(i=>{
       const {demo,sim,fx}=game,actor=sim.player;
       const poses=[];
       const draw=game.renderBattle;
       game.renderBattle=()=>{};
       demo.rate=1;
       try{
          while(demo.index===i){
             const tick=demo.tick;
             demo.frame(1/120);
             if(demo.index!==i)break;
             if(demo.tick!==tick+1)throw Error('Each sample needs one simulation step');
             const rig=fx.rigs.get(actor.key).rig,links=rig.motion.nodes;
             rig.root.updateMatrixWorld(true);
             const inv=links.head.matrixWorld.clone().invert(),relative={};
             for(const name of ['chest','backpack','pauldronL','pauldronR','binderL','binderR']){
                relative[name]=inv.clone().multiply(links[name].matrixWorld).toArray()
             }
             poses.push({take:i+1,tick:demo.tick,relative})
          }
       }finally{game.renderBattle=draw}
       return poses
    },i);
    assert.ok(frames.length>0);
    samples.push(...frames)
 }
 writeFileSync('shots/nu-poses.json',JSON.stringify(samples));
 console.log(count,'takes,',samples.length,'poses')
}finally{await browser.close()}
