import {Campaign} from '../src/campaign.js';
import {FlightTape} from '../src/flightTape.js';
import {fresh} from '../src/career.js';
import {missionById,missionConfig} from '../src/campaigns.js';
import {units} from '../src/common.js';

import {guide} from '../src/missionPilot.js';
export {guide};
export function sortie(mission,slot=0,diff=1,seed=1,style='pilot',profile=fresh(),kit='000',intro=true){
  const s=new Campaign({...missionConfig(profile,missionById(mission)),slot,diff,ratings:[profile.points],kits:[kit]},seed);
  if(!intro)s.cd=0;
  return s
}
export function run(s,style='pilot',callback){
  const tape=new FlightTape();
  for(let f=0;!s.result&&f<60000;f++){
     const c=guide(s,f,style);
     s.step(1/120,tape.frame(c));s.drain();
     callback?.(s,f)
  }
  return tape
}
if(process.argv[1]?.endsWith('campaign-flight.mjs')){
 const slots=units.map((_,i)=>i);
 for(const id of (process.argv.includes('--odessa')?['medea','trinity','odessa-final']:['luna2','reentry','north'])){
    for(const diff of [0,1,2])for(const style of ['pilot','basic','idle']){
       if(diff!==1&&style!=='pilot')continue;
       const out=slots.map(slot=>{
          const r=[];
          for(let seed=1;seed<=+(process.argv[2]||1);seed++){
             const s=sortie(id,slot,diff,seed,style);
             run(s,style);
             r.push([s.result.stars,s.player.kills,Math.round(s.t),Math.round(100*s.player.hp/s.player.max),s.result.carrier,s.result.peak||0])
          }
          return r.length===1?r[0].join('/'):r.filter(a=>a[0]).length+'/'+r.length
       });
       console.log(id,diff,style,out.join(' '))
    }
 }
}
