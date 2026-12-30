import {storyHUD,controls} from './chronicle/instruments.js';
import {V,sat,clamp} from './common.js';
import {centerOf} from './simulation/rules.js';
import {interceptionRange,scanRadius} from './odessa.js';
import {missionNo,campaignOf,episodeLabel} from './campaigns.js';

const cyan='#68ebff',mint='#cafb6c',white='#f4f9ff',muted='#b4cee2',danger='#ff785d',gold='#ffc469';
const dark='#071525da',numeral='barlow-condensed';
const labels={
 gate:'打断舰体接合部',egress:'掩护母舰出港',intercept:'迎击突击队',heat:'展开耐热膜',
 descent:'穿越热障',cloud:'穿越云层',recover:'与母舰会合',
 ambush:'解救米迪亚编队',pursuit:'击退追击机群',landing:'掩护运输机降落',
 lineup:'三机列队',rush:'避开三连突击',break:'集中击破一机',
 trace:'追踪可疑飞机',offense:'保卫指挥部',interdict:'截击核导弹',clear:'弹头分离',
 air:'迎击多普编队',armor:'截断地面部队',breakout:'突破最后防线'
};
function objective(s){
 const {stage,entry:e,player:p,odessa:o}=s,n=s.living(1).length;
 if(s.story)return [s.story.count,s.story.hint];
 switch(stage){
   case 'ambush':case 'pursuit':case 'landing':
      return [Math.floor(o.progress*100)+'%',o.count+' / 3 架存活　·　'+(n?'按 Tab 打断瞄准':'航线安全　加速进场')];
   case 'lineup':return [(o.train.ready-s.t).toFixed(1)+' s','红线已锁定　·　横向闪避'];
   case 'rush':return ['× 3','离开红线　·　等第三机掠过'];
   case 'break':return [(Math.max(0,o.again-s.t)).toFixed(1)+' s','下次列队前　·　集中火力击破一机'];
   case 'trace':return [Math.floor(o.trace*100)+'%',Math.ceil(18-s.t)+' 秒内　·　接近至 38 m 截获通信'];
   case 'offense':return [n+' 敌',o.scanned?'已截获通信　·　阻击剩余两机':'追踪失败　·　敌方增援战车抵达'];
   case 'interdict':return [o.left.toFixed(1)+' s','接近至 32 m　·　近战切断弹头'];
   case 'clear':return ['OK','威胁解除　·　指挥部安全'];
   case 'gate':return [s.parts.filter(b=>b.dead).length+' / 2','Tab 切换锁定　·　瞄准金色标记'];
   case 'egress':return [Math.min(100,Math.floor((s.t-s.stageAt)/24*100))+'%',n?'剩余追兵  '+n+'　·　全部击退':s.pursuit?'航道已清空　·　等待通过':'警戒右侧追击队'];
   case 'intercept':return [p.kills+' / 3','至少击退一架　·　108 km 开始升温'];
   case 'heat':return [p.kills+' / 3',p.kills?'停止追击　·　准备冷却':'78 km 前必须击退一架'];
   case 'descent':return ['02 / 03','保持耐热膜　·　保持在蓝色航道内'];
   case 'cloud':return ['02 / 03','热峰已过　·　可以松开耐热膜'];
   case 'recover':return [Math.ceil(Math.hypot(e.center.x-p.p.x,e.center.z-p.p.z))+' m','飞向回收圈　·　高度低于 26 m'];
   default:return ['0'+s.wave+' / 03',s.nextFront?'下一波　'+Math.ceil(s.nextFront-s.t)+' s':'剩余敌军  '+n+'　·　打断瞄准可引导还击']
 }
}
function instructions(h,s,cabin){
 const sig=s.signals.at(-1);
 if(!sig||s.cd>0||sig.t+sig.length<s.t)return;
 const c=h.ctx,w=h.w,y=cabin?h.h*.183:s.watching?Math.max(80,78/h.scale):h.h-20,x=w*.5;
 const warn=sig.who==='警报',ink=warn?danger:cyan;
 const pad=h.app.input.usingPad;
 let words=pad?sig.text:h.app.input.bindings.prompt(sig.text);
 if(pad){
    const keys={Tab:'lock',Shift:'dash',F:'block',K:'melee'};
    words=words.replaceAll('A / D','左摇杆').replaceAll('A 或 D','左摇杆左右').replace(/\b(Tab|Shift|W|F|K)\b/g,k=>k==='W'?'左摇杆':h.app.input.xbox.label(keys[k]))
 }
 c.save();
 c.globalAlpha=sat((sig.length+sig.t-s.t)*3)*sat((s.t-sig.t+.04)*5);
 const width=Math.min(cabin?w*.435:s.watching?w*.46:w*.56,118+words.length*16),left=x-width/2;
 h.bar(left-5,y-15,width,31,dark);
 h.text(sig.who,left+44,y+1,14,ink,'center',undefined,800,0,77);
 h.line(left+90,y-9,left+90,y+9,ink);
 h.text(words,left+102,y+1,15,white,'left',undefined,580,0,width-116);
 c.restore()
}
function flight(h,s,cabin){
 const e=s.entry,mid=h.w/2,w=h.w,H=h.h;
 const warm=e.altitude<=120&&s.stage!=='cloud';
 const y=195,x=w-286;
 const key=h.app.input.usingPad?h.app.input.xbox.label('block'):h.app.input.bindings.prompt('F');
 if(e.ground)return;
 const ink=e.heat>=84?danger:e.heat>60?gold:cyan;
 const c=h.ctx;
 if(!cabin){
 c.save();c.translate(x,y);
 h.rect(0,0,247,warm?177:83,dark);
 h.rect(0,0,3,warm?177:83,ink);
 h.text('突入高度',15,17,13,muted);h.text('对地速度',132,17,13,muted);
 h.text(e.altitude.toFixed(1),15,51,37,white,'left',numeral);
 h.text('KM',112,60,13,cyan,'right',numeral);
 h.text(e.speed.toFixed(2),132,51,37,white,'left',numeral);
 h.text('KM/S',231,60,13,cyan,'right',numeral);
 h.rect(14,76,217,2,'#6389ad77');h.rect(14,76,e.altitude/166*217,2,cyan);
 if(warm){
    h.text('热负荷',15,98,15,white);
    h.text(Math.round(e.heat)+' %',230,96,23,ink,'right',numeral);
    h.rect(15,113,216,7,'#58738b80');h.rect(15,113,216*e.heat/100,7,ink);
    for(let i=1;i<12;i++)h.rect(15+18*i,112,2,9,dark);
    const raised=e.film>=.98;
    h.rect(15,133,216,32,raised?'#125564e2':'#692c29ee');
    h.text(raised?'耐热膜展开　·　保持 '+key:'按住 '+key+'　展开耐热膜',123,149,16,raised?cyan:white,'center');
    h.rect(15,163,e.film*216,2,cyan)
 }
 c.restore();
 }else if(warm&&!e.solo){
    h.bar(mid-168,139,320,32,dark);
    h.text((e.film>.96?'保持 ':'按住 ')+key+'  ·  耐热膜   '+Math.round(e.film*100)+'%',mid,155,16,e.film>.96?cyan:gold,'center')
 }
 if(!e.solo)return;
 if(s.stage==='cloud')return;
 const off=Math.abs(e.drift)>.48;
 const button=h.app.input.usingPad?'左摇杆':h.app.input.bindings.prompt(e.drift>0?'A':'D');
 const turn=e.drift>0?'←  向左修正':'向右修正  →';
 const low=cabin?H*.627:H-103,accent=off?gold:cyan;
 const alert=e.heat>=85;
 h.bar(mid-199,low-34,383,75,dark,14);
 h.text(alert&&e.film<.96?'过热警报　·　按住 '+key+' 冷却':off?button+'　'+turn:
    (h.app.input.usingPad?'左摇杆':h.app.input.bindings.prompt('A / D'))+'　保持在蓝色航道',mid,low-15,17,alert?danger:off?gold:white,'center');
 h.rect(mid-153,low+13,306,3,'#8798a970');
 h.rect(mid-43,low+8,86,13,'#16baff99');
 for(const d of [-1,1]){
    h.rect(mid+42*d,low+4,2,21,cyan);
    for(let j=1;j<=5;j++)h.rect(mid+d*(42+j*22),low+9,1,11,muted)
 }
 const dx=mid+e.drift*91;
 h.poly([dx,low+4,dx+7,low+14,dx,low+25,dx-7,low+14],accent);
 h.line(mid,low+4,mid,low+25,white,1)
}
export function opening(h,s,cabin){
 const m=s.mission,w=h.w,H=h.h,c=h.ctx;
 const k=sat(s.cd/.32),bar=H*.085,edge=w*.063;
 c.save();c.globalAlpha=k;
 h.rect(0,0,w,bar,'#030912eb');h.rect(0,H-bar,w,bar,'#030912eb');
 const y=H*(cabin?.53:.75);
 const shade=c.createLinearGradient(0,0,w*.77,0);
 shade.addColorStop(0,'#021023e3');shade.addColorStop(1,'#02102300');
 h.rect(0,y-61,w*.77,159,shade);
 h.rect(edge-16,y-36,3,110,cyan);
 h.text(campaignOf(m.id).era+'　 /　 '+episodeLabel(m),edge+3,y-23,17,cyan);
 h.text(m.name,edge,y+19,46,white,'left',undefined,830,1.5);
 h.text(m.place+'　　 '+m.en,edge+3,y+65,17,muted);
 h.text('任务 '+missionNo(m)+'　 /　 '+m.steps[0],edge,H-bar*.49,18,white);
 h.text('ENTER　跳过',w-edge,H-bar*.49,16,muted,'right');
 h.rect(0,H-bar-3,w*sat(1-s.cd/2.25),3,cyan);
 c.restore()
}
function field(h,s,cam,cabin){
 const o=s.odessa,w=h.w,H=h.h,pad=h.app.input.usingPad,mid=w*.5;
 if(o.convoy){
    for(const a of o.planes){
       if(!a.hp)continue;
       const q=h.project(a.p.clone().add(V(0,6.44,0)),cam);
       if(q.behind||q.x<90||q.x>w-90||q.y<95||q.y>H*.76)continue;
       const alert=s.bots.some(b=>b.windup&&b.mark===a&&!b.dead);
       const col=alert?gold:cyan;
       h.rect(q.x-45,q.y-12,90,23,dark);
       h.text('◇ 米迪亚 0'+(a.index+1),q.x,q.y,13,col,'center');
       h.rect(q.x-45,q.y+11,90,3,'#21405a');h.rect(q.x-45,q.y+11,90*a.hp/a.max,3,col)
    }
 }
 if(o.train){
    const q=o.train,p=s.player.p,d=p.clone().sub(q.start);
    const cross=Math.abs(d.x*q.dir.z-d.z*q.dir.x);
    const along=d.dot(q.dir);
    const hazard=cross<8.2&&p.y<9&&along>=-9&&along<=q.len+9;
    const y=cabin?H*.263:113;
    const key=pad?'左摇杆 + '+h.app.input.xbox.label('dash'):h.app.input.bindings.prompt('A / D + Shift');
    h.bar(mid-161,y-17,312,34,hazard?'#68172aed':dark);
    h.text(hazard?'←　'+key+'　侧闪　→':'已离开攻击线　·　保持距离',mid,y,17,hazard?'#fff2cd':mint,'center');
    for(let j=0;j<3;j++){
       const left=sat(1-(s.t-(q.ready+j*q.gap))/q.span);
       h.rect(mid-153+j*102,y+17,99,3,'#233345');h.rect(mid-153+j*102,y+17,99*left,3,hazard?danger:mint)
    }
 }
 if(!o.locked&&s.stage!=='trace')return;
 if(o.cut){
    const y=cabin?H*.263:113;
    h.bar(mid-177,y-18,344,37,dark);
    h.text('弹头分离　 /　 提前 '+o.margin.toFixed(1)+' 秒',mid,y,19,mint,'center');
    return
 }
 const chase=o.locked,at=chase?centerOf(o.missile):o.scout;
 const gap=chase?o.missile.p.distanceTo(s.player.p):Math.hypot(s.player.p.x-at.x,s.player.p.z-at.z);
 const q=h.project(at,cam);
 const ready=gap<=(chase?interceptionRange:scanRadius),ink=ready?mint:chase?danger:gold;
 const x=q.behind?mid:clamp(q.x,w*.22,w*.78),y=q.behind?H*.42:clamp(q.y,H*.26,H*.69);
 const r=clamp(H*5/(16+gap),24,78);
 for(const i of [-1,1])for(const j of [-1,1]){
    const a=x+i*r,b=y+j*r;
    h.line(a,b,a-i*14,b,ink,2.4);h.line(a,b,a,b-j*14,ink,2.4)
 }
 h.rect(x-87,y-r-31,174,25,dark);
 h.text((chase?'核导弹':'可疑飞机')+'　 /　 '+Math.ceil(gap)+' m',x,y-r-18,15,ink,'center');
 const key=chase?(ready?(pad?h.app.input.xbox.label('melee'):h.app.input.bindings.prompt('K'))+'　截断弹头':(pad?'左摇杆 + '+h.app.input.xbox.label('dash'):h.app.input.bindings.prompt('W + Shift'))+'　加速追击'):
    ready?'截获通信　'+Math.floor(o.trace*100)+'%':(pad?'左摇杆':'W')+'　跟踪目标';
 h.bar(x-111,y+r+6,212,32,ready?'#0e382ff2':dark);
 h.text(key,x,y+r+22,17,ready?mint:white,'center');
 h.rect(x-105,y+r+39,210,3,'#27394f');
 h.rect(x-105,y+r+39,210*(chase?1-o.flight:o.trace),3,ink);
 if(chase){
    const top=cabin?H*.255:111;
    h.rect(mid-119,top-18,238,36,'#501527ee');
    h.text('距命中',mid-101,top+1,16,'#ffc6aa');
    h.text(o.left.toFixed(2)+'  s',mid+100,top,26,white,'right',numeral);
    h.rect(mid-119,top+17,238*sat(o.left/o.window),3,danger)
 }
}
export function missionHUD(h,s,cam,cabin){
 const w=h.w,H=h.h,e=s.entry,d=s.story;
 if(d?.scene)return storyHUD(h,s,cam,cabin);
 const [count,hint]=objective(s),p=s.player,pct=d&&!d.asset?d.health:s.base.hp/s.base.max;
 const y=cabin?H*.103:82,x=cabin?w*.133:82;
 const ctx=h.ctx;ctx.save();ctx.translate(x,y);
 if(cabin)ctx.scale(.83,.83);
 h.rect(0,0,281,94,dark);h.rect(0,0,3,94,cyan);
 h.text(d?.title||labels[s.stage],13,19,17,white,'left',undefined,650,0,171);h.text(count,266,18,20,cyan,'right',numeral);
 h.text(controls(h,hint),14,43,14,muted,'left',undefined,570,0,255);
 h.text(d?(d.asset||'自身耐久'):s.odessa?.asset||'白色基地',14,67,14,white);
 h.text(Math.ceil(pct*100)+'%',265,66,18,pct<.3?danger:mint,'right',numeral);
 h.rect(14,81,251,4,'#556880af');h.rect(14,81,251*pct,4,pct<.3?danger:mint);
 if(s.odessa?.convoy){
    for(const a of s.odessa.planes){
       const left=14+a.index*85;
       h.rect(left,81,83,4,'#254059');h.rect(left,81,83*a.hp/a.max,4,a.hp/a.max<.36?danger:cyan)
    }
 }
 ctx.restore();
 if(d)storyHUD(h,s,cam,cabin);
 if(s.odessa)field(h,s,cam,cabin);
 if(e)flight(h,s,cabin);
 if(e?.ground){
    const pt=h.project(e.center.clone().add(V(0,7,0)),cam);
    const tx=pt.behind?w/2:clamp(pt.x,w*.2,w*.8),ty=pt.behind?H*.54:clamp(pt.y,H*.22,H*.61);
    const low=p.p.y<=26,button=h.app.input.usingPad?(low?'左摇杆':h.app.input.xbox.label('down')):h.app.input.bindings.prompt((low?'W':'C'));
    const ready=e.recovery>0;
    h.bar(tx-120,ty-19,233,40,dark);
    h.text(ready?'回收中…':button+(low?'　接近回收圈':'　下降至 26 m 以下'),tx,ty,17,low?cyan:gold,'center');
    h.rect(tx-117,ty+19,234*e.recovery,3,cyan)
 }else if(!e?.solo){
    const q=h.project(s.base.p.clone().add(V(0,15,0)),cam);
    if((!d||d.asset)&&!s.odessa?.convoy&&!s.odessa?.locked&&!q.behind&&q.x>w*.09&&q.x<w*.91&&q.y>175&&q.y<H*.73){
       h.text('◇ '+(d?.asset||s.odessa?.asset||'白色基地'),q.x,q.y,15,cyan,'center',undefined,720,3)
    }
    const nearest=s.urgentTarget();
    for(const b of s.bots)if(b.windup&&!b.dead){
       const tag=h.project(centerOf(b),cam);
       if(tag.behind||tag.x<70||tag.x>w-70||tag.y<120||tag.y>H-168)continue;
       const dx=Math.min(tag.x+51,w-99),dy=tag.y+29;
       h.bar(dx-11,dy-13,86,25,'#61182dea');h.text('瞄准 '+b.windup.toFixed(1),dx+35,dy,14,'#ffd6b4','center');
       h.rect(dx-5,dy+12,79*sat(b.suppression/125),3,cyan)
    }
    if(nearest){
       const yy=cabin?y+96:y+112,bw=cabin?232:281;
       const key=h.app.input.usingPad?h.app.input.xbox.label('lock'):h.app.input.bindings.prompt('Tab'),aimed=p.target===nearest;
       h.rect(x,yy-13,bw,46,'#4b1126ee');
       h.text((s.odessa?.convoy?'0'+(nearest.mark.index+1)+' 号机':d?.asset||s.odessa?.asset||'母舰')+'被锁定　 /　'+nearest.pilot,x+10,yy+1,14,'#ffe4dd','left',undefined,700,0,bw-63);
       h.text(nearest.windup.toFixed(1)+' s',x+bw-10,yy,19,'#ffe398','right',numeral);
       h.text(aimed?'连续命中可打断炮击':key+'　切换锁定，打断炮击',x+10,yy+21,13,white);
       h.rect(x,yy+33,bw,3,'#471528');
       h.rect(x,yy+33,bw*nearest.windup/2.8,3,danger)
    }
 }
 instructions(h,s,cabin)
}
