// A motion is selected once per stroke. Switching SEED on/off during hitstop
// must not swap the edge being swept partway through its active frames.
const cut=(form,len,contact,pause)=>({form,len,contact,pause});
export const poleCuts=[
   cut('reap',.378,.36,.056),cut('reverse',.36,.36,.059),
   cut('vault',.406,.40,.068),cut('return',.388,.38,.072),
   cut('breaker',.59,.49,.118)
];
export const poleThrust=[cut('lance',.473,.52,.064),cut('lever',.54,.344,.086)];
export const poleSpin=cut('wheel',.627,.426,.084);
// Phase relative to contact. Start after the pommels latch and end with
// the live ribbon. Sample both ends twice per percent of the rapid turn.
export const spinWindow={start:-.23,end:.33,samplesPerCycle:200};
export const poleOver=[cut('cross',.417,.39,.078),cut('rise',.48,.43,.091)];
// Even out of SEED the last two pommels lock during the overhead windup.
export const cleave=cut('cleave',1.13,.622,.151);
export const rearEdge=h=>h.form==='reverse'||h.form==='return'||h.form==='rise';
export const poleKey=h=>h.form+(h.form==='reap'&&h.style==='counter'?'Counter':'');
export function linkedTiming(step,counter){
   const move=poleCuts[step];
   return counter?{...move,contact:.249}:move
}
