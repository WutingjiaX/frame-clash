// Build every selection panorama directly from the playable models.
// Run after npm run debug. No network, external stills or browser HUD.
import {start} from './base.mjs';
import {guide} from './campaign-flight.mjs';
import {writeFile} from 'node:fs/promises';
import {establishing} from '../src/chronicle/cameras.js';
import {chronicle} from '../src/chronicle/chapters.js';
import assert from 'node:assert/strict';
const framing={
 canopy:[[-68,34,-2],[-21,49,37],27],sonar:[[31,4,-79],[0,4,-44],21],
 lifeline:[[-36,10,12],[1,3,48],22],vanguard:[[43,25,-156],[0,39,-90],25],
 sunpoint:[[-80,28,6],[144,69,194],23],ironwall:[[40,17,-36],[0,35,41],21],
 sparks:[[16,17,-13],[-10,31,31],23],breach:[[-62,32,7],[0,32,89],21],
 escape:[[-23,23,-49],[42,30,96],23],trail:[[-14,7,-47],[36,9,14],19],
 nightmare:[[-21,29,-71],[19,47,143],23],tempest:[[27,6,28],[-62,85,307],25],
 dakar:[[-123,32,-29],[31,33,121],23],maelstrom:[[-79,18,-83],[74,62,293],22],
 crossfire:[[-126,37,41],[0,43,-223],26],dublin:[[16,20,-48],[-82,186,227],32],
 moussa:[[79,58,-22],[-39,33,45],20],farewell:[[51,19,-51],[3,31,32],19],
 fifth:[[-23,12,-18],[-54,58,191],28],detonation:[[-57,16,-19],[27,32,57],20],
 miracle:[[-29,3,-21],[0,6,4],25],industrial:[[50,22,-77],[0,44,122],25],
 torrington:[[-48,7,-19],[0,15,41],21],rainbow:[[62,16,-44],[0,9,29],30]
};
const W=2240,H=420;
const {browser,page,path}=await start(W,H);
const errors=[],target=new Set(process.argv.slice(2));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,186))});
page.on('pageerror',err=>errors.push(err.message));
try{
 await page.context().setOffline(true);
 await page.goto(path+'?unit=hinu&quality=high');
 await page.waitForFunction(()=>window.game&&!game.restoring);
 await page.evaluate(code=>window.fly=eval('('+code+')'),guide.toString());
 for(const {id} of chronicle.flatMap(c=>c.missions)){
    if(target.size&&!target.has(id))continue;
    assert.ok(establishing[id],id);
    const [eye,at,fov,offset=-.164]=framing[id];
    const image=await page.evaluate(({id,eye,at,fov,offset,W,H})=>{
       const g=game,c=g.camera;
       g.stepping=true;cancelAnimationFrame(g.raf);
       if(g.sim)g.home();
       const old=Math.random;let i=0;
       Math.random=()=>++i===1?31/2**31:old();
       try{g.board.launch(id)}finally{Math.random=old}
       g.s.volume=g.s.music=0;
       const s=g.sim,d=s.story,hero=['sonar','miracle','rainbow'].includes(id);
       const progress={sonar:()=>d.pulse>.42,nightmare:()=>d.blastAt&&s.t-d.blastAt>.66,
          miracle:()=>d.field?.thrust>.54,rainbow:()=>d.field?.elapsed>3.78,
          farewell:()=>d.lead.sealed&&d.age>.5}[id];
       if(progress){
          let frame=0;
          while(!progress()&&frame<22000&&!s.result){
             s.step(1/120,window.fly(s,frame++));s.drain()
          }
          if(!progress())throw Error(id+' staging failed');
          if(d.field)for(const pt of [eye,at])for(const [i,k] of ['x','y','z'].entries())pt[i]+=d.field.origin[k]
       }
       g.updateSim(.033);
       g.fx.rigs.get(g.sim.player.key).rig.root.visible=hero;
       if(id==='nightmare'){
          for(const n of g.campaignArt.front.rings)n.visible=false;
          for(const n of g.campaignArt.front.nodes.values())n.ring.visible=false
       }
       c.position.set(...eye);c.lookAt(...at);c.fov=fov;c.aspect=W/H;
       c.setViewOffset(W,H,W*offset,0,W,H);
       c.updateProjectionMatrix();c.updateMatrixWorld();
       g.land.update(c,c.position,0);g.renderBattle(0);
       const data=g.renderer.domElement.toDataURL('image/webp',.858).split(',')[1];
       c.clearViewOffset();return data
    },{id,eye,at,fov,offset,W,H});
    if(errors.length)throw Error(errors.join(' '));
    const bytes=Buffer.from(image,'base64');
    assert.ok(bytes.toString('ascii',8,12)==='WEBP'&&bytes.length>6500,id+' '+bytes.length);
    await writeFile('assets/'+id+'.webp',bytes);
    console.log(id,bytes.length)
 }
}finally{await browser.close()}
