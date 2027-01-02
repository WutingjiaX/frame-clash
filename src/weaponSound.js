import {ZETA,MARK42,PT30,SIEGE,RAPTOR,HINU,CLERK,XFRAME,RANGER} from './content/roster.js';
import {SI,SF,RX0,WATARU} from './common.js';
import {beams,contact,deploy,hulls,modulesFX,sustained} from './weaponVoices.js';
import {Soundstage} from './soundstage.js';
import {decodeSamples} from './resources/samples.js';

// Offline and Node use the same conversion as the web asset worker.
// Web Audio buffers are context-owned, so only the copy runs here.
export function unpackBank(bank,ctx){
 const {table,samples}=bank.samples?bank:decodeSamples(bank),buffers={};
 for(const [name,[start,n]] of Object.entries(table)){
    const buffer=ctx.createBuffer(1,n,32000);
    buffer.getChannelData(0).set(samples.subarray(start,start+n));
    buffers[name]=buffer
 }
 return buffers
}

export class WeaponSound{
 constructor(ctx,out,packed){
    this.bank=unpackBank(packed,ctx);
    this.voices=new Set();this.last=new Map();this.serial=0;
    this.out=out;this.stage=out?new Soundstage(ctx,out,this.bank):null
 }
 stop(now){
    this.stage?.stop(now);
    for(const v of this.voices){
       v.gain.gain.cancelScheduledValues(now);
       v.gain.gain.setTargetAtTime(0,now,.006);
       v.source.stop(now+.03)
    }
    this.voices.clear();this.last.clear()
 }
 play(ctx,name,level,pitch,pan,delay=0,duration=0,bus=this.stage?.local||this.out,priority=1){
    if(level<.012)return;
    const now=ctx.currentTime;
    for(const v of this.voices)if(v.end<=now)this.voices.delete(v);
    if(this.voices.size>=28){
       let quiet;
       for(const v of this.voices)if(!quiet||v.score<quiet.score)quiet=v;
       if(level*priority<=quiet.score)return;
       quiet.gain.gain.cancelScheduledValues(now);
       quiet.gain.gain.setTargetAtTime(0,now,.004);quiet.source.stop(now+.016);this.voices.delete(quiet)
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain(),t=now+delay;
    source.buffer=this.bank[name];
    source.playbackRate.value=pitch;
    const len=Math.min(duration||Infinity,source.buffer.duration/pitch),end=t+len;
    // Staccato sources carry a short natural decay. Leave the sustained
    // plasma and the rising charge intact until their own release.
    const hold=duration&&!['charge','burn','discharge','roll','quake','rip'].includes(name) ? .34 : .73;
    gain.gain.value=level;
    gain.gain.setValueAtTime(level,t+len*hold);
    gain.gain.linearRampToValueAtTime(level*.21,t+len*(hold+(1-hold)*.63));
    gain.gain.linearRampToValueAtTime(0,end);
    source.connect(gain);
    if(ctx.createStereoPanner&&Math.abs(pan)>.01){
       const bal=ctx.createStereoPanner();bal.pan.value=Math.min(1,Math.max(-1,pan));
       gain.connect(bal).connect(bus)
    }else gain.connect(bus);
    const v={source,gain,level,end,score:level*priority};
    this.voices.add(v);source.onended=()=>this.voices.delete(v);
    source.start(t);source.stop(end+.002)
 }
 event(sound,e,sim,kind,volume,pan){
    const a=e.a,id=a?.id,k=e.kind,ctx=sound.ctx,now=ctx.currentTime;
    const own=a===sim.player,taken=e.b===sim.player;
    const local=own||taken,stage=this.stage;
    const source=e.from||e.pos||a?.p;
    const distance=source?.distanceTo&&sim.player?.p?source.distanceTo(sim.player.p):0;
    const impact=['blast','kill','nova','collapse','sunk','systemDown'].includes(kind);
    const remote=!local||impact&&distance>35;
    const blocked=remote&&distance>18&&sim.player.p.clone&&sim.coverHit?.(sim.player.p.clone().setY(sim.player.p.y+4),source)?.cover;
    const bus=remote?(sound.cabin||distance>48||blocked?stage?.far:stage?.world):stage?.local;
    const level=volume*(blocked?.48:1)*(remote&&sound.cabin?.64:1)*(own&&remote?.52+.48/(1+distance/52):1);
    const priority=taken?2.6:own?1.6:.6;
    if(local&&(kind==='damage'&&(!['node','gatling','salvo30','ult'].includes(k)||e.heavy)||kind==='beamStart'||kind==='auxShot'&&e.heavy))
       stage?.focus(now,e.heavy||kind==='beamStart');
    if(own&&stage&&sustained[id]&&
       (kind==='beamStart'&&(e.big||id===MARK42)||kind==='beam'&&['ult','unibeam','nucleus'].includes(k))){
       stage.beamKey=sustained[id];
       stage.beamUntil=Math.max(stage.beamUntil||0,now+(id===PT30?.4:e.duration||.19))
    }

    // Limit repeated effects per shooter. Simultaneous pellets and paired
    // barrels must not multiply loudness by the number of hit events.
    const gate=(key,interval)=>{
       const keyID=key+':'+(a?.key??0);
       if(this.last.size>256)for(const [id,t] of this.last)if(now-t>1)this.last.delete(id);
       if(now-(this.last.get(keyID)??-10)<interval)return false;
       this.last.set(keyID,now);return true
    };
    const variation=1+((this.serial++*7%13)-6)*.006;
    const hit=(name,g=1,rate=1,delay=0,len=0,offset=0)=>
       this.play(ctx,name,level*g,rate*variation,pan+offset,delay,len,bus,priority);
    // Short, close mechanical attacks stay anchored to the hull. Only the
    // upper layers follow the projectile or blade across the stereo field.
    const body=(name,g,rate,delay=0,len=0)=>
       this.play(ctx,name,level*g,rate*variation,local?pan*.19:pan,delay,len,bus,priority);
    const pair=([attack,tail],gain=1,rate=1,len=.5,lag=.026,side=0)=>{
       body(attack,.68*gain,rate,0,len);
       hit(tail,.51*gain,rate*1.14,lag,len,side)
    };
    const voice=e.over&&(e.voice||k)==='slash'?'overCut':e.voice||k;
    const touch=contact(id,voice);
    const hull=hulls[id]||'stock';
    const accent=(gain,len=.34)=>{
       pair(touch,gain,1,len,.014);
       if(typeof voice==='string'&&(voice.startsWith('aux')||beams[voice]||['chainBurst','ringPulse','blink','pursuit','artillery'].includes(voice)))hit(hull,gain*.37,1.32,.032,.126)
    };
    switch(kind){
     case 'rxCharge':
       hit('charge',.56,1.52,0,.16);hit('lockup',.32,1.22,0,.09);break;
     case 'shoot':
       if(id===ZETA){
          pair(e.heavy?(a.act?.z==='mega'?['quake','plasma']:['breach','round']):
            a.wr?(e.socket==='dorsal'?['whip','gauss']:['fin','pulse']):['splice','ion'],1,1.14,.41);
          hit('shimmer',.46,1.35,.034,.28);break
       }
       if(e.magnum||id===RX0&&!e.heavy){
          body('ram',.98,.76);body('quake',.86,.78,.024,1.25);
          hit('discharge',.94,.84,0,.74);hit('gauss',.74,.69,.013,.84);
          hit('arc',.53,1.17,.048,.39);hit('bolt',.38,.75,.185,.57);
          hit('shutter',.47,.91,.28,.21);break
       }
       if(a.st?.unicorn&&e.heavy){body('blast',.89,.93);hit('breach',.78,.86);break}
       if(id===WATARU)pair(a.awake?['blade','flux']:a.act?.dragon===2?['burn','pips']:['ion','arc'],1,1.17,.49);
       else if(id===SI){pair(['pulse','discharge'],.97,1.27,.41);hit('stock',.43,.86,.019,.23)}
       else if(id===SF){pair(['ion','pips'],.92,1.37,.38);hit('trace',.42,1.23,.03,.21,(a.gunSide||0)*.45)}
       else if(id===SIEGE){
          body('ram',.81,.89);hit('boom',.61,1.31,0,.86);hit('bolt',.4,1.03,.17,.26)
       }else if(id===RAPTOR){
          body('round',.85,1.12);hit('shards',.6,1.63,0,.42,(a.gunSide||0)*.21);
          hit('lockup',.46,1.54,.12,.29)
       }else if(id===HINU){
          body('stock',.42,1.17,0,.19);hit('arc',.62,1.04);hit('ion',.69,1.18,.008,.85);
          if(e.charged)hit('thruster',.44,1.3,.01)
       }else if(id===PT30){
          body('press',.56,1.14,0,.18);hit('photon',.82,1.23,0,.71);hit('trace',.33,.93,.014,.38)
       }else if(id===MARK42){
          body('pulse',.68,1.51);hit('rip',.48,1.8,.01,.32,(a.gunSide||0)*.29)
       }else if(id===CLERK){
          pair(['ratchet','pips'],.84,1.41,.24);hit('shutter',.45,1.22,.092)
       }else if(id===XFRAME)pair(['shutter','shimmer'],1,1.15,.34);
       else{
          body('beam',.71,1.12,0,.6);hit('trace',.63,1.41);hit('press',.32,1.24,.012,.21)
       }
       break;
     case 'shield':pair([hull,'lockup'],.69,1.31,.23);break;
     case 'reload':if(own)pair(deploy.reload[id]||deploy.reload[0],.68,1.57,.137,.132);break;
     case 'auxShot':
       if(e.heavy){body('ram',.89,.87);hit('boom',.72,1.11,0,.92);hit('jet',.61,1.39,.024,.56);hit('edge',.5,1.4,.055,.73)}
       else if(k==='vulcan')pair(['shutter','bolt'],.64,1.88,.089,.008,.23);
       else pair(['round','ratchet'],.71,1.23,.12,.013,-.21);
       break;
     case 'aux':{
       const kit=modulesFX[e.id],phase=e.stage;
       if(!kit||phase==='end')break;
       if(!gate('aux:'+e.id+phase,phase==='scrap'?.1:.043))break;
       const warm=phase==='prime',short=phase==='heal'||phase==='scrap'||phase==='arc';
       const gain=warm?.55:short?.5:e.id==='B'?.72:1;
       if(warm){
          hit(kit[1],.38,e.id==='C'?.76:1.6,0,e.id==='C'?.8:.16);
          hit(kit[0],.26,1.69,.017,.085)
       }else pair(kit,gain,short?1.6:e.id==='C'?.81:1,short?.21:e.id==='C'?1.42:.63);
       // The rack resonates through this chassis, even for passive modules.
       body(hull,.42*gain,1.24,.01,.173);
       const cue={prime:'servo',fire:'bolt',arc:'crack',drop:'lockup',jump:'whip',heal:'fin',
          burst:'boom',bounce:'shieldPop',scrap:'shards'}[phase];
       if(cue)hit(cue,gain*(phase==='burst'?.84:.36),1.16,.038,phase==='burst'?.96:.193);
       break
     }
     case 'sub':case 'ex':
       if(id===WATARU&&e.iceCharge)pair(['shimmer','turbine'],.79,1.33,.38);
       else if(id===WATARU&&e.iceWave!=null)pair(['shards','whip'],.84,1.07+e.iceWave*.14,.29);
       else if(id===WATARU&&a.awake&&!e.rail&&a.act?.dragon!==6)pair(kind==='ex'?['jet','clash']:['blade','arc'],1,1.28,.66);
       else if(id===WATARU&&e.rail)pair(a.awake?['clash','plate']:['shimmer','flux'],.92,.91,.87);
       else if(id===WATARU&&a.act?.dragon===6)pair(a.awake?['shear','turbine']:['arc','gauss'],1,.93,.77);
       else if(e.rail&&id===SI)pair(['splice','shear'],1.14,.91,.6);
       else if(e.rail&&id===SF)pair(['servo','gauss'],1,1.13,.32);
       else if(e.launcher){hit('breach',.62,1.38,0,.14);hit('turbine',.54,2.75,0,.208)}
       else if(id===HINU&&kind==='sub'){
          if(e.name==='星环屏障')pair(['flux','fin'],1.08,1,.84);
          else if(e.name==='双翼夹击')pair(['fin','whip'],.94,1.25,.44);
          else pair(deploy.sub[id],1,.92,.67)
       }else if(id===PT30&&kind==='sub'){
          pair(deploy.sub[id],1,1.21,.51,.018,-.45);hit('edge',.58,1.74,.083,.47,.45)
       }else if(id===SIEGE&&kind==='ex')pair(deploy.ex[id],.81,2.17,.73);
       else if(id===RAPTOR&&kind==='sub'){
          pair(deploy.sub[id],1,1.27,.59);
          for(let i=0;i<4;i++)hit('round',.46,1.54,i*.11,.113,i%2?.35:-.35)
       }else if(id===SIEGE&&kind==='sub'){
          pair(deploy.sub[id],1,.89,.91);
          hit('round',.72,.83);hit('breach',.45,.94,.15)
       }else if(id===HINU) {
          pair(deploy.ex[id],1,1.32,.58);
          hit('burn',.51,1.19,.09,.65,-.28)
       }else pair(deploy[kind][id]||deploy[kind][0],1,1.14,kind==='sub'?.49:.36);
       break;
     // These notifications accompany a beam or a shoot event in the same tick.
     case 'salute':case 'drone':break;
     case 'beam':
       if(id===SI&&k==='vulcan')pair(['round','ratchet'],.65,1.39,.12);
       else if(id===SF&&k==='vulcan')pair(['round','servo'],.68,1.74,.15);
       else if(k==='node'){
          if(gate('fin',.075)){
             hit('fin',.26,e.width>.25?.89:1.17,0,.224);
             hit('pulse',.31,e.width>.25?1.48:1.89,.004,.21);
             if(e.width>.25)hit('arc',.46,1.42,0,.41)
          }
       }else if(k==='charged'){
          body('ion',.94,.76,0,1.48);hit('arc',.87,.75);hit('rip',.45,1.04,0,.59)
       }else if(k==='shieldBeam'||k==='shield'){
          pair(beams.shieldBeam,1.31,.89,.89,.008,-.27);hit('lockup',.37,1.62,.113,.17)
       }else if(k==='gravity'||k==='overShot'){
          const twin=e.width>.6;
          if(gate(k+(twin?'pair':'single'),.058)){
             const side=twin?0:e.from&&a.p?Math.sign((e.from.x-a.p.x)*Math.cos(a.yaw)-(e.from.z-a.p.z)*Math.sin(a.yaw)):0;
             if(k==='overShot')pair(beams[k],1.12,1.38,.37,.012,.35*side);
             else{
                hit('gravity',twin?1.1:.81,twin?.81:1.17,0,twin?1.47:.67,.36*side);
                body('ram',.64,twin?.84:1.29,0,.32);
                hit(twin?'rail':'breach',.51,1.1,.023,twin?.94:.19,-.21*side)
             }
          }
       }else if(beams[k]&&gate('beam:'+k,.066)){
          const light=['dragoon','drone','legion','signature','orbitals'].includes(k);
          pair(beams[k],light?.59:k==='singularity'?.54:1,light?1.37:1,light?.26:.63);
          if(!['legion','drone','facts','singularity'].includes(k))hit(hull,.29,1.24,.014,.14)
       }
       break;
     case 'beamStart':
       if(id===SF){
          if(e.big){body('blast',.96,.81,0,1.8);pair(['horizon','discharge'],1.07,1.08,1.81)}
          else if(e.kind==='xiphias'){body('gauss',1.02,.92);hit('ram',.78,.91,.117,.49)}
          else if(e.kind==='calidus')pair(['burn','core'],1,.87,1.17);
          else pair(['photon','shimmer'],1.09,.94,.68)
       }else if(id===PT30){
          if(e.big){body('horizon',1.06,.94,0,1.76);hit('core',.67,1.52,0,.88);hit('blast',.6,.87,.042,1.08)}
          // The twin-rifle volley is already voiced at the barrels.
       }else if(id===SIEGE){
          pair(['gauss','round'],1.43,.93,1.62,.009);hit('rail',.72,1.12,.023,1.23)
       }else if(id===MARK42)pair(['shieldPop','cutter'],1.18,.72,.79,.019);
       else if(id===HINU){
          body('ram',.78,.85);hit('rip',.67,.86,0,1.44);hit('bolt',.55,.88,.008,.21);
          hit('rail',.37,.84,0,1.48);hit('discharge',.52,.86,.018,1.45)
       }else if(id===XFRAME)pair(['shutter','horizon'],1.2,1.25,.86);
       else{
          pair(['discharge','photon'],1.23,.88,1.05);body('press',.62,.83,0,.28)
       }
       break;
     case 'ult':
       if(id===HINU){hit('bolt',.56,.85);hit('turbine',.69,1.15,.15);hit('charge',.48,1.44,.32,1.32)}
       else if(id===PT30&&e.name===a.st.moves[5]&&e.name)pair(['shear','whistle'],1.12,.9,.59);
       else if(id===PT30){
          hit('burn',.47,1.65,0,.67);hit('sink',.73,1.53,0,1.13);
          for(let i=0;i<5;i++)hit('ratchet',.42,1.31,.041+i*.082,.12,i%2?-.3:.3)
       }else{
          pair(deploy.ult[id]||deploy.ult[0],1,id===RANGER?1.72:1,.87);
          if(id===CLERK)hit('shutter',.63,.73,.13)
       }
       break;
     case 'supplyImpact':body('plate',1.08,.91);hit('punch',.61,.92);break;
     case 'swing':{
       const fast=e.step%2?-1:1;
       if(id===WATARU&&a.awake){
          pair(e.over?['horizon','blade']:['clash','shear'],1,e.finish?.8:1.25,.6);break
       }
       if(id===SI){
          if(e.form==='cleave'){
             body('sink',.82,.76,0,.53);hit('horizon',.78,.78,.055,.56);
             hit('blade',.91,.91,.136,.42);break
          }
          if(e.form){
             pair(e.form==='wheel'?['splice','arc']:e.thrust?['jet','edge']:['blade','whip'],1.09,.81+.06*e.step,.51,0,fast*.57);
             body('press',.52,.86,.025,.29);break
          }
          const pairName=e.over?['horizon','blade']:e.thrust?(e.step?['arc','blade']:['jet','whip']):
             a.act?.spin?['splice','arc']:e.knife||a.act?.knife?[['shutter','shear'],['tear','whip'],['arc','blade'],['jet','edge']][e.step]:deploy.swing[SI];
          if(e.knife&&!e.step)hit('lockup',.78,1.38,0,.138);
          if(e.thrust&&e.step)body('burn',.67,.89,.024,.29);
          pair(pairName,e.finish?1.17:.99,e.finish?.94:1.51-e.step*.067,e.finish?.71:.38,.024,fast*.49);
          if(e.finish)hit('ram',.53,.87,.062,.46)
       }else if(e.over)pair(['horizon','shear'],1.12,1.55,.57,.034,fast*.48);
       else if(e.thrust)pair(id===MARK42?['burn','ram']:id===XFRAME?['shutter','edge']:['rail','whip'],1,1.61,.42,.024,.25);
       else if(id===HINU){
         const rate=e.finish?1.13:1.54;
         hit('edge',e.finish?.77:.62,rate*(fast>0?1.31:1.19),0,e.finish?.77:.46,fast*.43);
         hit('blade',.39,rate,0,.34,-fast*.27);
         hit('whip',.21,1.43,.027,.169,-fast*.36)
       }else{
          pair(deploy.swing[id]||deploy.swing[0],e.finish?1.19:1,e.finish?.99:id===RAPTOR?1.81:1.34,e.finish?.62:.38,.017,fast*.41);
          if(id===RAPTOR)hit('edge',.48,1.91,.084,.29,-fast*.45);
          if(e.finish)hit(hull,.47,.9,.045,.36)
       }
       break
     }
     case 'impact':
       if(gate('impact:'+voice,.074)){
          accent(k==='missile'?.77:.51,.32);
          if(k==='missile')body('boom',.43,1.53,0,.48)
       }
       break;
     case 'navalHit':
     case 'damage':{
       const blade=k==='slash'||k==='thrust',power=Math.min(1.16,Math.max(.29,e.power||.5));
       if(!blade&&!gate('armor:'+voice,.085))break;
       const rapid=['node','gatling','vulcan','ult','salvo30','legion','drone'].includes(k);
       accent(blade?.55:rapid?.32:.72,blade?.31:rapid?.15:.37);
       if(e.guard){
          body('lockup',.71,1.24);hit('clash',.68,1.13,0,.48);hit('shards',.44,1.35,.03,.58);break
       }
       if(taken){
          body('boom',(sound.cabin?.77:.49)*power,e.heavy?.67:.95,0,e.heavy?1.14:.51);
          if(sound.cabin)body('lockup',.54,.72,.042,.42)
       }
       if(blade&&e.form==='cleave'&&!e.guard){
          body('quake',1.24,.72,0,1.51);hit('breach',1.04,.94,.005,.7);
          hit('shear',.92,.68,.065,.92);body('boom',1.19,.67,.143,1.15);
          hit('shards',.78,.79,.2,.95);break
       }
       if(blade&&e.knife){
          const n=e.stage;
          body(n===3?'ram':'plate',[.69,.93,.83,1.14][n],[1.27,.78,1.12,.74][n],0,n===3?.52:.264);
          hit(['clash','breach','shear','breach'][n],.83,[1.67,1.15,1.34,.85][n],.015,.31);
          hit(['tear','shards','clash','shards'][n],.61,[1.58,1.16,1.28,.91][n],.055,.35,n%2?.42:-.41);
          break
       }
       if(blade){
          const heavy=e.finish||e.heavy,backhand=e.stage%2;
          const ram=id===SIEGE||id===MARK42||k==='thrust';
          body(heavy?'ram':backhand?'plate':'press',heavy?1.18:.98,heavy?.97:ram?.89:backhand?1.2:1.13,0,heavy?.62:.294);
          body('boom',heavy?.84:.51,heavy?.74:1.18,.009,heavy?1.26:.56);
          hit('shear',ram?.26:heavy?.86:.59,heavy?.89:backhand?1.48:1.25,.013,heavy?1:.45,(e.sweep||0)*.24);
          if(heavy)hit('shards',.62,.89,.128,1.22);
          hit(ram?'breach':backhand?'tear':'clash',heavy?.64:.54,heavy?.92:1.19,.01,heavy?.61:.314);
          hit(heavy?'punch':backhand?'crack':'tear',heavy?.61:.38,1.28,e.pause||.04,heavy?.59:.235,(e.sweep||0)*.27)
       }else{
          body(taken?'plate':rapid?'bolt':'press',(taken?.78:rapid?.39:.6)*power,e.heavy?.94:1.33,0,rapid?.132:.23);
          hit(taken?'punch':'crack',(taken?.57:.43)*power,e.heavy?.88:1.29,0,e.heavy?.46:.175);
          if(e.heavy||k==='wheel')hit('tear',.55,1.14,.014,.35)
       }
       if(e.broken)hit('debris',.37,1.2,.038);
       break
     }
     case 'beamClash':
       if(gate(kind,.065)){
          if(e.instant){hit('arc',.47,1.61,0,.14);body('bolt',.47,1.28)}
          else{
             body('lockup',.83,.72,0,.4);
             hit('flux',.58,.71,.015,.39,-.31);
             hit('arc',.46,.98,.112,.26,.35)
          }
       }
       break;
     case 'beamBreak':
       body(e.winner?'breach':'boom',.88,e.winner?.87:1.23,0,.49);
       hit('discharge',.56,1.12,.013,.38);break;
     case 'unbind':
       body(e.winner?'breach':'bolt',.74,e.heavy?.77:1.04);
       hit('shear',.58,1.18,.01,.27);hit('shards',.37,1.08,.036,.33);break;
     case 'intercept':case 'clash':case 'parry':case 'break':
       if(gate(kind+':'+voice,.09)){
          if(kind==='clash'&&e.heavy){
             body('lockup',.76,.77,0,.34);hit('jet',.45,.82,.054,.28);
             hit('shear',.36,.69,.093,.24,-.21);hit('tear',.43,.91,.21,.13,.24)
          }
          if(voice)accent(.56,.26);
          hit({intercept:'fin',clash:'tear',parry:'arc',break:'shards'}[kind],.55,1.21,.03,.35);
          body('bolt',.75,.86);hit('clash',kind==='intercept'?.45:.83,kind==='parry'?.93:1.18);hit('trace',.21,1.26,.024)}
       break;
     case 'slice':pair(contact(id,e.over?'overCut':e.thrust?'thrust':'slash'),.51);hit('tear',.7,1);hit('clash',.43,.75,.035);break;
     case 'broadside':
       if(gate('naval',.14)){hit(e.assist?'discharge':'gauss',.61,.94);hit('boom',1,.77);hit('rail',.79,.84,.026,1)}
       break;
     case 'fleetKill':
       if(gate('wreck',.09))hit(e.ship?'quake':'boom',e.ship?1.17:.69,e.ship?.88:1.49);
       break;
     case 'fracture':
       hit('shear',.77,.81);hit('shards',.79,1.08,.076);break;
     case 'blast':case 'nova':case 'kill':case 'collapse':case 'sunk':case 'systemDown':
       if(gate('explosion:'+kind+':'+voice,kind==='blast'?.076:.035)){
          if(kind==='blast'||kind==='kill'||e.voice)accent(kind==='blast'?1.04:.64,.87);
          if(kind==='nova')hit('plasma',.79,.71,.03,1.19);
          if(kind==='sunk')hit('shear',.81,.72,.061);
          if(kind==='systemDown')hit('splice',.69,1.1,.039);
          if(kind==='collapse')hit('plate',.74,.69,.068);
          const big=kind!=='blast'||k==='collapse';
          hit(big?'quake':'boom',big?.91:.79,big?1.12:1.25,0,big?2.62:1.23);
          body('blast',big?.53:.43,big?.87:1.32,0,big?1.73:.72);
          hit('debris',.33,1.17,.14)
       }
       break;
     case 'brake':
       hit('edge',.32,1.54,0,.42);break;
     case 'evade':case 'cross':case 'pursue':
       hit('whip',.63,kind==='evade'?.78:1.2);break;
     case 'dash':case 'launch':case 'rush':
       if(gate('jets',.1)){body('ratchet',.47,1.48,0,.11);hit('thruster',.53,1.21,0,.39);hit('jet',.51,1.51,.015,.43)}
       break;
     case 'landing':
       body('boom',Math.min(.87,.36+.026*Math.abs(e.speed||0)),.91,0,.76);
       hit('lockup',.46,.83,.055,.48);break;
     case 'pressureWave':hit('punch',.4,1.21,0,.39);break;
     case 'awaken':
       if(id===SI){hit('servo',.58,.91,.075,.28);hit('splice',.89,.76,.337,.38);hit('lockup',.7,1.15,.398,.22)}
       hit('core',.56,1.66,0,.62);hit('whip',.39,1.07,.063);return false;
     default:return false
    }
    return true
 }
}
