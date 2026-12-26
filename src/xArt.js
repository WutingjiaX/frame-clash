import {T,V,sides} from './common.js';
import {paint} from './geometry.js';

const carbon=paint(0x242934,.58,.34),ink=paint(0x131922,.65,.26),edge=paint(0x465360,.37,.63);
const red=paint(0xc83844,.46,.32),face=paint(0xb0866d,.54,.48),glass=paint(0x122338,.13,.77);
export const xPalette=[carbon,ink,edge];

function helmet(hull){
 hull.loft([[-.28,0,.12,.56,.69,.18],[-.04,0,.08,1.07,1.05,.21],[.53,0,.03,1.19,1.15,.23],[.74,0,-.04,.93,.98,.19]],face);
 hull.plate([[-.43,-.03],[-.25,-.31],[.2,-.39],[.46,-.06],[.27,.02]],.52,.09,edge);
 hull.loft([[.42,0,-.08,1.32,1.21,.19],[.72,-.04,-.11,1.39,1.23,.24],[.97,-.09,-.15,1.03,.94,.26],[1.08,-.16,-.14,.49,.51,.14]],ink);
 for(let index=0;index<7;index++){
    const x=-.58+index*.185,crest=.87+.10*Math.sin(index*.87);
    hull.plate([[x-.13,crest-.11],[x+.07,crest],[x+.19,crest-.14],[x-.13,.42+.12*Math.cos(index*2)]],.51+.045*Math.cos(index),.21,index%3?ink:carbon);
 }
 hull.plate([[.20,.83],[.41,1.18],[.40,.99],[.64,1.07],[.51,.78]],-.21,.32,carbon);
 hull.pair(()=>{
    hull.plate([[-.61,.63],[-.44,.77],[-.46,.26],[-.61,.04],[-.69,.34]],.08,.88,ink);
    hull.cyl(.59,.18,.02,.18,.13,edge,'x',10);
    const lens=[[.045,.42],[.23,.48],[.57,.45],[.55,.24],[.43,.10],[.22,.08],[.10,.19]];
    hull.plate(lens,.637,.095,edge,'z',.09);
    hull.plate(lens.map(([x,y])=>[.31+(x-.31)*.9,.29+(y-.29)*.86]),.698,.035,glass);
    hull.rod([.55,.40,.63],[.64,.32,-.08],.032,edge,6);
    hull.rod([.18,.392,.722],[.34,.412,.722],.014,paint(0x8b9aaf),5);
 });
 hull.rod([-.12,.36,.664],[.12,.36,.664],.035,edge,6);
}
function jacket(hull){
 hull.loft([[-.58,0,.01,1.54,1.10,.27],[-.25,0,0,1.77,1.23,.28],[.97,0,-.04,2.48,1.58,.34],[1.48,0,-.12,2.53,1.42,.34],[1.64,0,-.1,1.37,1.02,.18]],carbon);
 hull.box(0,.73,.76,.20,.86,.07,ink,.025);
 for(const y of [.59,.87])hull.cyl(0,y,.81,.038,.031,edge,'z',8);
 hull.pair(()=>{
    hull.plate([[.12,1.24],[.52,1.68],[.94,1.52],[.75,1.00],[.34,1.25],[.12,1.05]],.70,.12,ink,'z',.06);
    hull.rod([.94,1.52,-.43],[.97,1.49,.65],.107,ink,6);
 });
 for(const side of sides){
    const offset=side<0?-.12:.23;
    hull.at(side*.87+offset,.59,.82,[-.04,0,-side*.14],()=>{
       hull.box(0,0,0,.20,2.09,.116,ink,.035);
       hull.box(0,.46,.064,.19,.082,.022,red);
       hull.box(0,.32,.065,.222,.12,.04,edge,.02);
    });
 }
 hull.at(.13,-.43,.86,[.035,-.07,-.20],()=>{
    hull.box(0,0,0,1.71,.97,.60,ink,.12);hull.box(-.68,.01,.24,.31,.91,.33,carbon,.065);
    hull.box(.10,.51,-.05,.62,.23,.35,edge,.06);hull.cyl(-.59,.52,-.02,.125,.10,edge,'y');
    for(const [z,radius,depth,finish] of [[.31,.45,.17,edge],[.46,.41,.27,ink],[.60,.435,.075,edge],[.665,.36,.075,ink],[.71,.30,.043,glass],[.735,.17,.03,paint(0x284859,.16,.6)]])hull.cyl(.12,0,z,radius,depth,finish,'z',24);
    hull.cyl(.21,.11,.76,.05,.016,paint(0x8ab9c4,.22,.5),'z',8);
 });
}
export function xArmor(hull,part,side){
 if(part==='head')helmet(hull);
 else if(part==='chest')jacket(hull);
 else if(part==='upperArm'){
    hull.cyl(0,-.8,0,.34,1.25,edge,'y',10);
    hull.loft([[-.89,0,.01,.87,.85,.17],[-.35,0,0,1.01,1,.22],[.11,0,0,.86,.90,.20]],carbon);
 }else if(part==='forearm'){
    hull.loft([[-1.42,0,0,.46,.55,.13],[-.94,0,0,.61,.69,.16],[-.32,0,-.01,.74,.80,.18],[-.08,0,-.01,.58,.65,.14]],edge);
    hull.box(0,-.69,.32,.46,.84,.14,carbon,.055);
    if(side>0){hull.box(0,-1.13,0,.65,.33,.69,ink,.055);hull.box(.30,-1.13,0,.17,.40,.44,edge,.043);hull.box(.39,-1.13,0,.035,.29,.33,glass,.018)}
 }else return false;
 return true
}
const down=V(0,-1,0),direction=V(),upper=new T.Quaternion(),lower=new T.Quaternion();
export function foldArms(arm,elbow,side,weight){
 upper.setFromUnitVectors(down,direction.set(-side*.13,-.86,.76).normalize());
 lower.setFromUnitVectors(down,direction.set(-side*1.43,.27+side*.14,.22+side*.11).normalize());
 lower.premultiply(upper.clone().invert());
 arm.quaternion.slerp(upper,weight);elbow.quaternion.slerp(lower,weight)
}
