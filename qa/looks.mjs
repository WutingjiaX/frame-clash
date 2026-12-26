import {start} from './base.mjs';
const {browser,page:p,path}=await start(1280,720);
try{
await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);await p.waitForTimeout(400);
await p.screenshot({path:'shots/v5-0000.jpg'});
await p.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;game.s.volume=0;});
for(let i=0;i<5;i++){
 await p.evaluate(i=>{
 let id=i%3;game.cfg={slot:id,enemy:(id+1)%3,mode:3,diff:1,map:id};game.s.quality=i<3?1:i===3?0:2;
 game.start();game.sim.cd=0;game.input.read=()=>({});for(let j=0;j<20;j++)game.updateSim(1/60);
 },i);
 await p.screenshot({path:'shots/v5-000'+(i+1)+'.jpg',quality:94})
}
}finally{await browser.close()}
