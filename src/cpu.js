import {PERFECT,skillRank,reaction} from './pilotLevels.js';
import {SQUAD} from './content/modes.js';
import {RAPTOR,SIEGE,CLERK,tacticsFor} from './content/roster.js';
import {cutRange,impulseReach,clamp} from './common.js';
import {canAim,canTech,facing,right} from './simulation/rules.js';
import {chaseBonus,follow} from './links.js';
import {EDGE} from './layout.js';
import {broken,failures,SHIELD,tracking} from './wear.js';
import {dragonAttack,flyDragon} from './dragonTactics.js';

// Keep controller state out of player identity, damage scaling and the wire.
// All distances here are preferences; the battle still validates each action.
export function newBrain(rand){
   return {think:0,cmd:{},assign:0,sinceDash:0,guardTo:0,direction:rand()>.5?1:-1,strategy:0,
      flight:0,switchAt:0,volley:0,rest:0,skill:1.35+rand(),defend:0,escape:0}
}
const distance=(a,b)=>a.p.distanceTo(b.p);
const up=a=>a&&!a.dead&&a.hp>0;
const cutting=a=>a.act?.kind==='slash'||a.act?.kind==='thrust';

function selectTarget(s,a){
   if(a.act||s.armada||!(s.mode===SQUAD||s.watching&&s.cfg.watch==='ffa'))return;
   const mates=s.mode===SQUAD?s.actors.filter(q=>q!==a&&q.team===a.team&&up(q)):[];
   let best=Infinity,pick=a.target;
   for(const b of s.opponents(a)){
      const hurt=b.hp/b.max<.29,help=mates.includes(b.target)&&distance(b.target,b)<26;
      const cost=distance(a,b)+(b.down||b.inv>.25?68:0)+(s.line(a,b)?0:20)
         -(b===a.target?12:0)-(b.broken?28:0)-(hurt?27:0)-(help?32:0)
         +(mates.some(m=>m.target===b)&&!hurt&&!help&&!b.broken?19:0);
      if(cost<best){best=cost;pick=b}
   }
   a.target=pick
}
// Z cycles one slot at a time. Concentrate on an already damaged part
// only with a clear, stable shot; keep the same ballistic spread.
function sight(a,b,d,clear,level,c){
   if(!b.wear||!level||a.act)return;
   let aim=-1,damage=level===2?250:480;
   if(clear&&d<68&&!b.dash&&failures(b)<2){
      for(let i=0;i<b.wear.length;i++){
         const wear=b.wear[i];
         if(wear>damage&&wear<1000){damage=wear;aim=i}
      }
   }
   if(a.focus!==aim)c.part=true
}
function retreat(s,a,o,level){
   if(s.t<o.escape)return {};
   const x=o.direction;
   // Roll once for an opening, not once per physics tick.
   o.escape=s.t+.43;
   if(canTech(a)&&s.rand()<[.11,.46,.78][level])return {dash:true,x};
   if(a.escapeWindow&&!a.escapeCD&&!a.down&&!a.act&&!a.dash&&s.rand()<[.1,.39,.69][level])
      return {dash:true,z:-1};
   if(a.down)return {x,z:-.26};
   return {block:a.energy>7&&s.rand()<[.12,.4,.68][level]}
}
function move(s,a,b,d,clear,role,o,c,level){
   const t=s.t,high=b.p.y-a.p.y;
   if(t>=o.strategy){
      o.direction=s.rand()<.5?1:-1;o.strategy=t+1.25+s.rand()*1.55;
      o.aggressive=s.rand()<role.rush*(level?1:.55)||a.overdrive>0;
      o.dest=o.aggressive?8:role.range+(s.rand()-.5)*12;
      if(s.rand()<.32&&a.energy>46)o.flight=t+.42+s.rand()*.75
   }
   const edge=s.edge||EDGE,offX=a.p.x/edge,offZ=a.p.z/edge;
   if(Math.max(Math.abs(offX),Math.abs(offZ))>.79){
      const r=right(a.yaw),out=r.x*offX+r.z*offZ;
      if(Math.abs(out)>.14)o.direction=-Math.sign(out)
   }
   const crowded=!s.watching&&a.team&&s.actors.some(q=>q!==a&&up(q)&&q.team===a.team&&q.target===b&&distance(q,b)<16);
   const pressing=!crowded&&(o.aggressive||a.overdrive||b.broken||a.riposte);
   const dest=crowded?Math.max(32,role.range):pressing?8:o.dest;
   o.covering=crowded;
   c.x=o.direction*(!clear?1:pressing?.21:.78);
   c.z=clamp((d-dest)/19,-.86,1);
   if(!clear){
      c.z=.46;
      if(a.energy>28&&a.alt<31)o.flight=t+.42
   }
   if(s.fleet){
      c.up=high>5;c.down=high< -5
   }else{
      c.up=!!(a.energy>24&&!a.hot&&(o.flight>t&&a.alt<29||high>9&&d<75));
      c.down=!c.up&&(a.alt>32||a.energy<18&&a.p.y>5)
   }
   if(!clear||a.act||a.dash||a.hot||a.sprint<.19||d<dest+9)o.running=false;
   else if(a.sprint>.48&&d>dest+24&&d>32)o.running=true;
   if(o.running){
      c.z=1;c.x=0;c.up=c.down=false;c.dashHeld=true
   }
}
function defend(s,a,b,d,o,c,level,hazard){
   const danger=s.incoming(a);
   const blast=s.zones.some(z=>z.a?.team!==a.team&&z.left<.49&&z.p&&distance(a,z)<z.r+2);
   const rush=cutting(b)&&!b.act.connected&&d<23&&facing(b,a)<.95;
   const telegraph=['collapse','gravity','ult','unibeam'].includes(b.act?.kind)&&b.act.target===a;
   if(!hazard&&!blast&&!rush&&!telegraph&&(!danger||danger.eta>.31))return false;
   if(s.t<o.defend||a.dash||a.retreat||a.hot||a.energy<9||a.act&&!cutting(a))return false;
   o.defend=s.t+.39;
   if(hazard?!level:s.rand()>[.18,.52,.79][level])return false;
   const lateral=hazard||blast||telegraph||danger?.label==='轨道炮';
   c.up=c.down=c.dashHeld=false;
   if(a.st.dragon&&a.awake&&!a.rail&&!a.act&&(rush||lateral||a.dashCD)){
      c.rail=true;return true
   }
   if(!rush&&a.nodes&&a.bank>42&&!a.field&&a.nodes[0].state!=='guard'&&s.t>=o.skill){
      c.block=c.sub=true;o.skill=s.t+.8;return true
   }
   if(!a.dashCD&&a.energy>=22&&(lateral||s.rand()<.56)){
      c.z=rush?-1:0;c.x=rush?0:o.direction;c.dash=true;
      return true
   }
   if(blast||b.act?.kind==='collapse')return false;
   c.block=true;
   if(a.nodes&&!rush&&canAim(a,b)&&!broken(a,SHIELD)&&a.energy>30){
      if(!a.guardBeam)c.fire=true;
      else if(!a.silo)c.ex=true
   }
   return true
}

