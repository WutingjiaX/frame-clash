import {Battle} from '../src/battle.js';
for(let diff=0;diff<3;diff++)for(let id=0;id<3;id++){
 let time=0,win=0,dead=0,score=0;
 for(let i=0;i<10;i++){
  const s=new Battle({slot:id,enemy:(id+1+i%2)%3,diff},2+i*183);s.cd=0;
  for(let j=0;j<150*90&&!s.result;j++){
    const a=s.player,b=a.target,d=a.p.distanceTo(b.p);
    const cmd={fire:true,sub:true,x:Math.cos(s.t*.83),z:d>54?.65:d<16?.29:.03,up:s.t%6<.92,melee:d<21,ex:d<44&&d>15,ult:a.gauge>=99,dash:j%219===0};
    s.step(1/90,cmd);s.events.length=0;
    if(!Number.isFinite(a.p.x+a.hp+a.energy+b.p.y))throw Error('nan')
  }
  if(s.result?.win)win++;
  if(s.player.dead)dead++;time+=s.t;score+=s.score;
 }
 console.log({diff,id,win,dead,avgTime:Math.round(time/10),score:score/10})
}
