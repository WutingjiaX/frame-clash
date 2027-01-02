import {ZETA} from './content/roster.js';
import {SI,SF,WATARU,RX0} from './common.js';
// One acoustic identity per emitter. Pairs describe the leading transient
// and the material that rings out afterwards. Pitch jitter is applied later.
export const hulls=['stock','lockup','shutter','turbine','pulse','ratchet','core','shards'];
export const modulesFX={
 A:['breach','ratchet'],B:['jet','scatter'],C:['gauss','rip'],D:['splice','arc'],
 E:['lockup','punch'],F:['sink','core'],G:['discharge','rail'],H:['shieldPop','blast'],
 I:['fin','shimmer'],J:['trace','whip'],K:['shards','wash'],L:['servo','pips'],
 M:['tear','photon'],N:['turbine','charge'],O:['plate','debris'],
 U:['photon','shutter'],V:['shards','jet'],W:['charge','wash'],
 X:['arc','lockup'],Y:['pips','shimmer'],Z:['round','breach']
};
export const beams={
 longRifle:['ion','shimmer'],dragoon:['photon','pips'],xiphias:['gauss','plate'],calidus:['burn','press'],
 charged:['ion','arc'],shieldBeam:['shieldPop','press'],node:['fin','pulse'],
 drone:['pips','trace'],legion:['splice','shutter'],facts:['ratchet','scatter'],
 overShot:['tear','shieldPop'],singularity:['sink','rail'],
 signature:['photon','edge'],orbitals:['scatter','trace'],strike:['gauss','blast'],
 pierce:['rail','shear'],afterimage:['whip','splice'],discharge:['arc','shards'],
 fireSupport:['boom','discharge']
};
export const sustained={0:'cutter',3:'plasma',4:'flux',6:'vortex',[SF]:'flutter'};
export const flyTones={shell:'roll',mortar:'whistle',missile:'jet',auxB:'flutter',salvo30:'vortex',
 vulcan:'servo',gatling:'shimmer',pellet:'wash',pink:'whistle',blue:'flutter',gold:'flux'};
export const boltTones=['shimmer',null,null,'whistle','flux','flutter',null,'servo'];

// Endpoints are selected from damage provenance, not the attacker's current
// pose. A missile can land long after the pilot has drawn a sword.
const contacts={
 bolt:[['arc','crack'],null,null,['ion','stock'],['pulse','rip'],['ratchet','shutter'],['photon','trace'],['shutter','pips']],
 slash:[['edge','clash'],['ram','breach'],['tear','blade'],['arc','shear'],['plate','jet'],['shutter','press'],['rip','fin'],['splice','blade']],
 thrust:[['rail','edge'],null,null,null,['jet','punch'],null,null,['shutter','tear']],
 shell:{1:['gauss','shards'],3:['burn','ram']},
 missile:{2:['scatter','blast'],3:['breach','jet']},
 ult:{0:['cutter','trace'],3:['plasma','quake'],[SF]:['flutter','shutter']},
 pellet:['shards','round'],mortar:['whistle','boom'],rail:['rail','plate'],artillery:['quake','gauss'],
 drone:['pips','bolt'],node:['fin','crack'],shieldBeam:['shieldPop','lockup'],charged:['discharge','arc'],
 gatling:['round','ratchet'],vulcan:['bolt','shutter'],unibeam:['flux','punch'],legion:['splice','press'],
 pink:['pulse','pips'],gold:['shutter','shards'],blue:['scatter','stock'],facts:['ratchet','crack'],stamp:['ram','shutter'],
 wheel:['shear','whip'],gravity:['gravity','plate'],overShot:['shieldPop','blade'],overCut:['shear','horizon'],
 salvo30:['turbine','tear'],singularity:['vortex','gravity'],collapse:['horizon','quake'],
 pursuit:['thruster','scatter'],blink:['whip','blast'],ringPulse:['pulse','quake'],
 chainBurst:['blast','shards'],naval:['rail','boom'],signature:['photon','edge']
};
export function contact(id,key){
 if(id===SI&&key==='wheel')return ['fin','shear'];
 if(id===SI&&key==='overCut')return ['blade','quake'];
 if(id===SI&&key==='vulcan')return ['round','lockup'];
 if(typeof key==='string'&&key.startsWith('aux')&&modulesFX[key[3]])return modulesFX[key[3]];
 const v=contacts[key];
 return (typeof v?.[0]==='string'?v:v?.[id])||beams[key]||[hulls[id]||'plate','crack']
}

