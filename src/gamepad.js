// Standard Gamepad indices 0..15. Keep 16 as the original LB+RB binding.
const pairs=[[4,5],[7,0],[7,1],[7,2],[7,3],[6,7],[7,13],[7,11],[7,10],[7,14],[7,12],[7,15]];
export const labels=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','↑','↓','←','→'];
for(const [a,b] of pairs)labels.push(labels[a]+'+'+labels[b]);
const rows=[
 ['fire','主射击',2],['melee','近战',0],['sub','副武器',3],['ex','特殊武器',1],
 ['rail','星环屏障 / 旗鱼炮 / 连结',4],['ult','必杀',16],['block','格挡',6],['awaken','觉醒',21],
 ['vulcan','火神炮 / 机关炮 / 冰牙雷龙拳 / 零度分子剑',17],['gatling','右臂机枪 / 短刀 / 白虎冰牙弹',18],['shieldBeam','盾内光束炮',19],['missile','盾载四联导弹',20],
 ['dash','冲刺',10],['up','上升',5],['down','下降',13],['lock','切换锁定',11],
 ['reload','装填',22],['part','部位锁定',23],['view','驾驶舱',8],['dummy','切换靶机 / 指令',24],
 ['aux1','追加武装 1',14],['aux2','追加武装 2',12],['aux3','追加武装 3',15],
 ['board','登舰 / 补给',27],['home','己方旗舰',25],['salvo','舰队齐射',26],['assist','辅助射击（旧版）',-1]
];
const storage='local-arena-xbox-v2';
const defaults=()=>({keys:Object.fromEntries(rows.map(([k,,b])=>[k,b])),zone:18});
function load(){
 const config=JSON.parse(localStorage.getItem(storage));
 const old=config||JSON.parse(localStorage.getItem('local-arena-xbox-v1'));
 if(!old?.keys||!Number.isInteger(old.zone)||old.zone<0||old.zone>40)return defaults();
 const {zone,keys}=old;
 if(!config){
    // Upgrade unchanged layouts (including dead-zone-only edits). Keep
    // intentional remaps and never write over the original v1 profile.
    const original={fire:7,melee:2,sub:5,ex:3,dash:4,block:6,up:0,down:1,ult:16,lock:11,reload:13,view:8,aux1:14,aux2:12,aux3:15,dummy:10};
    if(Object.entries(keys).every(([k,v])=>v===(original[k]??-1)))return {...defaults(),zone};
    for(const [k,,id] of rows)if(keys[k]===undefined)keys[k]=id>=16&&!Object.values(keys).includes(id)?id:-1
 }
 const used=new Set();
 for(const [key] of rows){
    const n=keys[key];
    if(!Number.isInteger(n)||n< -1||n>=labels.length||n===9||n>=0&&used.has(n))return defaults();
    used.add(n)
 }
 return {keys,zone}
}
const pressed=(raw,n)=>n<16?!!raw[n]:pairs[n-16].every(i=>raw[i]);
export class Xbox{
 constructor(){
    try{this.config=load()}catch{this.config=defaults()}
    this.last=[];this.device='';this.consumed=new Set();this.pending=new Map();this.reset()
 }
 reset(){
    this.consumed.clear();this.pending.clear();this.capture=null
 }
 label(k){return labels[this.config.keys[k==='barrier'?'rail':k]]||'—'}
 move(unit,i,kind){
    if(unit.zeta&&kind)return this.label(({bayonet:'gatling',confuse:'shieldBeam',wire:'missile'})[kind]||kind);
    if(kind)return this.label(kind);
    if(i<5)return this.label(['fire','melee','sub','ex','ult'][i]);
    return unit.zeta||unit.sf||unit.unicorn||unit.sword||unit.dragon?this.label('rail'):unit.pt30?this.label('vulcan'):'被动'
 }
 set(k,n){
    const keys=this.config.keys,other=rows.find(([id])=>n>=0&&keys[id]===n);
    if(other)keys[other[0]]=keys[k];
    keys[k]=n;this.save();
    this.message=other&&other[0]!==k?'已交换「'+other[1]+'」的按键':'已更新按键'
 }
 save(){
    try{localStorage.setItem(storage,JSON.stringify(this.config));this.temporary=false}
    catch{this.temporary=true}
 }
 panel(ui,tabs=''){
    this.reset();this.waiting=null;this.message='';this.cursor=0;
    ui.dialog('padmap','自定义按键','CONTROLS',tabs+
       '<div class="gp-state"></div><div class="gp-feedback" role="status"></div>'+
       '<div class="gp-rows">'+rows.map(([k,name])=>
          '<div><button data-bind="'+k+'">'+name+'</button><select aria-label="'+name+'" data-pick="'+k+'">'+
          '<option value="-1">未绑定</option>'+labels.map((s,i)=>i===9?'':'<option value="'+i+'">'+s+'</option>').join('')+'</select></div>'
       ).join('')+'</div>'+
       '<div class="option"><label for="gpZone">摇杆死区</label><input type="range" id="gpZone" min="0" max="40"><b id="gpPercent"></b></div>'+
       '<p>方向键选动作，A 录入，Menu 取消，B 返回。LS / RS 表示按下摇杆。组合键先按住 RT，再按对应键。</p>'+
       '<div class="actions"><button class="alt" id="gpReset">恢复默认</button><button class="accent" data-act="close">完成</button></div>','gp-panel');
    const layer=ui.layer;
    this.layer=layer;
    layer.querySelector('.gp-rows').onclick=e=>{
       const k=e.target.dataset.bind;if(!k)return;
       this.capture=null;this.cursor=rows.findIndex(r=>r[0]===k);this.waiting=this.waiting===k?null:k;this.message='';this.paint()
    };
    layer.querySelector('.gp-rows').onchange=e=>{
       const k=e.target.dataset.pick;if(!k)return;
       this.capture=this.waiting=null;this.set(k,+e.target.value);this.paint()
    };
    layer.querySelector('#gpZone').oninput=e=>{this.config.zone=+e.target.value;this.save();this.paint()};
    layer.querySelector('#gpReset').onclick=()=>{this.config=defaults();this.capture=this.waiting=null;this.save();this.message='已恢复默认映射';this.paint()};
    this.paint();layer.querySelector('[data-bind]').focus({preventScroll:true})
 }
 paint(){
    const el=s=>this.layer.querySelector(s);
    for(const [k] of rows){
       el('[data-pick="'+k+'"]').value=this.config.keys[k];
       el('[data-bind="'+k+'"]').setAttribute('aria-pressed',k===this.waiting)
    }
    el('#gpZone').value=this.config.zone;el('#gpPercent').textContent=this.config.zone+'%';
    el('.gp-state').textContent=this.device?'已连接　'+this.device:this.blocked?'浏览器未开放手柄接口，请使用本地离线版或安全连接':'等待连接　请接入手柄并按任意键';
    el('.gp-feedback').textContent=(this.waiting?'请按新键。组合键可同时按下，或在下拉框里选择。':this.message||'点击动作名后按手柄键，或直接选择按键。重复绑定会交换位置。')+(this.temporary?'　仅本次有效':'')
 }
 sample(pad,ui){
    const raw=Array.from({length:16},(_,i)=>!!pad?.buttons[i]?.pressed);
    const device=pad?(pad.id||'Xbox'):'';
    const change=device!==this.device;this.device=device;
    const tap=i=>raw[i]&&!this.last[i];
    if(change)this.reset();
    if(ui.modal==='padmap'){
       const save=this.waiting;
       if(save){
          const i=raw.findIndex((_,j)=>tap(j));
          const pair=pairs.findIndex(([a,b])=>raw[a]&&raw[b]&&(tap(a)||tap(b)));
          if(i===9||pair>=0){
             if(i!==9)this.set(save,pair+16);
             this.capture=this.waiting=null;this.paint()
          }else if(this.capture!==null&&!raw[this.capture]){
             this.set(save,this.capture);this.capture=this.waiting=null;this.paint()
          }else if(i>=0){
             if([4,5,6,7].includes(i))this.capture=i;
             else{this.set(save,i);this.waiting=null;this.paint()}
          }
       }else if(tap(1)||tap(9))ui.app.escape();
       else if(tap(0))ui.layer.querySelectorAll('[data-bind]')[this.cursor].click();
       else if(tap(12)||tap(13)||tap(14)||tap(15)){
          const cols=matchMedia('(max-width:650px)').matches?1:2;
          const delta=tap(12)?-cols:tap(13)?cols:tap(14)?-1:1;
          this.cursor=(this.cursor+delta+rows.length)%rows.length;
          ui.layer.querySelectorAll('[data-bind]')[this.cursor].focus()
       }
       if(ui.modal==='padmap'){
          if(change)this.paint();
          for(const [k] of rows){
             const on=pressed(raw,this.config.keys[k]);
             ui.layer.querySelector('[data-pick="'+k+'"]').classList.toggle('gp-on',!!on)
          }
       }
    }
    this.last=raw;
    if(!pad||ui.modal&&ui.modal!=='padmap')this.reset();
    return raw
 }
 battle(raw,rack,time=performance.now()){
    const keys=this.config.keys,now={},used=this.consumed;
    for(const i of used)if(!raw[i])used.delete(i);
    // Consume both inputs until each has been released. Releasing RT first
    // must never turn a short burst into a sword swing, rocket or rifle.
    for(const [k] of rows){
       const n=keys[k];
       if(n<16)continue;
       const [a,b]=pairs[n-16];
       now[k]=pressed(raw,n)&&!(a===7&&raw[6]&&Object.values(keys).includes(21));
       if(now[k]){
          used.add(a);used.add(b);this.pending.delete(a);this.pending.delete(b)
       }
    }
    const bumpers=Object.values(keys).includes(16);
    for(const [k] of rows){
       const n=keys[k];
       if(n>=16)continue;
       now[k]=!!raw[n]&&!used.has(n);
       // Allow a short roll from either bumper into the ultimate. Quick
       // single taps are delivered on release, holds after the grace time.
       if(bumpers&&(n===4||n===5)&&!used.has(n)){
          if(raw[n]){
             if(!this.pending.has(n))this.pending.set(n,time);
             now[k]=time-this.pending.get(n)>=60;
             if(now[k])this.pending.set(n,-Infinity)
          }else if(this.pending.has(n)){
             now[k]=this.pending.get(n)!==-Infinity;this.pending.delete(n)
          }
       }
    }
    if(!rack&&keys.aux2===12&&keys.dummy===10)now.dummy||=raw[12]&&!used.has(12);
    return now
 }
}
