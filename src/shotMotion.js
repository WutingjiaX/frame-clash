import {smoothstep} from './common.js';

// The simulation's recoil timer also drives muzzle flash and replication.
// Give each rig a separate, longer visual follow-through, in seconds.
//             length, arm travel, shoulder twist, suspension, barrel rise
const profiles=[
 [.78,1.34,.44,.48,.29], // rifle
 [1.04,1.81,.39,.76,.38], // heavy cannon
 [.64,1.43,.49,.46,.31], // alternating scatterguns
 [.84,1.56,.51,.56,.32], // shield and rifle
 [.59,1.17,.54,.39,.17], // alternating palm jets
 [.69,1.45,.42,.54,.21], // swivel chair
 [.81,1.48,.48,.51,.30], // photon rifle
 [.56,1.18,.32,.38,.22], // viewfinder
 [.68,1.23,.31,.45,.23], // coupled rifles
 [.74,1.39,.47,.51,.26]  // sword pack rifle
];
function arc(t,start,peak,hold,end){
 return smoothstep(t,start,peak)*(1-smoothstep(t,hold,end))
}
export function shotMotion(rig,a,dt,blocked){
 const m=rig.shotMotion??={age:2,last:0,side:-1,power:1};
 const [length,travel,twist,drop,lift]=profiles[rig.id]||profiles[0];
 const timer=a.recoilTime??(a.recoil||0)*.148;
 const fired=timer>m.last+.002||a.shots>m.number;
 m.number=a.shots;m.last=timer;
 if(blocked||a.dead||a.down||a.stun>0||a.broken>0||a.guard||a.tech>0){
    m.age=2;m.carry=null
 }else if(fired){
    // A burst settles into the braced pose. Carry the current displacement
    // across a retrigger, even when the new shot uses the opposite hand.
    const side=a.gunSide||-1;
    if(m.age<length){
       const c=m.carry??={};
       c.pull=m.side===side?m.pull:0;
       c.rise=m.side===side?m.rise:0;c.rock=m.rock;c.sink=m.sink;c.turn=m.turn;c.brace=m.brace
    }else m.carry=null;
    m.age=Math.min(dt,.022)*.5;
    m.side=side;
    m.power=timer>.18?1.14:1
 }else m.age=Math.min(2,m.age+dt);
 const t=m.age/length;
 // Keep the impact fast. Give the recoil apex, counterstroke and return
 // independent time, so a heavy round doesn't slow the input response.
 // Stagger the kick along the chain. The weapon is already returning
 // as the knees bottom out. A second shot starts from this exact pose.
 const arm=arc(t,0,.079,.19,.52);
 const load=arc(t,.028,.159,.266,.605);
 const returnStroke=arc(t,.365,.59,.68,.98);
 const c=m.carry,prev=1-smoothstep(m.age,0,.082);
 const blend=(v,last)=>c?v+(last-v)*prev:v;
 m.pull=blend(travel*m.power*(1.24*arm-.23*returnStroke),c?.pull);
 m.rise=blend(lift*m.power*(1.31*arc(t,.037,.142,.235,.53)-.25*returnStroke),c?.rise);
 m.turn=blend(m.side*twist*m.power*(1.24*load-.41*returnStroke),c?.turn);
 m.sink=blend(drop*m.power*1.29*arc(t,.058,.272,.415,.92),c?.sink);
 m.rock=blend(travel*m.power*(.255*load-.119*returnStroke),c?.rock);
 m.brace=blend(arc(t,0,.16,.55,1),c?.brace);
 m.hold=1-smoothstep(t,.72,1);
 return m
}
