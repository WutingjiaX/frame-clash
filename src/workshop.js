import {studies,sfStudies} from './thirtyStudio.js';
import {escapeHTML as esc,icon} from './icons.js';

const sections=[['asset','01','机体档案','cube'],['space','02','空间校准','target'],['rig','03','动作绑定','sliders']];
const directions=['正向','右转','反向','左转'];
const axes=['Y','− Z','− Y','Z'];
const bindings=['自动','分区','整机'];
const rests=['下垂','A 字','T 字'];
const btn=(action,content,attrs='')=>`<button type="button" data-act="${action}" ${attrs}>${content}</button>`;

export function draftStatus(app){
 const draft=app.draft,current=app.models[app.cfg.slot];
 if(!draft)return '原装机体';
 if(draft.src!==current?.src)return '待装配 · 新模型';
 const count=Object.keys(draft.opts).filter(key=>draft.opts[key]!==current.options[key]).length;
 return count?`${count} 项未保存`:'已装配';
}

export function drawWorkshop(ui,section='asset'){
 const {app,user}=ui,draft=app.draft,opts=draft?.opts,current=app.models[ui.cfg.slot];
 const oldScroll=ui.layer.querySelector('.work-body')?.scrollTop||0;
 const previous=ui.modal==='model'&&ui.workSection===section;
 const previousFocus=ui.layer.contains(document.activeElement)?document.activeElement.dataset.act:null;
 const hasStudy=!draft&&!current&&!!(app.rig?.pt||app.rig?.sf);
 const hasHelmet=!draft&&!current&&!!(app.rig?.motion||app.rig?.sf||app.rig?.impulse);
 ui.modal='model';
 if(hasStudy&&section==='detail'){
    app.rig.study=null;
    ui.workSection=section;ui.layer.className='nu-studio pt-studio';
    ui.layer.innerHTML=`<header><small>${app.rig.sf?'ZGMF-X20A':'HUCKEBEIN 30th'}</small><h3>${app.rig.sf?'强袭自由高达':'凶鸟 30th'} <span> / </span> 机体鉴赏</h3></header>
       ${btn('close',icon('close')+'返回机库','class="nu-return"')}
       <nav class="pt-studies" aria-label="观察部位">${(app.rig.sf?sfStudies:studies).map(([id,name],i)=>btn('study:'+id,'<small>0'+(i+1)+'</small>'+name)).join('')}</nav>
       <div class="nu-angles" role="group" aria-label="观察角度">
       ${[['front','正面'],['quarter','斜侧'],['side','侧面'],['back','背面']].map(([angle,label])=>btn('workView:'+angle,label)).join('')}</div>
       <p>${icon('rotate')}拖动旋转　${icon('mouse')}滚轮缩放</p>
       <div class="pt-mesh"><span><b data-tris></b> 三角面</span>${btn('workView:wire','线框','aria-pressed="false"')}</div>`;
    return
 }
 if(hasHelmet&&section==='head'){
    ui.workSection='head';ui.layer.className='nu-studio';
    ui.layer.innerHTML=`<header><small>${app.rig.impulse?'ZGMF-X56S/β':app.rig.sf?'ZGMF-X20A':'RX-93-ν2'}</small><h3>${user.name} <span> / </span> 头部特写</h3>${app.rig.sf?'<small>头雕参考 · K0077 / Sketchfab · CC BY 4.0</small>':''}</header>
       ${btn('close',icon('close')+'返回机库','class="nu-return"')}
       <div class="nu-angles" role="group" aria-label="头部观察角度">
       ${[['front','正面'],['quarter','斜侧'],['side','侧面'],['back','背面']].map(([angle,label])=>btn('workView:'+angle,label)).join('')}</div>
       <p>${icon('rotate')}拖动旋转　${icon('mouse')}滚轮缩放</p>`;
    return
 }
 ui.workSection=draft?section:'asset';ui.layer.className='model-edit';
 const choice=(key,label,items)=>`<div class="work-choice" role="group" aria-label="${label}"><b>${label}</b><div>${items.map((item,index)=>btn(`cal:${key}:${index}`,item,`aria-pressed="${opts[key]===index}"`)).join('')}</div></div>`;
 const range=(key,label,min,max)=>`<label class="work-range"><span>${label}</span><input aria-label="${label}" type="range" data-cal="${key}" min="${min}" max="${max}" step=".01" value="${opts[key]}"><output id="cal-${key}">${opts[key].toFixed(2)}</output></label>`;
 const pick=btn('pick',`${icon('import')}<span>${draft?'更换本地文件':'选择或拖入本地模型'}</span>`,'class="work-pick"');
 let body;
 if(ui.workSection==='space'){
   body=`<h4>对齐机体</h4><p>先让机体直立、面向正前方，再调整大小和落脚点。</p>
    ${choice('turn','机头方向',directions)}${choice('up','向上轴',axes)}
    ${range('scale','整体比例',.55,1.8)}${range('x','左右偏移',-3,3)}${range('y','高度偏移',-3,3)}${range('z','前后偏移',-3,3)}`;
 }else if(ui.workSection==='rig'){
   body=`<h4>匹配动作</h4><p>选择模型原始站姿，点「预演动作」检查举臂与迈步。关节错位时可试用整机跟随。</p>
    ${choice('binding','绑定方式',bindings)}${choice('rest','原始手臂',rests)}
    <div class="work-choice"><b>手持武器</b>${btn('toggleGuns',opts.weapons?'显示':'隐藏',`aria-pressed="${opts.weapons}"`)}</div>`;
 }else{
   body=`<h4>${draft?'本地模型':'当前机体'}</h4>
    <div class="work-asset">${icon(ui.cfg.slot)}<div><strong>${esc(draft?.src.name??user.name)}</strong><small>${draft?draft.src.faces.toLocaleString()+' 三角面':'原装外观 · '+user.role}</small></div></div>
    ${draft?`<label class="custom-label"><span>显示名称</span><input id="assetName" type="text" maxlength="24" autocomplete="off" value="${esc(opts.label??draft.src.name)}"></label>`:''}
    ${pick}${!draft?btn('tryModel','没有模型？试用校准训练机','class="work-sample"'):''}<p>支持 GLB、VRM、FBX、OBJ、glTF 和 ZIP。外置贴图与 BIN 可一起选；同时选取 2–5 个 GLB / VRM 可批量装配。</p>
    <p>文件只在本机读取。装配仅更换外观，不改变机体性能。</p>`;
 }
 ui.layer.innerHTML=`<div class="model-shade"></div><section class="panel work-panel" aria-labelledby="work-title">
   <div class="work-head"><div><small>ARSENAL &nbsp; / &nbsp; SLOT ${user.code}</small><h3 id="work-title">机体装配台</h3></div>${btn('close',icon('close'),'class="square" aria-label="关闭装配台，放弃未保存的更改" title="返回机库 · Esc"')}</div>
   <div class="work-identity"><strong>${user.name}</strong><span id="work-status" role="status">${draftStatus(app)}</span></div>
   <nav class="work-sections" aria-label="装配模块">${sections.map(([key,number,label,glyph])=>btn('workSection:'+key,`<small>${number}</small>${icon(glyph)}<b>${label}</b>`,`${key===ui.workSection?'aria-current="true"':''} ${!draft&&key!=='asset'?'disabled title="导入模型后可调整"':''}`)).join('')}</nav>
   <div class="work-body" ${app.compareModel?'inert':''}>${body}${draft?`<div class="work-readout">绑定结果 <b id="rigType">${esc(draft.avatar.rigType)}</b></div>${draft.src.warnings.length?`<p class="work-warning">${esc(draft.src.warnings[0])}</p>`:''}`:'<div class="work-readout">空间校准与动作绑定在导入后开放</div>'}</div>
   <footer class="work-footer">${current?btn('detach','卸下模型','class="work-detach"'):''}${btn('close',draft?'取消':'返回机库')}${draft?btn('saveModel','确认装配 '+icon('enter'),`class="accent" ${app.compareModel?'disabled':''}`):''}</footer>
  </section>
  <div class="work-tools" role="group" aria-label="模型预览"><span>模型预览</span>
   ${[['front','正面'],['side','侧面'],['back','背面']].map(([angle,label])=>btn('workView:'+angle,label)).join('')}
   ${hasHelmet?btn('workView:head','头部特写'):''}
   ${hasStudy?btn('workView:detail','机体鉴赏'):''}
   ${btn('preview',icon(app.testing?'pause':'play')+(app.testing?'停止预演':'预演动作'),`aria-pressed="${!!app.testing}"`)}
   ${draft?btn('compareModel',app.compareModel?'返回草稿':'对照已装配',`aria-pressed="${!!app.compareModel}"`):''}</div>`;
 const name=ui.layer.querySelector('#assetName');
 if(name)name.oninput=()=>{opts.label=name.value;ui.layer.querySelector('#work-status').textContent=draftStatus(app)};
 if(previous)ui.layer.querySelector('.work-body').scrollTop=oldScroll;
 if(previousFocus)ui.layer.querySelector(`[data-act="${CSS.escape(previousFocus)}"]`)?.focus({preventScroll:true});
}
