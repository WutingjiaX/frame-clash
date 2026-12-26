import {start} from './base.mjs';
const {page:p,browser,path}=await start(1440,900);const issues=[];
p.on('pageerror',e=>issues.push(e.message));p.on('console',m=>{if(m.type()==='error')issues.push(m.text())});
try{
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);await p.keyboard.press('4');await p.waitForTimeout(820);
 const shot=async i=>p.screenshot({path:'shots/array-'+(''+i).padStart(4,'0')+'.jpg',quality:94});
 await shot(0);
 await p.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;game.cfg={mode:3,map:2,slot:3,enemy:0,diff:1};game.start();game.sim.cd=0;
 game.input.read=()=>window.command;game.hud.showGuide=0});
 for(const [i,n] of [10,27,31,29,17,45,34,28,20].entries()){
    const result=await p.evaluate(({i,n})=>{
       for(let j=0;j<n;j++){
          window.command={sub:!j&&(i===1||i===6),subHeld:i===1,block:i===6&&j<3,fire:i===5||i===7,ult:i===8&&!j};
          if(i===7&&!j)game.sim.shoot(game.sim.player.target,game.sim.player,36,game.sim.player.target.st);
          game.updateSim(1/60)
       }
       const a=game.sim.player;return [game.sim.t,a.nodes.map(n=>n.state).join(' '),a.bank,a.field,a.dealt,a.deflects]
    },{i,n});console.log(i+1,result);await shot(i+1);
 }
 if(issues.length)throw Error(issues[0])
}finally{await browser.close()}
