import assert from 'node:assert/strict';
import {shotMotion} from '../src/shotMotion.js';

for(const id of [0,1,2,3,4,5,6,7,8,9])for(const hz of [30,60,120]){
 const rig={id},a={recoilTime:0,shots:0,gunSide:-1};
 const tick=(cancel=false)=>shotMotion(rig,a,1/hz,cancel);
 assert.equal(tick().pull,0);
 a.recoilTime=.165;a.shots++;
 assert.ok(tick().pull>0);
 for(let i=1;i<=hz*.20;i++){
    a.recoilTime=Math.max(0,.165-i/hz);
    tick()
 }
 assert.ok(rig.shotMotion.sink>.04);
 for(let i=0;i<hz;i++)tick();
 for(const key of ['pull','rise','turn','sink','rock','brace'])assert.ok(rig.shotMotion[key]===0,key);
 a.gunSide=1;a.shots++;
 assert.equal(tick().side,1);
 for(let i=0;i<hz*.04;i++)tick();
 assert.ok(tick().turn>0);
 assert.equal(tick(true).pull,0);
 assert.equal(tick().brace,0);
 a.recoilTime=.2;
 assert.ok(tick().pull>0);
 a.down=true;
 assert.equal(tick().sink,0)
}
console.log('Shot motion OK, ten profiles at 30/60/120 Hz');
