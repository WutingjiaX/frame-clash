import {strict as assert} from 'node:assert';
import {operations} from '../src/campaigns.js';
import {sortie,run} from './campaign-flight.mjs';
import {units} from '../src/common.js';
const times=+(process.argv[2]||3),filter=new Set(process.argv.slice(3));
const slots=units.slice(0,7).map((u,i)=>i);
const tally={};let idle=0,auto=[];
for(const {id} of operations.slice(6)){
 if(filter.size&&!filter.has(id))continue;
 for(const diff of [1,0,2]){
    const total=tally[diff]??={won:0,n:0,full:0};
    const stats=slots.map(slot=>{
       let wins=0,stars=0,fail;
       for(let seed=1;seed<=times;seed++){
          const s=sortie(id,slot,diff,seed);
          run(s);
          assert(s.result&&Number.isFinite(s.player.hp)&&s.actors.every(a=>a.p.toArray().every(Number.isFinite)),id);
          const {win,stars:n}=s.result;
          total.n++;
          if(win){total.won++;wins++}else fail??=seed;
          if(n===3){stars++;total.full++}
       }
       return wins+'/'+stars+(fail?'@'+fail:'')
    });
    console.log(id,diff,stats.join(' '))
 }
 for(const slot of slots){
    const s=sortie(id,slot,1,31);
    run(s,'idle');
    if(s.result?.win)auto.push([id,slot]);
    idle++
 }
}
console.log('Totals',tally,'idle sorties',idle,'idle clears',auto);
assert.deepEqual(auto,[])
