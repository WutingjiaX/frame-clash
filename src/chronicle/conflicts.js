import {V,sat} from '../common.js';
import {centerOf} from '../simulation/rules.js';

const pct=x=>Math.round(100*x)+'%';
const left=d=>d.left.toFixed(1)+' s';
const number=d=>d.living.length+' 敌';
function fragments(d,start){
 for(let i=0;i<3;i++){
    const n=start+i,a=d.site('卫星残块 0'+(n+1),'debris',[-48,12,58,45,-7,-54][n],82,515,{y:19+11*i});
    a.fallPath={to:d.s.base.p.clone(),time:14.5+i*(4-d.s.cfg.diff*.55)-d.s.cfg.diff*1.6}
 }
 d.focus()
}
function jammer(d,x,z){
 return d.site('宽频干扰车','jam',x,z,810,{focus:true})
}
function dropSignal(d){
 d.route('evac',[[-38,25],[48,19],[-18,-51]],'放行',1.28,15);
 d.clock([51,42,32]);d.next=d.s.t+1.8
}

export const conflicts={
 trail:{
    start(d){
       d.go(0,'发现引擎尾迹，趁风沙吹散它之前赶过去。');
       d.route('trail',[[34,11],[-53,62],[-23,-51]],'热迹');
       d.clock([16,12,9.5]);d.next=1.3
    },
    tick(d,dt){
       if(d.nav){
          if(!d.left)return d.fail('沙尘覆盖了航迹。按住 W 和 Shift 追踪，触碰热迹后冲刺条会回满。');
          d.rain('rock',2.85,10,1.3);
          d.order(left(d),'热迹 '+d.visited+' / 3　·　接触后刷新计时');
          const prev=d.visited;
          if(d.follow(dt)){
             d.go(2,'确认转向！沙丘后有断后部队，突破包围。');
             d.refit(0);
             d.reinforceAt=d.s.t+7.4;
             d.deploy(2,'近卫机',-25,45,1030);
             d.deploy(0,'侧翼狙击机',51,64,890)
          }else if(prev!==d.visited){
             d.clock([16,12,9.5]);
             if(!prev)d.go(1,'已锁定第一处。冲刺条回满了，继续追！')
          }
       }else{
          if(d.reinforceAt&&(d.s.t>=d.reinforceAt||d.living.length<2)){
             d.reinforceAt=0;d.deploy(1,'重装断后机',18,32,1630,{ace:true});
             d.s.say('断后队长已到达，注意重火力！',d.radio)
          }
          d.order(number(d),d.reinforceAt?'重装机接近　·　抢先击破一架':'清空断后队　·　保留自身耐久');
          if(d.done)d.win(d.longest<=6,d.health>=.65,'最慢一段 '+d.longest.toFixed(1)+' 秒　　自身耐久 '+pct(d.health),'trail')
       }
    }
 },
 nightmare:{
    start(d){
       d.go(0,'高热源急速接近！立刻躲到蓝色标记处，架盾挡住冲击。');
       d.route('shelter',[[39,39]],'防护阴影',1,20);
       d.clock([14,11.5,9.5]);d.leak=0
    },
    tick(d,dt){
       const p=d.p,s=d.s;
       if(d.nav){
          const n=d.nav;
          const dist=Math.hypot(p.p.x-n.at.x,p.p.z-n.at.z);
          n.inside=dist<=n.radius;
          n.hold=sat(n.hold+dt*(n.inside&&s.flight.block?2.7:-5));
          if(!d.stage){
             d.order(left(d),n.inside?'进入阴影　·　保持 F，等待冲击':'W + Shift　·　冲入残骸阴影');
             if(!d.left){
                if(!n.inside)return d.fail('冲击波越过残骸。按 W 和 Shift 第一时间进入蓝圈，保持 F。');
                d.go(1,'闪光到达！保持 F，冲击波还没有过去。');
                d.blastPos=V(18,44,174);d.blastAt=s.t;
                s.emit('nova',{a:p,pos:d.blastPos.clone()});d.clock(3.5)
             }
          }else{
             if(!n.inside||n.hold<.98)d.leak+=dt;
             d.order(left(d),'保持 F　·　护盾负荷 '+pct(d.leak/1.28));
             if(d.leak>1.28)return d.fail('防护崩溃。进圈后提前按住 F，等到冲击波完全消散再放开。');
             if(!d.left){
                d.nav=null;d.waypoints=[];p.guard=false;
                d.defend('残舰',2800,-33,-71,27);
                d.go(2,'外围舰队还在！打断追兵瞄准，保住最后的残舰。');
                d.screen(2,1100,'猎杀队');d.deploy(1,'重炮追击机',-52,-68,1460,{y:31,ace:true})
             }
          }
       }else{
          d.order(number(d),'按 Tab 优先打断锁定残舰的追兵');
          if(d.done)d.win(d.leak<1e-4,d.integrity>=.7,'护盾中断 '+d.leak.toFixed(2)+' 秒　　残舰耐久 '+pct(d.integrity),'afterglow')
       }
    }
 },
 tempest:{
    start(d){
       d.defend('回收舰',3600);
       d.lost=0;fragments(d,0);d.go(0,'殖民卫星外壳剥落！拦截正在接近的残块。')
    },
    tick(d){
       const s=d.s;
       if(d.stage<2){
          for(const a of d.living)if(s.t-a.timeIn>=a.fallPath.time){
             a.dead=true;a.hp=0;d.breach(930);d.lost++;
             s.emit('fleetKill',{pos:centerOf(a),velocity:a.v.clone(),ship:false})
          }
          if(!s.base.hp)return d.fail('回收舰解体。优先拦截倒计时最短的残块。');
          if(s.cfg.diff&&s.t>=(d.shrapnelAt||2)){
             d.shrapnelAt=s.t+[0,5.4,4.1,3.5][s.cfg.diff];
             const point=centerOf(d.p);
             d.warn('rock',point.clone().add(V(-48,72,22)),point,12,1.65,445)
          }
          const b=d.priority();
          if(b)d.order(Math.max(0,b.fallPath.time+b.timeIn-s.t).toFixed(1)+' s','最近撞击　·　Tab 优先锁定　·　漏过 '+d.lost);
          if(!d.stage&&(d.done||s.t>=14-s.cfg.diff*1.5)){
             d.go(1,'另一面也在剥落！第二批残块已进入射程。');
             fragments(d,3);d.refit(0)
          }else if(d.stage===1&&d.done){
             d.go(2,s.cfg.diff?'回收舰现场整备完毕！注意侧翼，突破封锁。':'回收舰开始转向！击退阻拦的机动小队。');
             if(s.cfg.diff)d.refit(.2*(1-d.lost/6));
             d.screen(2,1170,'封锁部队');
             if(s.cfg.diff>=2)d.deploy(2,'侧翼拦截机',63,-42,790,{y:33,battery:false})
          }
       }else{
          d.order(number(d),'击退拦截机　·　保护回收舰');
          if(d.done)d.win(d.lost===0,d.health>=.6,'拦截残块 '+(6-d.lost)+' / 6　　回收舰耐久 '+pct(d.integrity),'fall',1.93)
       }
    }
 },
 dakar:{
    start(d){
       d.defend('转播天线',3350);
       d.airtime=d.staticTime=0;
       jammer(d,37,37);jammer(d,-42,13);
       d.screen(2,915,'提坦斯警备机');d.go(0,'信号中断。找到金色标记的干扰车，优先摧毁！')
    },
    tick(d,dt){
       const j=d.living.filter(b=>b.model==='jam');
       if(j.length)d.staticTime+=dt;
       else d.airtime+=dt;
       if(!d.stage&&!j.length){
          d.go(1,'全球转播恢复。拦截追兵，保住议会的天线。');
          d.refit(.05)
       }
       if(d.stage===1&&d.airtime>=11){
          jammer(d,36,-57);
          d.deploy(2,'提坦斯突击机',-51,-17,1230,{ace:true});
          d.go(2,'天线后方有干扰源！转播只剩最后一段。')
       }
       d.order(pct(sat(d.airtime/25)),j.length?'转播暂停　·　干扰车 '+j.length+' 辆':'直播中　·　打断对天线的炮击');
       if(d.airtime>=25)d.win(d.staticTime<=22,d.integrity>=.7,'中断 '+d.staticTime.toFixed(1)+' 秒　　天线耐久 '+pct(d.integrity),'broadcast',2)
    }
 },
 maelstrom:{
    start(d){
       d.go(0,'沿外环包抄。按 W 和 Shift 飞过三道制导门！');
       d.route('gate',[[54,-9],[38,67],[-49,39]],'制导门',0,12);
       d.clock([43,34,26]);d.next=1
    },
    tick(d,dt){
       if(d.nav){
          if(!d.left)return d.fail('舰队合围失败。用 W 和 Shift 沿蓝线通过三道门。');
          if(d.s.t>=d.next){
             d.next=d.s.t+2.31;d.volley('cross',V(-10,34,13),5,0,1.45,420)
          }
          d.order(left(d),'制导门 '+d.visited+' / 3　·　穿过蓝环');
          if(d.follow(dt)){
             d.refit(.08);d.go(2,'合围完成。击破炮口的火控装置和守备队！');
             d.site('火控装置','jam',28,-41,1370);
             d.screen(2,1100,'控制区守卫')
          }else if(!d.stage&&d.visited)d.go(1,'第二道门在右舷。飞过它，封闭最后的缺口。')
       }else{
          d.order(number(d),'摧毁火控装置和守备队');
          if(d.done)d.win(!d.impacts,d.routeTime<=18,'环绕用时 '+d.routeTime.toFixed(1)+' 秒　　交叉火力命中 '+d.impacts+' 次','gryps')
       }
    }
 },
 crossfire:{
    start(d){
       d.defend('激光炮',3900);
       const a=d.deploy(2,'提坦斯指挥机',0,61,3150,{key:true,ace:true,y:30});
       d.lead=a;
       const red=d.screen(2,1170,'提坦斯护卫');
       d.rivals=[-1,1].map((k,i)=>{
          const b=d.deploy(i,'阿克西斯先遣机',k*60,7,1550,{purple:true,battery:false,y:28});
          b.target=red[i];red[i].target=b;return b
       });
       a.target=d.p;d.clock(28);
       d.go(0,'两军正在交火！金色指挥机正在逼近激光炮。')
    },
    tick(d){
       const red=d.living.filter(b=>b.team===1);
       if(!d.stage&&(d.age>=4||d.lead.hp<d.lead.max))d.go(1,'让紫色机队牵制护卫。优先压制指挥机！');
       if(d.stage===1&&d.lead.dead)d.go(2,'指挥机已坠毁，清理红色护卫，守到激光炮充满。');
       d.order(pct(1-d.left/d.duration),'红方 '+red.length+' 架　·　紫方 '+d.living.filter(b=>b.team===2).length+' 架');
       if(!red.length&&!d.left&&d.p.kills>0){
          d.win(d.integrity>=.75,d.purpleKills===0,'激光炮耐久 '+pct(d.integrity)+'　　击破紫方 '+d.purpleKills+' 架','laser',2.44)
       }
    }
 },
 dublin:{
    start(d){
       d.defend('停机坪',3230);d.screen(3,920,'拦截部队');
       d.go(0,'最后三批市民还在机场！清空起飞航线。');
       d.next=3.8
    },
    tick(d,dt){
       d.rain('rock',d.stage?3.52:4.87,11,d.stage?1.72:2.4);
       if(!d.stage){
          d.order(number(d),'保护机场　·　避开卫星碎片');
          if(d.done){
             d.go(1,'起飞区净空。按 W 接近信标，按住 F 放行。');
             dropSignal(d)
          }
          return
       }
       d.order(left(d),'已放行 '+d.visited+' / 3　·　冲击波正在接近');
       if(!d.left)return d.fail('冲击波席卷了起飞区。接近信标时按住 F，绿灯亮起后继续前进。');
       if(d.follow(dt))d.win(!d.impacts,d.integrity>=.7,'市民撤离 3 / 3　　停机坪耐久 '+pct(d.integrity)+'　　碎片命中 '+d.impacts+' 次','dublin',2.77);
       else if(d.stage===1&&d.visited===2)d.go(2,'最后一个信标！天空正在塌下来。')
    }
 },
 moussa:{
    start(d){
       d.defend('牵引舰',3350);
       d.hooks=d.ring('外壁固定器','clamp',3,970,49,.153);
       d.screen(2,930,'量产掩护机');
       d.go(0,'锁定旋转的固定器。先打掉外壁上的三个金色目标。');
       d.next=2.35;d.released=0
    },
    tick(d){
       const s=d.s,count=d.hooks.filter(b=>b.dead).length;
       if(count>d.released){
          d.released=count;
          for(const a of d.hooks)if(!a.dead){
             // Preserve orbital phase when increasing angular speed.
             const k=a.track;k.phase-=(s.t-a.timeIn)*.11;k.rate+=.11
          }
          if(count===3)d.go(2,'牵引开始，清空周围的量产机。');
          else if(!d.stage)d.go(1,'旋转加快了！预判下一具固定器的位置。')
       }
       if(s.t>d.next&&count<3){
          d.next=s.t+5.28;d.volley('fan',V(59,24,84),4.8,.21)
       }
       d.order(count<3?count+' / 3':number(d),count<3?'固定器转速随破坏加快':'掩护牵引舰　·　追击残敌');
       if(d.done)d.win(d.integrity>=.7,s.t<=60,'牵引舰耐久 '+pct(d.integrity)+'　　'+s.t.toFixed(1)+' 秒','moussa',2.36)
    }
 },
 farewell:{
    start(d){
       d.lead=d.deploy(2,'新吉翁指挥机',3,47,3860,{ace:true,y:30});
       d.lead.stopAt=Math.round(d.lead.max*.53);
       d.go(0,'对方要求单独交战。它还藏着一轮浮游齐射。')
    },
    tick(d){
       const b=d.lead,s=d.s;
       if(!d.stage&&b.hp<=b.stopAt){
          b.stopAt=0;b.sealed=true;b.act=b.down=null;b.guard=false;
          b.v.setScalar(0);b.kick.setScalar(0);
          d.bits=d.ring('护盾攻击端','bit',3,640,42,.48,1.3);
          d.p.target=d.bits[0];d.refit(.14);
          d.go(1,'击落三个浮游攻击端，解除本机护盾！');
          d.next=s.t+1.45
       }
       if(d.stage===1){
          const bits=d.bits.filter(x=>!x.dead);
          if(!bits.length){
             b.sealed=false;b.stun=.44;b.inv=b.fall=0;b.exposed=2;
             d.p.target=b;d.go(2,'护盾断开。指挥机正面暴露，最后一击！')
          }else if(s.t>=d.next){
             for(const q of bits)d.volley('cross',centerOf(q),5,0,1.58,365);
             d.next=s.t+4.2
          }
       }
       d.order(d.stage===1?d.living.length-1+' 枚':pct(b.hp/b.max),d.stage===1?'击落攻击端　·　不要攻击护盾':'正面决斗　·　保持机动');
       if(b.dead)d.win(!d.impacts,d.health>=.45,'浮游齐射命中 '+d.impacts+' 次　　自身耐久 '+pct(d.health),'farewell',2.1)
    }
 }
};
