import {start} from './base.mjs';
import {units} from '../src/common.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {browser,page,path}=await start(720,480);
const errors=[],reports=[];
page.on('pageerror',e=>errors.push(e.message));
const image=process.argv.includes('--shots');
const space=process.argv.includes('--space');
const code=process.env.KIT||'000',move=process.env.MOVE||'stand';
const name=[space?'space':'ground',code,move].join('-');
try{
 await page.goto(path+'?quality=high');
 await page.waitForFunction(()=>window.mxTest&&!game.restoring);
 await page.evaluate(async()=>{
   await document.fonts.ready;
   const g=game;g.stepping=true;cancelAnimationFrame(g.raf);g.s.shake=false;g.s.volume=0;g.s.music=0;g.s.intro=false;
   g.input.read=()=>({});
 });
 for(const id of units.keys()){
    const r=await page.evaluate(({id,image,space,code,move})=>{
       const g=game,{T}=mxTest;
       g.start({online:true,slot:3,enemy:id,map:space?3:0,mode:0,diff:1,kits:['000',code]});
       const s=g.sim,c=g.camera;s.reset(734);s.cd=0;
       for(const p of s.cover)p.alive=false;
       const [a,b]=s.actors;
       a.p.set(0,space?32:0,0);b.p.set(0,space?32:0,7);a.yaw=0;b.yaw=Math.PI;
       const rec=g.fx.bind(b),rig=rec.rig;
       c.clearViewOffset();c.fov=35;c.updateProjectionMatrix();
       const frames=[32,64,110,155,180],dt=1/120;
       const sheet=document.createElement('canvas');sheet.width=frames.length*450;sheet.height=300;
       const ctx=sheet.getContext('2d');ctx.imageSmoothingQuality='high';
       let at,hitFloor,free,choice,shots=0,min=Infinity,part='',highest=-Infinity,penetration=Infinity,critical;
       const mat=new T.Matrix4(),inv=new T.Matrix4(),box=new T.Box3(),tmp=new T.Box3();
       let modules=0,collisions=0,missing=0;
       function racks(pods){
          if(!pods)return;
          inv.copy(rig.root.matrixWorld).invert();
          const parts=pods.body.slice(0,pods.solidCount);
          for(const item of pods.items)if(item){
             modules++;
             if(!item.link.visible||!item.hardware.visible){missing++;continue}
             box.makeEmpty();
             for(const mesh of item.solids){
                mat.multiplyMatrices(inv,mesh.matrixWorld);
                box.union(tmp.copy(mesh.geometry.boundingBox).applyMatrix4(mat))
             }
             for(const part of parts)if(part.intersectsBox(box))collisions++;
             parts.push(box.clone())
          }
       }
       function lowest(){
          let bottom=Infinity,link;
          rig.root.updateWorldMatrix(true,true);
          rig.root.traverseVisible(o=>{
            if(!o.isMesh||o.isSprite||o.material?.transparent||!o.geometry?.attributes?.position)return;
            const p=o.geometry.attributes.position;
            for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
              if(o.isInstancedMesh){o.getMatrixAt(j,mat);mat.premultiply(o.matrixWorld)}else mat.copy(o.matrixWorld);
              const m=mat.elements;
              if(!m.every(Number.isFinite))throw Error('Invalid matrix '+o.name);
              const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();
              const {min,max}=g.boundingBox;
              const x=m[1],y=m[5],z=m[9],h=m[13]-b.ground;
              if(h+x*(x<0?max:min).x+y*(y<0?max:min).y+z*(z<0?max:min).z>=bottom)continue;
              for(let k=0;k<p.count;k++){
                const v=h+x*p.getX(k)+y*p.getY(k)+z*p.getZ(k);
                if(v<bottom){bottom=v;link=o.name||o.parent.name}
              }
            }
          });
          return {bottom,link}
       }
       // Wait for the actual finisher, then capture the entire 1.5 s recovery.
       for(let n=0;n<440;n++){
          const cmd=at==null?{melee:true,meleeTap:n===0}:{};
          const rival=n-at>=95&&n-at<166?({left:{x:-1},right:{x:1},back:{z:-1},lift:{up:true}}[move]||{}):{};
          s.step(dt,{}, {[a.key]:cmd,[b.key]:rival});
          for(const e of s.drain()){
             if(e.type==='damage'&&e.b===b&&e.finish)at=n;
             if(e.a===b&&e.type==='slam')hitFloor=n-at;
             if(e.a===b&&e.type==='wake')choice=e.move;
             g.battleEvent(e)
          }
          const tick=n-at;g.t+=dt;
          if(at!=null&&!b.down)free??=tick;
          c.position.set(b.p.x+20.2,b.p.y+6.6,b.p.z-8.7);
          c.lookAt(b.p.x,b.p.y+4.1,b.p.z);c.updateMatrixWorld();
          g.fx.update(s,c,dt,undefined,dt);
          if(tick>=0&&tick<180){
             rig.cradle.updateWorldMatrix(true,false);
             if(!rig.root.visible||!rig.cradle.visible||!rig.cradle.matrixWorld.elements.every(Number.isFinite)){
                throw Error(`Lost unit ${id} at knockdown tick ${tick}`)
             }
             racks(rec.pods)
          }
          if(!space&&tick>=0&&tick<180&&tick%2===0){
             const {bottom,link}=lowest();
             if(bottom<penetration){penetration=bottom;critical=[tick,link]}
             if(tick>=86&&tick<=130){
                if(bottom<min){min=bottom;part=link}
                highest=Math.max(bottom,highest)
             }
          }
          if(image&&frames.includes(tick)){
             g.land.update(c,a.p,g.t);g.renderBattle(dt);
             ctx.drawImage(g.renderer.domElement,shots++*450,0,450,300)
          }
          if(tick>188)break;
       }
       if(rig.cradle.quaternion.angleTo(new T.Quaternion())>.001)throw Error('Unreleased pivot');
       return {id,hitFloor,free,choice,part,min,highest,penetration,critical,modules,collisions,missing,data:image?sheet.toDataURL('image/jpeg',.94).split(',')[1]:null}
    },{id,image,space,code,move});
    const {data,...report}=r;reports.push(report);
    if(data)fs.writeFileSync('shots/'+name+'-'+id+'.jpg',Buffer.from(data,'base64'));
    console.log(JSON.stringify(report))
 }
 fs.writeFileSync('shots/'+name+'.json',JSON.stringify(reports,null,2));
 assert.deepEqual(errors,[]);
 for(const r of reports){
    assert.equal(r.choice,move);
    assert.equal(r.modules,180*code.replaceAll('0','').length);
    assert.equal(r.collisions+r.missing,0);
    assert.ok(r.free>=178&&r.free<=182);
    if(space)assert.equal(r.hitFloor,undefined);
    else {
      assert.ok(r.hitFloor>=52&&r.hitFloor<=56);
      assert.ok(r.min>-.04&&r.highest<.13,JSON.stringify(r))
      assert.ok(r.penetration>=-.001,JSON.stringify(r))
    }
 }
}finally{await browser.close()}
