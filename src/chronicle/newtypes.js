import {V,sat} from '../common.js';
import {centerOf} from '../simulation/rules.js';
import {beginField} from './resonance.js';

const pct=n=>Math.round(n*100)+'%';
const left=d=>d.left.toFixed(1)+' s';
const enemy=d=>d.living.length+' 敌';
const hull=d=>'自身耐久 '+pct(d.health);
export const newtypes={
 fifth:{
    start(d){
       d.go(0,'第五露娜正在下沉。击退追兵，侦察艇等我们接应！');
       d.screen(3,985,'新吉翁追兵');d.next=3.3
    },
    tick(d,dt){
       if(!d.stage){
          d.rain('rock',5,10.5,1.75);
          d.order(enemy(d),'避开碎石区　·　清空背面空域');
          if(d.done){
             d.go(1,'侦察艇失去动力。用 W 和 Shift 接近，牵引它们返回。');
             d.route('pod',[[-47,68],[51,30],[3,-82]],'侦察艇',0,15);
             Object.assign(d.waypoints[2],{kind:'exit',label:'安全航线'});
             d.clock([41,33,26])
          }
          return
       }
       for(const n of d.waypoints)if(!n.done&&n.kind==='pod'){
          n.at.z=Math.max(-56,n.at.z-dt*(1.48+.146*d.age));
          n.at.x+=Math.sin(d.age+n.i)*dt
       }
       if(!d.left)return d.fail('侦察艇越过了回收界限。接近后立刻转向下一个信号。');
       d.p.kick.z+=dt*(16+Math.min(48,d.age*3));
       d.order(left(d),'牵引 '+d.visited+' / 2　·　保持前进抵消拖曳');
       if(d.follow(dt))d.win(d.routeTime<=20,d.health>=.6,'侦察艇 2 / 2　　接应耗时 '+d.routeTime.toFixed(1)+' 秒　　'+hull(d),'fifth',2.45);
       else if(d.visited===2&&d.stage===1)d.go(2,'接应完成，向安全航线全速撤出！')
    }
 },
 detonation:{
    start(d){
       d.defend('爆破队',2940);
       for(const k of [-1,1])d.site('封锁炮座','turret',k*34,42,970,{y:29,battery:true});
       d.screen(2,905,'坑道守卫');d.go(0,'爆破队已进入坑道。摧毁炮座，打断敌方瞄准！')
    },
    tick(d,dt){
       if(!d.stage){
          d.order(enemy(d),'清除封锁炮座和守卫　·　打断炮击');
          if(d.done){
             d.go(1,'爆破队已经撤离，前往中继器，按住 F 接通回路。');
             d.route('relay',[[18,77]],'中继器',2.74)
          }
          return
       }
       if(d.stage===1){
          d.order(pct(d.nav.hold/d.nav.seconds),'圈内保持 F　·　接通后立刻撤离');
          if(d.follow(dt)){
             d.go(2,'倒计时开始。全力冲刺，离开爆破区！');
             d.route('exit',[[-44,-86]],'爆破区出口',0,16);
             d.clock([18,15,12]);d.next=d.s.t+.7
          }
       }else{
          d.rain('rock',2.21,12,1.2);d.order(left(d),'距引爆　·　W + Shift 撤离');
          if(!d.left)return d.fail('未能及时冲出爆心。中继启动后立即按住 W 和 Shift。');
          if(d.follow(dt))d.win(d.left>=5,d.integrity>=.7,'提前 '+left(d)+' 撤出　　爆破队耐久 '+pct(d.integrity),'split',2.68)
       }
    }
 },
 miracle:{
    start(d){
       d.lead=d.deploy(2,'高速指挥机',0,42,3710,{y:31,ace:true});
       d.go(0,'爆炸改变了落点。打穿最后的拦截，赶到后半岩体下方！');
       d.next=4.75
    },
    tick(d,dt){
       if(!d.stage){
          d.order(pct(d.lead.hp/d.lead.max),'指挥机耐久　·　避开远程交叉火力');
          if(d.done){
             d.go(1,'后半部还在下坠！按 W 接近蓝环，准备顶推。');
             d.route('contact',[[0,76]],'顶推位置',0,15)
          }else if(d.s.t>=d.next){
             d.next=d.s.t+6.7;
             for(const k of [-1,1])d.volley('cross',V(k*78,32,42),4.3,0,1.39,271)
          }
       }else{
          d.order('02 / 03','W + Shift　·　接近后半岩体');
          if(d.follow(dt))beginField(d,false)
       }
    }
 },
 industrial:{
    start(d){
       d.go(0,'港口失压！先击退冲进避难区的敌机。');
       d.screen(2,1040,'港区突入机');
       d.deploy(2,'袖章突击机',41,32,974);
       d.pressure=1
    },
    tick(d,dt){
       if(!d.stage){
          d.order(enemy(d),'击退突入机　·　解除气闸联锁');
          if(d.done){
             d.go(1,'闸门联锁已解除。按 W 飞向告警点，保持 F 关闭气闸。');
             d.route('airlock',[[50,24],[-51,45],[-23,-54]],'气闸',1.53,15);
             d.siege=false;d.leaks=3
          }
          return
       }
       d.pressure=sat(d.pressure-dt*d.leaks*[.009,.0118,.0147,.017][d.s.cfg.diff]);
       if(!d.pressure)return d.fail('避难区气压耗尽。按住 W 和 F 依次接近三处闸门，空隙用 Shift 加速。');
       d.order(pct(d.pressure),'剩余气压　·　泄漏点 '+d.leaks+' 处');
       if(d.follow(dt))d.win(d.pressure>=.55,d.health>=.7,'气压 '+pct(d.pressure)+'　　'+hull(d),'pressure');
       else if(d.leaks>3-d.visited){
          d.leaks=3-d.visited;
          if(d.leaks===1)d.go(2,'最后一道气闸。气压还在下降，抓紧！')
       }
    }
 },
 torrington:{
    start(d){
       for(let i=0;i<3;i++)d.deploy(0,'海岸攻击机',-40+30*i,76,568,{jet:true,y:28});
       d.go(0,'先清空海面上方的飞行编队。注意大型热源！')
    },
    tick(d){
       const s=d.s;
       if(!d.stage){
          d.order(enemy(d),'击落干扰编队　·　迎击海面热源');
          if(d.done){
             d.refit(.15);
             d.go(1,'海面目标开始充能！瘫痪浮筒，击毁中央炮口！');
             d.clock([67,55,43]);d.next=s.t+2.4;
             for(const k of [-1,1])d.site('主炮浮筒','float',k*20,39,1030,{y:3})
          }
          return
       }
       if(!d.left)return d.fail('炮口完成充能。先对准两侧浮筒，火力最强的武器留给中央炮口。');
       if(d.stage===1&&d.done){
          d.cannon=d.site('充能炮口','core',0,39,2530,{y:10});
          d.go(2,'炮口已暴露，趁充能还没结束，集中攻击！')
       }
       d.order(left(d),d.cannon?'主炮耐久 '+pct(d.cannon.hp/d.cannon.max)+'　·　全弹发射':'剩余浮筒 '+d.living.length+'　·　红线锁定后侧闪');
       if(s.t>d.next){
          d.next=s.t+[4.8,4.8,4.1,3.7][s.cfg.diff];
          d.volley('fan',V(0,14,34),5.1,.37,1.93,473);
          if(d.cannon&&s.cfg.diff>=2)d.warn('mega',centerOf(d.cannon),centerOf(d.p),12,1.44,478)
       }
       if(d.cannon?.dead)d.win(d.left>=10,!d.impacts,'距充满 '+left(d)+'　　扇面命中 '+d.impacts+' 次','harbor',2.4)
    }
 },
 rainbow:{
    start(d){
       d.bits=d.ring('干扰网眼','jam',3,735,44,.25,.52);
       d.go(0,'干扰网阻挡进路。击破三处网眼，冲向工业七号。');
       d.next=2.33
    },
    tick(d,dt){
       const s=d.s;
       if(!d.stage){
          d.order(enemy(d),'切断干扰网　·　留意交叉光束');
          if(d.done){
             d.go(1,'锁定恢复！击退最后一架拦截机。');
             d.lead=d.deploy(2,'最后的拦截机',-12,49,2900,{ace:true,y:32});d.refit(.18)
          }else if(s.t>=d.next){
             d.next=s.t+[5.6,5.1,4.5,3.8][s.cfg.diff];
             for(const b of d.living)d.volley('cross',centerOf(b),4.6,0,1.94,323)
          }
       }else if(!d.nav){
          d.order(pct(d.lead.hp/d.lead.max),'突破拦截机　·　保护工业七号');
          if(d.done){
             d.go(2,'格里普斯 2 发射了！按 W 冲到防线，按 F 展开屏障。','抵达防线');
             d.route('shield',[[0,58]],'最后防线',0,18);
             d.clock([23,18,15])
          }
       }else{
          d.order(left(d),'W + Shift　·　抵达后按 F');
          if(!d.left)return d.fail('光束越过了防线。击破拦截机后立刻冲向蓝圈。');
          if(d.follow(dt))beginField(d,true)
       }
    }
 }
};
