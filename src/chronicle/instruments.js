import {clamp,sat} from '../common.js';

const dark='#041121e6',amber='#ffcb71',cyan='#68ebff',mint='#b6fa94',white='#f0f7ff',red='#ff8577';
export function controls(h,text){
 if(!h.app.input.usingPad)return h.app.input.bindings?.prompt(text)??text;
 const box=h.app.input.xbox;
 const keys={Tab:box?.label('lock')??'RS',Shift:box?.label('dash')??'LS',W:'左摇杆',F:box?.label('block')??'LT',K:box?.label('melee')??'A'};
 return text.replaceAll('A / D','左摇杆左右').replace(/\b(Tab|Shift|W|F|K)\b/g,k=>keys[k])
}
function chip(h,x,y,word,col,load,width=314){
 h.bar(x-width/2-5,y-17,width,34,dark);
 h.text(controls(h,word),x,y,17,col,'center',undefined,650,0,width-14);
 if(load!=null){
    h.rect(x-width/2,y+16,width,3,'#2c5067');
    h.rect(x-width/2,y+16,width*sat(load),3,col)
 }
}
function flight(h,s,cabin){
 const f=s.story.field,w=h.w,H=h.h,cx=w/2,y=cabin?H*.643:H-149;
 const size=Math.min(426,w*(cabin?.32:.4)),span=size*.455;
 const color=f.inBand?mint:amber;
 const steer=f.inBand?'保持':f.cursor>f.goal?'← 左移':'右移 →';
 h.rect(cx-size/2,y-29,size,104,dark);
 h.text(f.shield?'屏障同步':'顶推修正',cx-span,y-8,16,white);
 h.text(controls(h,'A / D　'+steer),cx+span,y-8,16,color,'right');
 h.rect(cx-span,y+17,2*span,3,'#5b819d');
 const zone=cx+span*f.goal,extent=f.width*span;
 h.rect(zone-extent,y+9,extent*2,19,'#0c83cfad');
 for(const k of [-1,1]){
    h.rect(zone+extent*k,y+6,2,25,cyan);
    for(let i=1;i<=8;i++)h.rect(cx+span*i/8*k,y+14,1,8,'#d7fbffa6')
 }
 const x=cx+span*f.cursor;
 h.poly([x,y+4,x+7,y+18,x,y+32,x-7,y+18],color);
 if(f.shield){
    h.text(controls(h,f.holding?'F　屏障展开':'按住 F　展开屏障'),cx-span,y+52,16,f.holding?mint:red);
    h.text(f.peaks<3?'光压峰值　'+f.reach.toFixed(1)+' s':'光压消散',cx+span,y+52,16,white,'right');
    h.rect(cx-span,y+68,2*span*f.integrity,4,cyan);
    const hit=f.lastPeak;
    if(hit&&f.elapsed-hit.at<.94)chip(h,cx,y-62,hit.perfect?'同步成功　·　屏障修复':'未同步　·　屏障受损',hit.perfect?mint:red,null,232)
 }else{
    h.text(controls(h,f.holding?'W　顶推中':'按住 W 顶推'),cx-span,y+52,16,f.holding?mint:white);
    const heat=Math.ceil(f.heat*100)+'%';
    h.text(controls(h,f.hot?'过热　'+heat:f.heat>.72?'松开 Shift　'+heat:'Shift 增推　'+heat),cx+span,y+52,16,f.heat>.72?red:amber,'right');
    h.rect(cx-span,y+68,span*2*f.heat,4,f.heat>.72?red:amber)
 }
 const text=f.shield?'屏障 '+Math.round(f.integrity*100)+'%　·　同步 '+f.aligned+' / 3'+(f.required?'　至少 '+f.required+' 次':''):
    '改轨进度　'+Math.floor(f.thrust*100)+'%　·　'+s.story.left.toFixed(1)+' s';
 chip(h,cx,cabin?H*.245:114,text,cyan,f.shield?f.integrity:f.thrust,304)
}

export function storyHUD(h,s,cam,cabin){
 const d=s.story,w=h.w,H=h.h,cx=w/2,n=d.nav,top=cabin?H*.25:116;
 if(d.scene){
    const a=s.t-d.scene.t,k=sat(4*a);
    h.rect(0,0,w,H*.079,'#030912ee');h.rect(0,H*.921,w,H*.079,'#030912ee');
    h.ctx.save();h.ctx.globalAlpha=k;
    h.text(s.mission.name+'　 /　 '+s.mission.medals[0],cx,H*.04,20,mint,'center');
    h.text(d.report,cx,H*.961,17,white,'center');h.ctx.restore();
    return
 }
 if(d.field)return flight(h,s,cabin);
 if(n){
    const gap=Math.hypot(n.at.x-s.player.p.x,n.at.z-s.player.p.z);
    const q=h.project(n.at,cam),near=n.inside||gap<=n.radius;
    const x=q.behind?cx:clamp(q.x,w*.248,w*.752),y=q.behind?H*.43:clamp(q.y,H*.334,H*.602);
    const danger=d.left>0&&d.left<6;
    const tint=near?mint:danger?amber:cyan;
    const r=clamp(2400/(17+gap),24,64);
    for(const i of [-1,1])for(const j of [-1,1]){
       const a=x+i*r,b=y+j*r;
       h.line(a,b,a-i*14,b,tint,2);h.line(a,b,a,b-j*14,tint,2)
    }
    h.rect(x-83,y-r-31,166,25,dark);
    h.text(n.label+'　 /　 '+Math.ceil(gap)+' m',x,y-r-18,15,tint,'center');
    const key=near&&n.seconds?n.hold>.04?'保持 F　'+Math.min(100,Math.floor(100*n.hold/n.seconds))+'%':'按住 F　'+n.label:'W + Shift　接近'+n.label;
    chip(h,x,y+r+26,key,tint,near&&n.seconds?n.hold/n.seconds:null,229);
    if(d.id!=='industrial'&&d.left>0&&d.left<=16&&!(d.id==='trail'&&d.visited<2))
       chip(h,cx,top,(d.id==='nightmare'&&d.stage===1?'冲击剩余　':'剩余时间　')+d.left.toFixed(1)+' s',danger?red:amber,d.left/d.duration,219)
 }else if(d.scanning){
    chip(h,cx,cabin?H*.635:H-131,'按住 F　声呐扫描　'+Math.floor(d.pulse*100)+'%',cyan,d.pulse)
 }else if(d.core&&d.p.p.distanceTo(d.core.p)>32){
    chip(h,cx,top,'远射无效　·　冲入 32 米内',amber)
 }
 const hazard=d.hazards.filter(b=>!b.fired).sort((a,b)=>a.end-b.end)[0];
 if(hazard){
    const labels={salvo:'定点齐射',torpedo:'鱼雷',fan:'扇面炮击',rock:'坠落物',cross:'交叉火力',solar:'镜阵照射',mega:'主炮',ion:'要塞炮'};
    const y=cabin?H*.321:top+(n||d.core?48:0);
    const hint=hazard.kind==='solar'?'撤出金圈':hazard.line?'避开红线':'离开红圈';
    chip(h,cx,y,labels[hazard.kind]+'　'+(hazard.end-s.t).toFixed(1)+' s　·　'+hint,hazard.kind==='solar'?amber:red,(hazard.end-s.t)/(hazard.end-hazard.start))
 }
}