// Powered weapons have different starts, independently of their contact cues.
export const deploy={
 sub:[['shutter','pips'],['boom','whistle'],['scatter','jet'],['fin','turbine'],['charge','pulse'],['ratchet','splice'],['blade','shear'],['shutter','flux']],
 ex:[['edge','jet'],['charge','lockup'],['whip','flutter'],['round','thruster'],['punch','burn'],['shutter','stock'],['breach','sink'],['shutter','whip']],
 ult:[['charge','trace'],['breach','roll'],['turbine','arc'],['bolt','turbine'],['jet','splice'],['press','ratchet'],['burn','charge'],['shutter','vortex']],
 reload:[['stock','bolt'],['plate','round'],['shutter','ratchet'],['breach','round'],['pulse','servo'],['ratchet','press'],['lockup','fin'],['shutter','trace']],
 swing:[['blade','trace'],['arm','ram'],['tear','whip'],['edge','blade'],['jet','arm'],['shutter','arm'],['shear','arc'],['splice','whip']]
};
// Slot 7 is reserved by a separate camera rig on the collaboration branch.
hulls[SF]='blade';
boltTones[SF]='idle';
contacts.bolt[SF]=['ion','edge'];
contacts.slash[SF]=['whip','clash'];
deploy.sub[SF]=['servo','fin'];
deploy.ex[SF]=['core','charge'];
deploy.ult[SF]=['thruster','horizon'];
deploy.reload[SF]=['stock','servo'];
deploy.swing[SF]=['blade','splice'];

hulls[WATARU]='edge';boltTones[WATARU]='flux';
contacts.bolt[WATARU]=['arc','shimmer'];contacts.slash[WATARU]=['edge','breach'];
deploy.sub[WATARU]=['burn','whip'];deploy.ex[WATARU]=['shards','jet'];deploy.ult[WATARU]=['horizon','blade'];
deploy.reload[WATARU]=['edge','ratchet'];deploy.swing[WATARU]=['blade','turbine'];
hulls[SI]='plate';boltTones[SI]='trace';
contacts.bolt[SI]=['photon','stock'];contacts.slash[SI]=['blade','breach'];contacts.thrust[SI]=['jet','shear'];
deploy.sub[SI]=['fin','splice'];deploy.ex[SI]=['jet','blade'];deploy.ult[SI]=['breach','horizon'];
deploy.reload[SI]=['ratchet','servo'];deploy.swing[SI]=['whip','edge'];

hulls[RX0]='gauss';boltTones[RX0]='plasma';
contacts.bolt[RX0]=['gauss','discharge'];contacts.slash[RX0]=['shear','shards'];
contacts.thrust[RX0]=['breach','arc'];contacts.shell[RX0]=['blast','shutter'];
contacts.ult[RX0]=['horizon','gauss'];
deploy.sub[RX0]=['ratchet','pulse'];deploy.ex[RX0]=['shieldPop','ram'];
deploy.ult[RX0]=['core','discharge'];deploy.reload[RX0]=['shutter','lockup'];
deploy.swing[RX0]=['edge','servo'];

hulls[ZETA]='discharge';boltTones[ZETA]='shimmer';
contacts.bolt[ZETA]=['splice','photon'];contacts.slash[ZETA]=['arc','turbine'];
contacts.thrust[ZETA]=['plasma','splice'];contacts.shell[ZETA]=['breach','pips'];
contacts.ult[ZETA]=['sink','shear'];
deploy.sub[ZETA]=['breach','shimmer'];deploy.ex[ZETA]=['whistle','lockup'];
deploy.ult[ZETA]=['horizon','shimmer'];deploy.reload[ZETA]=['pips','gauss'];
deploy.swing[ZETA]=['shear','turbine'];
