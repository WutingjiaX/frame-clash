import {tickSeconds} from '../src/simulation/clock.js';
import {isMainThread,parentPort,Worker,workerData} from 'node:worker_threads';
import {createMatch} from '../src/simulation/create.js';
import {Invasion} from '../src/invasion.js';
import {RogueBattle} from '../src/rogue.js';
import {maxFrame,readFrame} from '../src/flightTape.js';

// Check the run off the HTTP / 120 Hz room thread. Decisions at pauses are
// explicit commands. The simulation, never an XP or victory field, decides.
export function replay(config,rows){
 const {mode,seed,intro}=config;
 // Retired modes remain replayable without linking their code into the client.
 const Legacy=!config.mission&&(mode===5?RogueBattle:mode===4?Invasion:null);
 const sim=Legacy?new Legacy(config,seed):createMatch(config,seed);
 if(!intro)sim.cd=0;
 for(let i=0;i<rows.length;i+=2){
   const count=rows[i],value=rows[i+1];
   if(sim.result)return null;
   if(!count){
     if(sim.phase==='refit'&&sim.refit(value)||sim.phase==='draft'&&
        (value===':roll'?sim.reroll():value===':bank'?sim.bank():sim.choose(value))){sim.drain();continue}
     return null
   }
   const frame=readFrame(value);
   for(let j=0;j<count;j++){
     if(sim.result||sim.phase==='draft'||sim.phase==='refit')return null;
     sim.step(tickSeconds,{...frame});sim.drain()
   }
 }
 const r=sim.result;
 return r?{win:r.win,draw:r.draw,wave:r.wave,cleared:r.cleared,...(sim.mission?{stars:r.stars,t:r.t}:null)}:null
}
export function duration(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length%2||rows.length>900000)return 0;
 let n=0;
 for(let i=0;i<rows.length;i+=2){
    const count=rows[i],code=rows[i+1];
    if(!Number.isInteger(count)||count<0||count>432000)return 0;
    if(count===0?typeof code!=='string'||code.length>40:!Number.isSafeInteger(code)||code<0||code>=maxFrame)return 0;
    n+=count;
    if(n>432000)return 0
 }
 return n
}

if(!isMainThread&&workerData?.verifyPilot){
 parentPort.on('message',({config,rows})=>{
   try{parentPort.postMessage(replay(config,rows))}
   catch{parentPort.postMessage(null)}
 })
}

// One lazy worker processes a bounded FIFO. An arena restart or failed worker
// leaves the ticket available for the same account to resubmit.
const unavailable=()=>Object.assign(new Error('结算繁忙，稍后自动重试'),{status:503});
export class Verifier{
 constructor(){this.queue=[]}
 verify(config,rows){
    if(this.closed||this.queue.length>=12)return Promise.reject(unavailable());
    return new Promise((resolve,reject)=>{
       this.queue.push({config,rows,resolve,reject});this.next()
    })
 }
 next(){
    if(this.closed||this.job||!this.queue.length)return;
    this.job=this.queue.shift();
    try{
       if(!this.worker){
          const w=this.worker=new Worker(new URL(import.meta.url),{workerData:{verifyPilot:true},execArgv:[]});
          w.on('message',result=>{
             if(w!==this.worker)return;
             clearTimeout(this.timer);w.unref();
             this.job.resolve(result);this.job=null;this.next()
          });
          w.on('error',()=>this.reset(w));
          w.on('exit',()=>this.reset(w))
       }
       const w=this.worker;
       w.ref();this.timer=setTimeout(()=>this.reset(w),35000);
       w.postMessage({config:this.job.config,rows:this.job.rows})
    }catch{this.reset(this.worker)}
 }
 reset(worker){
    if(worker!==this.worker)return;
    clearTimeout(this.timer);this.worker=null;worker?.terminate();
    this.job?.reject(unavailable());this.job=null;this.next()
 }
 close(){
    this.closed=true;this.reset(this.worker);
    for(const job of this.queue.splice(0))job.reject(unavailable())
 }
}
