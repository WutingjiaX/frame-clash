import {rewardLevel} from './pilotLevels.js';
import {SQUAD} from './content/modes.js';
import {missionById,recordMission} from './campaigns.js';

// Pilot progress belongs to a callsign. A battle only reads its start-of-sortie copy.
export const skills=[
 {name:'格斗',hint:'近战、突刺伤害',rate:1.5},
 {name:'射击',hint:'远程、浮游炮伤害',rate:1.2},
 {name:'技量',hint:'装填、技能冷却',rate:-1},
 {name:'防御',hint:'承受伤害',rate:-1},
 {name:'回避',hint:'移动、冲刺速度',rate:1},
 {name:'命中',hint:'锁定转向速度',rate:1.5}
];
export const maxSkill=20, maxLevel=31, pointsPerLevel=2;
export const fresh=()=>({xp:0,points:[0,0,0,0,0,0],revision:0,battles:0,wins:0,history:[],campaigns:{}});
export const total=points=>points.reduce((sum,n)=>sum+n,0);
export const levelCost=level=>100+16*(level-1);
export function rank(xp){
 let level=1,value=xp;
 while(level<maxLevel&&value>=levelCost(level)){value-=levelCost(level);level++}
 const capped=level===maxLevel;
 return {level,value:capped?0:value,goal:capped?0:levelCost(level),budget:(level-1)*pointsPerLevel,capped}
}
const validPoints=points=>Array.isArray(points)&&points.length===skills.length&&
  skills.every((_,i)=>Number.isInteger(points[i])&&points[i]>=0&&points[i]<=maxSkill);
export const validBuild=(points,xp)=>validPoints(points)&&total(points)<=rank(xp).budget;
export const earnsXP=cfg=>!cfg.watch&&!cfg.previewFinish&&[0,1,4,6,7,8].includes(cfg.mode);
// Paid for completing the sortie, plus outcome, completed waves and difficulty.
export const victoryXP=40;
export const waveXP=mode=>[4,8].includes(mode)?12:0;
export function earnings(config,result={},firstSortie=false){
 const {mode,online,mission}=config;
 const diff=rewardLevel(config);
 const base=online?95:mission?100:[70,95,0,0,100,0,120,125,80][mode];
 const clear=mode===8?result.cleared:mode===4?result.wave-(result.win?0:1):0;
 const stages=mission?(result.stars||0)*15:Math.min(15,Math.max(0,clear||0))*waveXP(mode);
 const bonus=result.draw?18:result.win?victoryXP:0;
 const difficulty=online?0:[0,10,25,40][diff];
 const first=firstSortie?30:0;
 return {base,bonus,stages,difficulty,first,xp:base+bonus+stages+difficulty+first}
}
export function credit(profile,id,cfg,result,at=Date.now()){
 const grant=earnings(cfg,result,profile.battles===0),before=profile.xp;
 const xp=before+grant.xp;
 const m=missionById(cfg.mission);
 const campaigns=m&&result.win?recordMission(profile,m,result):profile.campaigns;
 const receipt={...grant,id,at,before,after:xp,mode:cfg.mode,online:!!cfg.online,slot:cfg.slot,
   ...(cfg.mode===SQUAD?{blue:cfg.blue||2,red:cfg.red||2}:null),
   ...(m?{mission:m.id,stars:result.stars}:null),
   win:!!result.win,draw:!!result.draw,levels:rank(xp).level-rank(before).level};
 return {receipt,profile:{...profile,xp,campaigns,revision:profile.revision+1,battles:profile.battles+1,
   wins:profile.wins+Number(receipt.win),history:[receipt,...profile.history].slice(0,6)}}
}

export const boostScale=cfg=>cfg.online?(cfg.fair?0:.5):1;
export const effect=(points,i,scale=1)=>points[i]*skills[i].rate*scale;
export function rated(st,points,scale=1){
 if(!scale||!validPoints(points)||!total(points)||total(points)>(maxLevel-1)*pointsPerLevel)return st;
 const [strike,shoot,cycle,armor,speed,track]=skills.map((_,i)=>1+effect(points,i,scale)/100);
 const aptitude={strike,shoot,cycle,armor,scatter:1-points[5]*.025*scale};
 // Own the adjusted chassis, never mutate the global roster or an opponent.
 return {...st,aptitude,speed:st.speed*speed,dash:st.dash*speed,drive:st.drive*speed,
    reload:st.reload*cycle,exCD:st.exCD*cycle,subCD:st.subCD*cycle,
    turn:st.turn*track,accel:st.accel*track}
}
export function attackPower(a,kind){
 const tune=a.st?.aptitude;
 if(!tune||kind==='fireSupport'||kind==='naval')return 1;
 return kind==='slash'||kind==='thrust'||kind==='auxM'?tune.strike:tune.shoot
}
export const cycleTime=(a,seconds)=>seconds*(a.st?.aptitude?.cycle??1);
