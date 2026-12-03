// Original CampusFind outline icons and everyday-object illustrations.
// A single hidden SVG sprite supplies every interface icon on the page.
// Illustrations use theme tokens, and never contain private or remote content.
import {strings as s,applyStrings} from './strings.js';
const shapes={
 pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 home:'<path d="m3 10 9-7 9 7v11H3V10Zm6 11v-8h6v8"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
 lost:'<path d="M12 3v12m-4-4 4 4 4-4M5 16v5h14v-5"/>',
 found:'<path d="m7 10 3 3 7-7M5 3h14v18H5z"/>',
 sighting:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 chevron:'<path d="m9 5 7 7-7 7"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/>',
 bag:'<path d="M5 7h14l1 14H4L5 7Zm3 0V5a4 4 0 0 1 8 0v2"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 moon:'<path d="M20.6 13.5A9 9 0 0 1 10.5 3.4 9 9 0 1 0 20.6 13.5Z"/>',
 filter:'<path d="M4 6h16M7 12h10m-7 6h4"/>',
 message:'<path d="M21 4H3v13h5l4 4v-4h9V4ZM7 9h10M7 13h6"/>',
 bell:'<path d="M5 16h14l-2-3V8a5 5 0 0 0-10 0v5l-2 3Zm5 4h4"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
 shield:'<path d="m12 2 8 3v6c0 5-8 11-8 11S4 16 4 11V5l8-3Z"/><path d="m8 11 3 3 5-6"/>',
 cube:'<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10v10M3 7l9 5 9-5M7.5 4.5l9 5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 zoom:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
 refresh:'<path d="M20 7V3m0 4h-4M4 17v4m0-4h4M20 7a9 9 0 0 0-15-2M4 17a9 9 0 0 0 15 2"/>',
 route:'<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M8 5h8a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h8"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 match:'<path d="M9 8H7a4 4 0 0 0 0 8h3m4-8h3a4 4 0 0 1 0 8h-2M8 12h8"/>',
 camera:'<path d="M3 6h4l2-3h6l2 3h4v15H3V6Z"/><circle cx="12" cy="13" r="4"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
 settings:'<path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3H9Z"/><circle cx="12" cy="12" r="3"/>',
 heart:'<path d="M20.5 4.5a5 5 0 0 0-7 0L12 6l-1.5-1.5a5 5 0 0 0-7 7L12 20l8.5-8.5a5 5 0 0 0 0-7Z"/>',
 bookmark:'<path d="M5 3h14v19l-7-5-7 5V3Z"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
 logout:'<path d="M9 3H3v18h6m6-15 6 6-6 6M8 12h13"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 8a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3v1"/>',
 eye:'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/>',
 'eye-off':'<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/>'
};
const aliases={location:'pin',notification:'bell',notifications:'bell',phone:'message',edit:'settings',returned:'check',warning:'info',sparkles:'match',external:'arrow',desk:'shield',save:'bookmark',signout:'logout'};
export function ensureSprite(){if(typeof document==='undefined'||document.getElementById('campusfind-icons'))return;const sprite=document.createElementNS('http://www.w3.org/2000/svg','svg');sprite.id='campusfind-icons';sprite.setAttribute('class','icon-sprite');sprite.setAttribute('aria-hidden','true');sprite.innerHTML=Object.entries(shapes).map(([name,shape])=>`<symbol id="cf-${name}" viewBox="0 0 24 24">${shape}</symbol>`).join('');document.body.prepend(sprite);}
export function icon(name,size=20){ensureSprite();const key=aliases[name]||name;return `<svg class="icon icon-${[16,20,24].includes(size)?size:20}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><use href="#cf-${shapes[key]?key:'pin'}"/></svg>`;}
const items={
 bag:'<path d="M89 55v-7a31 31 0 0 1 62 0v7" fill="none" stroke="var(--art-detail)" stroke-width="9"/><path d="M86 56c0-10 68-10 68 0l12 82c2 13-93 13-92 0Z" fill="var(--art-body)"/><path d="M88 65c5-13 59-13 64 0l8 69c1 5-80 5-80 0Z" fill="none"/><path d="M94 105h52v27H94z" fill="var(--art-detail)"/><path d="M96 112h48M105 112v8" fill="none"/><path d="m148 74 15 3-4 26-15-3Z" fill="var(--art-signal)"/><circle cx="153" cy="81" r="2"/><path d="m150 70 3 9" fill="none"/><path d="M80 84h-8v38h7m82-38h7v38h-7" fill="none"/>',
 wallet:'<path d="m68 64 18-17 88 13-9 72-95-3Z" fill="var(--art-detail)"/><path d="m67 64 98 2v68H67Z" fill="var(--art-body)"/><path d="M76 75h77v46H76Z" fill="none" stroke-dasharray="3 5"/><path d="M146 88h26v23h-26a11 11 0 0 1 0-23Z" fill="var(--art-paper)"/><circle cx="157" cy="100" r="3" fill="var(--art-signal)"/><path d="m90 62 2-17 46 6-2 12" fill="var(--art-paper)"/>',
 phone:'<g transform="rotate(9 120 90)"><rect x="85" y="26" width="70" height="127" rx="12" fill="var(--art-body)"/><rect x="91" y="33" width="58" height="111" rx="7" fill="var(--art-paper)"/><path d="M109 34v5h22v-5" fill="var(--art-body)"/><path d="m101 114 24-39 14 24M104 131h32" fill="none" stroke="var(--art-detail)"/><circle cx="106" cy="66" r="8" fill="var(--art-signal)" stroke="none"/><path d="M155 65v15" fill="none"/></g>',
 earbuds:'<rect x="74" y="94" width="92" height="50" rx="22" fill="var(--art-body)"/><path d="M74 114h92" fill="none"/><path d="M105 45a14 14 0 1 0-18 14v26a6 6 0 0 0 12 0V58c5-2 6-7 6-13Z" fill="var(--art-paper)"/><path d="M135 45a14 14 0 1 1 18 14v26a6 6 0 0 1-12 0V58c-5-2-6-7-6-13Z" fill="var(--art-paper)"/><path d="M88 43h8m48 0h8M115 127h10" fill="none" stroke="var(--art-detail)"/><circle cx="120" cy="104" r="2" fill="var(--art-signal)" stroke="none"/>',
 keys:'<circle cx="111" cy="62" r="25" fill="none" stroke-width="5"/><path d="M97 71 67 119l3 14 13-3 8-12-5-7 8-2-3-8 17-28Z" fill="var(--art-paper)"/><circle cx="102" cy="75" r="5" fill="var(--art-bg)"/><path d="m122 78 9 61 12 8 12-10-2-16-10-1 5-9-8-3-5-32Z" fill="var(--art-body)"/><path d="M125 85h14m-4-30 27 10-8 23-27-10Z" fill="var(--art-signal)"/><circle cx="136" cy="66" r="3" fill="var(--art-bg)"/>',
 watch:'<path d="M107 20h27l7 45v48l-7 46h-27l-8-46V65Z" fill="var(--art-detail)"/><path d="M111 27h18m-16 117h14m-14-9h14" fill="none"/><circle cx="120" cy="89" r="37" fill="var(--art-body)"/><circle cx="120" cy="89" r="29" fill="var(--art-paper)"/><path d="M120 69v20l14 8M120 64v4m0 42v4m-25-25h4m42 0h4M157 83h6v12h-6" fill="none"/><circle cx="120" cy="89" r="3" fill="var(--art-signal)" stroke="none"/>',
 card:'<path d="m121 24-13 30m13-30 13 30" fill="none" stroke="var(--art-detail)" stroke-width="5"/><rect x="75" y="52" width="92" height="92" rx="8" fill="var(--art-body)"/><rect x="81" y="59" width="80" height="78" rx="4" fill="var(--art-paper)"/><path d="M111 60h20" stroke-width="4"/><circle cx="104" cy="88" r="11" fill="var(--art-detail)" stroke="none"/><path d="M88 116v-7c0-16 32-16 32 0v7" fill="var(--art-detail)" stroke="none"/><path d="M130 82h20m-20 9h16m-16 10h20m-20 10h12M89 127h61" fill="none"/><circle cx="150" cy="123" r="5" fill="var(--art-signal)" stroke="none"/>',
 bottle:'<path d="M107 26h26v21l9 12v78c0 16-44 16-44 0V59l9-12Z" fill="var(--art-body)"/><path d="M108 26h24v16h-24Z" fill="var(--art-detail)"/><path d="M99 73h42v47H99Z" fill="var(--art-paper)"/><path d="m119 81-9 16h13l-4 14 14-19h-13l4-11Z" fill="var(--art-signal)" stroke="none"/><path d="M112 33h16m-20 99c0 7 24 7 24 0" fill="none"/>',
 umbrella:'<path d="M120 43v91c0 22 31 22 31 1" fill="none" stroke-width="5"/><path d="M57 83c3-68 123-68 126 0-11-13-21-13-31 0-11-13-21-13-32 0-11-13-21-13-32 0-10-13-20-13-31 0Z" fill="var(--art-body)"/><path d="M120 35c-20 12-30 27-32 48m32-48c19 12 29 27 32 48" fill="none"/><path d="M120 35c19 12 29 27 32 48-11-13-21-13-32 0Z" fill="var(--art-signal)"/><path d="M120 27v8" fill="none"/>',
 laptop:'<path d="M72 43h96v73H72Z" fill="var(--art-detail)"/><path d="M78 49h84v61H78Z" fill="var(--art-paper)"/><path d="M72 116h96l21 21H51Z" fill="var(--art-body)"/><path d="M51 137h138l-7 7H58Z" fill="var(--art-detail)"/><path d="M104 126h32m-23-49 10-10 9 10-9 10Z" fill="var(--art-signal)"/><path d="M176 76c30 0 28 38 10 38h-7" fill="none"/><rect x="167" y="107" width="15" height="15" rx="3" fill="var(--art-body)"/>',
 book:'<g transform="rotate(-8 120 90)"><path d="M77 35h88v112H77c-13 0-13-16 0-16h88" fill="var(--art-body)"/><path d="M77 35v96m0 0h83v12H77c-8 0-8-12 0-12Z" fill="var(--art-paper)"/><path d="M91 56h54m-54 12h42m-42 12h48" fill="none"/><path d="M139 35v64l-9-8-9 8V35" fill="var(--art-signal)"/><path d="m176 57-8 65-6 11-3-12 9-65Z" fill="var(--art-detail)"/></g>',
 glasses:'<path d="m65 88-8-35h19m97 35 8-35h-19" fill="none"/><path d="M65 88h43v31H77c-10 0-12-8-12-31Zm67 0h43c0 23-2 31-12 31h-31V88Z" fill="var(--art-paper)"/><path d="M108 94c6-7 18-7 24 0M61 88h7m105 0h7" fill="none" stroke-width="4"/><path d="m76 97 14 13m-6-14 14 13m47-12 14 13" fill="none" stroke="var(--art-detail)"/>',
 other:'<path d="m73 69 47-26 47 26v65l-47 22-47-22Z" fill="var(--art-body)"/><path d="m73 69 47 24 47-24m-47 24v63" fill="none"/><path d="m94 57 49 23v20l-14 7V87L81 64" fill="var(--art-signal)"/><path d="m142 120 13-6m-13 14 13-6" fill="none"/>'
};
function categoryKey(category){const value=String(category||'other').toLowerCase();if(/bag|backpack/.test(value))return 'bag';if(/wallet|purse/.test(value))return 'wallet';if(/ear|airpod|headphone/.test(value))return 'earbuds';if(/phone|mobile/.test(value))return 'phone';if(/key/.test(value))return 'keys';if(/watch|accessor/.test(value))return 'watch';if(/card|nid|ident/.test(value))return 'card';if(/bottle|flask/.test(value))return 'bottle';if(/umbrella/.test(value))return 'umbrella';if(/laptop|charg|electronic/.test(value))return 'laptop';if(/book|note/.test(value))return 'book';if(/glass/.test(value))return 'glasses';return 'other';}
export function illustration(category){const key=categoryKey(category);return `<svg class="item-illustration item-${key}" viewBox="0 0 240 180" width="240" height="180" role="img" aria-label="${s.illustrationNames[key]} ${s.illustrationWord}"><rect width="240" height="180" fill="var(--art-bg)"/><ellipse cx="120" cy="153" rx="66" ry="7" fill="var(--art-shadow)" opacity=".45"/><g stroke="var(--art-line)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${items[key]}</g></svg>`;}
if(typeof document!=='undefined'){ensureSprite();window.beaconIcon=icon;if(document.body.hasAttribute('data-styleguide')){applyStrings();const toggle=document.getElementById('guide-theme'),dark=document.documentElement.dataset.theme==='dark';toggle.setAttribute('aria-pressed',String(dark));toggle.setAttribute('aria-label',dark?s.useLightTheme:s.shellUseDarkTheme);toggle.innerHTML=icon(dark?'sun':'moon');document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));document.querySelectorAll('[data-illustration]').forEach(el=>el.innerHTML=illustration(el.dataset.illustration));document.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;if(b.id==='guide-theme'){const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';b.setAttribute('aria-pressed',String(dark));b.setAttribute('aria-label',dark?s.useLightTheme:s.shellUseDarkTheme);b.innerHTML=icon(dark?'sun':'moon');}else if(b.dataset.guide==='open')document.getElementById('guide-modal').showModal();else if(b.dataset.guide==='close')document.getElementById('guide-modal').close();else if(b.closest('[role=tablist]'))b.closest('[role=tablist]').querySelectorAll('button').forEach(t=>t.setAttribute('aria-selected',String(t===b)));else{const t=document.getElementById('guide-toast');t.textContent=s.componentReady;t.hidden=false;setTimeout(()=>t.hidden=true,3000);}});}}
