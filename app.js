import {languages,words,errorCodes} from './i18n.js';
import {normalizeUsername,validUsername,validPassword,nextProfileStep} from './auth-flow.js';
const $=s=>document.querySelector(s),screen=$('#screen'),notice=$('#error'),back=$('#back'),languageBox=$('#languages');
const tg=window.Telegram?.WebApp,mini=Boolean(tg?.initData);
const store={get(k){try{return sessionStorage.getItem(k)}catch{return null}},set(k,v){try{if(v==null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v)}catch{}}};
let lang='uz';try{const saved=localStorage.getItem('yuristim.language');if(languages.includes(saved))lang=saved;else if(mini){const hinted=tg.initDataUnsafe?.user?.language_code?.slice(0,2);if(languages.includes(hinted))lang=hinted}}catch{}
let session=null,busy=false,current=null,backAction=null,errorState=null,rendering=false,activeController=null,usernameTimer=null,checkSeq=0,navigationTimer=null;
let pendingOwner=store.get('yuristim.onboarding');
const setPending=v=>{pendingOwner=v?(session?.user?.id||null):null;store.set('yuristim.onboarding',pendingOwner)};
const t=k=>words[lang][k]||words.uz[k]||k;
const save=s=>{session=s;store.set('yuristim.session',s?JSON.stringify(s):null)};
const iconPaths={
 back:'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
 globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2"/>',
 at:'<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
 lock:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
 eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 eyeOff:'<path d="m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M6.1 6.1C3.5 8 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3M10 5.2c.6-.1 1.3-.2 2-.2 6.4 0 10 7 10 7s-.8 1.6-2.2 3.1"/>',
 shield:'<path d="M12 22c5-2 9-5.5 9-12V5l-9-3-9 3v5c0 6.5 4 10 9 12Z"/><path d="m9 12 2 2 4-4"/>',
 check:'<circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7"/>',
 info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v5m0-8h.01"/>',
 arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>'
};
function icon(name){if(name==='telegram')return '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#229ED9"/><path fill="#fff" d="M5.2 11.2 17.7 6.4c.6-.2 1 .2.8.9l-2.1 10c-.1.7-.6.8-1.2.5l-3.3-2.5-1.6 1.6c-.2.2-.4.3-.6.3l.2-3.5 6.4-5.7c.3-.3-.1-.4-.4-.2l-7.9 5-3.3-1c-.7-.2-.7-.5.5-.9Z"/></svg>';return '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[name]||'')+'</svg>'}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function setError(key,suffix=''){errorState=key?{key,suffix}:null;notice.textContent=key?t(key)+(suffix?' ('+suffix+')':''):''}
function redrawHeader(){document.documentElement.lang=lang;languageBox.innerHTML=icon('globe')+languages.map(l=>'<button type="button" data-lang="'+l+'" aria-pressed="'+(l===lang)+'" '+(busy||current?.kind==='loading'?'disabled':'')+'>'+l.toUpperCase()+'</button>').join('');languageBox.setAttribute('aria-label',t('language'));back.innerHTML=icon('back');back.setAttribute('aria-label',t('back'));back.hidden=!backAction;back.disabled=busy;}
function setBusy(v){busy=v;redrawHeader();screen.querySelectorAll('button,input').forEach(x=>x.disabled=v)}
function action(fn){return async e=>{e?.preventDefault();if(busy)return;setError(null);setBusy(true);try{await fn()}catch(err){if(current?.kind==='loading'&&current.retry){const recovery=current.retry;recovery()}setError(err?.key||'failed',err?.suffix||'')}finally{setBusy(false)}}}
function fail(key,suffix){const e=new Error(key);e.key=key;e.suffix=suffix;return e}
function button(id,key,type='primary',symbol=''){return '<button type="'+(id==='submit'?'submit':'button')+'" id="'+id+'" class="btn '+type+'">'+(symbol?icon(symbol):'')+'<span>'+escape(t(key))+'</span></button>'}
function heading(title,subtitle,step=0){return (step?'<p class="step">'+t('step')+' '+step+' / 4</p><div class="steps" aria-hidden="true">'+[1,2,3,4].map(i=>'<i class="'+(i<=step?'on':'')+'"></i>').join('')+'</div>':'')+'<div class="heading"><h2>'+escape(t(title))+'</h2>'+(subtitle?'<p>'+escape(t(subtitle))+'</p>':'')+'</div>'}
function field(id,key,type='text',hint=''){return '<div class="field"><label for="'+id+'">'+escape(t(key))+'</label><div class="input-wrap">'+icon(type==='password'?'lock':id==='username'?'at':'user')+'<input id="'+id+'" type="'+type+'" '+(id==='username'?'autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="65"':type==='password'?'autocomplete="'+(current?.kind==='register'?'new-password':'current-password')+'" maxlength="72"':'autocomplete="given-name" maxlength="100"')+' required>'+(type==='password'?'<button class="eye" type="button" data-eye="'+id+'" aria-label="'+escape(t('show'))+'">'+icon('eye')+'</button>':'')+'</div>'+(hint?'<p class="hint" id="'+id+'Hint">'+escape(t(hint))+'</p>':'')+'</div>'}
function render(kind,html,handlers={},previous=null,retry=null){
 clearTimeout(usernameTimer);clearTimeout(navigationTimer);checkSeq++;current={kind,retry};backAction=previous;screen.className='screen '+(kind==='home'?'home':kind==='loading'||kind==='success'?'center':'');
 screen.innerHTML=html;redrawHeader();if(!rendering)setError(null);screen.querySelectorAll('[data-eye]').forEach(b=>b.addEventListener('click',()=>{const input=document.getElementById(b.dataset.eye);const visible=input.type==='password';input.type=visible?'text':'password';b.innerHTML=icon(visible?'eyeOff':'eye');b.setAttribute('aria-label',t(visible?'hide':'show'))}));
 for(const [id,fn] of Object.entries(handlers)){const el=document.getElementById(id);if(el)el.addEventListener('click',action(fn))}
 screen.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();document.getElementById('submit')?.click()});
 screen.scrollTop=0;
 window.scrollTo(0,0);
}
function restoreScreen(kind){switch(kind){case'home':return home();case'login':return credentials(false);case'register':return credentials(true);case'protect':return protect();case'guide-link':return guide(true);case'guide-login':return guide(false);case'name':return nameScreen();case'success':return success();case'welcome':return welcome();default:return home()}}
languageBox.addEventListener('click',e=>{const l=e.target.closest('[data-lang]')?.dataset.lang;if(!l||busy||current?.kind==='loading'||!languages.includes(l)||l===lang)return;const values=[...screen.querySelectorAll('input')].map(x=>({id:x.id,value:x.value,type:x.type}));const old=errorState;lang=l;try{localStorage.setItem('yuristim.language',l)}catch{}rendering=true;restoreScreen(current?.kind);rendering=false;for(const v of values){const el=document.getElementById(v.id);if(el){el.value=v.value;el.type=v.type;el.dispatchEvent(new Event('input'))}}if(old)setError(old.key,old.suffix)});
back.addEventListener('click',()=>{if(!busy&&backAction)backAction()});
async function request(path,options={},fallback='failed'){
 const controller=new AbortController();activeController=controller;const timer=setTimeout(()=>controller.abort(),20000);
 try{const r=await fetch(path,{...options,signal:controller.signal,cache:'no-store',credentials:'same-origin'});const d=await r.json().catch(()=>({}));if(!r.ok)throw fail(errorCodes[d.code]||(r.status===429?'rate':r.status===503?'unavailable':r.status===401?'expired':fallback));return d}
 catch(e){if(e.name==='AbortError')throw fail('timeout');if(e.key)throw e;throw fail(fallback)}finally{clearTimeout(timer);if(activeController===controller)activeController=null}
}
async function api(act,body={}){
 if(session&&act!=='refresh'&&act!=='login'&&act!=='register'&&act!=='username_available'&&session.expires_at<=Date.now()/1000+30){try{save((await api('refresh',{refresh_token:session.refresh_token})).session)}catch(e){save(null);throw e}}
 const fallback=({login:'invalidLogin',register:'registerFailed',link_mini:'linkFailed',telegram_login:'tgFailed',refresh:'expired'})[act]||'failed';
 return request('/api/auth',{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({action:act,...body})},fallback)
}
function home(){render('home','<div class="brand"><img class="logo" src="/logo.svg" alt="Yuristim"><h1>Yuristim</h1><p>'+escape(t('tagline'))+'</p></div><div class="actions">'+button('login','login')+button('register','register','secondary')+'</div>',{login:()=>credentials(false),register:()=>credentials(true)})}
function credentials(reg){
 current={kind:reg?'register':'login'};
 const html=heading(reg?'create':'welcome',reg?'createSub':'loginSub',reg?1:0)+'<form novalidate>'+field('username','username','text',reg?'userHint':'')+field('password','password','password',reg?'passHint':'')+(reg?field('repeat','repeat','password'):'')+button('submit',reg?'next':'login')+'</form>'+(!reg?'<div class="separator">'+escape(t('or'))+'</div>'+button('telegram','tgLogin','telegram','telegram'):'');
 render(reg?'register':'login',html,{submit:async()=>{
  const username=normalizeUsername($('#username').value),password=$('#password').value;
  if(!validUsername(username))throw fail('invalidUser');if(!validPassword(password))throw fail('invalidPass');
  if(reg&&password!==$('#repeat').value)throw fail('mismatch');
  if(reg){
   const d=await api('register',{username,password});
   if(!d.session){try{save((await api('login',{username,password})).session)}catch{credentials(false);$('#username').value=username;setError('createdLogin');return}}else save(d.session);
   setPending(true);protect();
  }else{save((await api('login',{username,password})).session);await loadProfile(()=>credentials(false))}
 },telegram:()=>guide(false)},home);
 if(reg){const u=$('#username'),p=$('#password'),hint=$('#usernameHint'),passHint=$('#passwordHint');
  u.addEventListener('input',()=>{clearTimeout(usernameTimer);const seq=++checkSeq;hint.className='hint';hint.textContent=t('userHint');if(!validUsername(u.value))return;hint.textContent=t('checking');usernameTimer=setTimeout(async()=>{try{const d=await api('username_available',{username:normalizeUsername(u.value)});if(seq!==checkSeq||!hint.isConnected)return;hint.className='hint '+(d.available?'good':'bad');hint.textContent=t(d.available?'available':'taken')}catch{if(seq===checkSeq&&hint.isConnected){hint.className='hint';hint.textContent=t('userHint')}}},450)});
  p.addEventListener('input',()=>{passHint.className='hint '+(validPassword(p.value)?'good':p.value?'bad':'');passHint.textContent=t('passHint')})
 }
}
function protect(){setPending(true);render('protect','<div class="feature-icon">'+icon('shield')+'</div>'+heading('protect','protectSub',2)+'<div class="info">'+icon('info')+'<span>'+escape(t('protectInfo'))+'</span></div>'+button('verify','tgVerify','primary','telegram')+'<button type="button" class="link" id="exit">'+escape(t('cancel'))+'</button>',{verify:()=>guide(true),exit:async()=>{if(session)await api('logout');save(null);home()}})}
function guide(link){const keys=mini?['mini1','mini2','mini3']:['guide1','guide2','guide3'];render(link?'guide-link':'guide-login','<div class="feature-icon">'+icon('telegram')+'</div>'+heading('guide','guideSub',link?3:0)+'<ol class="instruction">'+keys.map((k,i)=>'<li><span>'+(i+1)+'</span><p>'+escape(t(k))+'</p></li>').join('')+'</ol>'+button('understood','understood'),{understood:()=>beginTelegram(link)},link?protect:()=>credentials(false))}
function loading(wait,retry){render('loading','<div class="spinner" role="status" aria-label="'+escape(t('loading'))+'"></div>'+heading(wait?'waiting':'loading',wait?'waitSub':'loadSub'),{},null,retry)}
async function beginTelegram(link){
 const recovery=()=>guide(link);loading(true,recovery);
 if(mini){if(link){await api('link_mini',{initData:tg.initData})}else{save((await api('telegram_login',{initData:tg.initData})).session)}await loadProfile(recovery);return}
 if(link){if(!session)throw fail('expired');if(session.expires_at<=Date.now()/1000+30)save((await api('refresh',{refresh_token:session.refresh_token})).session);const d=await request('/api/telegram?action=link',{method:'POST',headers:{Authorization:'Bearer '+session.access_token}},'tgFailed');const url=new URL(d.url);if(url.origin!=='https://oauth.telegram.org')throw fail('tgFailed');location.assign(url.href)}
 else location.assign('/api/telegram?action=start');
 navigationTimer=setTimeout(()=>{if(current?.kind==='loading'){recovery();setError('timeout');setBusy(false)}},25000);
}
async function loadProfile(retry=home){loading(false,retry);const p=await api('profile');const step=nextProfileStep(p,pendingOwner===p.id);
 if(step==='protect'){protect();return}
 if(step==='name'){setPending(true);nameScreen();return}
 if(step==='success'){await api('logout');save(null);setPending(false);success();return}
 if(step==='welcome'){welcome();return}
 throw fail('failed');
}
function nameScreen(){render('name','<div class="feature-icon">'+icon('user')+'</div>'+heading('nameTitle','nameSub',4)+'<form novalidate>'+field('name','name')+button('submit','finish')+'</form>',{submit:async()=>{const name=$('#name').value.trim();if(!name||name.length>100)throw fail('invalidName');await api('name',{name});await loadProfile(nameScreen)}})}
function success(){render('success','<div class="feature-icon">'+icon('check')+'</div>'+heading('success','successSub')+button('continue','goLogin'),{continue:()=>credentials(false)})}
function welcome(){render('welcome','<div class="feature-icon">'+icon('check')+'</div>'+heading('welcome','ready')+button('logout','logout','secondary'),{logout:async()=>{await api('logout');save(null);setPending(false);home()}})}
const diagnostic={callback_cookie:'TG-01',callback_state:'TG-02',token_exchange:'TG-03',token_format:'TG-04',jwks:'TG-05',signature:'TG-06',issuer:'TG-07',audience:'TG-08',expiry:'TG-09',telegram_id:'TG-10',link_profile:'TG-11',lookup_profile:'TG-12',session_issue:'TG-13',configuration:'TG-14'};
async function boot(){try{session=JSON.parse(store.get('yuristim.session')||'null')}catch{save(null)}
 const params=new URLSearchParams(location.search),result=params.get('telegram'),reason=params.get('reason');if(result)history.replaceState(null,'',location.pathname);
 setBusy(true);try{
 if(result==='success'){loading(false,()=>credentials(false));save((await request('/api/telegram?action=exchange',{method:'POST'},'tgFailed')).session);setPending(false);await loadProfile(()=>credentials(false));return}
 if(result==='error'){if(session){await loadProfile(()=>credentials(false))}else credentials(false);setError('tgFailed',diagnostic[reason]||'TG-00');return}
 if(result==='unlinked'){credentials(false);setError('unlinked');return}
 if(result==='linked'&&!session){credentials(false);setError('resumeLogin');return}
 if(session){await loadProfile(()=>credentials(false));return}
 home();
 }catch(e){if(e.key==='expired')save(null);const retry=current?.retry;if(retry)retry();else credentials(false);setError(e.key||'failed',e.suffix||'')}finally{setBusy(false)}}
function syncAuthViewport(){
 const height=window.visualViewport?.height||window.innerHeight;
 if(Number.isFinite(height)&&height>0)document.documentElement.style.setProperty('--auth-viewport',Math.floor(height)+'px');
}
syncAuthViewport();
window.addEventListener('resize',syncAuthViewport);
window.visualViewport?.addEventListener('resize',syncAuthViewport);
function safeArea(){if(!mini)return;const s=tg.safeAreaInset||{},c=tg.contentSafeAreaInset||{};document.documentElement.style.setProperty('--tg-top',(Math.max(0,Number(s.top)||0)+Math.max(0,Number(c.top)||0))+'px');document.documentElement.style.setProperty('--tg-bottom',(Math.max(0,Number(s.bottom)||0)+Math.max(0,Number(c.bottom)||0))+'px')}
if(mini){try{tg.ready();tg.expand();safeArea();tg.onEvent('safeAreaChanged',safeArea);tg.onEvent('contentSafeAreaChanged',safeArea)}catch{}}
window.addEventListener('pageshow',e=>{if(e.persisted&&current?.kind==='loading'){busy=false;const retry=current.retry||home;retry();setBusy(false)}});
boot();
