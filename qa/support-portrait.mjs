import {start} from './base.mjs';
import fs from 'node:fs';
const {page:p,browser,path}=await start(390,675);const issues=[];
p.on('pageerror',e=>issues.push(e.message));p.on('console',m=>{if(m.type()==='error')issues.push(m.text())});
try{
 await p.goto(path+'?unit=hinu');await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(async()=>{await document.fonts.ready;cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;
 game.cfg={mode:3,map:2,slot:3,enemy:1,diff:1};game.start();game.sim.cd=0;
 game.sim.player.target.p.z=16;
 game.input.read=()=>({ult:game.sim.t>.32&&game.sim.t<.34});game.hud.showGuide=0});
 for(const [i,n] of [46,50,54,58,66,80,93,104,129,146,163,202].entries()){
    const result=await p.evaluate(n=>{
       while(game.sim.t<(n-.1)/60)game.updateSim(1/60);
       const a=game.sim.player;let rig=game.fx.rigs.get(a.key).rig;
       const c=document.createElement('canvas');c.width=390;c.height=675;const ctx=c.getContext('2d');ctx.drawImage(game.renderer.domElement,0,0,390,675);ctx.drawImage(game.hud.el,0,0,390,675);
       return [a.act?.t,a.dealt,rig.launcher.visible,rig.grip.getWorldPosition(a.p.clone()).distanceTo(rig.arms[0].wrist.getWorldPosition(a.p.clone())),c.toDataURL('image/jpeg',.92).split(',')[1]]
    },n);
    fs.writeFileSync('shots/port'+i+'.jpg',Buffer.from(result.pop(),'base64'));console.log(i,result);
 }
 if(issues.length)throw Error(issues[0])
}finally{await browser.close()}
