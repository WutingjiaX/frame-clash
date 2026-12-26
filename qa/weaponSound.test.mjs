import {sustained} from '../src/weaponVoices.js';
import {units,SF} from '../src/common.js';
import {inventory} from '../src/modules.js';
import {flyby} from '../src/soundstage.js';
import {V} from '../src/common.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WeaponSound,unpackBank} from '../src/weaponSound.js';
const packed=readFileSync(new URL('../assets/arsenal.pcm.gz',import.meta.url));
const ctx={currentTime:0,createBuffer(_,n,hz){
   const wave=new Float32Array(n);
   return {duration:n/hz,getChannelData:()=>wave}
}};
test('every embedded sample is non-silent with clean boundaries and headroom',()=>{
 const bank=unpackBank(packed,ctx);assert.equal(Object.keys(bank).length,59);
 for(const [key,b] of Object.entries(bank)){
    const p=b.getChannelData(0);
    assert.ok(b.duration>.09&&p.some(x=>Math.abs(x)>.21),key);
    assert.ok(p.every(x=>Math.abs(x)<.95),key);
    if(['jet','idle','servo','wash','roll','plasma','flux','vortex','whistle','shimmer','flutter','cutter'].includes(key)){
       let slope=0;
       for(let i=1;i<p.length;i++)slope+=(p[i]-p[i-1])**2;
       assert.ok(Math.abs(p[0]-p.at(-1))<5*Math.sqrt(slope/p.length),key)
    }else assert.ok(!p[0]&&Math.abs(p.at(-1))<.002,key)
 }
});
const buffers=unpackBank(packed,ctx);
function kit(id){
 const a={id,key:1,st:{moves:['','','','','cannon','sword']}},bank=Object.assign(Object.create(WeaponSound.prototype),{last:new Map(),serial:0,bank:buffers});
 let sounds=[];
 bank.play=(c,key,vol,rate,pan)=>{assert.ok(bank.bank[key]&&Number.isFinite(pan+vol+rate));sounds.push(key)};
 return (event,props={},t=0)=>{
    ctx.currentTime=t;sounds=[];
    bank.event({ctx},{a,...props},{player:a},event,1,0);return sounds
 }
}
test('blade lock, grinding, recoil, beam contact and breakthrough have distinct audible layers',()=>{
 const rows=[['clash',{voice:'slash'}],['clash',{voice:'slash',heavy:true}],['unbind',{}],
   ['beamClash',{instant:true}],['beamClash',{}],['beamBreak',{}],['beamBreak',{winner:{}}]];
 const sounds=rows.map(([name,e])=>kit(9)(name,e).join());
 for(const names of sounds)assert.ok(names.split(',').length>=2);
 assert.equal(new Set(sounds).size,rows.length)
});
test('launcher deploys without a firing bang until the actual muzzle event',()=>{
 const fire=kit(3);
 assert.deepEqual(fire('ex',{launcher:true}),['breach','turbine']);
 assert.deepEqual(fire('auxShot',{heavy:true},.2),['ram','boom','jet','edge']);
 assert.ok(!fire('auxShot',{heavy:false},.3).includes('boom'))
});
test('attack, guard, light, reverse and finishing cuts have distinct cues',()=>{
 const hit=kit(2),slash={kind:'slash',stage:0};
 const variants=[hit('swing',{step:0}),hit('damage',slash),hit('damage',{...slash,stage:1}),hit('damage',{...slash,finish:true}),hit('damage',{...slash,guard:true})];
 assert.equal(new Set(variants.map(row=>row.join())).size,5)
});
test('beam barrage plays once per salvo and uses a separate gravity discharge',()=>{
 const play=kit(6);
 for(const kind of ['node','gravity']){
   assert.ok(play('beam',{kind},.01).length);
   assert.equal(play('beam',{kind},.03).length,0);
   assert.ok(play('beam',{kind},.13).length)
 }
 assert.ok(play('beamStart',{big:true}).includes('horizon'))
});

