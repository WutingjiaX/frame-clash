import {actions,groups,shortKey,supported,normalize,mobileNames,chords} from '../bindings.js';

const devices=[['pc','PC 键鼠'],['mobile','手机触控'],['xbox','Xbox 手柄']];
const title=k=>actions.find(row=>row[0]===k)?.[1];
const active=(a,b)=>a===b?'chosen':'';
function pcContent(){
  return `<div class="bind-list">${groups.map(([name,rows])=>`<section><h4>${name}<small>主键　　　　副键</small></h4>${rows.map(([k,t])=>
    `<div class="bind-row"><span>${t}<small data-chord="${k}"></small></span>${[0,1].map(i=>`<button data-key="${k}" data-slot="${i}" aria-label="${t}${i?'副键':'主键'}"></button>`).join('')}</div>`).join('')}</section>`).join('')}</div>
  <p>组合技可设独立键，原有组合随改键更新。Esc 暂停或返回，H 帮助，P 暂停，Alt 转头。鼠标中键默认可拖动转头。菜单快捷键独立。</p>
  <div class="bind-capture" hidden><div><strong></strong><p>按下键盘键，或在此处按鼠标键</p><div class="bind-note"></div><div class="actions"><button class="alt" data-unbind>清除绑定</button><button class="alt" data-cancel>取消　Esc</button></div></div></div>`
}
function touchContent(){
  const cell=i=>`<button data-cell="${i}" aria-label="触屏位置 ${i+1}"></button>`;
  return `<div class="bind-grid"><section>${[10,11,0,1].map(cell).join('')}<div class="bind-stick">移动</div></section>
   <section>${[12,13,14,2,3,4,5,6,7,8,9].map(cell).join('')}</section></div>
   <div class="option"><label for="cellAction">所选位置</label><select id="cellAction"><option value="">隐藏按键</option>${Object.entries(mobileNames).map(([k,name])=>`<option value="${k}">${name}　${title(k)}</option>`).join('')}</select></div>
   <div class="option"><span>摇杆位置</span><div class="choices"><button data-hand="0">左侧</button><button data-hand="1">右侧</button></div></div>
   <div class="option"><label for="touchScale">按钮尺寸</label><input id="touchScale" type="range" min="85" max="110" step="5"><b id="touchPct"></b></div>
   <p>先点位置，再选动作。选中已有动作会交换位置。上排空位可加觉醒、专武和工坊装备。尺寸会根据屏幕自动限制。</p>`
}
export function bindingPanel(ui,device){
  const input=ui.app.input,map=input.bindings;
  input.clear();input.capture=null;
  const tabs=`<div class="bind-tabs">${devices.map(([d,n])=>`<button data-act="bindings:${d}" class="${active(device,d)}" aria-pressed="${d===device}">${n}</button>`).join('')}</div>`;
  if(device==='xbox'){input.xbox.panel(ui,tabs);return}
  ui.dialog('bindings','自定义按键','CONTROLS',tabs+`<div class="gp-feedback" role="status"></div>${device==='mobile'?touchContent():pcContent()}
    <div class="actions bind-bottom"><button class="alt" id="bindReset">恢复本页默认</button><button class="accent" data-act="close">完成</button></div>`,'gp-panel bind-panel');
  const find=s=>ui.layer.querySelector(s),all=s=>ui.layer.querySelectorAll(s);
  const feedback=find('.gp-feedback');
  let selected=10;
  const paint=()=>{
    if(device==='pc'){
      for(const b of all('[data-key]'))b.textContent=shortKey(map.pc[b.dataset.key][b.dataset.slot]);
      for(const [k,pair]of Object.entries(chords))find('[data-chord="'+k+'"]').textContent=pair.every(a=>map.label(a)!=='—')?pair.map(a=>map.label(a)).join('+'):'组合未绑定'
    }else{
      const {slots,left,size}=map.mobile;
      find('.bind-grid').classList.toggle('mirror',left);
      for(const b of all('[data-cell]')){
        const i=+b.dataset.cell;
        b.textContent=mobileNames[slots[i]]||'＋';
        b.setAttribute('aria-pressed',i===selected);b.classList.toggle('empty',!slots[i])
      }
      for(const b of all('[data-hand]'))b.classList.toggle('chosen',!!+b.dataset.hand===left);
      find('#cellAction').value=slots[selected];find('#touchScale').value=size;find('#touchPct').textContent=size+'%'
    }
  };
  const save=(text='已保存到当前浏览器')=>{
    feedback.textContent=map.save(device)?text:'浏览器禁止保存，仅本次有效';
    paint();ui.refreshMoveKeys()
  };
  if(device==='pc'){
    feedback.textContent='点击主键或副键开始录入。重复按键会自动交换位置。';
    const overlay=find('.bind-capture');
    const cancel=()=>{overlay.hidden=true;input.capture=null};
    for(const b of all('[data-key]'))b.onclick=()=>{
      const k=b.dataset.key,i=+b.dataset.slot;
      overlay.hidden=false;find('.bind-capture strong').textContent=title(k)+'　/　'+(i?'副键':'主键');
      find('.bind-note').textContent='';find('[data-cancel]').focus({preventScroll:true});
      input.capture=raw=>{
        if(raw==='Escape'){cancel();return}
        const code=normalize(raw);
        if(code&&!supported(code)){find('.bind-note').textContent='该按键保留或不支持，请换一个按键';return}
        const other=map.set(k,i,code);
        cancel();save(other?'已与「'+title(other)+'」交换按键':code?'已保存　'+title(k)+'　'+shortKey(code):'已清除绑定')
      }
    };
    overlay.onpointerdown=e=>{
      if(!input.capture||e.pointerType==='touch'||e.target.closest('button'))return;
      e.preventDefault();e.stopPropagation();overlay.setPointerCapture(e.pointerId);
      input.capture('Mouse'+e.button)
    };
    find('[data-cancel]').onclick=cancel;
    find('[data-unbind]').onclick=()=>input.capture('')
  }else{
    feedback.textContent='点选下方按钮安排触控位置，＋ 为空位。';
    for(const b of all('[data-cell]'))b.onclick=()=>{selected=+b.dataset.cell;paint()};
    for(const b of all('[data-hand]'))b.onclick=()=>{map.mobile.left=!!+b.dataset.hand;save()};
    find('#cellAction').onchange=e=>{map.place(selected,e.target.value);save()};
    find('#touchScale').oninput=e=>{map.mobile.size=+e.target.value;save()}
  }
  find('#bindReset').onclick=()=>{map.reset(device);save('已恢复本页默认按键')};
  paint()
}
