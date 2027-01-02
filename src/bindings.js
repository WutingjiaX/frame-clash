// Only physical controls are persisted. Replays and network packets keep action names.
export const groups = [
  ['武器', [
    ['fire','主射击','KeyJ','Mouse0'], ['melee','近战','KeyK','Mouse2'],
    ['sub','副武器','KeyU'], ['ex','特殊武器','KeyI'], ['rail','独立武器','KeyL'],
    ['ult','必杀','KeyO'], ['awaken','觉醒','Control'], ['reload','装填','Comma'],
    ['vulcan','火神炮 / 机炮 / 拳技','KeyM','KeyG'], ['assist','辅助射击前缀','Period']
  ]],
  ['机动', [
    ['upKey','前进','KeyW','ArrowUp'], ['downKey','后退','KeyS','ArrowDown'],
    ['leftKey','左移','KeyA','ArrowLeft'], ['rightKey','右移','KeyD','ArrowRight'],
    ['up','上升飞行','Space'], ['down','快速下降','KeyC'], ['dash','闪避 / 冲刺','Shift'],
    ['block','格挡','Semicolon','KeyF'], ['lock','切换锁定','Tab','Mouse1'], ['view','切换驾驶舱','F2','Backquote']
  ]],
  ['组合技快捷键', [
    ['barrier','海牛 · 屏障'], ['shieldBeam','海牛 · 盾内光束炮'], ['missile','海牛 · 四联导弹'],
    ['confuse','Z 高达 · 光束扰乱幕'], ['wire','Z 高达 · 钢索发射器'],
    ['gatling','机枪 / 短刀 / 冰牙弹 / 长刃'], ['cut','凶鸟 · 零度分子剑']
  ]],
  ['战术与工坊', [
    ['aux1','追加武装 1','Digit7','Numpad1'],['aux2','追加武装 2','Digit8','Numpad2'],['aux3','追加武装 3','Digit9','Numpad3'],
    ['part','部位锁定','KeyZ'],['dummy','切换靶机 / 指令','KeyT'],['board','登舰 / 补给','KeyB'],
    ['home','己方旗舰','KeyN'],['salvo','舰队齐射','KeyY']
  ]]
];
export const actions=groups.flatMap(([,rows])=>rows);
export const chords={barrier:['block','sub'],shieldBeam:['block','fire'],missile:['block','ex'],confuse:['assist','melee'],wire:['assist','sub'],gatling:['assist','fire'],cut:['block','ult']};
const codes={
  ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Control:'Ctrl',Shift:'Shift',Space:'Space',Tab:'Tab',
  Backquote:'`',Semicolon:';',Period:'.',Comma:',',Minus:'-',Equal:'=',Quote:"'",Slash:'/',F2:'F2',
  Mouse0:'鼠左',Mouse1:'鼠中',Mouse2:'鼠右',Mouse3:'鼠4',Mouse4:'鼠5'
};
export function normalize(code){return code.replace(/^(Control|Shift)(Left|Right)$/,'$1')}
export function supported(code){
  return typeof code==='string'&&(Object.hasOwn(codes,code)||/^(Key[A-GI-OQ-Z]|Digit[1-9]|Numpad[0-9])$/.test(code))
}
export function shortKey(code){
  return codes[code]||code?.replace(/^(Key|Digit)/,'').replace('Numpad','小')||'—'
}
const defaultKeys=()=>Object.fromEntries(actions.map(([k,,a='',b=''])=>[k,[a,b]]));
const bindings={J:'fire',K:'melee',U:'sub',I:'ex',L:'rail',O:'ult',M:'vulcan',G:'vulcan','M/G':'vulcan',
  ';+O':'cut',';+U':'barrier',';+I':'missile',';+J':'shieldBeam','.+J':'gatling','.+K':'confuse','.+U':'wire',
  W:'upKey',A:'leftKey',S:'downKey',D:'rightKey',F:'block',T:'dummy',B:'board',N:'home',Y:'salvo',Z:'part',C:'down',
  Ctrl:'awaken',CTRL:'awaken',Shift:'dash',Tab:'lock',Space:'up',F2:'view'};
