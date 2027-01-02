import {HINU} from './content/roster.js';
import {Xbox} from './gamepad.js';
import {buildPad} from './touch.js';
import {clamp,units} from './common.js';
import {Bindings} from './bindings.js';
const handled=['F2','Backquote','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Tab','Enter','Escape','NumpadEnter'];
export class Controls{
 constructor(app){
   this.app=app;this.bindings=new Bindings();this.heldCodes=new Map();this.hold={};this.pulse={};this.lastDown={};this.padOld={};this.pad={};this.xbox=new Xbox();
   this.look={x:0,y:0};this.stickView={x:0,y:0};this.headDrag=null;this.pointer=null;
   this.usingPad=false;this.touch=false;this.touchHold={};this.drag=null;this.ax=0;this.az=0;this.touchBindings=new Map();
   this.touch=!!(navigator.maxTouchPoints&&matchMedia('(pointer:coarse)').matches);
   const game=()=>app.screen==='battle'&&!app.ui?.modal;
   const key=(e,on)=>{
     const code=e.code||e.key;
     if(!on)this.releaseCode(code);
     if(app.ui.modal==='draft'){
       if(on&&!e.metaKey&&!e.ctrlKey&&/^(Digit[1-5]|ArrowLeft|ArrowRight|Space|Escape|Enter|NumpadEnter)$/.test(code)){
          e.preventDefault();if(!e.repeat)app.ui.draftKey?.(code)
       }
       return
     }
     if(app.ui.modal==='bindings'||app.ui.modal==='padmap'){
       if(this.capture&&on){
          e.preventDefault();if(!e.repeat&&!e.isComposing)this.capture(code)
       }else if(on&&code==='Escape'){e.preventDefault();app.escape()}
       return
     }
     if(e.isComposing||e.metaKey)return;
     const name=['Enter','NumpadEnter'].includes(code)?'skip':this.bindings.action(code);
     if(on&&e.ctrlKey&&!code.startsWith('Control')){
        // A remapped Ctrl may be held for movement or a chord. Keep browser
        // shortcuts outside combat and the original sword awakening overlap.
        if(!game()||app.finale||app.sim?.watching||e.altKey)return;
        const ctrl=this.heldCodes.get('ControlLeft')||this.heldCodes.get('ControlRight');
        if(!ctrl)return;
        if(ctrl==='awaken'){
          const a=app.sim?.player;
          if(!a?.st.sword||!(a.awake||this.pulse.awaken&&a.resolve>=100)||
             !['sub','ex','melee','rail','ult'].includes(name))return
        }
        e.preventDefault()
     }
     if(e.code==='AltLeft'||e.code==='AltRight'){
        if(!on&&this.headDrag?.alt)this.centerHead();
        else if(game()&&app.cockpit.active&&!e.repeat){
           if(on)this.headDrag={alt:true,start:this.pointer};
           e.preventDefault()
        }
        return
     }
     if(on&&e.altKey&&!this.headDrag?.alt)return;
     if((app.ui.modal==='online'||app.ui.modal==='pilot')&&e.key!=='Escape')return;
     if(e.target?.closest?.('[data-act="pilot"],[data-act="pilot:login"],[data-pt="retry"]')&&['Enter',' '].includes(e.key))return;
     if(e.target instanceof HTMLInputElement&&e.target.type==='text'&&e.key!=='Escape')return;
     if(!on)return
     if(e.repeat){if((name||handled.includes(code))&&game())e.preventDefault();return}
     this.usingPad=false;app.audio.unlock();
     if(app.screen==='demo'){
        if(name==='block'||name==='assist')this.pressCode(code,name);
        if(app.demo.key(code))e.preventDefault();
        return
     }
     if(game()&&app.finale&&name==='skip'){e.preventDefault();app.finale.skip=true;return}
     if(code==='Escape'||code==='KeyP'&&game()){e.preventDefault();app.escape();return}
     if(app.ui.modal==='campaign'){
        if(code==='KeyQ'||code==='KeyE'){e.preventDefault();app.board.changeChapter(code==='KeyQ'?-1:1)}
        else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code)){
           e.preventDefault();
           if(code==='ArrowUp'||code==='ArrowDown')app.board.move(code==='ArrowUp'?-1:1);
           else app.board.action('slot',code==='ArrowLeft'?-1:1)
        }else if(name==='skip'&&!e.target?.closest?.('.op-panel button')){e.preventDefault();app.command('op','launch')}
        return
     }
     if(app.ui.modal==='watch'||app.ui.modal==='match')return;
     if(app.ui.modal==='outfit'){
       if(on&&/^Digit[7-9]$/.test(code)){e.preventDefault();app.command('mx','slot',+code.at(-1)-7)}
       return
     }
     if(game()&&(app.sim?.watching?(code==='F2'||code==='Backquote'):name==='view')){
        e.preventDefault();app.command('cockpit');return
     }
     if(game()&&code==='Backslash'&&app.sim?.training&&!app.sim.watching&&!app.sim.cfg.driveTest&&!app.loadout.trial){
        e.preventDefault();app.testDrive(app.sim.player.id,app.sim.cfg.map);return
     }
     if(game()&&app.sim?.cfg.driveTest&&['BracketLeft','BracketRight','Backslash','Digit0'].includes(code)){
        e.preventDefault();
        const {slot,map}=app.sim.cfg;
        const dir=code==='BracketRight'?1:code==='BracketLeft'?-1:0;
        app.testDrive((slot+dir+units.length)%units.length,code==='Backslash'?(map===3?0:3):map);return
     }
     if(app.sim?.watching){
        if(app.ui.modal==='pause'&&code==='Space'){e.preventDefault();app.command('resume');return}
        if(game()&&['Tab','Digit0','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Space','Enter'].includes(code)){
           e.preventDefault();
           if(code==='Space')app.command('pause');
           else if(code==='Enter')app.sim.cd=0;
           else app.command('camera',code==='Tab'?'next':code==='Digit0'?'wide':+code.at(-1)-1);
           return
        }
     }
     if(code==='F3'){e.preventDefault();app.command('audio');return}
     if(code==='KeyH'&&!app.ui.modal&&!app.sim?.watching){app.command('help');return}
     if(app.ui.modal){
       if(code==='Enter'&&document.activeElement?.tagName!=='BUTTON'){
          e.preventDefault();if(app.ui.modal==='pause')app.command('resume');
          else if(app.ui.modal==='model'&&app.draft)app.command('saveModel');
          else if(app.ui.modal!=='model')app.command('close')
       }
       return
     }
     if(!game()){
        if(code==='Enter'||code==='NumpadEnter'){e.preventDefault();app.command(app.screen==='home'?'start':app.sim?.mission&&!app.sim.watching?'advance':'restart')}
        if(app.screen==='home'){
           if(code==='KeyB')app.command('outfit');
           if(code==='ArrowUp'||code==='ArrowDown')app.ui.selectRow(code==='ArrowUp'?-1:1);
           if(code==='ArrowLeft'||code==='KeyA')app.command('slot',(app.cfg.slot+units.length-1)%units.length);
           if(code==='ArrowRight'||code==='KeyD')app.command('slot',(app.cfg.slot+1)%units.length);
           if(/^Digit[1-9]$/.test(code)&&+code.at(-1)<=units.length)app.command('slot',+code.at(-1)-1)
        }
        return
     }
     if(!name||app.sim?.watching)return;e.preventDefault();
     this.pressCode(code,name);this.pulse[name]=1;
     if(name.endsWith('Key')){
       const t=performance.now();if(t-this.lastDown[name]<236)this.pulse.dash=1;this.lastDown[name]=t
     }
   };
   window.addEventListener('keydown',e=>key(e,true));window.addEventListener('keyup',e=>key(e,false));
   document.addEventListener('contextmenu',e=>{if(e.target.tagName!=='INPUT')e.preventDefault()});
   window.addEventListener('pointerdown',e=>{
     app.audio.unlock();
     if(e.target.closest('button,input,select,.mx-bench,.mx-viewport,.mx-trial,.panel,.scrim,.stick-zone'))return;
     if(app.screen==='demo'||app.screen==='home'&&(!app.ui.modal||app.ui.modal==='model'||app.ui.modal==='outfit')){
       if(e.button===0)this.drag={x:e.clientX,y:e.clientY,id:e.pointerId};return
     }
     if(!game()||e.pointerType==='touch')return;
     if(app.cockpit.active&&e.button===1&&this.bindings.action('Mouse1')==='lock'){
        this.usingPad=false;
        this.headDrag={id:e.pointerId,start:{x:e.clientX,y:e.clientY},moved:false};
        e.target.setPointerCapture?.(e.pointerId);e.preventDefault()
     }
   });
   // Pointer events only report the first mouse press and the final
   // release. Track mouse buttons separately for simultaneous bindings.
   window.addEventListener('mousedown',e=>{
     if(!game()||app.sim?.watching||e.sourceCapabilities?.firesTouchEvents||
        e.target.closest('button,input,select,.panel,.scrim,.stick-zone'))return;
     const code='Mouse'+e.button,k=this.bindings.action(code);
     if(!k||e.button===1&&this.headDrag)return;
     this.usingPad=false;e.preventDefault();
     if(k==='view'){app.command('cockpit');return}
     this.pressCode(code,k);this.pulse[k]=1
   });
   window.addEventListener('mouseup',e=>this.releaseCode('Mouse'+e.button));
   window.addEventListener('pointermove',e=>{
     this.pointer={x:e.clientX,y:e.clientY};
     const look=this.headDrag;
     if(look&&(look.alt||look.id===e.pointerId)&&app.cockpit.active&&game()){
        look.start??=this.pointer;
        const dx=e.clientX-look.start.x,dy=e.clientY-look.start.y;
        if(look.moved||Math.hypot(dx,dy)>4){
           look.moved=true;
           this.look.x=clamp(-dx/(innerWidth*.445),-1,1);
           this.look.y=clamp(-dy/(innerHeight*.407),-1,1)
        }
        return
     }
     if(!this.drag||this.drag.id!==e.pointerId)return;
     app.orbit.yaw+=(e.clientX-this.drag.x)*.01;
     const study=app.ui.modal==='model'&&app.ui.workSection==='detail';
     app.orbit.pitch=clamp(app.orbit.pitch+(e.clientY-this.drag.y)*.009,study?-1.56:-.21,study?1.56:.701);
     this.drag.x=e.clientX;this.drag.y=e.clientY
   });
   const up=e=>{
     if(this.headDrag?.id===e.pointerId){
        if(e.type==='pointerup'&&!this.headDrag.moved&&game())this.pulse.lock=1;
        this.centerHead()
     }
     if(e.pointerType!=='touch'&&e.type==='pointercancel'){
       for(let b=0;b<5;b++)this.releaseCode('Mouse'+b)
     }
     if(this.drag?.id===e.pointerId)this.drag=null;
     this.releaseTouch(e.pointerId)
   };
   window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
   window.addEventListener('wheel',e=>{
      if(e.target.closest('.mx-bench,.mx-viewport,.panel,.scrim'))return;
      if(app.screen==='home'&&app.ui.modal==='model'&&app.ui.workSection==='detail')
         app.orbit.zoom=clamp(app.orbit.zoom*Math.exp(e.deltaY*.0014),.21,1.6);
      else if(app.screen==='home'||app.screen==='demo')app.orbit.zoom=clamp(app.orbit.zoom+e.deltaY*.0013,.477,1.41);
      if(game())app.s.zoom=clamp(app.s.zoom+e.deltaY*.00076,.84,1.46)
   },{passive:true});
   window.addEventListener('blur',()=>{this.clear();if(game()&&!app.sim.result)app.command('pause')});
   document.addEventListener('visibilitychange',()=>{if(document.hidden){this.clear();if(game()&&!app.sim.result)app.command('pause')}});
   document.addEventListener('dragover',e=>{e.preventDefault()});
   document.addEventListener('drop',e=>{e.preventDefault();if(app.screen==='home'&&app.ui.modal!=='outfit'&&!app.online?.active&&e.dataTransfer.files?.length)app.loadFiles(Array.from(e.dataTransfer.files))});
 }
 pressCode(code,k){
   this.heldCodes.set(code,k);this.hold[k]=1
 }
 releaseCode(code){
   const k=this.heldCodes.get(code);
   if(!this.heldCodes.delete(code))return;
   for(const held of this.heldCodes.values())if(held===k)return;
   delete this.hold[k]
 }
 releaseTouch(id){
   const b=this.touchBindings.get(id);if(!b)return;
   this.touchBindings.delete(id);
   for(const other of this.touchBindings.values())if(other===b)return;
   b.classList.remove('pressed');delete this.touchHold[b.dataset.touch]
 }
 touchUI(){
   if(this.touch)this.padUI=buildPad(this,document.getElementById('touch'))
 }
 set usingPad(enabled){
   if(enabled===this.padActive)return;
   this.padActive=enabled;
   if(this.app.input===this)this.app.ui.refreshMoveKeys()
 }
 get usingPad(){return this.padActive}
 poll(){
   const app=this.app,box=this.xbox;
   let pad=null;
   try{
      box.blocked=!navigator.getGamepads;
      for(const p of navigator.getGamepads?.()||[])if(p?.connected&&p.buttons.length>=10){pad=p;break}
   }catch{box.blocked=true}
   const editing=app.ui.modal==='padmap'||app.ui.modal==='bindings',prior=box.last,raw=box.sample(pad,app.ui);
   this.stickView.x=this.stickView.y=0;
   if(!pad||editing){
      this.pad=this.padOld={};this.usingPad=false;
      if(!pad&&this.padAssist)this.qDown=this.qUsed=this.padAssist=false;
      if(editing)this.padGate=true;
      return
   }
   if(this.padGate){
      if(raw.some(Boolean))return;
      this.padGate=false
   }
   const axis=k=>{const v=pad.axes[k]||0;return Math.abs(v)<box.config.zone/100?0:v};
   if(this.app.cockpit?.active&&!this.app.ui.modal){
      this.stickView.x=-axis(2);this.stickView.y=-axis(3)
   }
   const any=pad.buttons.some(b=>b.pressed)||axis(0)||axis(1)||this.stickView.x||this.stickView.y;if(any)this.usingPad=true;
   const battle=app.screen==='battle'&&!app.ui.modal;
   const menu={up:0,down:1,melee:2,dash:4,sub:5,block:6,fire:7,pause:9,left:14,right:15};
   const now=battle?{x:axis(0),z:-axis(1),pause:raw[9],...box.battle(raw,app.sim?.player?.rack)}:{};
   if(battle&&!app.sim?.player?.st?.zeta&&!app.sim?.player?.st?.unicorn&&!app.sim?.player?.st?.sf&&!app.sim?.player?.st?.sword&&!app.sim?.player?.st?.dragon){
      now.barrier=app.sim?.player?.id===HINU&&now.rail;now.rail=false
   }
   // RT + A is the sixth weapon on the 30th. Use a tap, never a held
   // vulcan command, and keep the Xbox remapping and release suppression.
   if(battle&&app.sim?.player?.st?.pt30){
      now.cut=now.vulcan;now.vulcan=false
   }
   const tapped=k=>battle?now[k]&&!this.padOld[k]:raw[menu[k]]&&!prior[menu[k]];
   this.padAssist=now.assist;
   if(app.ui.modal){
      if(app.ui.modal==='draft'){
        const k=tapped('left')?'ArrowLeft':tapped('right')?'ArrowRight':tapped('up')?'Space':tapped('down')?'Escape':tapped('pause')?'Enter':null;
        if(k)app.ui.draftKey?.(k)
      }else if(app.ui.modal==='campaign'){
        if(tapped('block')||tapped('fire'))app.board.changeChapter(tapped('block')?-1:1);
        else if(tapped('left')||tapped('right'))app.board.move(tapped('left')?-1:1);
        else if(tapped('up'))app.command('op','launch');
        else if(tapped('down')||tapped('pause'))app.escape()
      }else if(tapped('down')||tapped('pause'))app.escape();
      else if(tapped('up')&&app.ui.modal==='pause')app.command('resume')
   }else if(app.screen==='demo'){
      if(tapped('up')||tapped('pause'))app.demo.key('Space');
      else if(tapped('down'))app.demo.key('Escape');
      else if(tapped('right')||tapped('left'))app.demo.key(tapped('right')?'ArrowRight':'ArrowLeft')
   }else if(app.screen==='battle'){
      if(app.finale&&tapped('pause'))app.finale.skip=true;
      else if(tapped('pause'))app.command('pause');
      else if(tapped('view'))app.command('cockpit');
      else for(const k in now)if(!['x','z'].includes(k)&&tapped(k))this.pulse[k]=1
   }else{
      if(app.screen==='home'&&raw[8]&&!prior[8]){app.command('padmap');return}
      if(tapped('up')||tapped('pause')){app.audio.unlock();app.command(app.screen==='home'?'start':app.sim?.mission&&!app.sim.watching?'advance':'restart')}
      else if(tapped('down')&&app.screen==='result')app.command('hangar');
      else if(app.screen==='home'){
        if(tapped('left')||tapped('dash'))app.command('slot',(app.cfg.slot+units.length-1)%units.length);
        if(tapped('right')||tapped('sub'))app.command('slot',(app.cfg.slot+1)%units.length)
      }
   }
   if(!battle||app.ui.modal){
      this.pad=this.padOld={};if(raw.some(Boolean)&&app.screen==='battle'&&!app.ui.modal)this.padGate=true
   }else this.pad=this.padOld=now
 }
 read(){
   const hit=k=>!!this.pulse[k];
   const on=k=>!!(this.hold[k]||this.touchHold[k]||this.pad[k]||hit(k));
   const result={
    x:Number(on('rightKey'))-Number(on('leftKey'))+this.ax+(this.pad.x||0),
    z:Number(on('upKey'))-Number(on('downKey'))+this.az+(this.pad.z||0),
    up:on('up'),down:on('down'),fire:on('fire'),fireTap:hit('fire'),melee:on('melee'),meleeTap:hit('melee'),
    dash:hit('dash'),dashHeld:!!(this.hold.dash||this.touchHold.dash||this.pad.dash),lock:hit('lock'),block:on('block'),sub:hit('sub'),subHeld:on('sub'),assist:on('assist'),vulcan:on('vulcan'),ex:hit('ex'),ult:hit('ult'),
    awaken:hit('awaken'),aux1:hit('aux1'),aux2:hit('aux2'),aux3:hit('aux3'),part:hit('part'),board:on('board'),home:hit('home'),salvo:hit('salvo'),order:hit('dummy'),dummy:hit('dummy'),reload:hit('reload'),skip:hit('skip')
   };
   // In fleet matches the auxiliary trigger is never an implicit lock tap.
   // Pressing it before a shot, or abandoning a chord, must leave the sight alone.
   const fleet=this.app.sim?.armada;
   if(this.app.sim?.player.id===HINU){
     if(fleet)this.qDown=this.qUsed=false;
     else if(on('assist')){this.qDown=true;if(result.fire)this.qUsed=true}
     else if(this.qDown){if(!this.qUsed)result.lock=true;this.qDown=this.qUsed=false}
     // Encode dedicated pad actions in the same commands as keyboard and replays.
     if(hit('barrier')){result.block=result.sub=true;result.subHeld=false}
     else if(on('shieldBeam')){result.block=result.fire=true;result.fireTap=false}
     else if(on('missile')){result.block=true;result.ex=hit('missile')}
     else if(on('gatling')){result.assist=result.fire=true;result.fireTap=false}
   }else if(this.app.sim?.player?.st?.dragon){
      if(!this.app.sim.player.awake&&on('gatling'))result.fire=result.assist=true;
      result.rail=hit('rail')
   }else if(this.app.sim?.player?.st?.sword){
      if(on('gatling'))result.fire=result.assist=true;
      result.rail=hit('rail')
   }else if(this.app.sim?.player?.st?.zeta){
      if(on('gatling'))result.assist=result.fire=true;
      if(hit('shieldBeam')||hit('confuse'))result.assist=result.melee=result.meleeTap=true;
      if(hit('missile')||hit('wire'))result.assist=result.sub=true;
   }else if(!fleet&&hit('assist'))result.lock=true;
   if(this.app.sim?.player?.st?.pt30){
      result.rail=hit('cut')||result.block&&result.ult;
      if(result.rail)result.block=result.ult=false;
      else if(hit('rail'))result.ex=true
   }else if(this.app.sim?.player?.st?.zeta||this.app.sim?.player?.st?.unicorn){result.rail=hit('rail')}
   else if(this.app.sim?.player?.st?.sf){result.rail=hit('rail');result.assist=on('ult')}
   else if(!this.app.sim?.player?.st?.sword&&!this.app.sim?.player?.st?.dragon&&hit('rail'))result.ex=true;
   this.pulse={};return result
 }
 centerHead(){
   this.headDrag=null;this.look.x=this.look.y=this.stickView.x=this.stickView.y=0
 }
 clear(){
   this.centerHead();this.padUI?.reset();this.pad=this.padOld={};this.xbox.reset();
   for(const b of this.touchBindings.values())b.classList.remove('pressed');
   this.qDown=this.qUsed=false;this.pulse={};this.heldCodes.clear();this.hold={};this.touchHold={};this.drag=null;this.ax=this.az=0;this.lastDown={};this.touchBindings.clear()}
}
