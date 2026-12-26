import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {browser,page:p,path}=await start(1600,1000);
const prefix=process.argv[2]||'rig';
const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
try{
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(async()=>{await document.fonts.ready;cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;game.s.volume=0});
 for(let id=0;id<3;id++){
  for(let i=0;i<3;i++){
   const info=await p.evaluate(({id,i})=>{
      const g=game;
      if(i===0){g.cfg.slot=id;g.t=.1;g.home()}
      if(i===1){g.orbit.yaw=2.74;g.orbit.pitch=.106;g.orbit.snap=true}
      if(i===2){
        g.cfg={slot:id,enemy:(id+1)%3,mode:3,diff:1,map:0};g.start();g.sim.cd=0;g.input.read=()=>({});for(let j=0;j<20;j++)g.updateSim(1/60);
      }else{
        g.appear=0;g.renderLobby(.5);g.renderLobby(.1)
      }
      return g.renderer.info.render.triangles
   },{id,i});
   console.log(id,i,info);
   await p.screenshot({animations:'disabled',path:'shots/'+prefix+'-000'+(id*3+i)+'.jpg',quality:96,...(i<2&&!process.argv.includes('full')?{clip:{x:545,y:85,width:995,height:760}}:{})});
  }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
