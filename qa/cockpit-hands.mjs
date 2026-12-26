import assert from 'node:assert/strict';
import {start} from './base.mjs';
const {browser,page,path}=await start(1200,720);
const errors=[];
page.on('pageerror',err=>errors.push(String(err)));
try{
 await page.goto(path+'?view=cockpit&frame=6&map=orbit');
 await page.waitForFunction(()=>window.game?.sim&&!game.restoring);
 const result=await page.evaluate(()=>{
    const g=game,T=mxTest.T,vec=()=>new T.Vector3(),tested=[];
    cancelAnimationFrame(g.raf);g.stepping=true;g.s.music=g.s.volume=0;g.hud.draw=()=>{};
    const render=g.renderBattle.bind(g),draw=g.optics.draw.bind(g.optics);
    g.renderBattle=()=>{};
    for(let id=0;id<9;id++){
       const cases={fire:[12],melee:[11]};
       if(id===6)Object.assign(cases,{ex:[20,39,56,67],ult:[47,67]});
       if(id===3)Object.assign(cases,{ex:[22],ult:[83,98]});
       for(const [key,frames] of Object.entries(cases)){
          g.testDrive(id,3);
          const sim=g.sim;sim.reset(114);g.acc=sim.cd=0;sim.cover=[];
          const a=sim.player,b=a.target;
          a.p.set(0,0,-20);b.p.set(0,0,25);b.hp=b.max=40000;a.yaw=0;a.gauge=100;
          let i=0;g.input.read=()=>({[key]:true,[key+'Tap']:i===0});
          for(;i<=frames.at(-1);i++){
             g.t+=1/60;g.updateSim(1/60);
             if(!frames.includes(i))continue;
             const tag=[id,key,i].join('/'),ensure=(ok,msg)=>{if(!ok)throw Error(tag+' '+msg)};
             const rig=g.fx.rigs.get(a.key).rig,deck=g.cockpit,cam=g.camera;
             const both=id===6&&['ex','ult'].includes(key)||key==='fire'&&id===2;
             const active=key==='melee'?rig.arms.filter(l=>l.blade?.visible):[];
             const hands=both?rig.arms:active.length?active:[rig.arms[id===4&&key==='fire'&&a.gunSide===1?1:0]];
             const all=new Map();
             const lengths=new Map();
             for(const l of hands)if(l.wrist){
                const e=l.elbow.getWorldPosition(vec());
                lengths.set(l,[l.arm.getWorldPosition(vec()).distanceTo(e),l.wrist.getWorldPosition(vec()).distanceTo(e)])
             }
             rig.root.updateMatrixWorld(true);
             rig.root.traverse(o=>all.set(o,[o.matrixWorld.clone(),o.visible,o.layers.mask]));
             let sampled=false;
             g.optics.draw=(...args)=>{
                sampled=true;
                const visible=o=>{
                   let n=0;o.traverseVisible(m=>{if(m.isMesh&&m.layers.test(cam.layers))n++});
                   return n>0
                };
                for(const l of hands){
                   const hand=l.wrist||rig.keys;
                   ensure(visible(l.elbow||l)&&visible(hand),'masked arm or hand');
                   const w=hand.getWorldPosition(vec()),ndc=w.clone().project(cam);
                   ensure(deck.outside[0].distanceToPoint(w)>0&&Math.abs(ndc.x)<1&&Math.abs(ndc.y)<.78,'grip clipped '+l.s+' '+ndc.toArray()+' '+a.act?.kind+' '+rig.pt?.guns[0].overhead+' '+rig.pt?.main.travel);
                   if(l.wrist){
                      const e=l.elbow.getWorldPosition(vec()),upper=e.clone().sub(l.arm.getWorldPosition(vec())),fore=w.clone().sub(e);
                      const [m,n]=lengths.get(l);
                      ensure(Math.abs(m-upper.length())<1e-5&&Math.abs(n-fore.length())<1e-5,'stretched limb');
                      if(key==='fire'||both)ensure(upper.angleTo(fore)>.42,'straight elbow');
                      ensure(l.wrist.children.some(o=>o.isMesh&&visible(o)),'missing fist mesh');
                      ensure(l.elbow.children.some(o=>o.isMesh&&visible(o)),'missing forearm mesh')
                   }
                   if(key==='fire'&&l.gunRoot)ensure(visible(l.gunRoot),'missing rifle');
                   if(id===6&&both){
                      const dual=key==='ex',barrel=dual?rig.pt.guns[l.s<0?0:1]:rig.pt.main;
                      const pin=dual?vec().set(-l.s*.237,-1.04,-.232):vec().set(l.s*.705,-1.66,0);
                      ensure(visible(barrel.barrelRoot),'missing deployed barrel');
                      ensure(w.distanceTo(barrel.barrelRoot.localToWorld(pin))<.08,'slipped off grip')
                   }
                }
                return draw(...args)
             };
             render(1/60);
             ensure(sampled&&deck.active&&!deck.arms.count&&!deck.masked.length,'pass leaked');
             for(const [o,[m,v,layer]] of all){
                ensure(o.visible===v&&o.layers.mask===layer&&m.equals(o.matrixWorld),'pose leaked '+o.name)
             }
             tested.push(tag)
          }
       }
    }
    return {tested,gl:g.renderer.getContext().getError()}
 });
 assert.equal(result.tested.length,27);assert.equal(result.gl,0);assert.deepEqual(errors,[]);
 console.log('Cockpit hands:',result.tested.join(' '));
}finally{await browser.close()}