test('seven chassis have distinct primary reports and separate funnel shots',()=>{
 const signatures=[0,1,2,3,4,5,6].map(id=>kit(id)('shoot'));
 assert.equal(new Set(signatures.map(r=>r.join())).size,7);
 assert.ok(signatures.every(r=>r.length>=2));
 const node=kit(3)('beam',{kind:'node'});
 assert.deepEqual(node,['fin','pulse']);
 assert.ok(node.every(k=>!signatures[3].includes(k)));
 assert.ok(!kit(3)('swing',{}).includes('plate'))
});
test('body of a local impact stays close to centre while the blade pans',()=>{
 const player={id:3,key:1},bank=new WeaponSound(ctx,null,packed),voices=[];
 bank.play=(c,key,gain,pitch,pan,delay,duration)=>voices.push({key,pan,delay,duration});
 bank.event({ctx},{a:player,kind:'slash',stage:1,sweep:-1},{player},'damage',1,-.8);
 const body=voices.find(v=>v.key==='plate'),blade=voices.find(v=>v.key==='tear');
 assert.ok(Math.abs(body.pan)<.2&&body.delay===0&&body.duration<.32);
 assert.ok(blade.pan<-.7&&blade.delay>body.delay)
});

test('projectile pass follows bearing and radial velocity, not snapshot identity',()=>{
 const a={v:V(),p:V(),yaw:0};
 const shell={type:'shell',a:{},p:V(7,4,0),v:V(-88,0,0)};
 const incoming=flyby([shell],a),outgoing=flyby([{...shell,p:V(-7,4,0)}],a);
 assert.ok(incoming.pan>.8&&outgoing.pan<-.8&&incoming.pitch>outgoing.pitch);
 assert.equal(flyby([{...shell,a,type:'bolt'}],a).level,0);
 assert.equal(flyby([{...shell,p:V(190,4,0)}],a).level,0);
 assert.equal(flyby([shell,shell],a).level,incoming.level)
});
test('offscreen cannon loses treble and level behind cover, incoming damage retains priority',()=>{
 const player={p:V(),key:1},a={id:1,key:2,p:V(80,0,0)};
 const bank=new WeaponSound(ctx,null,packed),events=[];
 bank.stage={far:{},world:{},local:{},focus(){}};
 bank.play=(...args)=>events.push(args);
 const sim={player,coverHit:()=>({cover:true})};
 bank.event({ctx},{a},sim,'shoot',1,0);
 const blocked=events[0];events.length=0;
 sim.coverHit=()=>({});bank.event({ctx},{a},sim,'shoot',1,0);
 assert.equal(blocked[7],bank.stage.far);assert.ok(blocked[2]<events[0][2]);
 bank.event({ctx},{a,b:player,kind:'bolt'},sim,'damage',1,0);
 assert.equal(events.at(-1)[7],bank.stage.local);assert.ok(events.at(-1)[8]>blocked[8])
});

