import {formation,extraUnits,validCount} from './formation.js';
import {PilotCutin} from './pilotCutin.js';
import {BattleBeds} from './battleBeds.js';
import arsenal from '../assets/arsenal.pcm.gz';
import {FinisherCam} from './finisherCam.js';
import {CampaignBoard,debrief} from './campaignUI.js';
import {missionConfig,campaignOf,missionById,chapterById} from './campaigns.js';
import {guide} from './missionPilot.js';
import {operations} from './campaigns.js';
import {Campaign} from './campaign.js';
import {CampaignArt} from './campaignArt.js';
import {PilotHub} from './pilotHub.js';
import {Loadout} from './outfit.js';

import {equip} from './auxiliary.js';
import {fitModules,Pod,Mounted} from './moduleRig.js';
import {setup,broadcast,camera,updateBoard,standings} from './spectator.js';
import {Raid} from './raid.js';
import {RaidArt} from './raidArt.js';
import {RAID,raidMap} from './raidData.js';
import {Armada,ARMADA} from './armada.js';
import {Optics} from './optics.js';
import {T,V,PI,TAU,units,MARK42,XFRAME,lerp,damp,sat,clamp} from './common.js';
import {Frame} from './frame.js';
import {Terrain} from './terrain.js';
import {Battle,centerOf,modes,seats} from './battle.js';
import {FX} from './effects.js';
import {Sinking} from './sinking.js';
import {Finale,finalBlow} from './finale.js';
import {curtain} from './fireworks.js';
import {recordDrive} from './instruments.js';
import {Chase} from './chase.js';
import {Cockpit} from './cockpit.js';
import {HUD} from './hud.js';
import {UI,$} from './screens.js';
import {draftStatus} from './workshop.js';
import {WeaponDemo} from './nuDemo.js';
import {thirtyStudio} from './thirtyStudio.js';
import {helmetStudio,aimHelmet} from './nuPortrait.js';
import {detailReady,sceneDetail} from './detail.js';
import {prepareFoundry} from './foundry.js';
import {prepareNu} from './nuModel.js';
import nuAsset from '../assets/hi-nu.glb.gz';
import calibrationModel from '../assets/calibration.glb';
import {Controls} from './input.js';
import {Sound} from './audio.js';
import {Online,smoothFrame} from './online.js';
import {Avatar,parseFiles,storeSlot,readSlot,defaults,configureTextures} from './local.js';
const options={cutin:true,volume:54,music:30,ambience:26,zoom:1,quality:1,shake:true,cockpit:false,cabinMotion:100,damage:true,fps:false,intro:true};
const config={...extraUnits,boss:0,blue:0,red:0,fit_blue3:0,fit_blue4:0,fit_red3:0,fit_red4:0,slot:0,enemy:1,ally:2,other:0,mode:0,diff:1,map:0,fit_enemy:0,fit_ally:0,fit_other:0};
const clone=v=>JSON.parse(JSON.stringify(v));
const step=1/120;
function load(k,def){
  try{
     const raw=JSON.parse(localStorage.getItem('local-arena-v1-'+k)||'{}');
     const res=clone(def);for(const key in def)if(typeof raw[key]===typeof def[key])res[key]=raw[key];
     return res
  }catch{return clone(def)}
}
function save(k,value){try{localStorage.setItem('local-arena-v1-'+k,JSON.stringify(value))}catch{}}
class Game{
 constructor(){
    const portable=matchMedia('(pointer:coarse)').matches||navigator.deviceMemory>0&&navigator.deviceMemory<=4;
    this.s=load('options',{...options,quality:portable||navigator.hardwareConcurrency<=4?0:options.quality});this.cfg=load('config',config);
    for(const k of Object.keys(config))this.cfg[k]=Math.round(clamp(this.cfg[k],0,k==='boss'?1:k==='diff'?2:k==='mode'?modes.length-1:k==='map'?3:units.length-1));
    for(const k of ['volume','music','ambience'])this.s[k]=clamp(this.s[k],0,100);
    this.s.zoom=clamp(this.s.zoom,.84,1.46);this.s.quality=clamp(Math.round(this.s.quality),0,2);
    this.screen='home';this.audio=new Sound(this.s,arsenal,BattleBeds);this.portraits=new PilotCutin();this.ui=new UI(this);this.input=new Controls(this);this.hud=new HUD(this);
    this.online=new Online(this);this.pilots=new PilotHub(this);this.board=new CampaignBoard(this);
    if(new URLSearchParams(location.search).get('unit')?.match(/^(axiom|hinu)$/))this.cfg.slot=3;
    if(/^(mark42|comet)$/.test(new URLSearchParams(location.search).get('unit')))this.cfg.slot=MARK42;
    if(/^(huckebein|30th|huckebein30th)$/.test(new URLSearchParams(location.search).get('unit')))this.cfg.slot=units.findIndex(u=>u.pt30);
    if(new URLSearchParams(location.search).get('unit')==='wataru')this.cfg.slot=units.findIndex(u=>u.dragon);
    if(new URLSearchParams(location.search).get('unit')==='impulse')this.cfg.slot=units.findIndex(u=>u.sword);
    if(new URLSearchParams(location.search).get('unit')==='freedom')this.cfg.slot=units.findIndex(u=>u.sf);
    if(new URLSearchParams(location.search).get('unit')==='byte')this.cfg.slot=units.findIndex(u=>u.office);
    if(new URLSearchParams(location.search).get('map')==='orbit')this.cfg.map=3;
    const selection=new URLSearchParams(location.search);
    if(selection.get('view')==='motion'){
       const unit=selection.get('unit')?.toLowerCase();
       const i=units.findIndex(u=>u.en.toLowerCase()===unit||u.code.toLowerCase()===unit);
       if(i>=0)this.cfg.slot=i
    }
    const tier=selection.get('quality');
    if(tier==='low'||tier==='high')this.s.quality=tier==='low'?0:2;
    this.loadout=new Loadout(this);
    const params=new URLSearchParams(location.search);
    this.s.cabinMotion=clamp(this.s.cabinMotion,0,150);
    this.cockpit=new Cockpit();
    if(params.get('view')==='cockpit'||params.get('cockpit')==='1')this.cockpitOverride=true;
    if([2,4,5].includes(this.cfg.mode))this.cfg.mode=0;
    for(const k of ['blue','red'])if(!validCount(this.cfg[k])||this.cfg.mode===0)this.cfg[k]=this.cfg.mode===1?2:1;
    if(this.cfg.mode===1&&this.cfg.blue+this.cfg.red===2)this.cfg.mode=0;
    if(params.get('view')==='raid')Object.assign(this.cfg,{mode:RAID,boss:params.get('boss')==='1'?1:0,blue:validCount(+params.get('blue'))?+params.get('blue'):1});
    if(params.get('view')==='armada')this.cfg.mode=ARMADA;
    if(params.get('unit')?.toLowerCase()==='x')this.cfg.slot=XFRAME;
    if(params.get('view')==='xframe')Object.assign(this.cfg,{slot:XFRAME,mode:3,enemy:1,map:0});
    if(params.get('view')==='damage')Object.assign(this.cfg,{mode:3,enemy:3,map:params.get('map')==='orbit'?3:0});
    if(params.get('view')==='loadout'&&/^\d+$/.test(params.get('frame'))&&units[+params.get('frame')])this.cfg.slot=+params.get('frame');
    this.models={};this.sources={};this.draft=null;this.loadingAssets=false;this.importVersion=0;
    this.renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:__TEST__});
    this.renderer.info.autoReset=false;this.optics=new Optics(this.renderer);const r=this.renderer;configureTextures(r);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.036;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.setClearColor(0,0);
    this.camera=new T.PerspectiveCamera(34,innerWidth/innerHeight,.16,1550);
    this.sim=null;this.rig=null;this.fx=null;this.land=null;this.lobbyLand=null;
    this.t=0;this.last=performance.now();this.acc=0;this.fps=0;this.frames=0;this.prevFPS=this.last;this.idleFrames=0;this.busy=false;
    this.view={yaw:-.48,pitch:-.033,zoom:1};this.orbit={...this.view};
    this.resize();window.addEventListener('resize',()=>this.resize());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.audio.weapons?.stop(this.audio.ctx.currentTime);this.audio.update()});
    document.addEventListener('fullscreenchange',()=>this.resize());
    $('modelFiles').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';if(files.length)this.loadFiles(files)};
    $('view').addEventListener('webglcontextlost',e=>{e.preventDefault();if(this.screen==='battle')this.command('pause');this.ui.toast('图形上下文暂时丢失，正在等待恢复。')});
    $('view').addEventListener('webglcontextrestored',()=>{this.bgDirty=true;this.ui.toast('图形上下文已恢复。')});
    this.home();this.frame(this.last);$('loading').remove();this.restoring=true;
    this.restored=Promise.all([this.restoreModels(),this.pilots.restore()]).finally(()=>{
       this.restoring=false;
       if(this.waitForStart){
         this.waitForStart=false;
         if(!this.ui.modal&&this.screen==='home')this.start()
       }else if(['pilot','login'].includes(params.get('view'))&&this.screen==='home'&&!this.ui.modal)this.pilots.open(params.get('view'));
       else if(chapterById(params.get('view'))&&this.screen==='home'&&!this.ui.modal){
          const chapter=chapterById(params.get('view')),mission=missionById(params.get('mission'));
          const id=mission&&campaignOf(mission.id)===chapter?mission.id:null;
          if(params.get('launch')==='1')this.board.launch(id||chapter.missions[0].id);
          else this.board.open(id,chapter.id)
       }else if(params.get('view')==='campaign'&&this.screen==='home'&&!this.ui.modal)this.board.open(params.get('mission'));
       else if(params.get('view')==='reentry'&&this.screen==='home'&&!this.ui.modal)this.board.launch('reentry');
       else if(params.get('view')==='head'&&(this.cfg.slot===3||this.rig?.sf||this.rig?.impulse)&&this.screen==='home'&&!this.ui.modal)this.openModel('head');
       else if((this.rig?.pt||this.rig?.sf)&&['detail','head'].includes(params.get('view'))&&this.screen==='home'&&!this.ui.modal){
          this.ui.study=params.get('view')==='head'?'visor':params.get('part');
          this.openModel('detail')
       }
       else if(params.get('view')==='motion'&&this.screen==='home'&&!this.ui.modal){
          const take=params.get('take');
          this.demo=new WeaponDemo(this,Number(take)-1)
       }
       else if(['armada','raid','damage','xframe'].includes(params.get('view'))&&this.screen==='home'&&!this.ui.modal){
          this.start();if(this.sim?.training){this.sim.player.focus=0;this.sim.cd=0}
       }
       else if(params.get('view')==='finale'&&this.screen==='home'&&!this.ui.modal)this.start(null,null,false,true);
       else if(['physics','melee','beam','cockpit','clash'].includes(params.get('view'))&&this.screen==='home'&&!this.ui.modal){
          const id=params.get('frame');
          const slot=/^[0-9]+$/.test(id)&&units[+id]?+id:this.cfg.slot;
          if(params.get('view')==='physics')this.testDrive(slot,params.get('map')==='orbit'?3:0);
          else if(params.get('view')==='clash')this.start(null,null,false,false,null,
             {kind:'clash',slot:id||params.has('unit')?slot:9,map:params.get('map')==='orbit'?3:0,far:params.get('range')==='far'});
          else if(['beam','cockpit'].includes(params.get('view')))this.start(null,null,false,false,null,
             {kind:'beam',slot:id||params.has('unit')?slot:3,map:params.get('map')==='orbit'?3:2});
          else this.start(null,null,false,false,slot)
       }
       else if(params.get('view')==='recovery'&&this.screen==='home'&&!this.ui.modal){
          this.start(null,null,true);
          this.ui.toast('受身练习　·　T 切换近战陪练 / 静止靶',1150)
       }
       else if(params.get('view')==='loadout'&&this.screen==='home'&&!this.ui.modal)this.loadout.open(false,false,params.get('kit'));
       else if(new URLSearchParams(location.search).get('view')==='online'&&this.screen==='home'&&!this.ui.modal)this.online.open();
       else if(params.get('view')==='modes'&&this.screen==='home'&&!this.ui.modal)this.ui.match();
       else if(new URLSearchParams(location.search).has('watch')&&this.screen==='home'&&!this.ui.modal){
         const query=new URLSearchParams(location.search);setup(this.ui,query.get('watch'));
         if(query.get('launch')==='1')this.command('playWatch')
       }
       else if((new URLSearchParams(location.search).get('view')==='arsenal'||location.pathname==='/arsenal/')&&this.screen==='home'&&!this.ui.modal)this.openModel();
    });
 }
 resize(){
    const r=this.renderer,c=this.camera;
    const w=innerWidth,h=innerHeight;
    c.aspect=w/Math.max(1,h);c.updateProjectionMatrix();
    const q=this.s.quality;
    r.shadowMap.enabled=q!==0;
    const max=[850000,3100000,6300000][q],ratio=Math.min(devicePixelRatio,[.85,1.65,2][q],Math.sqrt(max/(w*h)));
    r.setPixelRatio(Math.max(q?.64:.32,ratio));r.setSize(w,h,false);this.bgDirty=true;
    this.input.padUI?.measure();this.hud.resize();this.setShadows(this.land);
    this.setShadows(this.lobbyLand);
    if(this.land&&(this.screen==='result'||this.screen==='battle'&&this.ui.modal)){
       this.renderBattle(0);
       if(this.screen==='battle')this.hud.draw(this.sim,c,0)
    }
 }
 setShadows(terrain){
    if(!terrain)return;
    const shadow=terrain.sun.shadow,sz=[512,2048,3072][this.s.quality];
    terrain.sun.castShadow=terrain.lobby||this.s.quality>0;
    terrain.orbit?.setDetail(this.s.quality);
    terrain.transfers?.setDetail(this.s.quality);
    terrain.sky.material.uniforms.uLean.value=this.s.quality===0;
    if(shadow.mapSize.x!==sz){
       shadow.map?.dispose();shadow.map=null;shadow.mapSize.set(sz,sz);shadow.needsUpdate=true
    }
 }
 home(){
    this.demo=null;this.screen='home';this.audio.stop();this.input.clear();this.releaseBattle();
    this.hud.clear();$('hud').hidden=true;$('backdrop').hidden=false;
    if(!this.lobbyLand){this.lobbyLand=new Terrain(this.renderer,0,true);this.setShadows(this.lobbyLand)}
    this.camera.clearViewOffset();this.camera.fov=34;this.orbit={yaw:-.415,pitch:.032,zoom:1};
    this.orbit.snap=true;this.bgDirty=true;this.ui.lobby();this.modelView();this.lastCmd={};this.ui.main.style.opacity='';
 }
 modelView(){
    const id=this.cfg.slot;const avatar=(!this.compareModel&&this.draft?.avatar)||this.models[id];
    this.pods?.destroy();this.pods=null;
    this.rig?.destroy();this.rig=new Frame(this.lobbyLand.scene,id,0,avatar||null,{display:true});
    this.rig.root.position.y=.522;
    this.rig.pose({},this.t,1,true);
    this.appear=.41
 }
 adjustView(dt){
   const cam=this.camera,v=this.view,o=this.orbit;
   if(o.snap){Object.assign(v,o);o.snap=false}
   for(const k of ['yaw','pitch','zoom'])v[k]=damp(v[k],o[k],16,dt);
   this.appear=Math.max(0,this.appear-dt);
   const h=Math.max(.55,v.zoom),wide=Math.max(1,1.29/cam.aspect);
   // One projection for every chassis. Frame the tallest dorsal mount
   // above the turntable, leaving space below the boots for the sortie bar.
   const dist=27.65*h*wide;
   cam.position.set(0,Math.max(.941,6.52+Math.sin(v.pitch)*dist),Math.cos(v.pitch)*dist);
   cam.lookAt(0,4.85+(1-h)*2.3,0);
   const phone=this.input.touch&&cam.aspect<1&&!this.draft;
   const bench=this.ui.modal==='outfit';
   const shift=bench?.245:phone?.131:cam.aspect<1?.239:cam.aspect<1.23?.208:.158;
   const workPortrait=this.ui.modal==='model'&&cam.aspect<=1;
   if(bench){
     const span=Math.max(1,1.58/cam.aspect);
     if(this.loadout.inspect){cam.position.set(0,5.92,19*span);cam.lookAt(0,4.4,0)}
     else{
       const y=5.65,d=31.5*h*span;
       cam.position.set(0,Math.max(.96,y+1.55+Math.sin(v.pitch)*d),Math.cos(v.pitch)*d);cam.lookAt(0,y,0)
     }
   }
   cam.setViewOffset(innerWidth,innerHeight,workPortrait?0:-innerWidth*shift,innerHeight*(bench?.108:workPortrait?.275:phone?.14:-.048),innerWidth,innerHeight);
   cam.updateMatrixWorld();
   this.rig.root.rotation.y=v.yaw+Math.sin(this.t*.3)*.034-.341*(this.appear/.41)**3;
   this.rig.root.position.y=.52;
   if(this.testing){
      const t=this.t%8,run=t<2.6,melee=t>4.7&&t<6.57,flight=t>6.57;
      this.rig.pose({act:melee?{kind:'slash',step:Math.floor((t-4.7)/.624),t:(t-4.7)%.624,len:.624}:null,airborne:flight,rising:flight,aim:t>=2.6&&t<4.7?1:0,gunSide:-1,recoil:t>=2.6&&t<4.7?1-t%.43/.43:0,speed:run?17:0,forward:run?1:0},this.t,dt,false);
      this.rig.root.position.y+=flight?1.27*Math.sin((t-6.57)*PI/1.43):0
   }else this.rig.pose({},this.t,dt,true);
   const editor=this.ui.modal==='outfit';
   fitModules(this,editor?this.loadout.draft:this.loadout?.code(this.cfg.slot),this.t,dt,null,null,editor?this.loadout.preview:-1)
 }
 renderLobby(dt){
    this.renderer.info.reset();
    if(this.ui.modal==='model'&&this.ui.workSection==='head'){
       this.rig.portrait??=helmetStudio(this);
       this.rig.portrait(dt);return
    }
    if(this.ui.modal==='model'&&this.ui.workSection==='detail'){
       this.rig.study??=thirtyStudio(this);
       this.rig.study.render(dt);return
    }
    const t=this.lobbyLand,cam=this.camera,r=this.renderer;this.adjustView(dt);t.update(cam,V(0,4,0),this.t);
    if(this.bgDirty){
       const scene=t.scene,bg=$('backdrop'),pad=t.pad;

       const front=this.rig.root;
       for(const child of t.root.children)child.visible=true;front.visible=false;pad.visible=false;t.root.visible=true;t.motes.visible=false;
       scene.background=new T.Color(0x0e1c30);
       const origin=cam.position.clone(),old=cam.quaternion.clone();
       cam.position.set(0,3.47,19.18);cam.lookAt(0,4.09,0);
       r.render(t.scene,cam);
       bg.width=r.domElement.width;bg.height=r.domElement.height;
       bg.getContext('2d').drawImage(r.domElement,0,0);
       cam.position.copy(origin);cam.quaternion.copy(old);
       front.visible=true;pad.visible=true;t.motes.visible=true;
       for(const child of t.root.children)if(child!==pad&&child!==t.motes)child.visible=false;
       t.scene.background=null;this.bgDirty=false
    }
    if(this.ui.modal==='outfit')this.loadout.update(this.t);
    r.render(t.scene,cam)
 }
 command(act,v,t){
    const ui=this.ui,c=this.cfg;
    if((this.busy||this.applyingGroup)&&act!=='close')return;
    if(act!=='audio')this.audio.ui(act);
    const renderHome=()=>{if(this.screen==='home'&&!ui.modal)ui.lobby()};
    switch(act){
      case 'outfit':if(this.screen==='home'&&!ui.modal)this.loadout.open();break;
      case 'mx':this.loadout.action(v,t);break;
      case 'nuDemo':
        if(v==='start'&&this.screen==='home'&&!ui.modal){
           if(this.restoring)this.restored.then(()=>this.command('nuDemo','start'));
           else this.demo=new WeaponDemo(this)
        }else this.demo?.control(v);
        break;
      case 'campaign':if(ui.modal==='match'||ui.modal==='watch')ui.close();this.board.open(v);break;
      case 'op':this.board.action(v,t);break;
      case 'advance':{
         const s=this.sim;
         if(s?.mission&&s.result?.win)this.board.open(debrief(s,this.pilots.profile).next?.id);
         else this.command('restart');
         break
      }
      case 'watch':if(this.screen==='home')setup(ui,v);break;
      case 'shuffle':setup(ui,null,true);break;
      case 'watchSize':case 'watchMap':case 'watchDiff':{
         const w=this.watchConfig;
         if(act==='watchSize')w[v]=+t;
         else w[act==='watchMap'?'map':'diff']=+v;
         setup(ui);break
      }
      case 'launchMatch':if(ui.modal==='match'){this.closeModal();this.command('start')}break;
      case 'playWatch':
        if(ui.modal!=='watch')break;
        if(this.restoring){this.restored.then(()=>{if(ui.modal==='watch')this.command('playWatch')});break}
        this.start(null,this.watchConfig);break;
      case 'lineup':this.home();setup(ui);break;
      case 'camera':if(this.sim?.watching&&!this.sim.result)camera(this.sim,v);break;
      case 'rate':
        this.rate=this.rate===4?1:this.rate*2;
        ui.main.querySelector('[data-act="rate"]').textContent=this.rate+'×';break;
      case 'pilot':this.pilots.open(v);break;
      case 'online':this.online.open();break;
      case 'netLeave':this.online.action('leave');break;
      case 'slot':
        if(this.screen!=='home'||ui.modal)return;
        c.slot=+v;
        if(c.enemy===c.slot)c.enemy=(c.slot+1)%units.length;
        save('config',c);this.modelView();ui.lobby();break;
      case 'start':case 'restart':if(this.sim?.cfg.online){this.online.action('leave');break}if(this.screen==='home'&&ui.modal)return;
        if(this.sim?.mission&&!this.sim.watching){this.board.launch();break}
        this.start(null,this.sim?.watching?this.watchConfig:null,!!this.sim?.cfg.recoveryDrill,!!this.sim?.cfg.previewFinish,this.sim?.cfg.meleeDrill,this.sim?.cfg.clashDrill||this.sim?.cfg.driveTest||this.sim?.cfg.beamDrill);break;
      case 'hangar':if(this.loadout.trial){this.loadout.returnToBench();break}if(this.sim?.cfg.online)this.online.action('leave');else this.home();break;
      case 'pause':
        if(this.screen!=='battle'||this.sim.result)return;
        this.input.clear();if(this.sim.cfg.online)ui.onlineMenu();else{this.audio.stop();ui.pause()}break;
      case 'resume':
        if(this.screen==='battle'){
           this.input.clear();
           ui.close();this.audio.start();this.last=performance.now()
        }break;
      case 'match':ui.match();break;
      case 'config':{
         if(v==='mode'&&![0,3,ARMADA,RAID].includes(+t))break;
         if((v==='blue'||v==='red')&&!validCount(+t))break;
         c[v]=+t;
         if(c.mode!==RAID&&(v==='blue'||v==='red'||v==='mode'&&+t===0))c.mode=c.blue>1||c.red>1?1:0;
         save('config',c);ui.match();break
      }
      case 'close':this.closeModal();break;
      case 'help':
        if(this.screen==='battle'){if(this.sim.result)break;this.input.clear();this.audio.stop()}
        ui.langPad=this.input.usingPad;ui.guide();break;
      case 'clashDrill':
        if(this.screen==='home'&&!this.restoring){
           ui.close();
           this.start(null,null,false,false,null,{kind:'clash',slot:c.slot,map:c.map,far:v==='beam'})
        }
        break;
      case 'helpSwap':ui.langPad=!ui.langPad;ui.guide();break;
      case 'settings':ui.settingsPanel();break;
      case 'cutin':this.portraits.settings(ui);break;
      case 'padmap':this.input.clear();this.input.xbox.panel(ui);break;
      case 'cockpit':
        if(this.screen==='battle'&&!ui.modal&&!this.sim.result&&!this.finale){
           if(this.sim.watching&&this.sim.wide){
              camera(this.sim,this.sim.player.dead?'next':this.sim.actors.indexOf(this.sim.player));
              this.option('cockpit',true)
           }else this.option('cockpit',!this.cockpitOn)
        }
        break;
      case 'toggle':this.option(v,v==='cockpit'?!this.cockpitOn:!this.s[v]);ui.settingsPanel();break;
      case 'quality':this.option('quality',+v);ui.settingsPanel();break;
      case 'restoreOptions':this.cockpitOverride=undefined;Object.assign(this.s,options);ui.cameraButton();this.resize();save('options',this.s);this.audio.update();ui.settingsPanel();break;
      case 'audio':
        if(this.s.volume){this.prevVolume=this.s.volume;this.option('volume',0)}
        else{this.option('volume',this.prevVolume||54);this.audio.ui('on')}
        renderHome();if(ui.modal==='settings')ui.settingsPanel();break;
      case 'fullscreen':
        try{
          const task=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
          task?.catch(()=>ui.toast('浏览器没有允许全屏。'))
        }catch{ui.toast('当前浏览器未提供全屏接口。')}
        break;
      case 'model':
        if(this.restoring){this.ui.toast('正在加载上次保存的模型…');this.restored.then(()=>{if(this.screen==='home'&&!this.ui.modal)this.openModel()})}
        else this.openModel();break;
      case 'assign':this.assignGroup(+v,+t);break;
      case 'equipGroup':this.equipGroup();break;
      case 'pick':$('modelFiles').click();break;
      case 'tryModel':this.loadFiles([new File([calibrationModel],'校准训练机.glb',{type:'model/gltf-binary'})]);break;
      case 'workSection':ui.model(v);break;
      case 'study':this.rig?.study?.select(v);break;
      case 'workView':
        if(v==='head')ui.model('head');
        else if(v==='detail'){ui.study='full';ui.model('detail')}
        else if(ui.workSection==='detail')this.rig.study?.aim(v);
        else if(ui.workSection==='head')aimHelmet(this.orbit,v);
        else Object.assign(this.orbit,{yaw:{front:0,side:PI/2,back:PI}[v],pitch:0,zoom:1});
        break;
      case 'compareModel':
        if(this.draft){this.compareModel=!this.compareModel;this.modelView();this.appear=0;ui.model()}break;
      case 'cal':this.calibrate(v,+t);break;
      case 'preview':this.testing=!this.testing;ui.model();break;
      case 'toggleGuns':this.calibrate('weapons',!this.draft.opts.weapons);break;
      case 'detach':this.removeModel();break;
      case 'saveModel':if(!this.compareModel)this.useModel();break;
    }
 }
 get cockpitOn(){return this.cockpitOverride??this.s.cockpit}
 option(key,value){
   this.s[key]=value;
   if(key==='cutin'&&!value)this.portraits.clear();
   if(key==='cockpit'){this.cockpitOverride=undefined;this.ui.cameraButton()}
   save('options',this.s);this.audio.update();
   const el=$('value-'+key);if(el)el.textContent=(key==='zoom'?Math.round(value*100):value)+'%';
   if(key==='quality')this.resize()
 }
 closeModal(){
    if(this.ui.modal==='cutin'){this.ui.settingsPanel();return}
    if(this.ui.modal==='padmap'){this.input.padGate=true;this.ui.settingsPanel();return}
    if(this.ui.modal==='pilot'){this.pilots.close();return}
    if(this.ui.modal==='outfit'){this.loadout.close();return}
    if(this.ui.modal==='online'){this.online.close();return}
    if(this.ui.modal==='group'){
       this.batch=null;this.applyingGroup=false;this.ui.toast('',0)
    }
    if(this.ui.modal==='model'||this.ui.modal==='group'){
       if(this.ui.modal==='model'&&['head','detail'].includes(this.ui.workSection))Object.assign(this.orbit,{yaw:-.415,pitch:.032,zoom:1,snap:true});
       this.ui.toast('',0);this.testing=false;this.bgDirty=true;this.importVersion++;this.dropDraft();this.modelView()
    }
    if(this.screen==='battle'){
       if(this.ui.modal==='pause')this.command('resume');else if(this.sim.cfg.online)this.ui.onlineMenu();else this.ui.pause()
    }else if(this.screen==='home'){this.ui.lobby();this.ui.main.style.opacity='';this.ui.main.hidden=false}
    else this.ui.close()
 }
 escape(){
    if(this.waitForStart){this.waitForStart=false;this.ui.toast('',0);return}
    if(this.loadout.trial&&!this.ui.modal){this.loadout.returnToBench();return}
    if(this.ui.modal)this.closeModal();else if(this.screen==='result')this.command('hangar');
    else if(this.screen==='battle')this.command('pause')
 }
 testDrive(slot,map){
    this.start(null,null,false,false,null,{slot,map})
 }
 start(networkConfig=null,watchConfig=null,recoveryDrill=false,previewFinish=false,meleeDrill=null,practice=null,sortie=null){
    if(this.busy)return;
    if(!networkConfig&&this.restoring){this.waitForStart=true;this.ui.toast('正在恢复上次装配的模型，读取完成后出击。',60000);return}
    if(!networkConfig&&!watchConfig&&this.pilots.saving)return;
    const mx=this.loadout;
    const clashDrill=practice?.kind==='clash'?practice:null;
    const beamDrill=practice?.kind==='beam'?practice:null,driveTest=beamDrill||clashDrill?null:practice;
    const config={...(networkConfig||watchConfig||this.cfg)};this.rate=1;
    if(sortie)Object.assign(config,missionConfig(this.pilots.profile,sortie.mission),
       {slot:sortie.slot,diff:sortie.diff,kits:[mx.code(sortie.slot)]});
    else if(previewFinish)Object.assign(config,{mode:0,slot:3,enemy:1,map:new URLSearchParams(location.search).get('map')==='orbit'?3:0,previewFinish:true});
    else if(recoveryDrill)Object.assign(config,{mode:3,enemy:3,diff:1,map:new URLSearchParams(location.search).get('map')==='orbit'?3:0,
       kits:[mx.code(config.slot),'000'],drill:0,recoveryDrill:true});
    else if(clashDrill)Object.assign(config,{mode:3,slot:clashDrill.slot,enemy:clashDrill.slot,map:clashDrill.map,
       kits:['000','000'],drill:clashDrill.far?null:0,clashDrill});
    else if(beamDrill)Object.assign(config,{mode:3,slot:beamDrill.slot,map:beamDrill.map,enemy:1,diff:1,
       kits:[mx.code(beamDrill.slot),'000'],drill:null,beamDrill});
    else if(driveTest)Object.assign(config,{mode:3,...driveTest,enemy:1,diff:1,drill:2,driveTest,
       kits:[mx.code(driveTest.slot),'000']});
    else if(meleeDrill!=null)Object.assign(config,{mode:3,slot:meleeDrill,enemy:1,diff:1,
       map:new URLSearchParams(location.search).get('map')==='orbit'?3:0,
       kits:[mx.code(meleeDrill),'000'],drill:0,meleeDrill});
    else if(mx.trial)Object.assign(config,{mode:3,kits:[mx.draft],drill:mx.drill});
    else if(watchConfig)config.kits=seats(config.watch,config).map(key=>mx.cpu(config,key));
    else if(!networkConfig){
      config.kits=formation(config).map(({key})=>key==='slot'?mx.code(config.slot):mx.cpu(config,key))
    }
    if(!networkConfig&&!watchConfig&&!previewFinish)config.ratings=[this.pilots.profile.points.slice()];
    this.busy=true;
    this.input.clear();this.audio.stop();
    const autoMission=config.watch==='campaign'?operations[config.operation||0]:null;
    if(autoMission){
       Object.assign(config,missionConfig(this.pilots.profile,autoMission),{support:false});
       config.ratings=[Array(6).fill(0)]
    }
    const armada=watchConfig?config.watch==='fleet':config.mode===ARMADA;
    const raid=watchConfig?config.watch==='raid':config.mode===RAID;
    if(raid)config.map=raidMap;
    if(armada)config.map=3;
    const sector=null,map=(autoMission||sortie?.mission)?.id==='reentry'?1:armada?3:config.map;
    this.releaseBattle(!autoMission&&!sortie&&!this.sim?.mission&&this.land?.idx===map&&this.land.sector===sector);
    this.ui.toast('',0);$('toast').classList.remove('show');this.screen='battle';this.hud.reset();$('hud').hidden=false;$('backdrop').hidden=true;
    this.optics.velocity=this.optics.shock=0;this.sim=sortie||autoMission?new Campaign(config):raid?new Raid(config):armada?new Armada(config):new Battle(config);
    if(autoMission){
       this.sim.watching=true;this.sim.cfg.watch='campaign';this.sim.pilotFrame=0;
       Object.assign(this.sim.player,{badge:'A',tint:'#64e4ff'})
    }
    if(previewFinish){
       const [a,b]=this.sim.actors;
       this.sim.cd=0;a.p.z=this.sim.fleet?-21:-7;b.p.z=7;
       // A demonstration duel starts on the final exchange. The regular
       // pilot commands, hit detection and finish event drive the entire shot.
       b.hp=this.sim.fleet?225:400;a.target=b;b.target=a
    }
    if(this.sim.watching)broadcast(this.ui,this.sim);else this.ui.battle();
    if(clashDrill){
       const shot=units[config.slot];
       const key=k=>this.input.usingPad?this.input.xbox.label(k):({sub:'U',ex:'I',melee:'K',awaken:'Ctrl',dummy:'T',fire:'J'})[k];
       const beam=shot.sf||shot.pt30?key('ex')+' 对炮　':config.slot===MARK42?key('sub')+' 对炮　':'';
       this.ui.toast('镜像练习　·　'+(clashDrill.far?beam+key('fire')+' 对射':key('melee')+' 拼刀　'+key('awaken')+' 同步觉醒')+'　·　'+key('dummy')+' 切换靶机',3300,true)
    }
    if(beamDrill&&!this.cockpitOn&&config.slot===3)this.ui.toast('光束试射　·　长按 J 蓄力　·　长按 U 六炮围猎　·　O 米加粒子炮',3900,true);
    if(driveTest&&!this.cockpitOn)this.ui.toast('动力试驾　·　W 加速，S 反推　·　按 0 回到起点',2650);
    if(meleeDrill!=null&&!this.cockpitOn)this.ui.toast('近战练习　·　按住 K 连段　松开收招　T 切换靶机',2450,true);
    if(!networkConfig&&(!this.s.intro||mx.trial||practice||meleeDrill!=null))this.sim.cd=0;
    this.pilots.launch(this.sim);
    if(!this.land)this.land=new Terrain(this.renderer,map,false,sector,!!(this.sim.odessa||this.sim.story));
    this.setShadows(this.land);
    if(this.sim.raid)this.raidArt=new RaidArt(this.land.scene,this.sim);
    this.fx=new FX(this.land,networkConfig?{}:this.models);this.fx.quality=this.s.quality;this.chase=new Chase(this.camera,this.s);
    if(sortie||autoMission)this.campaignArt=new CampaignArt(this.land,this.sim);
    this.acc=0;this.finishTime=0;this.lastCmd={};this.last=performance.now();
    this.audio.start(map,armada||!!this.sim.mission);this.busy=false
 }
 releaseBattle(keep=false){
    this.ultimateView?.clear();this.portraits.clear();this.evadeSlow=0;
    this.cockpit.reset();
    this.raidArt?.destroy();this.raidArt=null;
    this.campaignArt?.destroy();this.campaignArt=null;
    this.fx?.destroy();this.fx=null;this.input.padUI=null;
    this.finale=null;this.ui.main.style.visibility='';
    if(!keep&&this.land){this.land.destroy();this.land=null}
    this.sim=null;this.chase=null
 }
 renderBattle(dt){
    this.renderer.info.reset();
    const cabin=this.cockpit.active,planes=this.renderer.clippingPlanes;
    try{
       const q=this.s.quality;
       if(this.land.tier!==q||this.fx.tier!==q||this.fx.detailCount!==this.fx.rigs.size){
          sceneDetail(this.land.scene,q);
          this.land.tier=this.fx.tier=q;this.fx.detailCount=this.fx.rigs.size
       }
       this.land.mirror?.draw(this.renderer,this.land.scene,this.camera,this.s.quality);
       if(cabin){
          this.cockpit.prepare(this);
          if(this.cockpit.tier!==q){sceneDetail(this.cockpit.hull,q);this.cockpit.tier=q}
          this.cockpit.mask(this.fx.rigs.get(this.sim.player.key));
          this.renderer.clippingPlanes=this.cockpit.outside
       }
       this.optics.draw(this.land.scene,this.camera,this.s,this.sim,dt,this.fx?.lightPaths,cabin?this.cockpit:null)
    }finally{
       if(cabin){
          this.renderer.clippingPlanes=planes;
          this.cockpit.restore()
       }
    }
 }
 battleEvents(events){
    if(this.sim.armada&&this.sim.result?.sinking!=null&&!this.finale){
       this.finale=new Sinking(this.sim,this.fx,this.sim.result.sinking,this.s,events);
       this.input.clear();this.ui.main.style.visibility='hidden';this.audio.stop();this.audio.finale('strike');
       return
    }
    const blow=!this.sim.raid&&finalBlow(this.sim,events);
    for(const event of events){
       if(event===blow?.event){
          this.finale=new Finale(this.sim,this.fx,blow,this.s);
          this.input.clear();this.ui.main.style.visibility='hidden';
          this.audio.stop();this.audio.finale('strike');
       }else if(!this.finale)this.battleEvent(event)
    }
 }
 battleEvent(event){
    if(event.type==='comms'||event.type==='objective'){
       const alert=event.urgent,stage=event.type==='objective';
       this.audio.pulse('sine',alert?980:stage?660:525,alert?720:880,.129,.061);
       if(stage||alert)this.audio.pulse('sine',alert?760:986,alert?535:1180,.19,.054,.095);
       return
    }
    if(event.type==='evade'&&event.a===this.sim.player&&!this.sim.cfg.online&&!this.sim.watching)this.evadeSlow=.19;
    if(event.type==='damage'&&(event.a?.isPlayer||event.b?.isPlayer)&&event.heavy)this.optics.shock=1;
    this.portraits.event(this,event);
    if(event.type==='ult'&&event.a===this.sim.player&&!this.cockpit.active&&!this.sim.watching){
       this.ultimateView??=new FinisherCam();this.ultimateView.start(event.a,event.name)
    }
    this.audio.cabin=this.cockpit.active;
    if(this.cockpit.active)this.cockpit.seat.event(event,this.sim.player);
    this.fx.event(event);this.chase.event(event,this.sim.watching&&
       ['clash','unbind','beamClash','beamBreak'].includes(event.type)?this.sim.player:null);this.audio.event(event,this.sim);this.hud.event(event)
 }
 updateSim(dt){
    const sim=this.sim;if(!sim||this.ui.modal&&!sim.cfg.online)return;
    const over=!!sim.result,prior=sim.t,wallDT=dt;
    this.cockpit.sync(this);
    if(!sim.cfg.online){
       // Scale wall time only. The simulation, replay and server tick stay fixed.
       let rate=sim.watching&&!over?this.rate:1;
       if(this.evadeSlow>0&&!over){
          rate*=1-.62*Math.min(1,this.evadeSlow/.125);
          this.evadeSlow=Math.max(0,this.evadeSlow-dt)
       }
       this.acc+=Math.min(dt,.106)*rate;
       dt*=rate
    }
    if(sim.cfg.online&&!over){
       smoothFrame(sim,dt);
       if(this.cockpit.active)this.cockpit.seat.step(sim.player,dt,sim.halt>0||sim.player.hitStop>0)
    }
    else if(!over){
      while(this.acc>=step&&!sim.result){
         const frozen=sim.halt>0||sim.player.hitStop>0||sim.cd>0;
         let cmd={};
         if(sim.mission&&sim.watching&&!sim.cd&&sim.halt<=0)cmd=guide(sim,sim.pilotFrame++,'medals');
         if(sim.halt<=0&&!sim.watching){cmd=this.input.read();this.lastCmd=cmd}
         if(sim.cfg.previewFinish){
            const attack=sim.fleet?{ex:sim.t>=.51}:{melee:sim.t>=.37};
            sim.step(step,{}, {1:attack,2:{}})
         }
         else sim.step(step,sim.tape?sim.tape.frame(cmd):cmd);
         if(sim.result)this.pilots.finish(sim);
         if(sim.cfg.driveTest)recordDrive(sim,step);
         this.acc-=step;
         this.battleEvents(sim.drain());
         if(this.cockpit.active)this.cockpit.seat.step(sim.player,step,frozen)
      }
    }else{this.finishTime+=dt;this.acc=0}
    // Stop the skeleton on contact. Keep the spark front and camera alive.
    const renderDT=over?dt*.436:sim.cfg.online?(sim.halt>0?0:dt):sim.halt>0||sim.t-prior<dt*.55&&sim.cd===0?sim.t-prior:dt;
    const particleDT=renderDT+(dt-renderDT)*.44;
    this.cockpit.sync(this);
    this.audio.drive(sim,this.cockpit.active);
    if(this.land.idx===3&&!sim.mission)this.land.setEarthOrbit(sim.earthOrbit);
    if(this.finale){
       const shot=this.finale;
       shot.cues(this.finishTime,this.audio);
       shot.draw(this.fx,sim,this.camera,this.finishTime);
       this.land.update(this.camera,shot.origin,this.t)
    }else{
       if(this.cockpit.active)this.cockpit.update(this,dt);
       else this.chase.update(sim,this.land,dt);
       this.campaignArt?.update(this,particleDT);
       const deck=this.cockpit.active?this.cockpit:null;
       this.raidArt?.update(sim);
       try{this.fx.update(sim,this.camera,particleDT,undefined,renderDT,deck)}
       finally{deck?.arms.restore()}
       if(!this.cockpit.active)this.chaseOcclusion();
       this.land.update(this.camera,sim.player.p,this.t)
    }
    this.renderBattle(dt);
    this.ultimateView?.draw(this,dt);
    this.hud.draw(sim,this.camera,dt);
    this.portraits.draw(this.hud,sim.watching?wallDT:dt);
    if(sim.watching&&!this.finale)updateBoard(this.ui,sim);
    if(sim.result&&(this.finishTime>=(this.finale?this.finale.duration||curtain:1.382)||this.finale?.skip)){
       this.screen='result';this.ui.main.style.visibility='';
       if(this.finale)this.audio.event({type:'end',result:sim.result},sim);
       if(sim.cfg.previewFinish)this.ui.finishPreview();
       else if(sim.watching)standings(this.ui,sim);else this.ui.results(sim.result);
       this.hud.clear();this.audio.stop()
    }
 }
 chaseOcclusion(){
    for(const i of this.chase.hide??[])this.land.objects[i].visible=false
 }
 frame(now){
    const dt=Math.min(.108,Math.max(0,(now-this.last)*.001));this.last=now;this.t+=dt;
    if(++this.frames&&now-this.prevFPS>500){this.fps=Math.round(1000*this.frames/(now-this.prevFPS));this.frames=0;this.prevFPS=now}
    this.input.poll();this.audio.tick();
    if(this.screen==='home')this.renderLobby(dt);
    else if(this.screen==='battle')this.updateSim(dt);
    else if(this.screen==='demo')this.demo.frame(dt);
    if(!this.stepping)this.raf=requestAnimationFrame(t=>this.frame(t))
 }
 dropDraft(){
   cancelAnimationFrame(this.calID);this.calID=null;this.compareModel=false;
   const d=this.draft;if(!d)return;
   const active=this.models[this.cfg.slot];if(d.avatar!==active)d.avatar.dispose();
   if(d.src!==active?.src)d.src.dispose();this.draft=null
 }
 openModel(section='asset'){
    if(this.screen!=='home')return;
    const i=this.cfg.slot,cur=this.models[i];this.dropDraft();
    this.draft=cur?{avatar:cur,opts:{...cur.options},src:cur.src,files:this.sources[i]}:null;
    this.ui.main.hidden=true;this.bgDirty=true;this.ui.model(section)
 }
 prepareGroup(files){
    this.ui.toast("",0);this.importVersion++;
    this.testing=false;
    this.dropDraft();this.modelView();
    const order=[this.cfg.slot,...Array.from(units.keys()).filter(s=>s!==this.cfg.slot)];
    order.sort((a,b)=>Number(!!this.models[a])-Number(!!this.models[b]));
    const picks=files.map((file,i)=>({slot:order[i],file}));
    this.batch=picks;this.ui.main.hidden=false;this.ui.multi()
 }
 assignGroup(index,slot){
    if(!this.batch||this.applyingGroup)return;
    const b=this.batch,old=b[index].slot,other=b.find((x,i)=>i!==index&&x.slot===slot);
    if(other)other.slot=old;
    b[index].slot=slot;this.ui.multi()
 }
 async equipGroup(){
    const group=this.batch;if(!group||this.applyingGroup)return;
    this.applyingGroup=true;
    const id=++this.importVersion,prepared=[];
    let current='',committed=false;
    try{
       for(const {slot,file} of group){
         current=file.name;this.ui.toast('正在读取 '+(prepared.length+1)+' / '+group.length+'  ·  '+current,60000);
         await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
         if(id!==this.importVersion)return;
         const src=await parseFiles([file]);
         const item={src,slot,files:[file],opts:{...defaults(),label:src.name}};
         prepared.push(item);
         if(id!==this.importVersion)return;
         item.avatar=new Avatar(src,item.opts)
       }
       // Swap only after the complete set has been checked.
       const old=[];
       for(const {slot,files,avatar} of prepared){
         if(this.models[slot])old.push(this.models[slot]);
         this.models[slot]=avatar;this.sources[slot]=files
       }
       committed=true;this.cfg.slot=prepared[0].slot;
       if(this.cfg.enemy===this.cfg.slot)this.cfg.enemy=prepared[1].slot;
       save('config',this.cfg);this.closeModal();
       for(const a of old){a.dispose();a.src.dispose()}
       try{
         await Promise.all(prepared.map(({slot,files,opts})=>storeSlot(slot,{files,opts})));
         this.ui.toast('已装配 '+group.length+' 台模型，可切换装备槽预演和微调。')
       }catch{this.ui.toast('已装配。浏览器存储空间不足或未授权，部分模型下次需要重新导入。',5500)}
    }catch(e){
       if(id===this.importVersion)this.ui.toast('无法导入 '+current+'。'+(e.message||'请检查文件。').slice(0,140),5800)
    }finally{
       if(!committed)for(const item of prepared){item.avatar?.dispose();item.src.dispose()}
       if(id===this.importVersion)this.applyingGroup=false
    }
 }

 async loadFiles(files){
    if(this.restoring)await this.restored;
    if(this.screen!=='home'||!files.length||this.applyingGroup)return;
    if(this.ui.modal!=='model')this.openModel();
    if(files.length>1&&files.every(f=>/[.](glb|vrm)$/i.test(f.name))){
       if(files.length>units.length){this.ui.toast(`最多可同时装配 ${units.length} 个单文件模型。`);return}
       this.prepareGroup(files);return
    }
    const id=++this.importVersion;
    this.ui.toast('正在读取本地模型…',15000);
    try{
       const src=await parseFiles(files);
       if(id!==this.importVersion){src.dispose();return}
       const opts=defaults();opts.label=src.name;
       const avatar=new Avatar(src,opts);
       this.dropDraft();this.draft={src,opts,avatar,files};
       this.orbit.yaw=-.28;this.orbit.zoom=1;this.orbit.pitch=0;
       this.modelView();this.ui.model('space');this.ui.toast('模型已载入。校准后点「确认装配」保存。')
    }catch(e){
       if(id===this.importVersion)this.ui.toast('导入失败。'+(e.message||'请检查文件格式和贴图。').slice(0,154),5500)
    }
 }
 calibrate(key,value,live=false){
    const d=this.draft;if(!d)return;
    d.opts[key]=value;if(live&&$('cal-'+key))$('cal-'+key).textContent=value.toFixed(2);
    cancelAnimationFrame(this.calID);
    const go=()=>{
       this.calID=null;
       if(this.draft!==d)return;
       const old=d.avatar;
       try{
          const next=new Avatar(d.src,d.opts);
          d.avatar=next;this.modelView();this.appear=0;
          if(old!==this.models[this.cfg.slot])old.dispose();
          if(!live)this.ui.model();else{$('rigType').textContent=next.rigType;$('work-status').textContent=draftStatus(this)}
       }catch(e){this.ui.toast(e.message)}
    };
    if(live)this.calID=requestAnimationFrame(go);else go()
 }
 async useModel(){
    const slot=this.cfg.slot,d=this.draft;
    if(!d)return;
    if(this.calID){cancelAnimationFrame(this.calID);this.calID=null;this.calibrate('label',d.opts.label)}
    d.avatar.name=d.avatar.options.label=(d.opts.label||d.src.name).trim()||d.src.name;
    const prev=this.models[slot];
    this.draft=null;this.models[slot]=d.avatar;this.sources[slot]=d.files;
    this.closeModal();
    if(prev&&prev!==d.avatar){prev.dispose();if(prev.src!==d.src)prev.src.dispose()}
    try{await storeSlot(slot,{files:d.files,opts:d.opts});this.ui.toast('已装配并保存在此浏览器。')}
    catch{this.ui.toast('装配完成。本次可以使用，浏览器未允许保存，下次需重新导入。',5400)}
 }
 async removeModel(){
    const i=this.cfg.slot,old=this.models[i];this.dropDraft();delete this.models[i];delete this.sources[i];
    this.closeModal();
    if(old){old.dispose();old.src.dispose()}
    try{await storeSlot(i,null);this.ui.toast('已卸下模型，源文件保留在原处。')}catch{this.ui.toast('当前场次已卸下。')}
 }
 async restoreModels(){
    for(const i of units.keys()){
       let record;try{record=await readSlot(i)}catch{return}
       if(!record?.files||this.models[i])continue;
       try{
         const src=await parseFiles(record.files);
         if(this.models[i]||this.ui.modal==='model'&&this.cfg.slot===i){src.dispose();continue}
         this.sources[i]=record.files;this.models[i]=new Avatar(src,record.opts);
         if(this.screen==='home'&&!this.ui.modal){
           if(this.cfg.slot===i)this.modelView();this.ui.lobby()
         }
       }catch{this.ui.toast('装备槽 '+units[i].code+' 的存档读取失败，可重新导入。')}
    }
 }
}
import {version as rapierVersion} from './rapier.js';
async function boot(){
  // An invalid studio asset must not take down the workshop or other frames.
  try{await prepareNu(nuAsset)}catch(e){console.warn('海牛资源无法读取，启用备用机体',e)}
  await Promise.all([prepareFoundry(),detailReady]);
  const game=new Game();
  if(__TEST__){window.game=game;window.mxTest={Pod,T,Mounted,equip,rapierVersion};window.ready=true}
}
boot().catch(e=>{
   console.error(e);
   const panel=$('loading');if(panel)panel.textContent='3D 初始化失败。请用支持 WebGL 2 的桌面浏览器打开并启用硬件加速。'
});
