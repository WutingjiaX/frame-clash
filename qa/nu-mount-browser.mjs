import assert from 'node:assert/strict';
import {start} from './base.mjs';

const {browser,page,path}=await start(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(path+'?unit=hinu');
 await page.waitForFunction(()=>window.game?.rig?.motion&&!game.restoring);
 const report=await page.evaluate(()=>{
    const {Mounted,T}=mxTest,g=game,r=g.rig;
    g.stepping=true;cancelAnimationFrame(g.raf);g.s.volume=0;
    const motion=r.motion,neck=motion.collar;
    const ray=new T.Raycaster(),v=new T.Vector3();
    let holes=0,rays=0;
    // Shoot through the formerly exposed neck on both sides of the pin,
    // from the upper rim into the underside of the helmet, in chest space.
    for(const angles of [[0,0,0],[-.06,0,0],[-.42,.2,0],[.39,.31,-.11],[0,.77,0]]){
       r.head.rotation.set(...angles,'YXZ');motion.seatHelmet();
       r.root.updateMatrixWorld(true);
       const direction=new T.Vector3(0,0,-1).transformDirection(r.body.matrixWorld);
       for(const x of [-.16,-.12,0,.12,.16]){
          for(let y=neck.position.y-.01;y<r.head.position.y-.12;y+=.008){
             v.set(x,y,1).applyMatrix4(r.body.matrixWorld);ray.set(v,direction);
             if(!ray.intersectObject(neck,true).length)holes++;
             rays++
          }
       }
    }
    function sample(rig,fps,sim=null){
       const first=new T.Vector3(),pods=new Mounted(rig);
       pods.set('BIK');
       const p=pods.items[0],a=sim?.player;
       let peak=0,peakTurn=0,blocked=0;
       const rot=new T.Quaternion();
       for(let i=0;i<=fps*12;i++){
          const t=i/fps;
          if(!sim)rig.root.rotation.y=t*.55;
          rig.pose(a||{},t,1/fps,!sim);
          pods.update(t,1/fps,a,sim);
          if(!p.link.visible||!p.hardware.visible||pods.body.slice(0,pods.solidCount).some(b=>b.intersectsBox(p.box)))blocked++;
          if(i>fps*.5){
             peak=Math.max(peak,first.distanceTo(p.link.position));
             peakTurn=Math.max(peakTurn,rot.angleTo(p.socket.quaternion))
          }
          first.copy(p.link.position);rot.copy(p.socket.quaternion)
       }
       pods.destroy();
       return {fps,peak,peakTurn,blocked}
    }
    const lobby=[30,60,120].map(fps=>sample(r,fps));
    g.testDrive(3,3);
    const sim=g.sim,a=sim.player;sim.cd=0;sim.cover=[];
    a.p.set(0,0,0);a.target.p.set(0,0,40);a.yaw=0;
    const battle=sample(g.fx.bind(a).rig,60,sim);
    return {holes,rays,lobby,battle}
 });
 console.log(JSON.stringify(report));
 assert.ok(report.rays>300);assert.equal(report.holes,0);
 for(const t of [...report.lobby,report.battle]){
    assert.equal(t.blocked,0);
    assert.ok(t.peak*t.fps<1.5,'Idle pod jumped');
    assert.ok(t.peakTurn*t.fps<4,'Idle joint snapped')
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