// Compare sample multisets. Random rate, gain, pan and even sample order
// cannot disguise two copies of the same recipe.
function unique(){
 const seen=new Map();
 return (label,names)=>{
    assert.ok(names.length,label+' silent');
    const fingerprint=[...names].sort().join('/');
    assert.ok(!seen.has(fingerprint),label+' duplicates '+seen.get(fingerprint)+' '+fingerprint);
    seen.set(fingerprint,label)
 }
}
test('all weapon slots, alternate fire modes and beam muzzles have separate recipes',()=>{
 const check=unique();
 for(const [id,unit] of units.entries()){
    const fire=kit(id);
    for(const [i,key] of ['shoot','swing','sub','ex','ult','reload'].entries())
       check(unit.name+key,fire(key,{step:0,launcher:id===3&&key==='ex',name:i===4?'cannon':unit.moves[i]}))
 }
 const sea=kit(3),bird=kit(6),sf=kit(SF);
 check('旗鱼展开',sf('ex',{rail:true}));
 for(const kind of ['longRifle','calidus','xiphias','ult'])check('X20A '+kind,sf('beamStart',{kind,big:kind==='ult'}));
 for(const kind of ['longRifle','calidus','xiphias','dragoon','vulcan'])check('X20A beam '+kind,sf('beam',{kind}));
 for(const kind of ['vulcan','gatling'])check(kind,sea('auxShot',{kind}));
 for(const name of ['双翼夹击','星环屏障'])check(name,sea('sub',{name}));
 check('盾载导弹',sea('ex',{}));check('肩炮',sea('auxShot',{heavy:true}));
 check('超限',bird('ult',{name:'sword'}));check('分子剑',bird('swing',{over:true}));
 for(const id of [0,4])check('thrust'+id,kit(id)('swing',{thrust:true}));
 for(const id of [0,1,3,4,6])check('cannon'+id,kit(id)('beamStart',{big:[0,3,6].includes(id)}));
 for(const [id,list] of [[0,['drone']],[3,['charged','shieldBeam','node']],[4,['legion']],[5,['facts']],[6,['gravity','overShot','singularity']]])
    for(const kind of list)check(kind,kit(id)('beam',{kind}));
 check('双管齐射',bird('beam',{kind:'gravity',width:.8}));
 assert.deepEqual(sea('shoot'),['stock','arc','ion']);
 assert.deepEqual(bird('beam',{kind:'photon'}),[]);
 assert.deepEqual(bird('beamStart',{}),[]);
 assert.equal(new Set(Object.values(sustained)).size,Object.keys(sustained).length)
});
test('all triggered modules retain their identities on every chassis at each stage',()=>{
 const check=unique();
 for(const [i] of units.entries())for(const {id,wind,passive} of inventory){
   if(passive)continue;
   const stages={E:['drop','burst'],F:['drop','burst'],G:['drop','burst'],H:['burst','scrap'],I:['fire','bounce'],J:['drop','jump'],K:['fire','scrap'],L:['fire','heal'],D:['fire','arc'],M:['arc'],V:['fire','scrap'],Y:['heal']}[id]||['fire'];
   for(const stage of wind?['prime',...stages]:stages)
      check([i,id,stage].join(':'),kit(i)('aux',{id,stage}))
 }
});
test('different weapons retain distinct hit, shield, scenery and kill cues',()=>{
 const types=[
  'bolt slash drone thrust ult','shell slash mortar rail artillery','pellet slash missile',
  'bolt charged slash node shell gatling vulcan shieldBeam missile ult','bolt slash thrust unibeam legion',
  'bolt slash pink gold blue facts stamp','bolt slash wheel gravity salvo30 singularity overShot overCut'
 ];
 for(const [event,opts] of [['damage',{}],['damage',{guard:true}],['impact',{}],['kill',{}]]){
    const check=unique();
    for(const [id,list] of types.entries()){
       for(const kind of [...list.split(' '),...Array.from('ABCDEFGHIM',c=>'aux'+c)])
          check(id+':'+kind,kit(id)(event,{...opts,kind,voice:kind,over:kind==='overCut'}))
    }
 }
});
test('different projectile trails use separate loop pairs',()=>{
 const check=unique(),a={v:V(),p:V(),yaw:0};
 for(const [id,list] of ['bolt','shell mortar','pellet missile','bolt shell missile pellet:gatling pellet:vulcan','bolt','bolt pink blue gold','missile:salvo30'].entries()){
   for(const name of [...list.split(' '),'missile:auxB']){
      const [type,damageKind]=name.split(':');
      const f=flyby([{type,damageKind,a:{id},v:V(0,0,20),p:V(4,4,0)}],a);
      assert.ok(f.level>0&&buffers[f.key]&&buffers[f.color],name);
      check(id+':'+name,[f.key,f.color])
   }
 }
});
