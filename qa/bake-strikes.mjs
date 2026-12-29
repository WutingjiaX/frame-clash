// Bake the final stock armature transforms, including the procedural IK on
// top of the Blender clips. No renderer or model files are needed by Node.
import {poleCuts,poleOver,poleSpin,spinWindow,poleThrust,cleave,linkedTiming,poleKey,rearEdge} from '../src/impulseForm.js';
import {start} from './base.mjs';
import {units} from '../src/common.js';
import {bakedSlots} from '../src/strike.js';
import {contactPhase,impulseCuts,slashTiming} from '../src/melee.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const moves=bakedSlots.map(slot=>{
   const u=units[slot];
   const rows=u.melee.map((_,step)=>({kind:'slash',step,style:'normal',...slashTiming(slot,step,false),heavy:step===u.melee.length-1}));
   for(const style of ['stab','counter','lift','flank','dive'])rows.push({...rows[0],style,...slashTiming(slot,0,style==='counter')});
   rows.push({...rows[0],style:'flank',side:-1});
   if(slot===0||slot===4)rows.push({step:0,kind:'thrust',len:.54});
   if(u.sword){
      rows.push(...impulseCuts.thrust,...impulseCuts.knife);
      for(const [step,len] of [.365,.382].entries())rows.push({...rows[step],heavy:step===2,len,over:true,contact:undefined})
      rows.push(...poleCuts.map((m,i)=>({...rows[i],...m})),{...rows[0],style:'counter',...linkedTiming(0,true)},
         ...poleThrust.map((m,i)=>({...impulseCuts.thrust[i],...m})),{...rows[0],spin:true,...poleSpin},
         ...[...poleOver,cleave].map((m,i)=>({...rows[i],...m,over:true,heavy:i===2})))
   }
   if(u.unicorn)rows.push(...u.tonfa.map((_,step)=>({kind:'slash',step,tonfa:true,style:'normal',...slashTiming(slot,step,false),heavy:step===u.tonfa.length-1})));
   if(u.dragon)rows.push(...rows.map(h=>({...h,royal:true})));
   if(slot===6)for(const [step,len] of [.283,.27,.477].entries())rows.push({...rows[step],len,over:true,contact:undefined});
   return {slot,rows:rows.map(h=>({...h,contact:contactPhase(h),clip:h.form?poleKey(h):h.clip,rear:rearEdge(h)}))}
});
const {page,browser,path}=await start(800,450);
try{
   await page.goto(path);await page.waitForFunction(()=>window.game&&!game.restoring);
   const tables=await page.evaluate(({moves,spinWindow})=>{
      cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;
      game.renderer.render=()=>{};game.hud.draw=()=>{};
      return moves.map(({rows,slot})=>{
         game.start(null,null,false,false,slot);game.updateSim(1/60);
         const a=game.sim.player,rig=game.fx.rigs.get(a.key).rig;
         a.p.setScalar(0);a.target.p.set(0,0,-5); // neutral grip without aim assist
         a.yaw=0;a.pitch=-.17;
         rig.root.position.copy(a.p);rig.root.rotation.set(0,0,0);
         const vec=node=>rig.root.worldToLocal(node.getWorldPosition(a.p.clone())).toArray().map(n=>Math.round(n*1000));
         const out={};
         for(const h of rows){
            if(a.st.unicorn)a.awake=h.tonfa?25:0;
            a.act=null;for(let j=0;j<42;j++)rig.pose(a,0,1/60);
            if(a.st.dragon)a.awake=h.royal?12:0;
            a.attackNum++;a.act={side:1,...h,heading:0,catch:true,target:a.target};
            const s=h.form?h.rear?1:-1:h.knife?-1:((a.st.sf||a.st.sword||h.tonfa||slot===2||slot===4)&&h.step%2||slot===6&&!h.step)?1:-1;
            const edge=rig.blades.find(b=>b.s===s);
            const palm=slot===4&&rig.guns.find(b=>b.s===s);
            const key=h.clip??(h.assault&&h.step?'scissor':h.over?'over'+h.step:h.kind==='thrust'?'thrust':h.style==='normal'?h.step:h.side===-1?'flankLeft':h.style);
            const values=out[h.tonfa?'tonfa'+key:h.royal?'royal'+key:key]=[];
            const rear=h.spin&&(out.wheelBack=[]);
            const rate=h.spin?spinWindow.samplesPerCycle:100;
            const first=h.spin?Math.round(spinWindow.start*rate):-10;
            const last=h.spin?Math.round(spinWindow.end*rate):20;
            for(let i=-Math.round(h.contact*rate);i<=last;i++){
               a.act.t=h.len*(h.contact+i/rate);rig.pose(a,a.act.t,h.len/rate);
               if(i<first||!h.spin&&i%2)continue;
               const [base,tip]=palm?[palm.node,palm.front]:[edge.base,edge.tip];
               values.push(...vec(base),...vec(tip));
               if(rear)rear.push(...vec(rig.blades[1].base),...vec(rig.blades[1].tip))
            }
         }
         return out
      })
   },{moves,spinWindow});
   for(const [i,table] of tables.entries())for(const [key,nums] of Object.entries(table)){
      const wheel=key==='wheel'||key==='wheelBack';
      assert.equal(nums.length,wheel?6*(1+Math.round((spinWindow.end-spinWindow.start)*spinWindow.samplesPerCycle)):96);
      // Only the tip of the joined overhead cut clears 17 m. Check
      // its full rigid span at each sample, even at the top of the arc.
      const sword=units[bakedSlots[i]].sword;
      const overhead=sword&&key==='cleave';
      const span=impulseCuts.knife.some(h=>h.clip===key)?1592:8072;
      for(let j=0;j<nums.length;j+=6){
         const [x,y,z,u,v,w]=nums.slice(j,j+6);
         assert.ok([x,y,z,u,w].every(n=>Math.abs(n)<17000));
         assert.ok(v> -17000&&v<(overhead?17500:17000));
         if(sword)assert.ok(Math.abs(Math.hypot(u-x,v-y,w-z)-span)<3,key+' edge length')
      }
      if(process.argv.includes('--dump'))console.log(i,key,nums.slice(30,36).join(' '))
   }
   const data='[\n'+tables.map(t=>JSON.stringify(t)).join(',\n')+'\n]\n';
   if(process.argv.includes('--check'))assert.equal(fs.readFileSync('src/strikePaths.json','utf8'),data,'run npm run bake:melee after changing the stock rig');
   else fs.writeFileSync('src/strikePaths.json',data);
   console.log('Stock weapon paths',tables.length,'frames',tables.reduce((n,p)=>n+Object.keys(p).length,0),'motions')
}finally{await browser.close()}
