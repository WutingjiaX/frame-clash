import {V,sat} from '../common.js';
import {centerOf} from '../simulation/rules.js';
import {markRange,missionTip} from '../campaigns.js';

const pct=v=>Math.floor(v*100)+'%';
const time=d=>d.s.t.toFixed(1)+' 秒';
const limit=d=>d.left.toFixed(1)+' s';
const enemy=d=>d.living.length+' 敌';
function drops(d,n){
 for(let i=0;i<n;i++){
    // Second lift descends on the opposite flank, under covering fire.
    const rank=d.s.cfg.diff,flank=rank&&n===2;
    const x=flank?72-i*128:(i-(n-1)/2)*45,z=flank?-20-i*12:25+i*12;
    const a=d.deploy(i===1?2:0,'空降突击机',x,z,605,{y:40+9*i,battery:false});
    a.drop=9.4+i*(rank?2.22:2.9)-rank;
    a.badge='降'
 }
 d.focus()
}
function listen(d){
 d.scanning=true;d.pulse=0;d.disarm();
 d.go(d.group,'水面发现航迹。按住 F 搜索，红圈出现后立即横移！','主动声呐');
 d.next=d.s.t+2.5
}

export const oneYear={
 canopy:{
    start(d){
       d.defend('基地闸门',3650);
       drops(d,3);d.go(0,'第一批三架！攻击降落伞下方的机体，抢在敌人着陆之前。')
    },
    tick(d){
       const rank=d.s.cfg.diff;
       if(rank&&d.s.t>=(d.coverAt||2.1)){
          const cover=d.living.find(a=>a.drop);
          if(cover){
             d.volley('cross',centerOf(cover),5.5,rank>=2?.23:0,1.65,390);
             d.coverAt=d.s.t+[0,5.3,4.2,3.6][rank]
          }
       }
       if(!d.stage&&(d.s.t>[13,11,9.5,8][rank]||d.done)){
          d.go(1,rank?'第二批从两侧切入！着陆越多，闸门损伤越重。按 Tab 拦截。':'第二批从云层切入，按 Tab 锁定离地面最近的空降机。');
          drops(d,2);d.refit(.06)
       }
       const air=d.living.filter(b=>b.drop);
       if(d.stage===1&&!air.length&&!d.done)d.go(2,'最后一批已着地，打断瞄准，不能让它们炸开闸门。');
       d.order(d.airKills+' / 5',air.length?'距着陆 '+Math.ceil(Math.min(...air.map(a=>a.drop*a.p.y/a.anchor.y)))+' 秒　·　Tab 优先截击':'地面残敌 '+d.living.length+'　·　保卫闸门');
       if(d.stage&&d.done)d.win(d.airKills>=3,d.integrity>=.70,'空中击破 '+d.airKills+' / 5　　闸门耐久 '+pct(d.integrity),'rain')
    }
 },
 sonar:{
    start(d){d.group=d.search=0;listen(d)},
    tick(d,dt){
       if(d.scanning){
          d.search+=dt;
          d.pulse=sat(d.pulse+dt*(d.s.flight.block&&!d.p.stun?.79:-.65));
          d.rain('torpedo',3.3,10);
          d.order(pct(d.pulse),'按住 F 开启声呐　·　回波 '+(d.group+1)+' / 2');
          if(d.pulse>=1){
             d.scanning=false;d.pingAt=d.s.t;
             d.s.emit('ping',{pos:centerOf(d.p)});
             d.go(2,'声呐捕获目标！敌机正在上浮，集中射击。');
             const side=d.group?-1:1;
             d.deploy(2,'水陆突击机',-side*21,d.group?-25:32,1100);
             d.deploy(d.group?1:0,'水道潜入机',side*28,d.group?-50:52,890);
             d.group++;d.next=d.s.t+1.3
          }
       }else{
          d.rain('torpedo',5.6,9,1.5);
          d.order(enemy(d),'第 '+d.group+' 组　·　离开鱼雷落点');
          if(!d.done)return;
          if(d.group===1){d.refit();listen(d)}
          else d.win(d.search<=7,!d.impacts,'声呐搜索 '+d.search.toFixed(1)+' 秒　　鱼雷命中 '+d.impacts+' 次','rain')
       }
    }
 },
 lifeline:{
    start(d){
       d.screen(2,1050,'工厂掩护机',false);d.go(0,'掩护部队就在总装线前，先打出一条路。')
    },
    tick(d,dt){
       if(!d.stage){
          d.order(enemy(d),'清空车间　·　炸弹位置尚未确认');
          if(d.done){
             d.go(1,'三路引信同时启动！按 W 接近，在圈内按住 F。');
             d.route('fuse',[[-32,43],[47,5],[-29,-54]],'引信',1.59,16);
             d.clock([46,38,32]);d.next=d.s.t+2
          }
          return
       }
       if(!d.left)return d.fail('引信归零，总装线被毁。进入圈内持续按住 F，灯变绿后直接前往下一处。');
       d.rain('rock',4.35,9,1.86);
       d.order(limit(d),'已拆 '+d.visited+' / 3　·　三个引信共用倒计时');
       if(d.follow(dt))d.win(d.left>=12,!d.impacts,'解除 3 / 3　　剩余 '+limit(d)+'　　落物命中 '+d.impacts+' 次','factory');
       else if(d.stage===1&&d.visited)d.go(2,'第一路断开。继续沿蓝线前进，留意落物。')
    }
 },
 vanguard:{
    start(d){
       d.defend('先锋舰');d.broadside=true;d.mirrors=0;
       d.screen(3,1010,'要塞先锋');d.go(0,'不要让守军发现镜阵。打断敌机炮击，我们来还击。')
    },
    tick(d,dt){
       if(!d.stage&&(d.done||d.s.t>17)){
          d.go(1,'又一支突击队接近！工程舰还在展开最后两排反射镜。');
          d.screen(2,1200,'要塞突击机');d.refit()
       }
       d.mirrors=sat(d.mirrors+dt*(d.done?2.05:1)/39+Math.max(0,d.s.denied-(d.lastDenied||0))*.087);
       d.lastDenied=d.s.denied;
       if(d.mirrors>=1&&d.stage===1)d.go(2,'反射镜全部就位。消灭剩余突击机，准备转入主攻。');
       d.order(pct(d.mirrors),'打断 '+d.s.denied+' 次　·　'+(d.done?'加速展开':'剩余 '+enemy(d)+'　Tab 切换'));
       if(d.mirrors===1&&d.done)d.win(d.integrity>=.8,d.s.t<=50,'先锋舰耐久 '+pct(d.integrity)+'　　火力打断 '+d.s.denied+' 次　　'+time(d),'sun')
    }
 },
 sunpoint:{
    start(d){
       d.guns=[-1,0,1].map((k,i)=>{
          const b=d.site('要塞重炮 0'+(i+1),'turret',k*46,k?32:69,1400,{y:27+9*k});
          b.solar=true;b.markRange=markRange(d.s.cfg.diff);b.markHP=[340,470,620,760][d.s.cfg.diff];b.stopAt=b.max-b.markHP;b.sealed=i>0;return b
       });
       d.screen(2,685,'镜阵截击机',false);
       d.go(0,d.s.cfg.diff?missionTip(d.s.mission,d.s.cfg.diff):'连续射击标记炮台。焦点会从左舷逐步移向右舷。');d.next=2.35
    },
    tick(d){
       const s=d.s;
       for(const b of d.guns)if(!b.dead&&b.lit&&s.t>=b.lit+1.96){
          b.lit=0;b.solar=false;b.stopAt=0;
          b.hp=0;b.dead=true;b.windup=0;
          s.emit('fleetKill',{pos:centerOf(b),velocity:V(0,4,3),ship:true});
          const next=d.guns.find(q=>!q.dead);
          if(next){next.sealed=false;d.focus();s.emit('linkUp',{pos:centerOf(next)})}
       }
       if(d.guns.some(b=>b.lit)&&!d.stage)d.go(1,'聚光锁定。退出金色光圈，前往下一个目标！');
       const active=d.guns.filter(b=>!b.dead),free=active.filter(b=>!b.lit);
       if(free.length===1&&d.stage!==2)d.go(2,'只剩最后一座！敌方炮口正在转向。');
       if(s.t>=d.next&&free.length){
          d.next=s.t+[4.6,4.4,3.9,3.4][s.cfg.diff];
          d.volley('ion',centerOf(free[0]),7);
          if(s.cfg.diff>=2&&free.length>1)d.volley('ion',centerOf(free.at(-1)),5,0,1.93,260)
       }
       const b=d.p.target;
       let hint='Tab 锁定开放的炮台';
       if(b?.solar&&!b.sealed)hint=d.p.p.distanceTo(b.p)>b.markRange?'W + Shift　·　进入 '+b.markRange+' 米内标记':'火控标记 '+(b.max-b.hp)+' / '+b.markHP+'　·　连续射击';
       d.order((3-active.length)+' / 3',active.some(q=>q.lit)?'撤到 22 米外　·　等待照射':hint);
       if(!active.length)d.win(!d.hitLog.solar,s.t<=35,'聚光摧毁 3 座　　灼伤 '+(d.hitLog.solar||0)+' 次　　'+time(d),'sun')
    }
 },
 ironwall:{
    start(d){
       d.defend('旗舰',3200);
       d.arms=[-1,1].map(k=>d.site('侧炮座','turret',k*20,36,1110,{y:26,battery:true}));
       d.go(0,'大型机动装甲正在逼近。拆掉左右炮座，两侧的射线就会停止。');
       d.next=2.8
    },
    tick(d){
       if(!d.stage&&d.done){
          d.core=d.site('防护场核心','core',0,35,2840,{y:31,battery:true});
          d.core.bubble=true;d.core.ace=true;
          d.refit();d.go(1,'屏障启动！W 和 Shift 冲到 32 米内，K 连斩。');d.next=d.s.t+1.25
       }
       const gap=d.core?d.p.p.distanceTo(d.core.p):Infinity;
       if(d.stage===1&&gap<=32)d.go(2,'已进入屏障。抓住主炮充能间隙摧毁核心！');
       d.order(d.core?Math.ceil(gap)+' m':(2-d.living.length)+' / 2',!d.core?'击破左右炮座　·　注意红圈':gap>32?'远射无效　·　冲入 32 米内':'屏障内侧　·　K 连斩核心');
       if(d.s.t>=d.next){
          d.next=d.s.t+[5.45,4.7,4,3.6][d.s.cfg.diff];
          d.warn('mega',V(0,35,30),centerOf(d.p),13.5,1.95,730);
          if(d.s.cfg.diff&&d.core)d.volley('ion',V(0,35,30),5,0,1.26,365)
       }
       if(d.done)d.win(!d.hitLog.mega,d.integrity>=.65,'旗舰耐久 '+pct(d.integrity)+'　　主炮命中 '+d.impacts+' 次','colossus',2.15)
    }
 },
 sparks:{
    start(d){
       d.ring('远程攻击端','bit',4,550,46,.42,.6);
       d.go(0,'四个热源绕着我们飞。锁住它们，等红线固定再侧闪。');
       d.next=1.74
    },
    tick(d){
       if(d.stage<2){
          if(!d.stage&&d.living.length<4)d.go(1,'信号正在收窄，剩下的攻击端会同时开火。');
          if(d.done){
             d.go(2,'找到本机了！没了浮游武器，正面突破。');
             d.deploy(2,'高速控制机',-27,62,1850,{y:30,ace:true});d.refit();
             if(d.s.cfg.diff>=2)d.deploy(0,'侧翼护卫',64,-21,840,{y:24})
          }else if(d.s.t>=d.next){
             d.next=d.s.t+4.61;
             for(const b of d.living)d.volley('cross',centerOf(b),4,0,1.66,235)
          }
       }
       d.order(d.stage===2?'01 / 01':(4-d.living.length)+' / 4',d.stage===2?'锁定本机　·　趁机贴近':'锁定攻击端　·　横移避开红线');
       if(d.stage===2&&d.done)d.win(d.impacts<=1,d.s.t<=70,'交叉火力命中 '+d.impacts+' 次　　'+time(d),'flare')
    }
 },
 breach:{
    start(d){
       d.defend('登陆舰',3500);
       d.guns=[-1,1].map(k=>d.site('要塞炮台','turret',k*43,44,960,{y:27,battery:true}));
       d.screen(2,740,'防区巡逻机');d.go(0,'先压制两座要塞炮台，注意航母齐射。');d.next=2.7
    },
    tick(d){
       if(!d.stage&&d.guns.every(b=>b.dead)){
          d.go(1,'航母舰桥暴露！穿过火网，不必追逐巡逻机。');
          d.bridge=d.site('指挥舰桥','bridge',2,73,2140,{y:35,battery:true,focus:true});
          if(d.s.cfg.diff)d.deploy(2,'舰桥增援',-67,-20,850,{y:34,ace:d.s.cfg.diff===3,battery:false});
          d.refit(.08);d.next=d.s.t+1.6
       }
       if(d.s.t>=d.next){
          d.next=d.s.t+5.7;
          d.volley('fan',V(1,39,83),6,.28,1.82,515);
          if(d.stage===1)d.go(2,'齐射已经锁定，侧移到两道光束中间！')
       }
       d.order(d.bridge?pct(d.bridge.hp/d.bridge.max):d.guns.filter(b=>b.dead).length+' / 2',d.bridge?'舰桥耐久　·　集中攻击金色标记':'压制两翼　·　避开三条火线');
       if(d.bridge?.dead)d.win(!d.impacts,d.health>=.55,'扇面命中 '+d.impacts+' 次　　自身耐久 '+pct(d.health),'carrier',2.24)
    }
 },
 escape:{
    start(d){
       d.go(0,'母舰已经无法移动。截下追兵，准备牵引救生艇。');
       d.screen(2,975,'要塞追兵');
       if(d.s.cfg.diff>=2)d.deploy(2,'要塞追击队长',64,-21,1110,{y:33,ace:true})
    },
    tick(d,dt){
       if(!d.stage){
          d.order(enemy(d),'击退追兵　·　救生艇等待回收');
          if(d.done){
             d.go(1,'发现三艘救生艇。按 W 靠近，牵引索会自动接合。');
             d.route('pod',[[-45,12],[41,47],[37,-48],[-54,-73]],'救生艇',0,16);
             Object.assign(d.waypoints[3],{kind:'exit',label:'出口'});
             d.clock([60,49,41]);d.next=d.s.t+1.4
          }
          return
       }
       if(!d.left)return d.fail('出口已经坍塌。沿蓝线回收三艘救生艇后按住 Shift 和 W 撤出。');
       d.order(limit(d),'已牵引 '+d.visited+' / 3　·　避开崩塌区');
       d.rain('rock',2.4,12,1.65);
       if(d.follow(dt))d.win(!d.impacts,d.routeTime<=27,'救生艇 3 / 3　　落石命中 '+d.impacts+' 次　　撤离用时 '+d.routeTime.toFixed(1)+' 秒','exodus',2.2);
       else if(d.visited===3&&d.stage===1)d.go(2,'三艘艇已接齐，沿蓝线冲出要塞！')
    }
 }
};
