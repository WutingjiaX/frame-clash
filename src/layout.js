export const EDGE=106,CEILING=67;
export function makeCover(idx){
 const props=[];
 if(idx===3)return props;
 function add(x,z,w,d,h,kind,hp=0){props.push({id:props.length,x,z,w,d,h,kind,hp,breakable:hp>0,alive:true,left:x-w/2,right:x+w/2,near:z-d/2,far:z+d/2})}
 if(idx===0){
  for(const s of [-1,1]){
    add(39*s,17*s,19,23,13,0,560);add(66*s,-36*s,20,29,25,0);
    add(15*s,-32*s,14,9,6,1,254);add(37*s,-63*s,17,10,8,1,310);
    add(81*s,58*s,18,28,15,0,595);add(86*s,7*s,12,16,7,1,290);add(8*s,79*s,22,11,6,1,240)
  }
 }else if(idx===1){
  for(const s of [-1,1]){
    add(33*s,0,24,18,24,2);add(71*s,18*s,19,28,38,2);add(54*s,61*s,35,16,14,2);
    add(26*s,-54*s,21,24,12,2);add(80*s,-56*s,13,13,9,1,240);
    add(9*s,29*s,11,8,5,1,185)
  }
 }else{
  for(const s of [-1,1]){
    add(57*s,0,21,21,22,3);add(30*s,52*s,15,17,13,3,500);
    add(66*s,-68*s,24,18,16,0,670);add(31*s,-16*s,10,10,7,3,280);
    add(78*s,44*s,17,10,8,1,270)
  }
 }
 return props
}
