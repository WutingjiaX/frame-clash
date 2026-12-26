export function command(sim,segment){
 const a=sim.player,b=a.target;
 if(a.dead||!b)return {};
 const d=b.p.distanceTo(a.p),t=sim.t;
 const pulse=n=>t>=n&&t<n+.009;
 switch(segment){
   case 0:return {up:t<.93||t>2.37&&t<2.81,down:t>2.98&&t<3.4,sub:pulse(.44),dash:pulse(.77)||pulse(1.96)||pulse(3.34),x:t<1.46?.82:t<2.96?-.61:.01,z:t<3.58?.774:.37,fire:true,melee:d<33,ex:t>4.2&&d>27&&d<52};
   case 1:return {up:t>1.1&&t<1.57,x:t<1.67?-.61:.03,z:t<2.64?.97:-.91,dash:pulse(.14)||pulse(.92),sub:pulse(.6),ex:t>1.36&&d<54&&d>13,fire:1,melee:d<34||t>1.82&&t<2.31};
   case 2:return {up:t%5.32<1.18,x:t<2?.37:Math.sin(t*1.19),z:d>65?.71:.095,fire:1,ex:t>1.9&&t%6>2.4&&d>19,sub:t>.32,dash:t%3.17<.021,ult:a.gauge>=99.99,melee:d<18};
   case 3:return {up:t%6<.841,x:Math.cos(t*.83),z:Math.max(-1,Math.min(1,(d-60)/14)),fire:1,sub:true,
     melee:d<15,meleeTap:!!a.act?.connected&&!a.meleeBuf&&a.act.t/a.act.len>.51,
     ex:d<28&&d>15,ult:a.gauge>=99,dash:b.act?.kind==='orbit'&&a.dashCD<=0||d<28&&Math.round(t*120)%170===0};
 }
}
export function setup(s){
 const shared={ally:1,enemy:0,other:2,diff:1,mode:0,map:2,slot:1};
 return {...shared,...[{slot:0,map:0,mode:1,ally:2,enemy:1,other:2},{slot:2,map:1,mode:0,enemy:0},{diff:1,slot:1,enemy:2},{diff:1,slot:0,enemy:2}][s]}
}
