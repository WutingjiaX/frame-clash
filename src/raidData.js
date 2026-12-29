export {RAID} from './content/modes.js';
export const raidBosses=[
 {name:'精神力高达 Mk-II',code:'MRX-010',model:'raid_psycho',color:'#edaaff',hp:49000,scale:1,
  pilots:['罗莎米娅·巴达姆','普露二号'],ultimate:'全方位米加粒子炮',
  parts:['躯干','左炮臂','右炮臂','反射背包','腰部炮组'],skills:['米加粒子炮','指部光束炮','反射浮游炮','脉冲震荡'],
  tactic:'先摧毁反射背包，切断交叉火网。击破炮臂可减少指部光束，击破腰炮可削弱齐射。',
  speed:8.6,range:26,flank:.32,turnRate:.96,clearance:12,stepTime:.49,lift:1.75,ankle:[140,699,2],
  floor:798,sockets:[[0,164,58,3.1],[-169,263,39,2.35],[169,263,39,2.35],[0,75,-84,2.9],[0,280,75,2.46]],
  arm:[128,126,0],elbow:[151,218,6]},
 {name:'毁灭高达',code:'GFAS-X1',model:'raid_destroy',color:'#ff966c',hp:57000,scale:1,
  pilots:['史黛拉·露西耶','斯汀·奥克雷'],ultimate:'热离子炮全火力齐射',
  parts:['躯干','左炮臂','右炮臂','背部圆盘','腰部装甲'],skills:['三联热离子炮','集束导弹雨','圆盘扫射','脉冲震荡'],
  tactic:'优先打掉背部圆盘，封锁四门长炮和环形扫射。胸口三联炮仍可独立发射。',
  speed:6.4,range:43,flank:.51,turnRate:.71,clearance:15,stepTime:.62,lift:1.54,ankle:[156,880,5],
  floor:978,sockets:[[0,400,68,3.2],[-158,476,48,2.65],[158,476,48,2.65],[0,229,-152,3.55],[0,531,56,2.55]],
  arm:[104,361,0],elbow:[135,434,18]}
];
export const raidMap=2;
export const raidSpec=c=>raidBosses[c.boss===1?1:0];
export const drawingScale=.04;
export const discPivot=[0,405,-124];
export const shoulderBend=.72,elbowBend=.44;
export const chargeTime=2.1;
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
export function deployment(time,start){
 if(start==null)return 0;
 const age=time-start;
 return ease(age/1.18)*(1-ease((age-chargeTime-.35)/.92))
}
// Pose and targeting share the hinge trajectory, including on remote clients.
export function discPose(u){
 return [Math.PI*.5*u,213*Math.sin(u*Math.PI*.5),124*u*u]
}
export function armPitch(part,t,start,burst,stagger,siege=false){
 if(t<stagger)return .19*Math.sin((stagger-t)*3);
 const age=t-start;
 // Finger beams and rocket barrages have different rail dwell times.
 // Lead with one shoulder, preload, fire in pulses and release the brace.
 const cycle=siege?.065:.04;
 const fire=siege?1.24:.69;
 const local=age-(part===2?.043:0);
 const load=ease(local/.11)*(1-ease((local-.11)/.15));
 const raise=ease((local-.052)/(siege?.69:.365))*(1-ease((age-fire-.31)/(siege?.53:.61)));
 const volley=age-fire+cycle*3;
 const impulse=ease(volley/.11)*(1-ease((volley-cycle*6)/.24));
 const kick=impulse*(.055+.024*Math.sin(volley*Math.PI*2/cycle));
 const settle=ease((age-fire-.35)/.32)*(1-ease((age-fire-.67)/.27));
 return -.035*Math.sin(2*t+part)*(1-raise)+.092*load-.93*raise-kick+.076*settle-.35*burst
}
