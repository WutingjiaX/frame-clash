
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Bindings,actions,chords,supported} from '../src/bindings.js';
import {Controls} from '../src/input.js';
import {Xbox} from '../src/gamepad.js';
import {HINU,units} from '../src/content/roster.js';
import {loadoutMoves} from '../src/showcase.js';

test('default weapons match the hangar on every frame and follow key swaps',()=>{
  const map=new Bindings();
  for(const [k,,...keys] of actions)for(const code of keys){
    assert.ok(supported(code));
    assert.equal(map.action(code),k);
  }
  for(const u of units)for(const {key} of loadoutMoves(u))assert.equal(map.shortcut(key),key);
  for(const code of ['Escape','KeyP','KeyH','Enter','Backslash','Digit0','<script>'])assert.ok(!supported(code));
  assert.equal(map.action('ControlRight'),'awaken');
  assert.equal(map.action('ShiftLeft'),'dash');
  assert.equal(map.set('fire',0,'KeyK'),'melee');
  assert.equal(map.prompt('J → K → ; + J → .+J'),'K → J → ;+K → .+K');
  map.set('fire',0,'');
  assert.equal(map.shortcut('J'),'鼠左');
  map.set('shieldBeam',1,'KeyR');
  assert.equal(map.shortcut(';+J'),'R');
  assert.equal(map.action('Mouse0'),'fire');
});

test('controllers persist independently, reset separately and reject invalid saves',t=>{
  const records=new Map(),original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(k,v)=>records.set(k,v),getItem:k=>records.get(k)
  }});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage});
  const map=new Bindings(),box=new Xbox();
  box.set('fire',0);
  map.set('fire',0,'KeyQ');map.save('pc');
  map.place(9,'melee');map.place(10,'awaken');map.mobile.left=true;map.save('mobile');
  const next=new Bindings();
  assert.equal(next.action('KeyQ'),'fire');
  assert.deepEqual(next.mobile.slots.slice(7,11),['fire','down','melee','awaken']);
  assert.ok(next.mobile.left);
  next.reset('pc');next.save('pc');
  assert.equal(new Bindings().action('KeyJ'),'fire');
  assert.equal(new Bindings().mobile.slots[10],'awaken');
  assert.equal(new Xbox().label('fire'),'A');
  next.mobile.slots[11]='awaken';next.save('mobile');
  next.pc.fire[0]='Escape';next.save('pc');
  assert.equal(new Bindings().action('KeyJ'),'fire');
  assert.equal(new Bindings().mobile.slots[10],'');
});

test('held alternatives, touch and shortcut actions produce standard battle commands',()=>{
  const player={id:HINU,st:units[HINU]};
  const input=Object.assign(Object.create(Controls.prototype),{
    heldCodes:new Map(),hold:{},pulse:{},pad:{},touchHold:{},app:{sim:{player}},ax:0,az:0
  });
  input.pressCode('Mouse0','fire');input.pressCode('KeyQ','fire');input.releaseCode('Mouse0');
  assert.ok(input.read().fire);
  input.releaseCode('KeyQ');assert.ok(!input.read().fire);
  for(const [k,parts] of Object.entries(chords)){
    if(k==='cut')continue;
    player.st=k==='confuse'||k==='wire'?units.find(u=>u.zeta):units[HINU];
    player.id=units.indexOf(player.st);
    input.pulse[k]=1;
    const frame=input.read();
    for(const p of parts)assert.ok(frame[p],k+' must issue '+p)
  }
  player.st=units.find(u=>u.pt30);player.id=units.indexOf(player.st);
  input.pulse.cut=1;
  const cut=input.read();
  assert.ok(cut.rail&&!cut.ult&&!cut.block);
  input.touchHold.melee=1;
  assert.ok(input.read().melee);
});

test('Xbox remaps suppress the trigger and the regular button until release',()=>{
  const xbox=new Xbox();
  xbox.config.keys.fire=0;xbox.config.keys.melee=2;
  const sample=(...buttons)=>xbox.battle(Array.from({length:16},(_,i)=>buttons.includes(i)));
  assert.ok(sample(0).fire);
  sample();
  const combo=sample(7,0);
  assert.ok(combo.vulcan&&!combo.fire);
  assert.equal(sample(0).fire,false);
  sample();assert.ok(sample(0).fire);
});
