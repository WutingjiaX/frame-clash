import {localSeats,pilotSettings} from './pilotLevels.js';
import {SQUAD,RAID,ARMADA} from './content/modes.js';
import {squadData} from './formation.js';
// Only gameplay commands enter the tape. It never sees browser events, chat,
// credentials, camera motion, local models or an XP amount.
const keys=['up','down','fire','fireTap','melee','meleeTap','dash','dashHeld','lock','block','sub','subHeld','assist','vulcan',
 'ex','ult','aux1','aux2','aux3','part','board','home','salvo','order','dummy','reload','skip'];
// Above the original axes so previous recordings keep their exact meaning.
const bits=1<<keys.length,awakeBit=bits*4096*4096;
// A signed 12-bit axis covers combined keyboard + stick + on-screen input.
const clampAxis=n=>Math.max(-2047,Math.min(2047,Math.round((n||0)*640)));
export function readFrame(code){
 const mask=code%bits,axes=Math.floor((code%awakeBit)/bits);
 const cmd={x:(axes%4096-2048)/640,z:(Math.floor(axes/4096)-2048)/640};
 for(let i=0;i<keys.length;i++)if(mask&(1<<i))cmd[keys[i]]=true;
 if(code>=2*awakeBit)cmd.rail=true;
 if(code%(2*awakeBit)>=awakeBit)cmd.awaken=true;
 return cmd
}
export class FlightTape{
 constructor(){this.rows=[]}
 frame(input){
    let mask=0;
    for(let i=0;i<keys.length;i++)if(input[keys[i]])mask|=1<<i;
    const x=clampAxis(input.x),z=clampAxis(input.z),code=(input.rail?2*awakeBit:0)+(input.awaken?awakeBit:0)+mask+bits*((x+2048)+(z+2048)*4096);
    const list=this.rows,n=list.length;
    if(n&&list[n-1]===code)list[n-2]++;else list.push(1,code);
    // The local simulation and verifier use the same subpixel stick sample.
    return {...input,x:x/640,z:z/640}
 }
 action(name){this.rows.push(0,name)}
}
export const maxFrame=4*awakeBit;
export function launchData(sim){
 const {cfg,seed}=sim;
 const {mode,slot,enemy,ally,other,map,diff,kits}=cfg;
 const cpu = sim.mission ? {} : pilotSettings(cfg, localSeats(cfg).map(s => s.key));
 return {mode,slot,enemy,ally,other,map,diff,kits,seed,...cpu,intro:sim.cd>0,...(mode===SQUAD||mode===RAID||mode===ARMADA?squadData(cfg):null),...(mode===RAID?{boss:cfg.boss}:null),
    ...(sim.mission?{mission:sim.mission.id,support:!!cfg.support}:null)}
}


// V8, WebKit and Node math intrinsics need not agree on the least significant
// bit of trigonometric results. Snap the integrated chassis state to a micron
// after the solver. Otherwise an AI pursuit can branch on an old rounding error.
// Resolve exact half steps consistently even after atan2(sin(yaw),cos(yaw)).
const snap=n=>Math.round(n*1e6+1e-5)/1e6;
function snapVector(v){v.set(snap(v.x),snap(v.y),snap(v.z))}
export function syncPose(a){
 snapVector(a.p);snapVector(a.v);snapVector(a.kick);snapVector(a.ddir);
 a.spin=snap(a.spin);a.yaw=snap(a.yaw);a.pitch=snap(a.pitch);a.speed=snap(a.speed)
}
