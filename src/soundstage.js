import {HINU,CLERK,PT30} from './content/roster.js';
import {flyTones,boltTones} from './weaponVoices.js';
// Continuous layers are shared across the entire encounter, including online
// snapshots which replace projectile objects. One passing projectile at a time.
const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n));
const chassisPitch=[1,.73,1.26,.92,1.18,1,1.06];
const spaces=[
 // early metal reflections, canyon slap, lunar surface, orbital hull
 [.044,.079,.18,1.22],[.103,.181,.23,.84],[.028,.062,.065,.65],[.021,.033,.025,.5]
];
const smooth=(param,v,t,tau=.045)=>param.setTargetAtTime(v,t,tau);

export function flyby(shots,a){
 let loudest=0,pan=0,pitch=1,key='wash',color='';
 for(const s of shots||[]){
    if(!s.v||!s.p)continue;
    const tone=s.type==='bolt'?boltTones[s.a?.id]||'wash':flyTones[s.damageKind]||flyTones[s.type];
    if(!tone)continue;
    const x=s.p.x-a.p.x,y=s.p.y-a.p.y-4,z=s.p.z-a.p.z;
    const own=s.a===a,bolt=s.type==='bolt';
    if(bolt&&own)continue;
    const range=bolt||s.type==='pellet'?17:own?89:63,d2=x*x+y*y+z*z;
    if(d2>=range*range)continue;
    const d=Math.sqrt(d2)+.01;
    const radial=((s.v.x-a.v.x)*x+(s.v.y-a.v.y)*y+(s.v.z-a.v.z)*z)/d;
    const level=(bolt?.235:own?.32:.55)*(1-d/range);
    if(level<=loudest)continue;
    loudest=level;key=s.type==='shell'&&s.a?.id===HINU?'plasma':s.type==='missile'&&s.a?.id===HINU&&!s.damageKind?'servo':tone;pan=clamp((x*Math.cos(a.yaw)-z*Math.sin(a.yaw))/d,-1,1);
    color=s.damageKind==='auxB'?['jet','roll','cutter','plasma','flux','vortex','shimmer','wash'][s.a?.id]:
       s.damageKind==='pursuit'?'cutter':s.damageKind==='signature'?'idle':
       bolt?(s.a?.id===CLERK?'idle':'wash'):s.type==='missile'?(s.a?.id===HINU?'plasma':'whistle'):
       s.type==='pellet'?(s.damageKind?'roll':'cutter'):s.type==='shell'?'jet':
       s.type==='pink'?'flux':s.type==='blue'?'whistle':'servo';
    pitch=(bolt?1.78:s.type==='missile'?1.29:1)*clamp(1-radial/510,.63,1.52)
 }
 return {level:loudest,pan,pitch,key,color}
}