export const actionFor=k=>bindings[k];
export const mobileNames={
  lock:'切换',block:'格挡',sub:'副武器',ex:'特殊',ult:'必杀',up:'飞行',dash:'冲刺',melee:'格斗',down:'下降',fire:'射击',
  rail:'专武',awaken:'觉醒',part:'部位',reload:'装填',vulcan:'机炮',gatling:'辅射',missile:'导弹',shieldBeam:'盾炮',barrier:'屏障',cut:'分子剑',
  aux1:'装备1',aux2:'装备2',aux3:'装备3',board:'登舰',home:'回舰',salvo:'齐射',dummy:'指令'
};
export const touchDefaults=()=>({slots:[...Object.keys(mobileNames).slice(0,10),'','','','',''],left:false,size:100});
function valid(list,check){
  const used=new Set();
  return list.every(v=>v===''||check(v)&&!used.has(v)&&used.add(v))
}
export class Bindings{
  constructor(){
    this.pc=defaultKeys();this.mobile=touchDefaults();
    for(const device of ['pc','mobile'])try{
      const conf=JSON.parse(localStorage.getItem('frame-clash-input-'+device+'-v1'));
      if(!conf)continue;
      if(device==='pc'){
        // A saved pre-Zeta layout has no dedicated keys for these optional chords.
        for(const key of ['wire','confuse'])if(!Object.hasOwn(conf,key))conf[key]=['',''];
        const pairs=actions.map(([k])=>conf[k]);
        if(pairs.every(p=>Array.isArray(p)&&p.length===2)&&valid(pairs.flat(),supported))this.pc=Object.fromEntries(actions.map(([k])=>[k,conf[k]]))
      }else if(Array.isArray(conf.slots)&&conf.slots.length===15&&valid(conf.slots,k=>typeof k==='string'&&Object.hasOwn(mobileNames,k))&&
        Number.isInteger(conf.size)&&conf.size>=85&&conf.size<=110&&typeof conf.left==='boolean')this.mobile=conf
    }catch{}
    this.index()
  }
  index(){
    this.inverse=new Map();
    for(const [k,keys] of Object.entries(this.pc))keys.forEach((code,i)=>{if(code)this.inverse.set(code,{k,i})});
    this.labels={};
    for(const [k,pair] of Object.entries(this.pc))this.labels[k]=k==='vulcan'?pair.filter(Boolean).map(shortKey).join('/')||'—':shortKey(pair.find(Boolean));
    for(const [k,chord] of Object.entries(chords)){
      if(this.labels[k]&&this.labels[k]!=='—')continue;
      const parts=chord.map(p=>this.labels[p]);
      if(!parts.includes('—'))this.labels[k]=parts.join('+')
    }
    this.changed=JSON.stringify(this.pc)!==JSON.stringify(defaultKeys())
  }
  action(code){return this.inverse.get(normalize(code))?.k}
  label(k){return this.labels[k]??'—'}
  all(k){return this.pc[k]?.filter(Boolean).map(shortKey).join(' / ')||this.label(k)}
  shortcut(s){return this.labels[bindings[s]]??s}
  prompt(s){
    if(!this.changed||!s)return s;
    return s.replaceAll('句号键和 J','.+J').replaceAll('M 或 G','M/G').replace(/(?:[.;] *\+ *[JKUOI])|\b(?:M\/G|CTRL|Ctrl|Space|Shift|Tab|F2|[WASDFJKUIOLMTGZCBNY])\b(?!-[a-zA-Z])/g,k=>this.shortcut(k.replaceAll(' ','')))
  }
  save(device){
    try{localStorage.setItem('frame-clash-input-'+device+'-v1',JSON.stringify(this[device]));return true}catch{return false}
  }
  set(k,i,code){
    const old=this.pc[k][i],other=this.inverse.get(code);
    if(other)this.pc[other.k][other.i]=old;
    this.pc[k][i]=code;this.index();
    return other?.k!==k?other?.k:null
  }
  place(i,k){
    const slots=this.mobile.slots,other=k?slots.indexOf(k):-1;
    if(other>=0)slots[other]=slots[i];
    slots[i]=k
  }
  reset(device){
    if(device==='pc'){this.pc=defaultKeys();this.index()}
    else this.mobile=touchDefaults()
  }
}
