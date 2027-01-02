import {ZETA,PT30,CLERK,MARK42} from './content/roster.js';
import {SI,SF,RX0,WATARU} from './common.js';
const paths={
 [ZETA]:'<path d="M3 37 35 16 43 16 50 0 57 16 65 16 97 37 57 29 50 44 43 29Z"/>',
 [RX0]:'<path d="M1 3 43 28 48 2 52 2 57 28 99 3 67 37 57 36 50 48 43 36 33 37Z"/>',
 [WATARU]:'<path d="M1 6 16 13 31 24 40 22 30 4 46 17 50 0 54 17 70 4 60 22 69 24 84 13 99 6 78 40 66 33 50 47 34 33 22 40ZM42 27l8 9 8-9-8 3Z"/>',
 [SI]:'<path d="M5 0 18 3 50 24 82 3 95 0 86 12 59 30 70 37 65 43 50 34 35 43 30 37 41 30 14 12ZM22 23l4-4 14 14-4 4Zm56 0-4-4-14 14 4 4Z"/>',
 [SF]:'<path d="M50 18 47 7l-5 2 3 10-13-7L4 0l19 17L0 12l30 14L9 41l32-13-8 16 17-14 17 14-8-16 32 13-21-15 30-14-23 5L96 0 68 12l-13 7 3-10-5-2Z"/>',
 5:'<path fill-rule="evenodd" d="M27 19 22 8l7 2L42 2l2 4 23-3 9 12-3 6h5v5h-4a12 12 0 0 1-24 2 12 12 0 0 1-24-2h-5v-5h6Zm4 6a7 7 0 1 0 14 0 7 7 0 1 0-14 0m24 0a7 7 0 1 0 14 0 7 7 0 1 0-14 0"/>',
 memo:'<path d="m9 18 81-15-22 38-25-14-13 9 3-14 40-13-44 11Z"/>',
 board:'<path fill-rule="evenodd" d="M10 4h80v36H10Zm8 7v6h9v-6zm14 0v6h9v-6zm14 0v6h9v-6zm14 0v6h9v-6zm14 0v6h9v-6zm-56 11v9h9v-9zm14 0v9h37v-9zm42 0v9h9v-9z"/>',
 seal:'<path d="M40 21C19-4 80-4 60 21l20 5v7H20v-7Zm-22 15h64v5H18Z"/>',
 logo:'<path fill="currentColor" d="M0 40 29 4h13L13 40Zm20 0L49 4h12L32 40Zm21-1 10-13 9 13ZM4 20 15 5H4Z"/>',
 volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
 controls:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M6 9h.5m3 0h.5m3 0h.5m3 0h.5M6 12h.5m3 0h.5m3 0h.5m3 0h.5M8 15h8"/>',
 settings:'<path d="M9 4V2h6v2l3 2 2-.2 2 4-2 2v2l2 1.5-3 4-2-.5-2 1v2H9v-2l-2-1-2 .5-3-4L4 14v-2l-2-2 2-4 2 .2z"/><circle cx="12" cy="12" r="3.2"/>',
 fullscreen:'<path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/>',
 close:'<path d="M5 5l14 14M19 5 5 19"/>',
 add:'<path d="M12 4v16M4 12h16"/>',
 cube:'<path d="m3.5 6.8 8.5-4.4 8.5 4.4v10.3L12 21.8l-8.5-4.7ZM12 21.5V11L3.5 6.8M12 11l8.5-4.2M7.8 4.5l8.5 4.6"/>',
 import:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
 arrow:'<path d="M7 4l8 8-8 8"/>',
 left:'<path d="M16 4l-8 8 8 8"/>',
 down:'<path d="M5 8l7 7 7-7"/>',
 enter:'<path d="M21 5v10H4m6-6-6 6 6 6"/>',
 play:'<path fill="currentColor" stroke="none" d="M4 3 20 12 4 21Z"/>',
 pause:'<path stroke-width="4" d="M7 4v16m10-16v16"/>',
 rotate:'<path d="M18 6c6 2 5 9-6 9S-1 8 6 6m3 6 3 3-3 3M12 3v5m0 11v3"/>',
 mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 5v4"/>',
 arena:'<path d="m3 7 9-4 9 4v10l-9 4-9-4Zm0 0 9 5 9-5m-9 5v9M8 5l9 4"/>',
 target:'<circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',
 level:'<path stroke-width="3" d="M5 14v6m7-12v12m7-17v17"/>',
 pin:'<path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 0 1 14 0Z"/><circle cx="12" cy="9" r="2.5"/>',
 sliders:'<path d="M3 6h8m5 0h5M3 12h3m5 0h10M3 18h10m5 0h3"/><circle cx="13" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>',
 cross:'<path d="M5 4l15 16m-4 0 4-4M19 4 4 20m4 0-4-4"/>',
 '0':'<path d="M6 23h9l5-5h4l4-5h18l4 3h15v3h25v-2h7v8h-7v-2H65v2H53l-5 5H34l-1 8h-7l1-9h-5l-3 4H7Zm27-13h12v2H33Zm8 21h5l4 6h-6ZM5 24l1 9H2V23Zm53-9h7v-2h-7Z"/><path opacity=".55" d="M67 15h20v2H67ZM39 39h37v1H39z"/>',
 '1':'<path d="M2 11h24l7 5h16l4-6h12l3 3h27v4H67l-4 3H38l-5 5H17l-4-3H1Zm2 16h12l3 2h16l4-4h49l6-3h4v9H50l-4 5H20l-2-2H4Zm23-9h12l8 6H35Zm9-12h14v6H36Z"/>',
 '2':'<path d="M6 20h9l5-4h27l6-4h18l1 7-6 4H49l-5 5H30l-5 11H15l3-12H6Zm25-8 8-5h45l4-4h10v8l-5 4H77v-5H52l-3 2Zm15 18 6-4h20l3-5h13l-5 7H68l-6 9h-8l3-7Z"/>',
 3:'<path d="M50 4l5 10-2 9h-6l-2-9ZM23 4l17 6 3 9-11-3-13-6ZM77 4l-17 6-3 9 11-3 13-6ZM20 12l6 3L8 39H1Zm9 5 5 2-11 22h-6zm8 3 6 2-4 20h-6zm43-8-6 3 18 24h7zM71 17l-5 2 11 22h6zm-8 3-6 2 4 20h6z"/>',
 6:'<path fill-rule="evenodd" d="M48 1h5l2 13 7-4 11-9-6 14-10 6 9 2-3 12-13 8-13-8-3-12 9-2-10-6-6-14 11 9 7 4ZM36 24l9 3-3 3Zm28 0-9 3 3 3ZM6 12l24 8 3 13L14 22Zm88 0-24 8-3 13 19-11Z"/>',
 4:'<path fill-rule="evenodd" d="M11 2l20 8 5 17-12-6Zm78 0-20 8-5 17 12-6ZM34 11l6-7h20l6 7-2 16-14 13-14-13Zm4 1 3 4 18 0 3-4Zm2 7 3 4h14l3-4Zm3 7 7 7 7-7Z"/>',

 7:'<path fill-rule="evenodd" d="M17 12h16l5-7h24l5 7h16v26H17Zm33 3a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4a6 6 0 1 1 0 12 6 6 0 1 1 0-12Z"/>',
 palm:'<path fill-rule="evenodd" d="M35 40l-9-18 4-2 8 8-5-21 4-2 7 18-2-22h5l4 21 2-20 5 1-1 21 6-16 4 2-6 24-8 7Zm8-10a6 6 0 1 0 12 0 6 6 0 1 0-12 0Z"/>',
 reactor:'<circle cx="50" cy="22" r="17" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="50" cy="22" r="11"/><path d="M14 20h14v4H14zm58 0h14v4H72z"/>',
 blade:'<path d="m10 30 9 1L75 5l15-1-9 9-58 22-7 7Zm5 4-9 5-3-4 11-5Zm47-8 13-5-35 18h-8Z"/>',
 drone:'<path d="m46 5 11 9-9 20-7-3-3-15ZM18 14l13 6 3 18-9-2-10-13Zm64 0 2 9-10 13-9 2 4-18ZM32 1l6 7-5 6-10-4Zm35 0 9 9-10 4-4-6Z"/>',
 burst:'<path d="M12 8h17l12 13-12 13H12l12-13Zm23 0h15l13 13-13 13H35l13-13ZM59 8h14l13 13-13 13H59l12-13Z"/>',
 ultimate:'<path d="M0 17h24l12-7h24L45 21l15 11H36l-12-7H0l11-4Zm51 4 17-9 32 9-32 9Z"/>'
};
export const icon=(name,cls='')=>{
 const weapon=[String(ZETA),String(RX0),String(WATARU),String(SI),String(SF),'0','1','2','3','4','5','6','7','memo','board','seal','palm','reactor','blade','drone','burst','ultimate'].includes(String(name)),logo=name==='logo';
 const box=weapon?'0 0 100 44':logo?'0 0 63 44':'0 0 24 24';
 return `<svg class="ico ${cls}" viewBox="${box}" aria-hidden="true" fill="${weapon?'currentColor':'none'}" stroke="${weapon||logo?'none':'currentColor'}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]||''}</svg>`
};
export const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const keys=['J','K','U','I','O'],actions=['射击','格斗','副武器','特殊','必杀'];
export const moveIcons=(i,id)=>id===ZETA?['0','blade','burst','reactor','ultimate',String(ZETA)][i]:id===RX0?['0','blade','burst','shield','ultimate','1'][i]:id===WATARU?['palm','blade','burst','blade','ultimate','shield'][i]:id===SI?['0','blade','drone','blade','ultimate','blade'][i]:id===SF?['0','blade','drone','reactor','ultimate','1'][i]:id===PT30?['0','blade','reactor','1','ultimate','blade'][i]:id===CLERK?['memo','board','drone','target','seal','level'][i]:id===MARK42?['palm','burst','reactor','burst','4'][i]:[String(id),'blade','drone','burst','ultimate'][i];
export const fmtTime=t=>!Number.isFinite(t)?'∞':Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