export class Soundstage{
 constructor(ctx,out,bank){
    this.bank=bank;this.flyBuffers=new Map();this.loops=new Map();
    const gain=()=>{const g=ctx.createGain();g.connect(out);return g};
    this.local=gain();this.bed=gain();this.world=gain();
    this.far=ctx.createBiquadFilter();this.far.type='lowpass';this.far.Q.value=-3;
    this.far.frequency.value=6400;this.far.connect(this.world);
    this.taps=[-1,1].map(side=>{
       const tap=ctx.createDelay(.25),f=ctx.createBiquadFilter(),send=ctx.createGain();
       send.gain.value=0;f.type='bandpass';f.frequency.value=680;f.Q.value=.45;
       this.local.connect(tap);tap.connect(f).connect(send);
       if(ctx.createStereoPanner){
          const p=ctx.createStereoPanner();p.pan.value=side*.78;
          send.connect(p).connect(this.world)
       }else send.connect(this.world);
       return {tap,send}
    })
 }
 focus(t,heavy){
    if(t<(this.duckAt??-1)&&!heavy)return;
    this.duckAt=t+(heavy?.14:.075);
    for(const g of [this.bed,this.world,this.scoreMix]){
       if(!g)continue;
       const p=g.gain;
       p.cancelScheduledValues(t);
       smooth(p,heavy?.43:.68,t,.012);
       smooth(p,1,this.duckAt,heavy?.18:.09)
    }
 }
 stop(t){
    for(const {source,gain} of this.loops.values()){
       gain.gain.cancelScheduledValues(t);smooth(gain.gain,0,t,.006);source.stop(t+.04)
    }
    for(const {send} of this.taps)smooth(send.gain,0,t,.008);
    for(const g of [this.bed,this.world,this.scoreMix]){
       if(g){g.gain.cancelScheduledValues(t);smooth(g.gain,1,t,.014)}
    }
    this.loops.clear();this.duckAt=this.next=this.foot=this.brake=0;
    this.driving=false;this.space=null;this.beamUntil=0;this.beamKey=null
 }
 // Cache two loop textures as one voice. Match complete cycles at both
 // boundaries so a change in Doppler speed cannot introduce a click.
 passing(ctx,{key,color}){
    if(!color)return key;
    const name=key+'+'+color;
    if(!this.flyBuffers.has(name)){
       const a=this.bank[key].getChannelData(0),b=this.bank[color].getChannelData(0);
       const buffer=ctx.createBuffer(1,a.length,32000),out=buffer.getChannelData(0);
       const cycles=Math.max(1,Math.round(a.length/b.length));
       for(let i=0;i<a.length;i++)out[i]=a[i]*.68+b[Math.floor(i*cycles*b.length/a.length)%b.length]*.54;
       this.flyBuffers.set(name,buffer)
    }
    return name
 }
 layer(ctx,id,key,amp,pitch,pan=0,release=.094){
    const t=ctx.currentTime;
    let l=this.loops.get(id);
    if(l&&amp&&l.key!==key){
       l.gain.gain.cancelScheduledValues(t);
       smooth(l.gain.gain,0,t,.009);l.source.stop(t+.05);
       this.loops.delete(id);l=null
    }
    if(!l){
       if(!amp)return;
       const source=ctx.createBufferSource(),gain=ctx.createGain();
       source.loop=true;source.buffer=this.bank[key]||this.flyBuffers.get(key);source.playbackRate.value=pitch;
       source.connect(gain);gain.gain.value=0;
       const balance=ctx.createStereoPanner?.();
       if(balance)gain.connect(balance).connect(this.bed);
       else gain.connect(this.bed);
       source.start(t);l={key,source,gain,balance,amp:0};this.loops.set(id,l)
    }
    if(!amp&&!l.amp)return;
    smooth(l.gain.gain,amp,t,amp>l.amp?.026:release);
    if(amp){
       smooth(l.source.playbackRate,pitch,t,id==='fly'?.021:.06);
       if(l.balance)smooth(l.balance.pan,pan,t,.029)
    }
    l.amp=amp
 }
 update(ctx,sim,cabin,weapons){
    const t=ctx.currentTime,a=sim.player;
    if(!a?.v||t<this.next)return;
    this.next=t+.015;
    const map=sim.cfg.map,space=spaces[map]||spaces[0];
    if(this.space!==space||this.cabin!==cabin){
       this.space=space;this.cabin=cabin;
       this.taps.forEach(({tap,send},i)=>{
          tap.delayTime.setValueAtTime(space[i],t);
          smooth(send.gain,space[2]*(cabin?.38:1),t)
       });
       smooth(this.far.frequency,cabin?1850:6600,t)
    }
    const alive=!a.dead&&!sim.result,rate=chassisPitch[a.id]||1;
    const moving=alive?clamp(a.v.length()/Math.max(1,a.st.speed),0,3):0;
    const thrust=alive&&(a.dash>0||a.sprinting);
    const load=thrust?1:alive?clamp(moving*(a.airborne?.34:.095),0,.55):0;
    const turn=clamp(Math.abs(a.strafe||0));
    const loop=(...args)=>this.layer(ctx,...args);
    loop('plant','idle',alive?(cabin?.24:.13)+moving*.025:0,rate*(.69+moving*.14));
    loop('wind','wash',alive?(.026+moving*.039)*(cabin?.58:1):0,space[3]*(.66+.24*moving),-.28);
    loop('jet','jet',load*(cabin?.57:.67),rate*(.76+moving*.15),turn*(a.strafe||0)*-.36);
    loop('chassis','roll',load*(cabin?.54:.32),rate*(.82+.105*moving));
    loop('servo','servo',alive?clamp(turn*.11+moving*.054,0,.18):0,rate*(.85+moving*.33),.32*(a.strafe||0));
    const charge=alive?clamp((a.charge||0)/.7):0;
    loop('capacitor','servo',charge*.43,1.45+charge*1.74,0,.024);
    const beam=alive&&t<this.beamUntil;
    loop('beam',this.beamKey||'plasma',beam?(a.id===HINU?.69:.52):0,a.id===PT30?.66:a.id===HINU?.85:1.13,0,.067);
    const fly=flyby(sim.shots,a);
    loop('fly',this.passing(ctx,fly),alive?fly.level*.74:0,fly.pitch,fly.pan,.036);
    if(this.driving&&!thrust&&alive&&t>=this.brake){
       weapons.play(ctx,'edge',.28,1.64,0,0,.57);
       this.brake=t+.29
    }
    this.driving=thrust;
    if(alive&&!a.airborne&&!thrust&&moving>.28&&!a.act&&t>=this.foot){
       this.foot=t+clamp(.48/(rate*moving),.27,.61);this.side=this.side===1?-1:1;
       weapons.play(ctx,'lockup',.21,rate*1.17,.27*this.side,0,.27);
       weapons.play(ctx,'boom',.17,.86*rate,.08*this.side,0,.31)
    }
 }
}
