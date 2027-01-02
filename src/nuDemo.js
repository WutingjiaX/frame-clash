import {actionFor,chords} from './bindings.js';
import {commandArray} from './axiom.js';
import {TRAINING} from './content/modes.js';
import {SIEGE,HINU} from './content/roster.js';
import {V,lerp,smoothstep,units} from './common.js';
import {Battle} from './battle.js';
import {boxHit,centerOf} from './simulation/rules.js';
import {Terrain} from './terrain.js';
import {FX} from './effects.js';
import {icon,escapeHTML as esc} from './icons.js';
import {showcase} from './showcase.js';

const step=1/120;
const button=(id,html,title='')=>`<button type="button" data-act="nuDemo:${id}" ${title?'title="'+title+'" aria-label="'+title+'"':''}>${html}</button>`;

export class WeaponDemo{
 constructor(app,take=0){
   const slot=this.slot=app.cfg.slot,unit=units[slot];
   const takes=this.takes=showcase(slot).map(t=>({...t,hint:app.input.bindings.prompt(t.hint||'')}));
   this.app=app;this.rate=.75;this.paused=false;
   app.input.clear();app.ui.close();app.audio.stop();app.releaseBattle();
   app.screen='demo';app.camera.clearViewOffset();
   document.getElementById('backdrop').hidden=true;
   app.land=new Terrain(app.renderer,2);app.setShadows(app.land);
   const el=app.ui.main;
   el.className=unit.zeta||unit.dragon||unit.unicorn?'nu-demo dragon-demo':unit.sword?'nu-demo impulse-demo':'nu-demo';
   el.innerHTML=`<header>
     <div><small>${unit.code}　 /　 ${esc(unit.en)}</small><h2>${esc(app.ui.name(slot))} <span>实机演示</span></h2></div>
     ${button('exit',icon('left')+'返回机库 <kbd>Esc</kbd>')}
   </header>
   <footer><div class="nu-tools">
     ${button('pause',icon('pause'),'暂停 / 继续　空格')}
     ${button('rate','0.75×','切换播放速度')}
     ${button('reset',icon('rotate'),'重置视角')}
     <span>拖动旋转　·　滚轮缩放　·　← → 切换招式</span><strong></strong>
   </div>
   <nav class="${takes.length>7?'many-takes':''}" aria-label="演示片段" style="--takes:${takes.length}">${takes.map(({name,key,variant},i)=>
     button(i,`<i>${(variant?variant+' ':'')+app.input.bindings.prompt(key)}</i><span>${(unit.sf||unit.sword)?esc(name).replace(' ',' <br>'):esc(name)}</span>`,(i+1)+' · '+esc(name)+' '+variant+' '+app.input.bindings.prompt(key))).join('')}</nav>
   </footer>`;
   this.buttons=[...el.querySelectorAll('nav button')];
   this.tools=el.querySelector('.nu-tools');
   app.audio.start(2,false);
   this.select(takes[take]?take:0)
 }
 select(i){
   const app=this.app,take=this.takes[i];
   if(!take)return;
   app.portraits.clear();app.hud.clear();
   document.getElementById('hud').hidden=false;
   this.index=i;this.tick=0;this.acc=0;
   this.buttons.forEach((b,j)=>{
      b.setAttribute('aria-pressed',j===i);b.style.setProperty('--played',0)
   });
   this.hint=this.tools.querySelector('strong');this.hint.textContent=take.hint;
   this.control('reset');
   app.fx?.destroy();app.optics.velocity=app.optics.shock=0;
   const sim=app.sim=new Battle({mode:TRAINING,slot:this.slot,enemy:take.jack?HINU:this.slot===SIEGE||['blade','knife','pursuit','scissor','pole','cleave','sunset'].includes(take.camera)?0:1,map:2},93);
   sim.cd=0;
   if(sim.player.st.dragon&&take.key==='L'&&!take.variant)sim.player.hp-=750;
   if(this.slot===HINU&&i===0)sim.player.p.x=sim.player.target.p.x=15;
   sim.player.target.p.z=sim.player.p.z+take.range;
   this.opponent=sim.player.target;
   if(take.initialHP)sim.player.target.hp=take.initialHP;
   app.fx=new FX(app.land,{[this.slot]:app.models[this.slot]});
   this.fresh=true;this.resume(true)
 }
 resume(play){
   if(this.paused===play){if(play)this.app.audio.start();else this.app.audio.stop()}
   this.paused=!play;
   const pause=this.tools.children[0];
   pause.innerHTML=icon(play?'pause':'play');
   pause.setAttribute('aria-pressed',this.paused)
 }
 control(v){
   if(v==='exit')this.app.home();
   else if(v==='pause')this.resume(this.paused);
   else if(v==='reset')Object.assign(this.app.orbit,{yaw:0,pitch:0,zoom:1});
   else if(v==='rate'){
     const rates=[.25,.5,.75,1];
     this.rate=rates[(rates.indexOf(this.rate)+1)%rates.length];
     this.tools.children[1].textContent=this.rate+'×'
   }else if(/^\d+$/.test(v))this.select(Number(v))
 }
 key(code){
   if(code==='Escape')this.control('exit');
   else if(code==='Space')this.control('pause');
   else{
      const n=this.takes.length;
      if(code==='ArrowLeft'||code==='ArrowRight')this.select((this.index+n+(code==='ArrowLeft'?-1:1))%n);
      else if(/^Digit[0-9]$/.test(code)&&(Number(code.at(-1))||10)<=n)this.select((Number(code.at(-1))||10)-1);
      else{
         const {hold,bindings}=this.app.input,action=bindings.action(code);
         if(!action)return false;
         const combo=Object.keys(chords).find(k=>chords[k][1]===action&&hold[chords[k][0]]);
         const index=this.takes.findIndex(t=>actionFor(t.key)===(combo||action));
         if(index<0)return false;
         this.select(index)
      }
   }
   return true
 }
 shot(){
    const {camera:c,orbit:o,sim:s}=this.app,a=s.player;
    const t=this.tick*step;
    // Follow the actor through hitstop and recoil. Slide to a wider two-shot
    // only when the distant target becomes the focus of the action.
    const focus=V().copy(a.p);
    let az=0,d=23,h=4.4,tilt=.11,mix=0;
    const take=this.takes[this.index],lens=take.camera;
    switch(lens){
      case 'beam':
      case 'growth':
      case 'burst':{
        const burst=lens==='burst',w=smoothstep(t,.21,burst?1.65:.98);
        az=-.87-1.48*w-.31*smoothstep(t,1.85,4.16);
        d=(burst?33:25)+(burst?22:19)*w;mix=.36*w;h=5.35;
        tilt=.065+.193*w;break
      }
      case 'rain':{
        const w=smoothstep(t,.24,1.46);
        az=-1.63-.94*w;tilt=.17+.39*w;d=27+27*w;mix=.63*w;h=5.5;break
      }
      case 'flank':{
        const w=smoothstep(t,.28,1.15);
        az=-1.45-.73*w;tilt=.63-.46*w;d=48-19*w;mix=.52-.2*w;break
      }
      case 'rifle':{
        const w=this.slot===HINU?smoothstep(t,.47,1.56):smoothstep(t,.075,.77);
        az=-.61-1.85*w+a.yaw;d=22+5*w;tilt=-.064+.197*w;mix=.15*w;
        break
      }
      case 'pursuit':{
        // Keep both pilots in frame through the full approach, then
        // track the midpoint vertically until the juggle comes down.
        const close=smoothstep(t,.42,1.07),end=smoothstep(t,4,4.74);
        mix=.49;h=4.26;az=-2.32+.34*close+.75*smoothstep(t,.58,3.98);
        d=81-58*close+13*end;tilt=.46-.37*close+.18*end;break
      }
      case 'knife':{
        const w=smoothstep(t,.24,1.68);
        az=-1.01-.87*w;d=25-9*smoothstep(t,.43,.81)+1.6*w;h=4.91;mix=.43;tilt=.105+.17*w;break
      }
      case 'scissor':{
        const w=smoothstep(t,.47,.9);
        az=-2.22+1.19*smoothstep(t,.32,1.89);d=56-34*w+4*smoothstep(t,1.02,1.55);
        h=4.54+.8*w;mix=.38;tilt=.23-.31*w;break
      }
      case 'pole':
      case 'sunset':
      case 'cleave':{
        const chain=lens==='sunset',plain=lens==='cleave';
        const u=smoothstep(t,chain?.82:.54,chain?1.55:1.15);
        const time=t-(chain?3.48:take.liftAt??1.54);
        const raise=lens==='pole'?0:smoothstep(time,-.05,.29)*(1-smoothstep(time,.62,1.03));
        const after=lens==='pole'?0:smoothstep(time,.65,1.07);
        az=-.32-1.25*u-.43*smoothstep(t,1.32,3.85)-.73*after;
        d=(plain?35:28)+4*u+raise*6-6*after;
        mix=.35*u+.58*after;tilt=.083+.18*u-.32*raise+.26*after;
        if(plain){
           // Start over the shoulder so the player can see the gap close.
           const chase=1-smoothstep(time,-.93,-.38);
           az=lerp(az,-2.84,chase);tilt=lerp(tilt,.19,chase);
           mix=lerp(mix,.16,chase)
        }
        h=4.59+2.4*raise;break
      }
      case 'blade':
        az=-1.87+.79*smoothstep(t,.12,2.2);
        d=26+6*smoothstep(t,1.23,2.1);tilt=.221-.275*smoothstep(t,.3,1.74);
        mix=.39;break;
      case 'swarm':{
        const w=smoothstep(t,.36,1.47);
        az=2.78-.49*w;d=25+19*smoothstep(t,.29,1.11);
        mix=.63*smoothstep(t,.38,1.21);tilt=.059+.18*w;h=4.7;break
      }
      case 'shield':
        az=-1.16+1.78*smoothstep(t,0,3.1);d=25+12*smoothstep(t,.17,.95)-10*smoothstep(t,2.48,3.1);
        tilt=.13;h=4.5;break;
      case 'launcher':{
        // Stay on the right shoulder for the full lift. Follow the shell
        // downrange only once the sleeve has extended and the round is away.
        const lift=smoothstep(t,.12,.83),w=smoothstep(t,.79,1.45);
        az=-1.95+.55*lift-1.01*w;d=21-3*lift+23*w;
        h=5.46+.63*lift-1.52*w;mix=.39*w;tilt=.185-.084*lift+.139*w;break
      }
      case 'print':{
        // Complete the orbit just before ignition. Let the end of the
        // barrel and the contact shower stay in view during knockback.
        const w=smoothstep(t,1.32,2.12),exit=smoothstep(t,2.67,3.61);
        az=1.01+.33*smoothstep(t,0,1.36)+.97*w+.15*exit;
        d=33-4.5*smoothstep(t,1.18,1.64)+12*w+2*exit;
        focus.z+=7.5*(1-w);
        h=6.1-1.4*smoothstep(t,.66,1.42)+.16*w;tilt=.036+.121*w;mix=.278*w;break
      }
    }
    if(a.st.dragon){
       const at=t-(take.variant?195:56)/120;
       if(take.key==='O'){
          const pull=smoothstep(at,.01,.95),hit=smoothstep(at,1.67,1.92);
          d=34+32*pull-24*hit;h=5.38+5.47*pull-6.47*hit;tilt=.035+.16*hit;
          mix=.51*hit;az=.48+.58*pull+1.06*smoothstep(at,1.29,1.85)
       }else{
          // Keep the chest emitter and the exit side of the stroke in shot.
          const sweep=smoothstep(at,-.1,.75);
          d=take.variant?38:31;h=5.44;mix=0;tilt=.09;
          az=-.57-.55*sweep;
          if(lens==='hail'){
             const spread=smoothstep(at,.17,.86);
             az=-.53-1.94*spread;tilt=.045+.48*spread;
             d=26+29*spread;mix=.41*spread;h=5.1
          }
          if(take.key==='M/G'&&!take.variant){
             const fall=1-smoothstep(at,.01,.31);
             d+=19*fall;h+=6*fall
          }
          if(take.key==='L'){az=.51+.45*sweep;h=6.26}
          if(take.key==='M/G'||take.key==='J'||take.key==='U'){
             mix=.21*sweep;d+=7*sweep;az=-.84-.78*sweep
          }
          if(take.key==='K'||take.key==='I'){
             mix=.24;az=-.81-.61*sweep;tilt=.23;
             if(take.key==='K')az=-.83-.62*smoothstep(at,.42,1.36)
          }
          if(take.variant&&at<0){
             const reveal=1-smoothstep(at,-.63,0);
             h+=6*reveal;d+=19*reveal
          }
       }
    }
    if(a.st.zeta){
       const at=t-(take.variant||take.key==='O'?166:44)*step;
       const wide=take.key==='O'&&!take.variant;
       const rotate=smoothstep(at,-.32,1.26);
       d=wide?40:take.key==='K'?26:take.key==='I'?32:24;
       h=wide?8:4.6;
       mix=wide?.14:take.key==='K'?.21:.07;
       az=-.94-.91*rotate;tilt=take.variant?.34:.1
    }
    if(a.st.unicorn){
       // Frame the actual firing side. Start with a view of the wrist and
       // widen after ignition so the projectile can leave the shot.
       const at=t-(take.variant?164:44)*step;
       const pull=smoothstep(at,.2,1.18);
       if(take.key==='J'||take.key==='M/G'||(take.key==='L'&&!take.variant)||take.key==='U'&&!take.variant){
          const head=take.key==='M/G';
          az=(take.key==='U'?1:-1)*((head?.58:1.09)+.86*pull);
          h=head?7.65:6.03;tilt=.072+.1*pull;
          d=(head?12.5:19)+16*pull;mix=.24*pull;
       }else if(take.key==='O'){
          const wide=take.variant?smoothstep(at,.08,.5)*(1-smoothstep(at,.86,1.39)):0;
          const finish=take.variant?smoothstep(at,2.59,3.25):0;
          az=-.83-1.32*smoothstep(at,.36,2.42)+.88*finish;
          d=26+15*wide+6*finish;h=5.36;mix=.27*pull;tilt=.09+.18*wide;
       }else if(take.key==='I'&&!take.variant){
          az=.81+.91*pull;h=4.15;mix=.32;d=26;tilt=.16;
       }else if(take.key==='K'||take.key==='L'||take.key==='I'){
          const twin=take.key==='L';
          az=twin ? -1.19-.62*pull : -1.36-.65*pull;
          h=4.34;d=twin?27:29;tilt=twin?.47-.23*pull:.13-.17*pull;mix=.3;
       }
       if(take.key==='L'&&!take.variant){
          az=-.21-1.54*smoothstep(at,.285,1.16);
          d=20+15*pull;h=5.64;tilt=.05-.145*pull;
       }
    }
    // Limit the pan at the end of a launcher hit. A long knockback
    // must not pull the firing pilot out of the shot.
    const reach=lens==='pursuit'?Infinity:lens==='rain'?21:lens==='swarm'||lens==='burst'||lens==='flank'?15:11;
    focus.lerp(this.opponent.p,Math.min(mix,reach/Math.max(1,a.p.distanceTo(this.opponent.p))));
    focus.y+=h+1.45*(1-o.zoom);
    az+=o.yaw;tilt+=o.pitch;
    d*=o.zoom*Math.max(1,1.55/c.aspect);
    c.position.set(Math.sin(az)*Math.cos(tilt)*d,Math.sin(tilt)*d,Math.cos(az)*Math.cos(tilt)*d).add(focus);
    c.position.y=Math.max(1.15,c.position.y);
    c.lookAt(focus);c.fov=34;c.updateProjectionMatrix();c.updateMatrixWorld()
 }
 frame(dt){
    const takes=this.takes;
    if(this.tick>=takes[this.index].frames&&!this.paused)this.select((this.index+1)%takes.length);
    const app=this.app,sim=app.sim,take=takes[this.index],a=sim.player;
    const before=this.tick,prior=sim.t;
    if(!this.paused){
       this.acc+=Math.min(.1,dt)*this.rate;
       while(this.acc>=step&&this.tick<take.frames){
          const n=this.tick++;
          if(take.camera==='shield'&&(!a.st.dragon||take.variant&&n>197)&&n>=80&&n<270&&n%48===32)sim.shoot(a.target,a,take.range,a.target.st);
          if(take.jack&&n===124)commandArray(sim,this.opponent,{sub:true},step);
          sim.step(step,take.input(n));this.acc-=step;
          for(const e of sim.drain()){
             app.portraits.event(app,e);
             app.fx.event(e);
             if(this.rate>=.75)app.audio.event(e,sim)
          }
       }
    }
    this.shot();
    const dtSim=sim.t-prior,elapsed=(this.tick-before)*step;
    if(this.fresh||elapsed>0){
       app.fx.update(sim,app.camera,lerp(dtSim,elapsed,.44),undefined,dtSim);
       if(['pursuit','sunset','pole','cleave'].includes(take.camera)&&(this.fresh||this.count!==sim.combo)){
          this.count=sim.combo;this.hint.textContent=take.hint+'　·　'+this.count+' HIT'
       }
       this.fresh=false;
       if(take.camera==='growth'&&a.desk.level&&this.hint.textContent===take.hint)this.hint.textContent=take.name+'　全队耐久 +120';
       this.buttons[this.index].style.setProperty('--played',this.tick/take.frames)
    }
    const target=centerOf(a,4),other=take.camera==='pursuit'&&centerOf(this.opponent,4);
    for(const c of sim.cover){
       app.land.objects[c.id].visible=c.alive&&boxHit(app.camera.position,target,c,3.45)>=1&&
          (!other||boxHit(app.camera.position,other,c,3.45)>=1)
    }
    app.land.update(app.camera,a.p,this.tick*step);
    app.renderBattle(elapsed);
    app.hud.clear();app.portraits.draw(app.hud,elapsed)
 }
}
