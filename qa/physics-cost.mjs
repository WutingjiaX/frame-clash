// Headless room benchmark. Include snapshots + serialization at 20 Hz per
// seat, exclude network and rendering. No account or listening socket.
import {Rooms} from '../server/matches.mjs';
import assert from 'node:assert/strict';

const pilots=['alpha','beta','gamma','delta'],frames=[3,1,2,6],kits=['BIK','GF0','CFN','DHI'];
const percentile=(arr,k)=>arr.slice().sort((a,b)=>a-b)[Math.floor(arr.length*k)];
for(const [label,capacity,map,armada] of [['duel',2,0,false],['squad',4,3,false],['armada',4,3,true]]){
   const steps=[],packets=[],sizes=[];
   let time=5000,total=0;
   const names=pilots.slice(0,capacity);
   for(let seed=110;seed<=113;seed++){
      const rooms=new Rooms(()=>time),cursors=names.map(()=>0);
      const {code}=rooms.change(names[0],'create',{unit:frames[0],kit:kits[0],capacity,map,armada}).room;
      for(let i=1;i<capacity;i++)rooms.change(names[i],'join',{code,unit:frames[i],kit:kits[i]});
      for(const name of names)rooms.change(name,'ready',{code,ready:true});
      rooms.change(names[0],'start',{code});
      const sim=rooms.rooms.get(code).sim;
      sim.reset(seed);sim.cd=0;
      for(let i=0;i<3600&&!sim.result;i++){
         time+=1000/120;
         if(i%6===0)for(let n=0;n<capacity;n++){
            const a=sim.actors[n],b=a.target,d=b?a.p.distanceTo(b.p):60;
            const input={melee:d<20,fire:d>=20,z:d>7?1:0,x:.4*Math.sin(i*.012+n),dashHeld:d>86,
               board:true,order:armada&&i===0,sub:i%360===0,ex:i%480===0,aux1:i%660===0,up:b&&b.p.y>a.p.y+4};
            const before=performance.now(),packet=rooms.sync(names[n],{code,input,after:cursors[n]});
            const wire=JSON.stringify(packet),ms=performance.now()-before;
            if(i>120){packets.push(ms);sizes.push(Buffer.byteLength(wire))}
            cursors[n]=packet.cursor
         }
         const start=performance.now();rooms.step();
         const ms=performance.now()-start;
         if(i>120)steps.push(ms);
         total++
      }
   }
   assert.ok(steps.length>=3000);
   console.log(JSON.stringify({label,capacity,total,
      stepP50ms:+percentile(steps,.50).toFixed(4),stepP95ms:+percentile(steps,.95).toFixed(4),
      stepP99ms:+percentile(steps,.99).toFixed(4),packetP95ms:+percentile(packets,.95).toFixed(4),
      jsonP95bytes:percentile(sizes,.95)}))
}
