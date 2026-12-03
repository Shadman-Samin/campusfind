// A demo-only dock guides three campus stories through ordinary product screens.
// Guide progress is session-local; ownership checks and handovers stay human.
// Reset and Replay restart the guide while preserving real report history.
import {state,$,api,esc,icon,btn,toast,date,s,refresh} from './core.js';
let scenario=sessionStorage.getItem('campusfind-guide-scenario')||'hero';
if(!s.presenter.scenarios[scenario])scenario='hero';
let beat=Number(sessionStorage.getItem('campusfind-guide-beat'))||0;
const steps=()=>s.presenter.scenarios[scenario].steps;
function save(){sessionStorage.setItem('campusfind-guide-scenario',scenario);sessionStorage.setItem('campusfind-guide-beat',String(beat));}
function follow(){
    const route=steps()[beat][0];
    const lost=state.items.find(r=>r.type==='LOST'&&r.status==='OPEN'&&r.id==='CF-DEMO-FARMGATE-L')||state.items.find(r=>r.type==='LOST'&&r.status==='OPEN');
    location.hash=route==='detail'?(lost?'detail/'+encodeURIComponent(lost.id):'reports'):route;
}
export async function presenter(){
    const panel=$('presenter');
    if(new URLSearchParams(location.search).get('present')==='1'&&state.demo&&!sessionStorage.getItem('campusfind-presenter'))sessionStorage.setItem('campusfind-presenter','1');
    panel.hidden=!(state.demo&&sessionStorage.getItem('campusfind-presenter')==='1');
    if(panel.hidden){panel.replaceChildren();return;}
    beat=Math.max(0,Math.min(steps().length-1,beat));
    panel.innerHTML=`<div class="section-head"><p class="eyebrow">${s.copyPresentationGuide}</p>${btn(icon('close')+`<span class="sr-only">${s.copyClosePresentationGuide}</span>`,'present-close','','ghost')}</div>
<label>${s.copyScenario}<select id="present-scenario">${Object.entries(s.presenter.scenarios).map(([id,story])=>`<option value="${id}"${id===scenario?' selected':''}>${story.label}</option>`).join('')}</select></label>
<label>${s.copyPersona}<select id="present-persona">${[['student',s.copyStudent],['finder',s.copyFinder],['desk',s.copyDesk]].map(([id,label])=>`<option value="${id}"${state.user?.email===id+'@diu.edu.bd'?' selected':''}>${label}</option>`).join('')}</select></label>
<p id="present-beat" aria-live="polite">${esc(steps()[beat][1])}</p><div class="toolbar">${btn(s.presenter.back,'present-back')}${btn(s.presenter.next,'present-next','','primary')}${btn(s.presenter.replay,'present-replay','','ghost')}${btn(s.presenter.reset,'present-reset','','ghost')}</div>
<details><summary>${s.copyActivityTrace}</summary><div id="present-trace"><p>${s.copyOpenARecoveryCaseToFollowIts}</p></div>${btn(s.copyRefreshActivity,'present-trace','','ghost')}</details><p class="small muted">${s.presenter.guideHelp}</p>`;
    panel.querySelector('[data-action=present-back]').disabled=beat===0;
    panel.querySelector('[data-action=present-next]').disabled=beat===steps().length-1;
    $('present-scenario').addEventListener('change',async event=>{scenario=event.target.value;beat=0;save();follow();await presenter();});
    $('present-persona').addEventListener('change',async event=>{
        try{
            await api('/api/auth/login',{email:event.target.value+'@diu.edu.bd',password:'demo1234'});
            await refresh();save();location.reload();
        }catch(error){toast(error.message);}
    });
}
export async function presentAction(action){
    if(!state.demo)return;
    if(action==='present-close'){sessionStorage.setItem('campusfind-presenter','0');await presenter();return;}
    if(action==='present-trace'){
        const data=state.user?await api('/api/claims/my-activity'):null;
        $('present-trace').innerHTML=data?data.myReports.slice(0,8).map(r=>`<p>${esc(r.title)} · ${s.statuses[r.status]||s.copyReported}<br><time class="small muted">${date(r.createdAt)}</time></p>`).join('')||`<p>${s.copyOpenARecoveryCaseToFollowIts}</p>`:`<p>${s.copySignInAsAPersonaToFollow}</p>`;
        return;
    }
    if(action==='present-next')beat=Math.min(steps().length-1,beat+1);
    else if(action==='present-back')beat=Math.max(0,beat-1);
    else if(action==='present-replay'||action==='present-reset'){beat=0;toast(s.presenter.resetNotice);}
    save();follow();await presenter();
}