// Keep a little room for the target to move before the first shot.
export const wantsCut=(a,d)=>a.st.pt30&&a.cutGauge>=99.99&&d<cutRange-3;
function attack(s,a,b,d,clear,role,o,c,level){
   const t=s.t,mark=follow(a,b,t),aim=clear&&canAim(a,b);
   const ready=!a.hot&&a.energy>=a.st.cost;
   const melee=(!o.covering||a.chain||d<10)&&clear&&facing(a,b)<.7&&!b.guard&&!b.retreat&&!a.pursuitLock&&
      (d<=7.8||ready&&d<=a.st.reach*(a.st.sword&&a.awake?1.35:1)+chaseBonus(a,b,t));
   const punish=b.broken||b.stun||b.recovery||a.riposte||a.counter;
   const gun=aim&&d<a.st.range&&a.mag&&!a.reload;
   const ex=ready&&!a.ex&&aim&&d<role.ex;
   const skill=t>=o.skill;
   const full=o.allowBurst!==false&&a.gauge>=99.99&&!a.overdrive;
   const shot=()=>{if(a.nodes&&a.charge)return;c.fire=true;if(a.nodes)c.fireTap=true};
   const special=key=>{c[key]=true;o.skill=t+.55};
   if(a.pursueTime&&a.sprint>=.2&&b.launch&&!b.tech&&melee&&d<Math.min(a.st.reach,23)&&facing(a,b)<.65){
      c.z=1;c.x=0;c.dash=true;c.up=c.down=false;return
   }
   if(cutting(a)){
      const h=a.act;
      if(!h.connected||h.over||h.blocked)return;
      if(h.heavy)return;
      if(a.st.dragon&&aim&&mark&&skill&&level&&h.t/h.len>.36){
         if(full){special('ult');return}
         if(a.awake&&!a.sub&&d<22){special('sub');return}
         if(!a.awake&&ready&&!a.ex&&d<33&&h.step===1){special('ex');return}
      }
      if(a.st.sword&&aim&&mark&&level){
         if(h.knife&&h.step<3||h.assault&&!h.step)return;
         if(h.assault&&!a.gatling&&d<=impulseReach.knife&&!full&&skill){c.fire=c.assist=true;return}
         if(full&&(h.spin||h.step>=1)){special('ult');return}
         if(a.awake&&h.step>=1&&!h.spin&&d<10&&!a.rail&&skill){special('rail');return}
      }
      if(!h.assault&&!h.knife&&h.style!=='lift'&&h.step===0&&gun&&!a.cd&&level&&o.weave){
         shot();o.weave=false;return
      }
      if(melee)c.melee=true;
      return
   }
   if(a.act&&!(mark&&['gravity','cannon','unibeam','calidus','xiphias'].includes(a.act.kind)))return;
   if(a.st.zeta&&aim){
      if(full&&d<(a.wr?184:128)&&!b.down){special('ult');return}
      if(a.wr&&d<63&&!b.down&&!b.guard){c.melee=true;return}
      if(a.wr&&a.energy<18&&!a.rail){special('rail');return}
      if(!a.wr&&melee){c.melee=true;return}
      if(skill&&!a.wr&&ready){
         if(!a.wire&&d>24&&d<57&&!b.guard&&!b.port){special('sub');c.assist=true;return}
         if(!a.gatling&&d<43){c.assist=c.fire=true;return}
         if(!a.confuse&&s.shots.some(q=>q.a.team!==a.team&&q.p.distanceTo(a.p)<39)){c.melee=c.assist=true;return}
         if(d>76&&!a.rail&&a.energy>54){special('rail');return}
      }
      if(skill&&ex&&(punish||d>56)){special('ex');return}
      if(skill&&!a.sub&&d<120){special('sub');return}
      if(gun){shot();return}
      if(!a.wr&&d<67)c.vulcan=true;
      return
   }
   if(a.st.unicorn&&aim){
      if(full&&d<86&&!b.down){special('ult');return}
      if(skill&&!a.sub&&a.awake&&(b.pods?.length||b.nodes?.some(n=>n.state==='hunt'))){special('sub');return}
      if(skill&&!a.rail&&(a.awake?d>13&&d<57:d>23&&d<128)){special('rail');return}
      if(skill&&ex&&d>12){special('ex');return}
      if(skill&&!a.sub&&!a.awake&&d>26&&d<102){special('sub');return}
      if(a.cd&&d<63)c.vulcan=true;
   }
   if(a.st.dragon)return dragonAttack(s,a,b,d,c,{aim,ready,melee,punish,mark,full,level});
   if(a.st.sword&&aim){
      if(full&&d<=a.st.range&&!b.down&&!b.retreat){special('ult');return}
      if(d<=impulseReach.knife&&!a.gatling&&(a.riposte||b.guard&&b.guardTime>.19)){c.fire=c.assist=true;return}
      if(d<10&&!a.rail&&skill){special('rail');return}
      if(melee){c.melee=true;return}
      if(ex&&skill){special('ex');return}
      if(d<64&&a.reload)c.vulcan=true
   }
   if(a.st.sf&&mark?.slot==='J'&&!a.rail&&aim&&d<148&&d>18){special('rail');return}
   if(o.allowBurst!==false&&skill&&aim&&wantsCut(a,d)){special('rail');return}
   if(full&&!a.st.sword&&skill&&(aim||a.nodes)&&d<146&&(a.id!==RAPTOR||d<42)){
      special('ult');return
   }
   if(aim&&d<34&&a.id===RAPTOR&&ex&&(b.guard||skill&&d>13&&!punish&&!a.chain)){special('ex');return}
   if(melee&&(a.chain||punish||level&&mark||o.aggressive||a.overdrive||d<10)){
      if(!level&&!a.chain&&!a.riposte&&t<o.caution)return;
      c.up=c.down=c.dashHeld=false;c.melee=true;
      if(!a.chain&&!a.act){
         if(!level)o.caution=t+1.45;
         o.weave=s.rand()<[0,.34,.56][level];
         c.x=0;c.z=1;
         if(a.sprint>.33&&d<16&&!b.airborne&&s.rand()<[.06,.24,.42][level])c.z=-1
      }
      return
   }
   if(level&&mark&&aim&&t-mark.last<.5){
      if(mark.slot==='J'&&ex&&(punish||mark.count>=2)&&(a.st.sf||[1,3,5,6].includes(a.id))){
         special('ex');return
      }
      if(mark.slot!=='J'&&gun){shot();return}
   }
   if(skill){
      if(a.st.sf&&a.sub&&!a.rail&&aim&&d<162){special('rail');return}
      if(a.nodes&&a.field&&!a.awake&&d<22){special('sub');return}
      const pods=!a.nodes||!a.field&&a.bank>=37&&a.nodes.every(n=>n.state==='dock');
      const open=!a.sub&&d<role.sub&&pods&&(clear||[0,2,3].includes(a.id))&&
         (d>15||[4,5,6].includes(a.id));
      if(open){special('sub');return}
      if(ex&&(a.id===SIEGE?d>23:a.id===CLERK?punish||a.desk.sampleKey===b.key&&a.desk.samples>=2||d<46:a.id===RAPTOR?d>10:true)){
         special('ex');return
      }
   }
   if(a.mag<a.st.mag*.3&&!a.reload&&(!clear||d>a.st.range*.72)){c.reload=true;return}
   if(!gun||t<o.rest)return;
   if(t>=o.volley){
      o.volley=t+[.54,.91,1.17][level]+s.rand()*.36;
      o.charge=!!(a.nodes&&a.mag>=4&&d>42&&s.rand()<.36)
   }
   if(a.nodes&&a.energy>32&&d<51&&a.mag<=2&&!a.charge)c.assist=true;
   if(a.nodes&&!o.charge&&a.charge>.032)return; // release J between taps
   c.fire=true;
   if(o.volley-t<.17)o.rest=t+(a.aiLevel===PERFECT?.06:[.91,.54,.29][level]+s.rand()*.39)
}
export function pilotCommand(s,a,hazard=false){
   const t=s.t,o=a.bot,level=skillRank(s,a);
   o.pilot=true;
   if(t>=o.switchAt){
      selectTarget(s,a);o.switchAt=t+.78+s.rand()*.54
   }
   const b=a.target;
   if(!up(b))return {};
   if(a.st.dragon&&a.awake&&!o.ascended){
      // Awakening replaces the whole kit. Do not carry a held ice chord
      // or a preference for the old form's buttons into the sword form.
      o.ascended=true;o.cmd={};o.think=0;o.used=null;
      if(!s.mission)o.skill=t
   }
   if(o.target!==b.key){o.target=b.key;o.think=0;o.cmd={};o.running=false;o.charge=false;a.fireBuf=a.meleeBuf=0;a.request=''}
   if(a.st.sf&&a.act?.kind==='ult')return {assist:s.opponents(a).length>1};
   if(t<o.think){
      if(a.stun||a.down||a.fall||a.launch)return o.recovering?{...o.cmd}:{};
      if(b.dead||o.recovering)return {};
      if(b.down||b.inv>.12){
         if(!a.st.dragon)return {};
         const {x,z,up,down,dashHeld}=o.cmd;
         return {x,z,up,down,dashHeld}
      }
      return {...o.cmd}
   }
   o.think=t+reaction(s,a)*(.91+s.rand()*.23);
   o.recovering=!!(a.stun||a.down||a.fall||a.launch);
   const c={};
   if(o.recovering)Object.assign(c,retreat(s,a,o,level));
   else{
      const role=tacticsFor(a.id),d=distance(a,b),clear=s.line(a,b);
      move(s,a,b,d,clear,role,o,c,level);
      sight(a,b,d,clear,level,c);
      const threat=a.aiLevel!==PERFECT&&defend(s,a,b,d,o,c,level,hazard);
      if(!threat&&a.st.dragon)flyDragon(s,a,b,d,clear,c,level);
      if(o.allowBurst!==false&&(!s.training||s.watching)&&a.resolve>=100&&!a.awake&&!a.fatigue&&!a.act&&
         (threat||!b.down&&clear&&d<Math.max(34,role.range+31)))c.awaken=true;
      if(!threat&&!(c.awaken&&(a.nodes||a.st.dragon))){
         if(o.allowBurst!==false&&b.down&&a.act?.heavy&&a.act.connected&&a.gauge>=100&&a.nodes){
            c.ult=true
         }else if(b.down||b.inv>.12){
            if(!a.st.dragon){c.z=d<14?-.42:0;c.dashHeld=false}
            if(a.mag<a.st.mag*.55)c.reload=true
         }else if(facing(a,b)<1.22&&d<=tracking(a)&&t>(a.aiLevel===PERFECT?.06:[1.45,1.09,.67][level])){
            attack(s,a,b,d,clear,role,o,c,level)
         }
      }
   }
   // Edge-triggered buttons must not be repeated during reaction time.
   if(a.st.sf&&a.wings>9.5&&s.opponents(a).length>1)c.subHeld=true;
   o.cmd={subHeld:c.subHeld,x:c.x,z:c.z,up:c.up,down:c.down,dashHeld:c.dashHeld,melee:c.melee,
      block:c.block,fire:c.fire&&!c.fireTap,assist:c.assist};
   return c
}
