import {HINU,SIEGE,RAPTOR} from './content/roster.js';
import {decodeAsset} from './resources/jobs.js';
import {decodeSamples} from './resources/samples.js';
import {BattleRadio} from './radio/channel.js';
import {WeaponSound} from './weaponSound.js';
import {clamp,rng,MARK42} from './common.js';
const Hz=n=>440*2**((n-69)/12);
export class Sound{
 constructor(settings,bank,Beds,recordings){this.recordings=recordings;this.Beds=Beds;this.map=0;this.epic=false;this.bankSource=this.packed=bank;this.s=settings;this.ctx=null;this.last={};this.bus=null;this.playing=false;this.beat=0;this.next=0}
 prepare(){
   if(this.weapons||!this.s.volume||typeof this.packed!=='string')return;
   this.loading??=decodeAsset('samples',this.packed,decodeSamples).then(bank=>{
      this.packed=bank;
      if(this.ctx)this.install()
   }).catch(error=>{this.loading=null;console.warn('武器音效下载失败，保留实时合成',error)});
   return this.loading
 }
 install(){
   if(!this.packed||this.weapons||typeof this.packed==='string')return;
   try{
      this.weapons=new WeaponSound(this.ctx,this.fx,this.packed);
      this.weapons.stage.scoreMix=this.scoreMix;
      this.packed=this.bankSource;this.loading=null
   }catch(error){console.warn('武器音效载入失败，切换到合成音效',error)}
 }
 unlock(){
   if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return}
   try{
      const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
      const c=this.ctx=new A(),out=this.out=c.createGain();out.gain.value=.72;
      // Keep the user's listening level independent of the dynamics.
      // Release before the next blade or burst instead of swallowing the attack.
      const limiter=c.createDynamicsCompressor();limiter.threshold.value=-9;limiter.knee.value=6;limiter.ratio.value=6;limiter.attack.value=.004;limiter.release.value=.083;
      this.master=c.createGain();this.master.gain.value=this.s.volume/100;
      limiter.connect(this.master).connect(c.destination);
      if(this.recordings){
         this.radio=new BattleRadio(c,limiter,out,this.recordings);
         this.radio.select(this.radioMode)
      }else out.connect(limiter)
      this.fx=c.createGain();this.fx.connect(out);this.music=c.createGain();this.scoreMix=c.createGain();this.music.connect(this.scoreMix).connect(out);
      const rand=rng(9455);this.noise=c.createBuffer(1,Math.floor(2*c.sampleRate),c.sampleRate);
      const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=2*rand()-1;
      const delay=this.delay=c.createDelay();const g=c.createGain();delay.delayTime.value=.235;g.gain.value=.238;delay.connect(g);g.connect(this.music);g.connect(delay);
      if(this.Beds){
         this.beds=new this.Beds(c,this.music,this.scoreMix);
         this.beds.select(this.map,this.epic)
      }
      this.weapons=null;
      this.install();this.prepare()
      this.update();c.resume().catch(()=>{})
   }catch(e){this.ctx=null}
 }
 update(){
    if(!this.ctx)return;const t=this.ctx.currentTime;
    if(!this.s.volume)this.weapons?.stop(t);
    else if(!this.weapons)this.prepare();
    this.master.gain.setTargetAtTime(this.s.volume/100,t,.014);
    const active=this.playing&&this.s.volume>0&&!document.hidden;
    this.music.gain.setTargetAtTime(active?(this.s.music/100)**.68:0,t,.043);
    this.beds?.update(active,this.s,this.cabin);
    this.radio?.update(this.playing,this.s,document.hidden)
 }
 start(map,epic=false,radioMode=null){
    // With no map, resume the same performance at its paused position.
    if(map!==undefined){
       this.map=map;this.epic=epic;this.fieldCabin=this.cabin=false;
       this.beds?.select(map,epic);
       this.radioMode=radioMode;
       this.radio?.select(this.radioMode);
       this.beat=0
    }
    this.playing=true;this.next=this.ctx?.currentTime||0;this.update()
 }
 stop(){this.last={};this.radio?.stop();this.weapons?.stop(this.ctx.currentTime);this.playing=false;this.update()}
 pulse(type,freq,to,dur,amp,delay=0,pan=0,channel=null,cutoff=0,attack=.003,echo=false){
   const ac=this.ctx;if(!ac||!this.s.volume||!amp)return;
   const t=ac.currentTime+delay;
   let source,tail;
   if(type==='noise'){
      source=ac.createBufferSource();source.buffer=this.noise;source.loop=true;
      const filter=ac.createBiquadFilter();filter.type='bandpass';filter.Q.value=.79;
      filter.frequency.setValueAtTime(freq,t);filter.frequency.exponentialRampToValueAtTime(Math.max(18,to),t+dur);
      source.connect(filter);tail=filter;
   }else{
      source=ac.createOscillator();source.type=type;
      source.frequency.setValueAtTime(freq,t);source.frequency.exponentialRampToValueAtTime(Math.max(16,to),t+dur);
      tail=source;
      if(cutoff){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=cutoff;tail.connect(f);tail=f}
   }
   const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(amp,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
   tail.connect(g);let route=g;
   if(pan&&ac.createStereoPanner){route=ac.createStereoPanner();route.pan.value=clamp(pan,-1,1);g.connect(route)}
   route.connect(channel||this.fx);if(echo)route.connect(this.delay);
   source.start(t);source.stop(t+dur+.022)
 }
 ui(name){
   const c=this.ctx;if(!c)return;
   if(name==='hover'){
      if(c.currentTime-this.last.hover<.078)return;
      this.last.hover=c.currentTime;this.pulse('sine',950,710,.044,.045)
   }else{
      this.pulse('sine',664,616,.094,.124);this.pulse('sine',1232,1224,.117,.064,.049)
   }
 }
 drive(sim,cabin){
    if(this.fieldCabin!==cabin){
       this.fieldCabin=this.cabin=cabin;
       this.update()
    }
    if(this.playing)this.radio?.drive(sim);
    const stage=this.weapons?.stage;
    if(!stage||!this.playing)return;
    if(!this.s.volume||document.hidden||sim.result||sim.phase==='draft'||sim.phase==='refit'){
       if(stage.loops.size)stage.stop(this.ctx.currentTime);
       return
    }
    stage.update(this.ctx,sim,cabin,this.weapons)
 }
 finale(key,pan=0,size=0){
    if(!this.ctx||!this.s.volume)return;
    const sound=(wave,start,end,dur,amp,when=0,balance=pan,rise=.003)=>
       this.pulse(wave,start,end,dur,amp,when,balance,null,0,rise);
    // Keep the reactor rolling under the short, directional shell cracks.
    const sample=(name,g,rate,side=pan,wait=0,len=0)=>this.weapons?.play(this.ctx,name,g,rate,side,wait,len);
    if(key==='burst'){
       sample('quake',1.02,.93,pan*.22,0,2.48);
       sample('roll',.77,.85,0,.075,2.22);
       sample('shards',.61,.82,-.43,.128);
       sample('shear',.38,.76,.51,.042,.79)
    }
    if(key==='strike'){
       this.weapons?.play(this.ctx,'plate',.86,.93,pan);
       sound('sine',218,47,.3,.71);sound('noise',5670,510,.25,.74);
       sound('triangle',1704,1492,.33,.09);
       sound('noise',315,4010,.485,.37,.01,0,.396);
       sound('sine',77,477,.44,.14,.02,0,.366)
    }else if(key==='hull'){
       sound('sine',83,30,1.62,.49,0,0,.24);
       sound('triangle',147,74,1.46,.15,.038,-.43,.31);
       sound('noise',518,109,1.7,.53,.03,.52,.49);
       sound('sine',419,207,1.1,.087,.16,.7,.1)
    }else if(key==='vent'){
       sound('noise',1490,63,.47,.66);sound('sine',190,56,.23,.53)
    }else if(key==='burst'){
       sound('sine',134,32,.95,.46);sound('noise',2210,54,1.46,.84);
       sound('noise',393,47,1.83,1.38,.065);
       sound('triangle',62,26,1.55,.44,.11);
       for(const side of [-1,1]){
          sound('noise',5400,346,.48,.49,.041,side*.81);
          sound('sine',928,316,.63,.052,.085,side*.69)
       }
    }else{
       const crown=size>10,rate=clamp(9.6/Math.max(1,size),.77,1.6);
       sample('boom',crown?.89:.46,rate,pan*.58,0,crown?1.24:.84);
       sample('shards',crown?.45:.26,rate*1.27,pan,.075,.79);
       sound('noise',1886,138,.49,.44);
       sound('sine',1370/Math.max(size,1),48,.4,.21);
       const rand=rng(Math.round(120*size));
       for(let i=0;i<10;i++){
          sound('noise',3130+3400*rand(),1500,.06+rand()*.136,.093+rand()*.16,
             .126+.519*rand(),pan+.58*(rand()-.5))
       }
    }
 }
 event(e,sim){
    const c=this.ctx;if(!c||this.s.volume===0)return;
    const player=sim.player,near=e.a===player||e.b===player;
    const origin=e.pos||e.from||e.a?.p;
    const dist=origin?origin.distanceTo(player.p):0;
    const vol=e.a===player?1:e.b===player?.93:Math.min(.8,26/(30+dist));
    const pan=e.b===player&&e.dir?clamp((e.dir.x*Math.cos(player.yaw)-e.dir.z*Math.sin(player.yaw))*.77,-.77,.77):origin?clamp((player.p.x-origin.x)*Math.cos(player.yaw)/53+(origin.z-player.p.z)*Math.sin(player.yaw)/53,-.86,.86):0;
    const tone=(w,f,t,d,v,l=0,filter=0,attack=.003)=>this.pulse(w,f,t,d,v*vol,l,pan,null,filter,attack);
    const bass=(s=1,del=0)=>tone('sine',169,34,.31,.42*s,del);
    const spark=(f=2000,k=1)=>tone('noise',f,339,.215,k*.221);
    const k=e.type==='navalHit'&&e.sweep?'damage':e.type;
    if(player===e.b&&e.type==='damage'&&e.heavy&&!e.guard&&this.cabin&&c.currentTime-(this.last.cabin??-2)>1){
       this.last.cabin=c.currentTime;
       tone('noise',9140,1834,.22,.19);
       for(const wait of [.026,.205])tone('sine',923,684,.106,.12,wait)
    }
    if(['damage','drone','impact','intercept','beamStart','swing'].includes(k)){
       const channel=[k,e.a?.key,e.b?.key,e.voice||e.kind,e.over].join(':');
       if(!e.heavy&&c.currentTime-(this.last[channel]??-1)<.058)return;
       this.last[channel]=c.currentTime
    }
    if(k==='shoot'&&e.magnum){
       // Keep the sub drop audible beneath the sample bank on small speakers.
       tone('sine',146,43,.43,.52);
       tone('triangle',312,69,.28,.19,.012);
       tone('noise',2470,186,.29,.16,.061);
    }
    if(this.weapons?.event(this,e,sim,k,vol,pan))return;
    switch(k){
      case 'launchAlarm':
        for(const delay of [0,.33,.66]){
           tone('triangle',460,986,.227,.165,delay,1640,.035);
           tone('sine',919,1236,.113,.084,delay+.131)
        }
        tone('noise',224,86,1.1,.58,.14);
        break;
      case 'sever':
        bass(1.74);
        tone('noise',6370,720,.34,.63);
        tone('sine',1874,991,.68,.131,0,0,.009);
        tone('triangle',2672,978,.35,.096,.027);
        tone('sine',587,587,.53,.12,.38);tone('sine',880,880,.67,.11,.48);
        break;
      case 'aux':{
        const id=e.id;
        if(e.stage==='prime'){
           tone('triangle',274,id==='C'?1460:731,id==='C'?.74:.14,.088);
           tone('noise',1202,3941,.086,.103)
        }else if(e.stage==='burst'){
           bass(id==='G'?1.65:1.15);tone('noise',id==='F'?428:2610,63,.57,.52);
           tone('sine',id==='F'?63:803,id==='F'?370:73,.36,.146)
        }else if(e.stage==='scrap'){
           if(c.currentTime-(this.last.scrap??-1)>.096){this.last.scrap=c.currentTime;spark(3184,.51)}
        }else if(e.stage==='jump'){
           tone('noise',4271,243,.27,.36);tone('sine',76,976,.184,.152);tone('sine',1602,236,.271,.136,.114)
        }else if(id==='C'){
           bass(1.64);tone('sawtooth',867,57,.52,.31,0,816);tone('noise',3250,179,.68,.53)
        }else if(id==='A'){
           bass(.68);spark(1938);tone('triangle',716,106,.31,.146);tone('noise',298,2106,.42,.186,.026)
        }else if(id==='B'){
           tone('noise',748,3303,.194,.183);tone('triangle',253,116,.131,.139)
        }else if(id==='M'||id==='D'){
           for(let j=0;j<3;j++)tone('noise',3694,295,.062,.264,j*.042);
           tone('square',1230,106,.15,.102,0,2030)
        }else{
           const n=id==='L'?661:id==='I'?465:id==='E'?262:535;
           tone('sine',n*.5,n,.149,.164);tone('triangle',n,n*1.5,.201,.129,.073);
           if(id==='O'||id==='K')spark(1942)
        }
        break
      }
      case 'fracture':bass(1.21);spark(5100,2.1);tone('triangle',1135,248,.39,.16);
         tone('noise',8807,560,.37,.36,.089);tone('sine',2081,1277,.132,.11,.126);break;
      case 'boarding':tone('sine',202,759,.452,.17);bass(1.37,.38);break;
      case 'shipRefit':tone('sine',447,1240,.36,.22);tone('sine',927,1240,.21,.18,.16);break;
      case 'navalHit':if(near){tone('noise',1514,175,.154,.22);tone('sine',e.screen?1136:197,e.screen?648:49,.166,.11)}break;
      case 'systemDown':case 'sunk':tone('noise',2016,83,1.21,1.17);bass(1.78);bass(1.4,.189);break;
      case 'broadside':tone('sawtooth',272,39,.59,.36,0,610);bass(1.84);break;
      case 'fleetKill':tone('noise',1420,83,.58,e.ship?1.33:.37);bass(e.ship?2.1:.61);break;
      case 'cross':case 'pursue':
        if(e.a===player||e.b===player){
           tone('noise',4100,170,.245,.43);tone('sine',820,73,.21,.16)
        }
        break;
      case 'evade':
        if(e.a===player){
           tone('noise',5500,270,.29,.41);tone('sine',283,1362,.154,.173);tone('sine',1490,1970,.238,.09,.096)
        }
        break;
      case 'warning':
        tone('sine',974,860,.099,.129);tone('sine',1134,980,.094,.12,.105);break;
      case 'blast':
        bass(1.13);tone('noise',1310,62,.74,.82);
        if(e.kind==='shell'&&e.a.id===HINU){
           tone('noise',2210,83,.49,.66,.06);tone('sine',102,29,.68,.46,.045);
           tone('noise',524,111,.62,.39,.16)
        }
        break;
      case 'beamClash':
        if(e.instant)spark(4200,.72);
        else{bass(.71);tone('triangle',157,489,.4,.24);spark(2800,.92)}
        break;
      case 'beamBreak':bass(1.13);spark(3800,1.27);break;
      case 'unbind':bass(.88);tone('triangle',832,143,.21,.19);break;
      case 'clash':spark(5460,1.8);bass(1.1);tone('sine',2013,1642,.33,.18);break;
      case 'growth':for(const [i,f] of [523,659,784,1047].entries())tone('sine',f,f,.22,.16,i*.07);break;
      case 'rework':tone('triangle',420,72,.52,.28);break;
      case 'shoot':{
        if(e.a.desk){tone('noise',3300,660,.13,.18);tone('sine',550,780+e.a.desk.version*95,.1,.08);break}
        if(e.charged){bass(.8);tone('triangle',2084,124,.21,.22)}
        if(e.a.id===MARK42){
           tone('sine',540,1730,.055,.21);tone('triangle',1890,155,.20,.29,.038);bass(.58,.048);break
        }
        if(e.a.id===SIEGE){
           bass(1.62);tone('noise',2760,78,.45,.93);tone('triangle',227,42,.4,.42);
           tone('noise',1850,248,.18,.31,.22);break
        }
        if(e.a.id===RAPTOR){
           for(const d of [0,.016,.03])tone('noise',4618,217,.14,.38,d);
           bass(.83);tone('noise',1796,880,.112,.21,.127);break
        }
        const f=e.a.id===RAPTOR?1140:e.a.id===SIEGE?542:889;
        const mass=[.83,1.28,.55,.88,.8,.55,.83,.65][e.a.id]??.83;
        tone('sawtooth',f,f*.096,.196,.11,0,1850);tone('sine',f*1.83,143,.22,.105);
        tone('noise',5200,380,.074,.48*mass);
        tone('triangle',296,76,.19,.28*mass,.007);
        tone('noise',1670,920,.086,.17*mass,.077);
        bass(.79*mass);break
      }
      case 'reload':if(near){tone('triangle',822,589,.077,.095);tone('sine',1375,1272,.107,.062,.052)}break;
      case 'launch':case 'rush':case 'dash':
        if(e.tech){
           tone('noise',850,4900,.12,.29);tone('sine',350,1220,.155,.14,.02);
           tone('noise',2980,185,.21,.23,.073);break
        }
        if(e.emergency){
           tone('triangle',223,47,.24,.32);tone('sine',480,1260,.134,.13,.028);
           tone('noise',1930,84,.41,.31,.021)
        }
        tone('noise',4800,507,.079,.42,0,0,.002);
        tone('noise',253,2820,.149,.31,0,0,.023);tone('noise',1464,138,.41,.49,.041);
        tone('triangle',326,68,.22,.18);bass(.80);break;
      case 'slam':{
        const mass=e.a.id===SIEGE?1.24:e.a.id===RAPTOR?.83:1;
        bass(mass*1.4);tone('triangle',154,43,.21,.33*mass);
        tone('noise',3500,196,.15,.46);spark(1250,1.22);
        tone('noise',1600,345,.28,.23,.04);
        tone('triangle',108,44,.17,.13*mass,.164);break
      }
      case 'wake':
        tone('triangle',198,541,.145,.078);tone('noise',2990,743,.081,.16,.036);
        if(e.space||e.move!=='stand'){
           tone('noise',617,3450,.148,.22,.058);tone('noise',2257,163,.21,.28,.144);bass(.47,.088)
        }
        break;
      case 'raidStep':
        tone('noise',960,126,.18,.24);tone('triangle',e.heavy?112:137,43,.25,.21,.025);
        bass(e.heavy?1.08:.84,.016);break;
      case 'landing':
        bass(1.27*e.a.landPower);spark(1092,1.47*e.a.landPower);tone('noise',2618,116,.18,.34,.027);break;
      case 'brake':tone('noise',1244,240,.23,.29);break;
      case 'swing':
        if(e.a.desk){
           for(const delay of [0,.032,.065])tone('noise',3950,510,.062,.41,delay);
           tone('square',680,162,.06,.07);break
        }
        if(e.a.id===SIEGE||e.a.id===MARK42){
           tone('noise',2310,373,.116,.36,0,0,.018);
           tone('triangle',e.finish?91:139,325,.091,.13);
           tone('noise',487,84,.127,.38,.041)
        }else{
           const high=e.finish?313:e.step%2?721:516;
           tone('noise',409,e.finish?2860:4850,.15,.46,0,0,e.finish?.058:.032);
           tone('triangle',high,81,.216,.19);
           tone('sine',high*.56,high*1.29,.085,.074,0,0,.033)
        }
        break;
      case 'damage':{
        const blade=e.kind==='slash'||e.kind==='thrust';
        const p=e.power,inside=e.b===player;
        const f=(inside?520:blade?1020:1320)*(e.heavy?.74:1)*(e.sweep<0?1.17:1);
        // Sharp contact, resonant armour, then a delayed low mechanical tail.
        tone('noise',inside?2400:6500,440,.064,.28+.47*p,0,0,.001);
        tone('triangle',f*1.8,f*.42,.081,.17*p);
        for(const [ratio,gain] of [[1,.11],[1.56,.064],[2.37,.035]]){
           tone('sine',f*ratio,f*ratio*.93,e.heavy?.39:.21,gain*p,.007)
        }
        tone('noise',676,88,.26,.36*p,.013);
        bass((inside?1.28:.93)*p,.008);
        if(e.guard){tone('sine',1780,2013,.21,.15);break}
        if(blade&&p>.4){
           const ram=e.a.id===SIEGE||e.a.id===MARK42||e.kind==='thrust';
           const off=e.pause||.025,release=e.finish?.205:.142;
           // A dry crack at bite, then tear / hydraulic release at separation.
           tone('noise',ram?1470:3280,176,.048,.34*p,0,0,.001);
           tone('sine',ram?149:196,e.finish?40:64,.113,.23*p,.003);
           tone('noise',ram?492:1170,ram?103:5240,release,.34,off,0,.015);
           tone('triangle',e.finish?154:e.sweep<0?276:215,61,release,.131,off);
           if(near)this.pulse('noise',6320,1420,.091,.142*vol,off+.018,
              clamp(pan+e.sweep*.34,-.9,.9))
        }
        if(e.heavy){
           for(const [i,n] of [1397,2260,3198].entries())tone('sine',n,n*.89,.12,.048,.029+i*.031);
           tone('sine',112,38,.49,.46,.045);
           tone('noise',2500,278,.22,.39,.063);
           tone('triangle',219,57,.28,.27,.071)
        }
        if(e.broken)for(const delay of [0,.085])tone('square',654,373,.14,.09,delay,1190);
        break
      }
      case 'salute':
        tone('sawtooth',1810,143,.16,.12,0,3100);bass(e.final?.88:.39);
        tone('sine',830,470,.21,.12);break;
      case 'auxShot':
        if(e.heavy){
           tone('noise',3700,102,.28,.84);bass(1.51);tone('triangle',233,48,.237,.42);
           tone('noise',1950,303,.42,.38,.038);tone('noise',4070,1210,.08,.23,.198)
        }else{tone('noise',3150,126,.086,.26);bass(.23)}
        break;
      case 'intercept':tone('triangle',1760,1170,.19,.22);tone('sine',2470,2020,.3,.09);spark(3810);bass(.41);break;
      case 'unfold':for(let i=0;i<6;i++)tone('sine',224*1.2**i,336*1.2**i,.4,.104,i*.037);bass(1.2);break;
      case 'shield':tone('sine',212,633,.287,.185);break;
      case 'break':case 'parry':for(const n of [1490,2016,2648])tone('sine',n,n*.84,.386,.14);spark(3301,1.8);break;
      case 'warp':tone('sine',710,71,.456,.25);tone('noise',5323,323,.447,.56);break;
      case 'sub':case 'ex':
        if(e.launcher){
           // Latch, motor and sliding barrel. The bang is an auxShot,
           // never a scheduled sound that could survive an interruption.
           tone('noise',4510,610,.052,.26);tone('triangle',398,118,.047,.17);
           tone('sawtooth',166,473,.154,.084,.012,1090,.026);
           tone('noise',560,2890,.143,.139,.021,3250,.027)
        }else{tone('triangle',330,1420,.23,.23);tone('noise',452,2115,.381,.37)}
        break;
      case 'drone':tone('sawtooth',1420,339,.169,.141,0,2490);break;
      case 'supplyImpact':
          bass(1.61);spark(4260,1.51);tone('noise',1100,61,.51,.72);
          for(const delay of [.14,.34]){bass(.48,delay);tone('triangle',890,144,.12,.26,delay)}
          tone('sine',132,1320,.93,.25,.13,0,.63);tone('sawtooth',75,445,.81,.13,.23,870,.49);
          for(const delay of [.81,.89])tone('sine',1550,1660,.09,.099,delay);break;
      case 'ping':
          tone('sine',668,1210,.215,.216);tone('triangle',412,177,.37,.14,.18,520);
          for(let i=1;i<=3;i++)tone('sine',1220,1150,.54,.16/i,.28*i);
          break;
      case 'linkUp':
          tone('sine',830,830,.14,.238);tone('sine',1245,1245,.32,.236,.093);break;
      case 'resonance':
          for(const [i,h] of [110,165,220,330].entries())tone('triangle',h*.5,h,2.21,.158,.13*i,h*6,.61);
          tone('noise',165,920,1.23,.31,0,0,.42);break;
      case 'surge':
          bass(1.34);tone('noise',2604,67,.83,.49);tone('sine',e.perfect?880:395,e.perfect?1320:69,.55,.212,.13);
          break;
      case 'storyHit':
          if(e.guard){tone('triangle',1260,382,.33,.221);bass(.36)}
          else{bass(e.power);tone('noise',2710,102,.53,.57);tone('sawtooth',155,59,.31,.208,0,380)}
          break;
      case 'resolved':
          for(const [i,n] of [60,67,76,83].entries())tone('sine',Hz(n),Hz(n),1.13,.142,.098*i,0,.049);
          if(e.key==='axis'||e.key==='rainbow'){
             bass(1.46);tone('noise',151,3700,2.63,.46,0,0,.64);
             for(const [i,n] of [48,55,60,64,69,74].entries())tone('triangle',Hz(n)*.98,Hz(n),2.83,.13,.091*i,1100,.37)
          }
          break;
      case 'nova':
          tone('triangle',378,43,.56,.47);tone('noise',2910,68,.62,.63);
          tone('sine',2100,300,.5,.094);bass(1.5);bass(.84,.102);break;
      case 'beam':
          if(e.kind==='nucleus'){
             tone('sine',1980,43,.69,.21);tone('sawtooth',61,483,.76,.15,.02,880);
             tone('noise',410,4700,.62,.37,.18);bass(1.6,.81)
          }else if(e.a.st.pt30&&e.kind!=='photon'){
             tone('triangle',470,53,.27,.31);tone('noise',1830,291,.19,.23);bass(.73)
          }
          break;
      case 'beamStart':
          tone('sawtooth',412,49,.822,.231,0,1220);tone('noise',1490,169,.91,.75);bass(1.44);break;
      case 'pressureWave':
         tone('noise',3000,130,.37,.44);bass(1.08);tone('noise',930,188,.25,.31,.082);break;
      case 'awaken':
         tone('noise',290,5100,.39,.49,0,0,.19);tone('sine',168,1367,.48,.18);
         bass(1.46,.18);tone('noise',3288,187,.84,.57,.17);break;
      case 'slice':spark(4100,1.39);tone('triangle',1870,279,.23,.22);break;
      case 'ult':
          tone('sine',87,1094,.601,.197,0,0,.29);tone('noise',145,3993,.584,.69,0,0,.27);break;
      case 'collapse':case 'kill':
          tone('noise',2191,43,1.67,1.43);tone('noise',279,55,1.91,1.12,.137);bass(1.43);tone('triangle',81,21,1.75,.341,.105);break;
      case 'draft':
        for(const [i,hz] of [659,831,988,1318].entries())tone('sine',hz,hz,.36,.14,i*.078);break;
      case 'bossStrike':
        for(const delay of [0,.2,.4])tone('triangle',790,435,.154,.24,delay);break;
      case 'rage':bass(.94);tone('sawtooth',266,81,.45,.126,0,1020);break;
      case 'start':case 'wave':tone('sine',851,851,.242,.196);tone('sine',1276,1276,.233,.107,.08);break;
      case 'empty':if(near)for(const n of [0,.174])tone('sine',409,369,.161,.16,n);break;
      case 'lock':tone('sine',781,1744,.119,.127);break;
      case 'end':
          this.stop();((sim.watching?!e.result.draw:e.result.win)?[62,69,74,78,81]:[58,55,50]).forEach((n,i)=>this.pulse('triangle',Hz(n),Hz(n),.911,.22,.26+i*.124));break
    }
 }
 tick(){
    // The original oscillator score is a fallback for browsers without MP3 decoding.
    if(this.beds&&!this.beds.score.failed)return;
    const ac=this.ctx;if(!ac||!this.playing||!this.s.music||!this.s.volume||document.hidden)return;
    if(this.next<ac.currentTime-.25)this.next=ac.currentTime+.064;
    const pace=60/136/4;
    while(this.next<ac.currentTime+.11){
       const delay=Math.max(0,this.next-ac.currentTime),i=this.beat%16,bar=Math.floor(this.beat/16);
       const note=(wave,n,d,v,l=0,b=.003,cut=0,echo=false)=>this.pulse(wave,Hz(n),Hz(n),d,v,delay,l,this.music,cut,b,echo);
       const fx=(t,a,b,d,v,pan=0)=>this.pulse(t,a,b,d,v,delay,pan,this.music);
       const root=[38,38,34,36,38,41,34,36][bar%8];
       if([0,6,8,11].includes(i)||i===14&&bar%2)fx('sine',142,39,.28,.76);
       if(i===4||i===12){fx('noise',4206,913,.238,.517);fx('triangle',302,104,.179,.32)}
       if(i%2===0||bar%4===3&&i>11)fx('noise',10000,6872,i%4===2?.157:.054,.16,i%4===0?-.24:.23);
       if([0,2,3,6,8,10,11,14].includes(i)){
          note('sawtooth',root+(i===3||i===11?12:0),.24,.24,0,.005,493);
          note('sine',root-12,.285,.35)
       }
       if(i===0)for(const k of [12,19,27])note('sawtooth',root+k,1.98,.117,k===19?.48:-.38,.131,960);
       if(bar%8>0&&i%2===0){
          const melody=[0,7,12,14,15,14,7,3];
          note('triangle',root+12+melody[(i/2+bar%2*2)%8],.31,.197,Math.sin(i)*.532,.009,2700,true)
       }
       this.beat++;this.next+=pace
    }
 }
}
