// Port the real browser command stream to a staged Node bundle. No real
// account, service, cookie, database or production API is used for this test.
import {strict as assert} from 'node:assert';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';

const [, ,mode,file='shots/campaign-inputs.json',serverFile='server/http.mjs',html='test.html']=process.argv;
async function record(){
 const {campaigns,missionById,campaignOf}=await import('../src/campaigns.js');
 const chapters=mode==='record-chronicle'?campaigns.slice(2):[campaigns[Number(mode==='record-odessa')]];
 const ids=chapters.flatMap(c=>c.missions.map(m=>m.id));
 const {start}=await import('./base.mjs');
 const {guide}=await import('./campaign-flight.mjs');
 const {page,browser,path}=await start(1280,720);
 try{
   await page.context().setOffline(true);
   await page.goto(path+'?view=reentry');
   await page.waitForFunction(()=>window.game?.sim?.entry);
   await page.evaluate(code=>{
      const g=game;
      g.stepping=true;cancelAnimationFrame(g.raf);
      window.guide=eval('('+code+')');
      g.pilots.name='战役复算';
      g.pilots.registerFlight=(s,payload)=>{s.plan=payload;return Promise.resolve({id:'fixture'})}
   },guide.toString());
   const data=[],done=new Set();
   for(let round=0;round<4;round++){
      for(let slot=0;slot<7;slot++)for(const id of ids){
         const seed=round===0?1:round*331+(slot+17)*1337;
         const diff=[1,2,0,1][round];
         const style=round<3?'pilot':id==='reentry'?'burn':id==='odessa-final'?'miss':slot%2?'basic':'idle';
         const kit=['000','AJM','BIK','000'][round],intro=round%2===0;
         const chain=campaignOf(id).missions,m=missionById(id);
         const bonus=done.has(chain[chain.indexOf(m)-1]?.id);
         const rec=await page.evaluate(({id,slot,seed,diff,style,bonus,kit,intro,tuned,map})=>{
            const cfg={mode:0,map,ratings:[tuned?[0,1,0,0,1,0]:[0,0,0,0,0,0]],kits:[kit],
               slot,enemy:0,ally:1,other:2,mission:id,support:bonus,diff};
            const s=new game.sim.constructor(cfg,seed);
            if(!intro)s.cd=0;
            game.pilots.launch(s);
            let frames=0;
            for(;!s.result&&frames<45000;frames++){
               const cmd=window.guide(s,frames,style);
               s.step(1/120,s.tape.frame(cmd));s.drain()
            }
            const {win,stars,t}=s.result;
            return {plan:s.plan,rows:s.tape.rows,win,stars,ms:Math.round(t*1000),frames}
         },{id,slot,seed,diff,style,bonus,kit,intro,map:m.map,tuned:data.length!==0});
         if(rec.stars>=2)done.add(id);
         data.push(rec)
      }
      console.log('Recorded',data.length,'browser sorties')
   }
   assert.equal(data[0].win,true);await writeFile(file,JSON.stringify(data))
 }finally{await browser.close()}
}

async function verify(){
 const {createArena}=await import(pathToFileURL(resolve(serverFile)));
 const data=JSON.parse(await readFile(file,'utf8')),dataDir=await mkdtemp(join(tmpdir(),'entry-lab-'));
 const origin='http://127.0.0.1:8531',account='战役复算';
 let clock=Date.now(),cookie='',ticks=0,total=0;
 const server=createArena({clock:()=>clock,htmlFile:resolve(html),dataDir,staticOrigin:origin});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port;
 async function post(key,payload){
    const r=await fetch(url+'/api/'+key,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},
       body:JSON.stringify({...payload,account})});
    if(!cookie&&r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
    const out=await r.json();
    assert.equal(r.status,200,key+' '+r.status+' '+out.error);
    return out
 }
 try{
    await post('register',{name:account,password:randomBytes(14).toString('hex')});
    const expected={};
    for(const [i,{plan,rows,stars,win,ms,frames}] of data.entries()){
       const {mission,slot,seed}=plan;
       try{
          const {id}=await post('pilot/launch',plan);clock+=Math.ceil(1000*frames/120)+100;
          const {receipt,profile}=await post('pilot/settle',{id,rows});ticks+=frames;
          assert.equal(receipt.stars,stars);assert.equal(receipt.win,win);assert.equal(receipt.mission,mission);
          if(win){
             const old=expected[mission];
             expected[mission]={stars:Math.max(stars,old?.stars||0),best:Math.min(ms,old?.best||Infinity),clears:(old?.clears||0)+1}
          }
          total+=receipt.xp;assert.equal(profile.xp,total);assert.equal(profile.battles,i+1);
          assert.deepEqual(profile.campaigns,expected);
          if(!i)await post('pilot/save',{points:data[1].plan.points,revision:profile.revision})
       }catch(error){console.error('Mismatch',mission,slot,seed,i);throw error}
    }
    const width=mode==='verify-chronicle'?24:3;
    assert.equal(data.length,width*7*4);
    const ids=new Set(data.map(r=>r.plan.mission));
    assert.equal(ids.size,width);assert.equal(Object.keys(expected).length,width);
    for(const id of ids)for(let slot=0;slot<7;slot++){
       const list=data.filter(r=>r.plan.mission===id&&r.plan.slot===slot);
       assert.equal(list.length,4);assert.deepEqual(list.map(r=>r.plan.diff),[1,2,0,1])
    }
    console.log('VERIFIED',data.length,'campaign sorties',ticks,'frames',total,'xp',process.version);
    console.log(expected)
 }finally{
    await new Promise(ok=>server.close(ok));
    await rm(dataDir,{recursive:true,force:true})
 }
}
if(['record','record-odessa','record-chronicle'].includes(mode))await record();
else if(['verify','verify-chronicle'].includes(mode))await verify();
else throw Error('Expected record[-odessa|-chronicle] or verify[-chronicle]');
