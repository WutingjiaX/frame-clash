import {HINU,RAPTOR,SIEGE} from './content/roster.js';
import {impulseReach,units,MARK42} from './common.js';
import {keys} from './icons.js';
import {weaponName} from './simulation/match.js';

// These emitters have independent triggers, but no main simulation slot.
// Use the damage ledger's names for the hangar, combat panels and replay.
const extra=[
 ['vulcan','M/G','vulcan',0,'按住 M 或 G 连射，消耗推进能量。'],
 ['gatling','.+J','assist',0,'按住句号键和 J，右臂机枪持续射击。'],
 ['shieldBeam',';+J','block',0,'格挡中按 J 发射，盾牌损坏后停用。'],
 ['missile',';+I','block',3,'格挡中按 I 齐射四枚导弹，独立装填。']
];
export const barrier={kind:'barrier',i:2,name:'星环屏障',key:';+U',tip:'按住格挡再按 U，召回浮游炮结盾。再次按 U 解除。'};
const auxiliary=units.map((st,id)=>(id===HINU?extra:st.zeta?[
 extra[0],['bayonet','.+J','assist',1,'步枪枪口展开长刃突刺，命中后可接近战。'],
 ['confuse','.+K','assist',2,'投出旋转军刀，以步枪引发扇形光束，拦截附近炮弹。'],
 ['wire','.+U','assist',2,'62 米内拉回敌机，面对战舰或大型部位则牵引自身。']
 ]:st.sword?[extra[0],['gatling','.+J','assist',1,impulseReach.knife+' 米内踏步拔刀，命中自动四连。第二击削稳，末刺后可接 K 或 O。普通格挡消耗 42 点能量，精准格挡可反制。']]:st.dragon?[['vulcan','M/G','vulcan',3,'白虎戴上雷神之兜，刺出缠雷的冷气柱。'],['gatling','.+J','assist',0,'双手聚冰，三波共 57 枚冰弹交错散射。仅在出手后短暂微调弹道，觉醒后停用。']]:st.sf||st.unicorn?extra.slice(0,1):[]).map(
   ([kind,key,control,i,tip])=>({kind,key,control,i,tip,name:weaponName({st,id},kind)})
));
export const auxiliaryMoves=unit=>auxiliary[units.indexOf(unit)]||[];


// The hangar and the live player share the same order, labels and shortcuts.
// In particular, L is the sixth simulation slot but the third displayed weapon.
export function loadoutMoves(unit){
 const order=unit.zeta||unit.sf||unit.unicorn||unit.sword||unit.dragon?[0,1,5,2,3,4]:unit.moves.map((_,i)=>i);
 const moves=order.map(i=>({
    i,name:unit.moves[i],key:keys[i]??(unit.zeta||unit.sf||unit.unicorn||unit.sword||unit.dragon?'L':unit.pt30?';+O':'被动')
 }));
 if(unit===units[3])moves.splice(3,0,barrier);
 return moves.concat(auxiliaryMoves(unit))
}

