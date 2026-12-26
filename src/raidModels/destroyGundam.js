import {raidBosses,discPivot} from '../raidData.js';
import {PI} from '../common.js';
import {hinge,surface} from './armor.js';

const onyx=0x222633,slate=0x343b49,rim=0x515b69,iron=0x6f7d8b,ash=0x939fae,
      moon=0xc4d3df,snow=0xe3e7ee,voidInk=0x080f1c,grey=0x8c94a2,blue=0x7481a1,
      blood=0x8c2027,scarlet=0xd23a31,lava='#ff3829',yellow=0xffd521,gem='#13ffca';
function mask(g){
 const s=surface(g),{rod,plate,box,loft,ball,pair,line,hoop}=s;
 rod(iron,[0,368,0],[0,320,0],21,17);
 ball(onyx,0,311,0,30,32,33,40);
 for(const y of [311,317])rod(slate,[0,y-3,-2],[0,y,-2],32,33,40);
 loft(scarlet,[[268,0,-2,15,37,3],[272,0,0,19,47,3],[292,0,0,21,49,2]]);
 box(onyx,0,282,24,13,19,8,1.6);box(voidInk,0,283,28,9,15,3,.8);
 box(0x007964,0,284,30,6,11,2,.6);box(gem,0,284,31.2,3,8,1,.3);
 loft(slate,[[284,0,6,18,37,3],[299,0,6,50,50,6],[307,0,6,54,54,5]]);
 plate(voidInk,[[-22,306],[22,306],[17,321],[0,330],[-18,321]],34,16,.7);
 plate(scarlet,[[-18,311],[0,319],[18,311],[14,325],[-14,325]],34.5,11,.65);
 loft(moon,[[315,0,25,10,25,2],[319,0,28,35,24,4],[333,0,26,27,23,3],[342,0,25,11,25,3]]);
 plate(snow,[[-6,320],[-3,317],[3,317],[6,320],[5,336],[-5,336]],42,8,.85);
 plate(blood,[[-4,322],[0,320],[4,322],[3,333],[-3,333]],43,2,.3);
 rod(lava,[0,326,43],[0,326,44],1.4);
 loft(scarlet,[[335,0,37,5,7,1],[340,0,40,7,9,1],[351,0,41,9,9,1]]);
 pair(()=>{
    plate(0x08775e,[[3,313],[17,308],[14,313],[6,315]],36,5,.35);
    plate(gem,[[6,313],[15,309],[13,312],[7,314]],37,3,.15);
    for(const y of [320,332]){
       box(slate,27,y,20,13,13,19,2.2);
       rod(voidInk,[28,y,30],[28,y,32],4);
       hoop(ash,28,y,32,3.6,.86)
    }
    box(iron,18,329,33,7,22,9,.75);box(onyx,18,329,38,5,19,1,.2);
    for(let i=0;i<3;i++)line(moon,[[16,322+i*6,39],[20,324+i*6,39]],.6);
    box(ash,10,324,39,6,1.1,1,.25);box(ash,10,329,39,6,1.1,1,.25);
    plate(yellow,[[0,299],[71,261],[73,263],[5,307],[0,314]],41,6,.6);
    line('#fff063',[[0,304,42],[69,263,42]],.77)
 });
 plate(yellow,[[-5,301],[0,293],[5,301],[0,313]],43,7,.56);
 s.finish()
}
function muzzle(s,x,y,z,w,h){
 const {box,rod,line,hoop}=s;
 box(slate,x,y,z-26,w+7,h+9,61,4);
 box(moon,x,y,z+3,w+2,h+2,9,3);
 box(voidInk,x,y,z+7,w-3,h-3,4,2);
 box(blood,x,y,z+9,w-6,h-6,2,2);
 for(let i=0;i<12;i++){
    const a=PI*i/6;
    line(scarlet,[[x,y,z+10],[x+(w/2-5)*Math.cos(a),y+(h/2-5)*Math.sin(a),z+10]],.67)
 }
 rod(voidInk,[x,y,z+10],[x,y,z+11],4);
 hoop(lava,x,y,z+11,3.6,.78)
}
function hull(g){
 const s=surface(g),{loft,plate,box,rod,line,pair}=s;
 loft(onyx,[[346,0,-9,101,88,11],[370,0,-4,160,122,14],[425,0,0,140,108,12],[460,0,-2,89,81,8]]);
 loft(slate,[[426,0,17,84,72,12],[461,0,8,49,67,10],[495,0,4,56,65,10]]);
 loft(onyx,[[357,0,46,47,64,5],[396,0,57,48,76,5],[442,0,44,42,56,5],[470,0,30,21,44,5]]);
 muzzle(s,0,401,87,34,44);
 box(onyx,0,504,-9,139,70,97,7);
 box(rim,0,394,-61,94,85,36,6);
 pair(()=>{
    loft(ash,[[420,43,0,17,57,3],[444,39,1,16,61,4],[488,38,7,26,70,4]]);
    loft(slate,[[358,48,42,42,58,6],[382,48,55,47,77,6],[423,48,48,47,66,5],[456,30,21,14,41,3]]);
    muzzle(s,47,392,86,43,29);
    plate(scarlet,[[60,415],[77,422],[67,446],[55,440],[67,429]],54,59,1.2);
    rod(iron,[70,365,0],[121,364,0],25);
    plate(onyx,[[72,329],[86,300],[149,283],[167,338],[123,390],[88,398]],53,106,3);
    plate(slate,[[72,341],[86,314],[155,298],[162,341],[129,390],[90,397]],58,12,2);
    plate(onyx,[[78,351],[95,339],[155,325],[161,342],[128,386],[96,392]],60,7,1.5);
    line(rim,[[78,349,62],[95,337,62],[157,323,62]],1);
    plate(slate,[[-55,303],[56,303],[57,347],[37,362],[-49,365]],164,35,2,'side');
    box(scarlet,165,322,0,11,20,79,4);box(voidInk,171,322,0,4,12,69,3);
    box(blood,174,322,0,3,5,63,1);
    plate(rim,[[70,481],[89,478],[131,589],[127,602],[81,549]],26,94,2);
    box(scarlet,43,521,-53,56,94,30,2)
 });s.finish()
}
function skirt(g){
 const s=surface(g),{loft,box,pair,plate}=s;
 loft(slate,[[465,0,43,44,36,4],[482,0,60,43,57,5],[570,0,60,29,58,3],[580,0,57,21,45,4]]);
 loft(scarlet,[[470,0,79,23,18,4],[477,0,81,30,24,5],[508,0,79,18,26,3]]);
 loft(slate,[[557,0,54,27,53,5],[584,0,50,25,44,3],[663,0,43,16,31,2]]);
 box(iron,0,549,86,29,50,16,5);
 for(const y of [541,558]){
    box(moon,0,y,93,25,19,12,4);box(voidInk,0,y,100,17,11,3,2)
 }
 pair(()=>{
    plate(slate,[[27,480],[71,475],[85,503],[76,548],[55,580],[29,592]],70,55,3);
    plate(onyx,[[30,485],[59,479],[76,518],[66,547],[36,577]],74,9,2);
    plate(yellow,[[48,479],[65,477],[69,499],[53,493]],76,7,1.2)
 });s.finish()
}
const spec=raidBosses[1];
function leg(g,left){
 const s=surface(g,left),{loft,rod,box}=s;
 rod(ash,[51,506,0],[101,687,5],37);
 loft(grey,[[514,60,-3,74,74,13],[558,69,-1,86,99,11],[643,95,2,78,92,9],[678,99,0,48,70,6]]);
 rod(iron,[66,677,0],[130,677,0],31,33);
 box(moon,99,670,35,26,60,26,3);
 s.finish();
 knee(hinge(g,'knee',[left?-105:105,677,0]),left)
}
function knee(g,left){
 const s=surface(g,left),{rod,box,loft,plate,line}=s;
 loft(slate,[[667,102,-9,43,78,13],[687,105,-13,101,118,23],[728,108,-20,127,146,25],[763,117,-19,113,133,22],[808,129,-10,75,89,15]]);
 plate(onyx,[[88,681],[109,660],[115,733],[103,767],[87,804],[72,777],[67,732]],56,31,1.4);
 plate(slate,[[105,645],[132,629],[148,693],[154,734],[111,748]],84,46,2.3);
 plate(iron,[[105,645],[132,629],[139,653],[112,661]],87,20,1);
 plate(onyx,[[114,662],[140,654],[153,734],[117,743]],87,15,1);
 plate(onyx,[[-30,696],[15,684],[39,700],[47,743],[17,785],[-19,780],[-39,741]],163,37,2,'side');
 plate(rim,[[-26,706],[8,696],[31,708],[31,737],[10,767],[-15,751]],165,7,1.2,'side');
 box(onyx,166,724,0,6,26,25,1.5);
 for(let i=0;i<5;i++)box(rim,169,715+i*4,0,3,1.6,20,.35);
 loft(onyx,[[734,119,0,69,69,8],[748,126,4,68,86,9],[815,142,12,99,105,12],[860,151,17,113,126,19,-19,3]]);
 loft(slate,[[747,129,36,39,38,4],[812,146,43,66,57,10],[860,146,34,78,67,10,-20,0]]);
 loft(scarlet,[[808,141,5,99,112,10,20,8],[817,144,8,109,129,13,20,9],[859,151,4,126,156,14,-6,30],[865,151,4,127,155,15,-10,30]]);
 plate(ash,[[48,832],[117,787],[99,902],[38,936]],164,41,2.2,'side');
 plate(scarlet,[[91,859],[105,844],[173,816],[194,851],[109,887]],87,37,2);
 plate(onyx,[[97,813],[135,750],[172,811],[106,842]],84,41,1.2);
 s.finish();
 ankle(hinge(g,'ankle',[left?-spec.ankle[0]:spec.ankle[0],spec.ankle[1],spec.ankle[2]]),left)
}
function ankle(g,left){
 const s=surface(g,left),{rod,box,loft,plate,line}=s;
 rod(ash,[151,848,5],[160,913,7],30,24);
 loft(onyx,[[856,157,10,70,103,12],[893,161,27,87,148,14],[939,170,28,94,175,19],[952,173,30,93,171,19]]);
 loft(slate,[[907,160,-63,52,36,6],[926,163,-61,71,48,7],[976,169,-56,84,59,9]]);
 plate(ash,[[130,866],[153,836],[185,973],[145,974]],-78,21,1.5);
 for(let i=0;i<4;i++)box(rim,149+i*5,886+i*17,-100,22,2,4,.4);
 plate(rim,[[42,829],[119,789],[101,899],[68,923]],177,22,2,'side');
 for(let i=0;i<4;i++)box(iron,165,826+15*i,-95,31,4,16,1);
 loft(slate,[[876,159,65,36,26,6],[897,169,93,33,32,3],[937,181,124,40,19,5]]);
 box(ash,158,886,72,31,24,32,2);
 for(const k of [-1,1]){
    const x=165+k*36,t=206+k*69;
    rod(ash,[x-14,910,65],[x+14,910,65],18);
    rod(iron,[x-16,910,65],[x+16,910,65],12);
    rod(grey,[x-21,910,65],[x+21,910,65],14);
    rod(moon,[x-22,910,65],[x+22,910,65],11);
    loft(ash,[[888,x,72,26,34,4],[902,x,84,32,64,4],[928,x+12+k*6,115,37,87,6],[959,t-9,151,44,121,6],[976,t,165,33,126,3]]);
    line(iron,[[x-9,903,117],[x+14,903,117]],.85)
 }
 s.finish()
}
function arm(g,left){
 const s=surface(g,left),{loft,rod}=s;
 rod(rim,[99,351,-2],[131,443,19],28,21);
 loft(ash,[[362,107,-1,55,52,8],[404,118,10,49,49,6],[446,135,17,26,36,3]]);
 rod(iron,[123,409,6],[138,451,22],17);
 rod(ash,[111,409,28],[126,451,45],9,10,8);
 rod(rim,[110,406,28],[112,412,31],11,11,8);
 s.finish();
 elbow(hinge(g,'elbow',[left?-spec.elbow[0]:spec.elbow[0],spec.elbow[1],spec.elbow[2]]),left)
}
function elbow(g,left){
 const s=surface(g,left),{rod,box,loft,plate,line,ball}=s;
 rod(onyx,[135,434,18],[156,494,47],35,39,40);
 rod(slate,[135,434,18],[138,444,23],36,36,40);
 rod(scarlet,[154,487,44],[162,507,55],40,37,40);
 rod(rim,[162,507,55],[166,518,61],31,26);
 rod(blackGlass,[166,518,61],[170,528,66],20);
 box(iron,171,535,69,34,32,31,4);
 // Each knuckle has a palm socket, two phalanges and its own emitter.
 for(let j=0;j<4;j++){
    const z=56+j*9,x=175+j*3;
    ball(ash,x,540,z,6,6,5,12);
    rod(moon,[x,540,z],[x-5,557,z+3],5.1,4.6,10);
    rod(grey,[x-5,557,z+3],[x-20,562,z+2],4.6,4.2,10);
    rod(moon,[x-20,562,z+2],[x-29,553,z+2],4.2,4,10);
    rod(voidInk,[x-29,553,z+2],[x-30,552,z+2],3)
 }
 rod(ash,[174,529,85],[159,530,94],6);rod(moon,[159,530,94],[153,545,92],5.5);
 rod(iron,[153,468,19],[195,454,1],15);
 // The shield is a triangular emitter, leaning away from the wrist.
 plate(blue,[[-55,437],[-45,406],[-28,432],[12,427],[40,394],[70,411],[72,454],[47,488],[23,533],[0,534],[-27,482]],214,17,2,'side');
 plate(rim,[[210,414],[232,479],[267,577],[253,585],[194,452],[166,405]],30,22,1.4);
 plate(blue,[[174,389],[209,434],[236,480],[273,594],[258,590],[202,492],[166,395]],38,22,1.5);
 for(const z of [-45,75]){
    rod(rim,[201,432,z],[174,386,z],9,8);
    rod(scarlet,[174,386,z],[170,379,z],8,7)
 }
 for(const y of [502,526])box(iron,228,y,11,24,6,82);
 plate(0x056d6f,[[184,427],[211,449],[225,482],[202,463]],42,16,1.6);
 plate(gem,[[189,435],[209,451],[219,476],[205,462]],45,6,1);
 plate(0x047572,[[-35,464],[-5,425],[16,449],[-8,495]],221,11,1.5,'side');
 plate(gem,[[-28,463],[-6,433],[9,450],[-8,485]],224,7,1,'side');
 line(moon,[[252,547,30],[239,514,30]],2);
 rod(iron,[246,541,19],[273,606,21],8,6);rod(ash,[273,606,21],[278,621,21],6,4);
 s.finish()
}
const blackGlass=0x171923;
function backpack(g){
 const s=surface(g),{rod,loft,plate,box,line,ball,hoop,pair}=s;
 const disk=(x,y,z,r,d,color)=>rod(color,[x,y,z-d],[x,y,z],r,r,56);
 disk(0,405,-84,199,109,iron);
 disk(0,405,-76,183,11,rim);
 disk(0,405,-72,143,9,slate);
 box(rim,0,416,-88,143,118,81,13);
 loft(iron,[[177,0,-152,80,77,11],[226,0,-134,119,115,12],[266,0,-124,104,119,8]]);
 box(iron,0,424,-222,116,151,106,7);
 box(ash,0,426,-275,83,127,15,4);
 for(const y of [405,413,421])box(rim,0,y,-284,49,3,4,.8);
 plate(iron,[[-24,340],[24,340],[30,381],[15,399],[-15,399],[-30,381]],-282,4,1);
 plate(iron,[[-22,479],[22,479],[26,435],[-26,435]],-282,4,1);
 plate(slate,[[-52,310],[0,208],[52,310]],-185,26,2);
 plate(gem,[[-10,245],[0,232],[10,245],[0,258]],-211,5,.7);
 pair(()=>{
    const point=(a,r=1)=>[r*310*Math.cos(a),405+r*295*Math.sin(a)];
    const arc=(start,end,r=1,n=40)=>Array.from({length:n+1},(_,i)=>point(start+(end-start)*i/n,r));
    const half=arc(-1.065,1.065);
    // Two separate shells with an open horizontal channel in front.
    plate(blue,[...half,[121,642],[159,568],[105,510],[105,308],[160,243],[121,174]],-99,47,3);
    // Radiused outer lip, curving in towards the four fan wells.
    s.sector(blue,0,405,-1.065,1.065,[[170,160,-192],[223,209,-189],[261,249,-179],[289,274,-159],[308,293,-135],[312,297,-114],[311,296,-100],[305,289,-93]]);
    for(const k of [-1,1]){
       s.sector(blue,0,405,k<0?-1.065:.15,k<0?-.15:1.065,[[308,293,-102],[297,282,-86],[271,258,-69],[247,234,-59],[211,197,-55],[184,171,-60]]);
    }
    const upper=[...arc(-1.065,-.118,.945),[295,360],[268,351],[194,351],[154,354],[125,317],[160,243],[121,174]];
    for(const flip of [1,-1]){
       const path=upper.map(([x,y])=>[x,405+(y-405)*flip]);
       plate(blue,path,-75,39,3);
       plate(scarlet,[point(-1.065*flip),point(-.925*flip),[148,405-240*flip],[128,405-237*flip]],-91,60,1.2);
       const h=405-flip*133;
       disk(218,h,-61,49,32,rim);disk(218,h,-55,46,8,iron);disk(218,h,-51,42,5,slate);
       hoop(moon,218,h,-51,42,5);
       for(let j=-2;j<=2;j++){
          const dy=j*16,span=Math.sqrt(39*39-dy*dy),v=[];
          for(const [x,y] of [[-span,dy-6.7],[span,dy-6.7],[span,dy+6.7],[-span,dy+6.7]])
             v.push([218+x*.81+y*.586*flip,h-x*.586*flip+y*.81]);
          plate(moon,v,-48,6,.9)
       }
       // Aft blisters and recesses.
       ball(moon,201,405-flip*71,-189,34,64,36);
       for(let j=-1;j<=1;j++)ball(iron,201+j*17,405-flip*(79+(j===0?22:-2)),-218,5,13,5,14);
    }
    // Recess the side channels behind a curved rim.
    for(const flip of [-1,1]){
       const bevel=[[147,349],[258,349],[278,355],[293,367],[299,382],[301,405],[291,405],[289,380],[278,366],[259,361],[146,361]];
       plate(blue,bevel.map(([x,y])=>[x,405+(y-405)*flip]),-73,24,2)
    }
    plate(rim,[[154,358],[262,358],[283,368],[296,391],[295,411],[280,428],[257,441],[154,441]],-94,12,3);
    line(iron,[[202,403,-91],[243,403,-91],[253,394,-91],[283,394,-91]],1);
    line(iron,[[243,403,-91],[253,411,-91],[283,411,-91]],1);
    line(blue,[[223,360,-91],[250,383,-91],[271,383,-91]],1.2);
    // Ten red perimeter barrels per half, indexed to the actual sweep origins.
    for(let i=0;i<10;i++){
       const a=(i-4.5)*.214,[x,y]=point(a),[u,v]=point(a,.84);
       rod(blue,[u,v,-110],[x,y,-108],8,13);
       rod(scarlet,[x,y,-108],[x+11*Math.cos(a),y+11*Math.sin(a),-108],12.5,10);
       ball(scarlet,x+9*Math.cos(a),y+9*Math.sin(a),-108,10,10,10,18);
       rod(voidInk,[x+18*Math.cos(a),y+18*Math.sin(a),-108],[x+20*Math.cos(a),y+20*Math.sin(a),-108],4);
       rod(blue,[x,y,-108],[u,v,-161],11,2,18)
    }
    box(iron,202,405,-202,65,82,44,6);
    for(const side of [-1,1])line(rim,[[176,405+side*41,-221],[188,405+side*39,-224],[207,405+side*39,-224]],1);
    plate(iron,[[218,353],[295,376],[295,438],[223,457],[198,424],[198,378]],-205,48,3);
    plate(0x77808b,[[217,362],[273,380],[273,429],[217,449],[204,424],[204,379]],-252,4,1.2);
    box(yellow,287,407,-233,15,66,48,2);
    for(let i=0;i<2;i++)line(rim,[[230,375+i*6,-258],[264,386+i*6,-258]],.85);
 });s.finish()
}
function cannons(g){
 const s=surface(g),{pair,rod,box,loft,plate}=s;
 pair(()=>{
    // Two pairs in depth. The front view hides the rear pair.
    box(iron,62,411,-219,54,237,119,6);
    box(ash,63,411,-264,51,246,31,5);
    box(grey,63,383,-286,39,120,19,4);
    for(const k of [1,-1]){
       box(rim,63+20*k,380,-297,1,113,2,.35);
       box(moon,63+15*k,548,-316,1,36,1,.3)
    }
    for(let j=0;j<3;j++)box(iron,63,478+j*6,-281,39,2,4,.55);
    box(ash,63,361,-299,33,59,9,3);
    rod(iron,[63,369,-286],[63,369,-308],14);
    loft(iron,[[484,63,-225,53,108,5],[521,63,-242,53,125,6],[620,63,-246,45,134,7,-19,9],[634,63,-250,42,125,6,-17,8]]);
    plate(rim,[[42,493],[82,493],[80,568],[42,568]],-299,16,2);
    for(let j=0;j<2;j++){
       const z=-209-j*47;
       for(const [a,b,r,R,c] of [[235,311,18,18,rim],[78,242,18,18,moon],[59,80,18,18,slate],[40,59,17,18,moon],[22,40,13,14,snow],[19,23,10,11,voidInk],[238,252,20,20,rim],[250,278,15,15,onyx]]){
          rod(c,[60,a,z],[60,b,z],r,R,36)
       }
       for(let i=0;i<6;i++)rod(iron,[60,252+i*4,z],[60,254+i*4,z],16);
       rod(slate,[60,196,z-16],[60,249,z-16],2,11,14)
    }
 });s.finish()
}
export function destroyGundam(root){
 root.userData.at=[0,978,0];
 const body=hinge(root,'GFAS-X1',[0,978,0]);hull(body);
 const head=hinge(body,'head',[0,348,0]);mask(head);
 const disc=hinge(body,'storm-disc',discPivot);backpack(disc);
 // Lift the disc on a pair of telescoping columns as it rolls forward.
 const hoist=hinge(body,'disc-lift',[0,396,-95]),struts=surface(hoist);
 struts.pair(()=>{
    struts.rod(onyx,[42,396,-95],[42,351,-95],21,18);
    struts.rod(iron,[42,352,-95],[42,296,-95],13);
    for(const y of [303,346,355,384])struts.rod(rim,[42,y,-95],[42,y-4,-95],19)
 });
 struts.finish();
 const guns=hinge(disc,'quad-cannons',[0,356,-230]);cannons(guns);
 const belt=hinge(body,'waist',[0,486,52]);skirt(belt);
 const legs=[],elbows=[];
 const arms=[-1,1].map(sign=>{
    const a=hinge(body,'arm-shield-'+sign,[sign*spec.arm[0],spec.arm[1],spec.arm[2]]);arm(a,sign<0);
    elbows.push(a.getObjectByName('elbow'));
    const hip=hinge(body,'hip-'+sign,[sign*57,521,0]);
    leg(hip,sign<0);
    legs.push({hip,knee:hip.getObjectByName('knee'),ankle:hip.getObjectByName('ankle')});
    return a
 });
 return {hoist,legs,elbows,body,mask:head,parts:[body,...arms,disc,belt],guns}
}