// One fresh training battle per take, with ordinary controls at 120 Hz.
// Timings include the weapon's wind-up, impact pauses and recovery.
export function showcase(slot){
 const u=units[slot],nu=slot===HINU,flank=slot===RAPTOR,hammer=slot===SIEGE,comet=slot===MARK42;
 const takes=[];
 for(const m of loadoutMoves(u)){
   const add=(camera,frames,range,input,hint=m.key,variant='')=>takes.push({...m,camera,frames,range,input,hint,variant});
   if(u.zeta){
     const i=m.i, button=({bayonet:'fire',confuse:'melee',wire:'sub',vulcan:'vulcan'})[m.kind]||['fire','melee','sub','ex','ult','rail'][i];
     for(const wr of m.kind?[false]:[false,true]){
       const start=wr||i===4?166:44;
       const range=m.kind==='bayonet'?31:m.kind?42:[48,wr?49:15,46,60,wr?70:41,45][i];
       takes.push({...m,name:wr?u.flight[i]:m.name,variant:wr?'WR':'',
         hint:(i===4?'Ctrl → ':'')+(wr?'L → ':'')+m.key,frames:start+(i===1?390:i===4?348:298),range,
         camera:['rifle','blade','rain','beam','cleave','rifle'][i],
         input:n=>({awaken:i===4&&n===10,rail:wr&&n===24||i===5&&n===start,assist:!!m.kind&&m.kind!=='vulcan'&&n===start,
           ...button==='rail'?{}:{[button]:n===start||(!m.kind||m.kind==='vulcan')&&n>start&&n<start+({melee:204,fire:70,vulcan:102}[button]||0)}})
       });
     }
     continue
   }
   if(u.unicorn && !m.kind){
      const i=m.i, action=['fire','melee','sub','ex','ult','rail'][i];
      for(const awake of [false,true]){
        const start=awake?164:44;
        takes.push({...m,variant:awake?'觉醒':'',name:(awake?u.ascended:u.moves)[i],
          camera:(awake?['rifle','blade','swarm','blade','cleave','blade']:['rifle','blade','beam','blade','cleave','rain'])[i],
          jack:awake&&i===2,frames:start+(i===4?535:awake&&i===1?500:360),range:[46,14,34,26,47,37][i],
          hint:(awake?'Ctrl → ':'')+m.key,input:n=>({awaken:awake&&n===15,[action]:n===start||i===1&&n>=start&&n<start+(awake?354:148)})});
      }
      continue
   }
   if(u.dragon){
      if(m.kind==='gatling'){
         add('hail',300,43,n=>({assist:n===56,fire:n===56}));
         continue
      }
      const i=m.kind?6:m.i,action=['fire','melee','sub','ex','ult','rail','vulcan'][i];
      for(const superForm of [false,true]){
         const start=superForm?195:56;
         const camera=['rifle','blade','swarm','blade','cleave','shield','beam'][i];
         const range=(superForm?[28,14,16,39,41,15,13]:[32,14,32,25,41,18,32])[i];
         takes.push({...m,camera,frames:start+(i===4?360:244),range,
            variant:superForm?'觉醒':'',name:superForm?u.ascended[i]:m.name,
            hint:(superForm?'Ctrl → ':'')+m.key,input:n=>({awaken:superForm&&n===25,[action]:n===start||i===1&&n>=start&&n<start+149})})
      }
      continue
   }
   if(m.kind){
      const held=n=>n>=40&&n<182;
      switch(m.kind){
         case 'barrier':add('shield',360,34,n=>({block:n>=35&&n<52,sub:n===38||n===295}),'; + U','防御');break;
         case 'vulcan':add('rifle',255,27,n=>({vulcan:held(n)}),'按住 M 或 G');break;
         case 'gatling':if(u.sword){add('knife',298,18,n=>({assist:n===54,fire:n===54}),'. + J　拔刀 → 回钩 → 斜切 → 贯刺');break}add('rifle',255,30,n=>({assist:held(n),fire:held(n)}),'按住 . + J');break;
         case 'shieldBeam':add('beam',288,31,n=>({block:n>=34&&n<235,fire:n>=53&&n<230}),'格挡 + J');break;
         case 'missile':add('rain',264,48,n=>({block:n>=32&&n<87,ex:n===54}),'格挡 + I');break
      }
      continue
   }
   switch(m.i){
    case 0:
      add('rifle',nu?348:300,flank?18:nu?39:30,
        nu?n=>({dash:n===83,dashHeld:n>=83&&n<125,x:n>=83&&n<125?1:0,fire:n>=176&&n<268,fireTap:n===176})
          :n=>({fire:n>=46&&n<188,fireTap:n===46}),
        nu?'Shift + D　→　长按 J':u.sf?'长按 J　双枪合体':'长按 J');
      break;
    case 1:
      add('blade',u.sword?396:300,hammer?11:16,n=>({melee:n>=46&&n<(u.sword?256:hammer?129:u.melee.length===4?205:167),meleeTap:n===46}),'长按 K');
      break;
    case 2:
      add(hammer?'rain':comet?'beam':'swarm',nu?966:u.sf?610:376,hammer?32:26,
        n=>({sub:n===38||u.sf&&n===474,subHeld:n>=38&&n<90}),nu?'长按 U':u.sf?'长按 U　→　U 集火回收':m.key,nu?'进攻':'');
      break;
    case 3:
      if(nu)add('launcher',276,29,n=>({ex:n===70}));
      else if(u.sword)add('scissor',267,55,n=>({ex:n===52}),'I　突刺 → 交叉上挑');
      else if(flank||u.code==='X')add('flank',308,27,n=>({ex:n===46,x:n===46?1:0,melee:n>=125&&n<163,meleeTap:n===125}),'D + I　→　K');
      else add(hammer||u.pt30||u.sf||u.office?'beam':'blade',u.sf?410:320,hammer||u.pt30||u.sf?32:23,n=>({ex:n===52}));
      break;
    case 4:
      if(flank)add('blade',420,19,n=>({ult:n===42,fire:n>=80&&n<165,fireTap:n===80,melee:n>=200&&n<350,meleeTap:n===200}),'O　→　J　→　长按 K');
      else if(u.sword)add('cleave',414,84,n=>({ult:n===52}),'O　84 米自动追击 → 双刀连斩 → 合刀纵劈');
      else add(nu?'print':u.sf?'burst':comet?'swarm':hammer||u.office?'rain':'beam',
        nu?492:u.sf?590:comet?586:hammer?505:405,nu?20:u.sf?39:30,n=>({ult:n===52}));
      break;
    case 5:
      if(u.sword)add('pole',238,impulseReach.spin,n=>({rail:n===50}),'L　'+impulseReach.spin+' 米踏步 → 双刃横扫');
      if(u.sf)add('beam',231,36,n=>({rail:n===50}));
      if(u.pt30)add('blade',338,24,n=>({block:n>=36&&n<=44,ult:n===44}),'; + O');
      if(u.office)add('growth',356,24,n=>({fire:n===38,fireTap:n===38,sub:n===107,ex:n===215}),'被动　J → U → I');
      break
   }
 }
 if(u.sword){
    takes.push({name:'连结五连斩',key:'K',variant:'觉醒',camera:'pole',frames:444,range:18,
       hint:'点按 Ctrl → 长按 K　前后刃交替五连斩',input:n=>({awaken:n===25,melee:n>=110&&n<297})});
    takes.push({name:'觉醒手动连段',key:'U→I→K→L→O',variant:'',camera:'sunset',frames:634,range:28,initialHP:2500,
       hint:'点按 Ctrl → U → I → 点按 K → L → O',
       input:n=>({awaken:n===25,sub:n===110,ex:n===148,meleeTap:n===225,rail:n===273,ult:n===322})});
    takes.push({name:'短刀追击',key:'I → .+J → K',variant:'',camera:'pursuit',frames:618,range:impulseReach.thrust,
       hint:'I 突刺上挑 → . + J 短刀四连 → 长按 K',
       input:n=>({ex:n===52,assist:n===145,fire:n===145,melee:n>=225&&n<498})});
    takes.push({name:u.moves[4],key:'O',variant:'觉醒',camera:'cleave',frames:472,range:84,liftAt:2.18,
       hint:'点按 Ctrl → O　自动追击 → 合刀斜斩 → 反刃上挑 → 回旋纵劈',
       input:n=>({awaken:n===25,ult:n===110})})
 }
 return u.zeta||u.dragon||u.unicorn?takes.sort((a,b)=>Number(!!a.variant)-Number(!!b.variant)):takes
}
