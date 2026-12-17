import {languages,words,errorCodes} from './i18n.js';
import {normalizeUsername,validUsername,validPassword,nextProfileStep,previewConsentKey} from './auth-flow.js';
const $=s=>document.querySelector(s),screen=$('#screen'),notice=$('#error'),back=$('#back'),languageBox=$('#languages');
const tg=window.Telegram?.WebApp,mini=Boolean(tg?.initData);
const store={get(k){try{return sessionStorage.getItem(k)}catch{return null}},set(k,v){try{if(v==null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v)}catch{}}};
let lang='uz';try{const saved=localStorage.getItem('yuristim.language');if(languages.includes(saved))lang=saved;else if(mini){const hinted=tg.initDataUnsafe?.user?.language_code?.slice(0,2);if(languages.includes(hinted))lang=hinted}}catch{}
let session=null,busy=false,current=null,backAction=null,errorState=null,rendering=false,activeController=null,usernameTimer=null,checkSeq=0,navigationTimer=null;
let disposeChat=null,refreshFlight=null,guideDialog=null;
const workspaceAssets=new Map();
let pendingOwner=store.get('yuristim.onboarding');
const setPending=v=>{pendingOwner=v?(session?.user?.id||null):null;store.set('yuristim.onboarding',pendingOwner)};
const t=k=>words[lang][k]||words.uz[k]||k;
const accountCopy={
 uz:{next:'Keyingi qadam — Telegram hisobini bog‘lash.',hasAccount:'Hisobingiz bormi?',newAccount:'Hisobingiz yo‘qmi?',match:'Parollar mos keldi.'},
 ru:{next:'Далее потребуется привязать Telegram.',hasAccount:'Уже есть аккаунт?',newAccount:'Нет аккаунта?',match:'Пароли совпадают.'},
 en:{next:'Next step: link your Telegram account.',hasAccount:'Already have an account?',newAccount:'New to Yuristim?',match:'Passwords match.'}
};
const save=s=>{if(!s||session?.user?.id!==s.user?.id)store.set(previewConsentKey,null);session=s;store.set('yuristim.session',s?JSON.stringify(s):null)};
const iconPaths={
 back:'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2"/>',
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
function redrawHeader(){document.documentElement.lang=lang;languageBox.innerHTML=languages.map(l=>'<button type="button" data-lang="'+l+'" aria-pressed="'+(l===lang)+'" '+(busy||current?.kind==='loading'?'disabled':'')+'>'+l.toUpperCase()+'</button>').join('');languageBox.setAttribute('aria-label',t('language'));back.innerHTML=icon('back');back.setAttribute('aria-label',t('back'));back.hidden=!backAction;back.disabled=busy;}
function setBusy(v){busy=v;screen.classList.toggle('auth-busy',v&&current?.kind!=='chat');if(current?.kind==='chat')return;redrawHeader();screen.querySelectorAll('button,input').forEach(x=>x.disabled=v)}
function action(fn){return async e=>{e?.preventDefault();if(busy)return;setError(null);setBusy(true);try{await fn()}catch(err){if(current?.kind==='loading'&&current.retry){const recovery=current.retry;recovery()}setError(err?.key||'failed',err?.suffix||'')}finally{setBusy(false)}}}
function fail(key,suffix){const e=new Error(key);e.key=key;e.suffix=suffix;return e}
function button(id,key,type='primary',symbol=''){return '<button type="'+(id==='submit'?'submit':'button')+'" id="'+id+'" class="btn '+type+'">'+(symbol?icon(symbol):'')+'<span>'+escape(t(key))+'</span></button>'}
function heading(title,subtitle,step=0){return (step?'<p class="step">'+t('step')+' '+step+' / 4</p><div class="steps" aria-hidden="true">'+[1,2,3,4].map(i=>'<i class="'+(i<=step?'on':'')+'"></i>').join('')+'</div>':'')+'<div class="heading"><h2>'+escape(t(title))+'</h2>'+(subtitle?'<p>'+escape(t(subtitle))+'</p>':'')+'</div>'}
function field(id,key,type='text',hint){
 const description=hint===undefined?'':' aria-describedby="'+id+'Hint"';
 return '<div class="field"><label for="'+id+'">'+escape(t(key))+'</label><div class="input-wrap"><input id="'+id+'" type="'+type+'" '+(id==='username'?'autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="65"':type==='password'?'autocomplete="'+(current?.kind==='register'?'new-password':'current-password')+'" maxlength="72"':'autocomplete="given-name" maxlength="100"')+description+' required>'+(type==='password'?'<button class="eye" type="button" data-eye="'+id+'" aria-label="'+escape(t('show'))+'">'+icon('eye')+'</button>':'')+'</div>'+(description?'<p class="hint" id="'+id+'Hint" aria-live="polite">'+(hint?escape(t(hint)):'')+'</p>':'')+'</div>';
}
function render(kind,html,handlers={},previous=null,retry=null){
 if(guideDialog){guideDialog.close();guideDialog.remove();guideDialog=null;}
 if(disposeChat){disposeChat();disposeChat=null;}
 screen.setAttribute('aria-live','polite');
 clearTimeout(usernameTimer);clearTimeout(navigationTimer);checkSeq++;current={kind,retry};backAction=previous;screen.className='screen '+(kind==='home'?'home':kind==='loading'?'center auth-loading':kind==='success'?'center':'');
 screen.innerHTML=html;screen.classList.toggle('auth-busy',busy);redrawHeader();if(!rendering)setError(null);screen.querySelectorAll('[data-eye]').forEach(b=>b.addEventListener('click',()=>{const input=document.getElementById(b.dataset.eye);const visible=input.type==='password';input.type=visible?'text':'password';b.innerHTML=icon(visible?'eyeOff':'eye');b.setAttribute('aria-label',t(visible?'hide':'show'))}));
 for(const [id,fn] of Object.entries(handlers)){const el=document.getElementById(id);if(el)el.addEventListener('click',action(fn))}
 screen.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();document.getElementById('submit')?.click()});
 screen.scrollTop=0;
 syncAuthViewport();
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
 if(session&&!['refresh','login','register','username_available','telegram_login','telegram_signup','mini_resume'].includes(act)){
  if(session.yuristim_expires_at&&session.yuristim_expires_at<=Date.now()/1000){save(null);throw fail('expired')}
  if(session.expires_at<=Date.now()/1000+30)await refreshSession();
 }
 body={...body,platform:mini?'mini':'web',...(mini&&['register','login','telegram_login','telegram_signup','mini_resume'].includes(act)?{initData:tg.initData}:{})};
 const fallback=({login:'invalidLogin',register:'registerFailed',link_mini:'linkFailed',telegram_login:'tgFailed',telegram_signup:'tgFailed',refresh:'unavailable'})[act]||'failed';
 return request('/api/auth',{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({action:act,...body})},fallback)
}
async function refreshSession(){if(!session)throw fail('expired');if(!refreshFlight){const before=session;refreshFlight=api('refresh',{refresh_token:before.refresh_token}).then(d=>{if(session===before)save(d.session)}).catch(e=>{if(e.key==='expired'&&session===before)save(null);throw e}).finally(()=>{refreshFlight=null})}return refreshFlight}
function home(){
 const actions=button('startTelegram',mini?'startMini':'continueTelegram','primary',mini?'':'telegram')
  +button('login','passwordLogin','secondary')+button('register','register','link');
 render('home','<div class="brand"><img class="logo" src="/logo.svg" alt=""><h1>Yuristim</h1><p>'+escape(t('tagline'))+'</p></div><div class="actions">'+actions+'</div>',{startTelegram:continueTelegram,login:()=>credentials(false),register:()=>credentials(true)});
}
async function continueTelegram(){
 loading(!mini,home);
 if(mini){
  const result=await api('telegram_signup');
  save(result.session);
  setPending(false);
  await loadProfile(home);
  return;
 }
 const result=await request('/api/telegram?action=signup',{method:'POST'},'tgFailed');
 const url=new URL(result.url);
 if(url.origin!=='https://oauth.telegram.org'||url.pathname!=='/auth')throw fail('tgFailed');
 location.assign(url.href);
 navigationTimer=setTimeout(()=>{if(current?.kind==='loading'){home();setError('timeout');setBusy(false)}},25000);
}
function credentials(reg,previousUsername=''){
 current={kind:reg?'register':'login'};
 const copy=accountCopy[lang]||accountCopy.uz;
 const badge='<div class="auth-owl" aria-hidden="true"><img src="/logo.svg" alt=""><span class="auth-seasonal-mark" hidden></span></div>';
 const html='<div class="auth-heading">'+badge+heading(reg?'create':'login',null,reg?1:0)+'</div>'
  +(reg?'<p class="auth-next">'+escape(copy.next)+'</p>':'')+'<form novalidate>'
  +field('username','username','text',reg?'userHint':undefined)+field('password','password','password',reg?'passHint':undefined)
  +(reg?field('repeat','repeat','password',''):'')+button('submit',reg?'next':'login')+'</form>'
  +'<div class="auth-switch"><span>'+escape(reg?copy.hasAccount:copy.newAccount)+'</span>'+button('switchAccount',reg?'login':'register','link')+'</div>';
 render(reg?'register':'login',html,{submit:async()=>{
  const username=normalizeUsername($('#username').value),password=$('#password').value;
  if(!validUsername(username))throw fail('invalidUser');
  if(reg&&new TextEncoder().encode(password).length>72)throw fail('passwordTooLong');
  if(!validPassword(password))throw fail('invalidPass');
  if(reg&&password!==$('#repeat').value)throw fail('mismatch');
  if(reg){
   const d=await api('register',{username,password});
   if(!d.session){try{save((await api('login',{username,password})).session)}catch{credentials(false);$('#username').value=username;setError('createdLogin');return}}else save(d.session);
   setPending(true);if(d.resumed){await loadProfile(()=>credentials(true));return}protect();
  }else{save((await api('login',{username,password})).session);await loadProfile(()=>credentials(false))}
 },switchAccount:()=>credentials(!reg,$('#username').value)},home);
 $('#username').value=previousUsername;
 if(reg){const u=$('#username'),p=$('#password'),hint=$('#usernameHint'),passHint=$('#passwordHint');
  u.addEventListener('input',()=>{clearTimeout(usernameTimer);const seq=++checkSeq;hint.className='hint';hint.textContent=t('userHint');if(!validUsername(u.value))return;hint.textContent=t('checking');usernameTimer=setTimeout(async()=>{try{const d=await api('username_available',{username:normalizeUsername(u.value)});if(seq!==checkSeq||!hint.isConnected)return;hint.className='hint '+(d.available?'good':d.state==='pending'?'':'bad');hint.textContent=t(d.available?'available':d.state==='pending'?'pendingUsername':'taken')}catch{if(seq===checkSeq&&hint.isConnected){hint.className='hint';hint.textContent=t('userHint')}}},450)});
  const repeat=$('#repeat'),repeatHint=$('#repeatHint');
  function checkRepeat(){
   const matches=Boolean(repeat.value&&repeat.value===p.value);
   const mismatch=Boolean(repeat.value&&repeat.value.length>=p.value.length&&!matches);
   const message=matches?copy.match:mismatch?t('mismatch'):'';
   repeatHint.className='hint'+(matches?' good':mismatch?' bad':'');
   if(repeatHint.textContent!==message)repeatHint.textContent=message;
   repeat.setAttribute('aria-invalid',String(mismatch));
  }
  repeat.addEventListener('input',checkRepeat);
  p.addEventListener('input',()=>{
   const tooLong=new TextEncoder().encode(p.value).length>72;
   passHint.className='hint '+(validPassword(p.value)?'good':p.value?'bad':'');
   passHint.textContent=t(tooLong?'passwordTooLong':'passHint');
   checkRepeat();
  });
  if(previousUsername)u.dispatchEvent(new Event('input'));
 }
}
function protect(){setPending(true);render('protect','<div class="feature-icon">'+icon('shield')+'</div>'+heading('protect','protectSub',2)+'<div class="info">'+icon('info')+'<span>'+escape(t('protectInfo'))+'</span></div>'+button('verify','tgVerify','primary','telegram')+'<button type="button" class="link" id="exit">'+escape(t('cancel'))+'</button>',{verify:()=>guide(true),exit:async()=>{if(session)await api('logout');save(null);home()}})}
function guide(link){
 if(guideDialog?.open)return;
 const keys=mini?['mini1','mini2','mini3']:['guide1','guide2','guide3'];
 const d=document.createElement('dialog');d.className='telegram-guide-dialog';d.setAttribute('aria-labelledby','telegram-guide-title');
 d.innerHTML='<div class="telegram-guide-top"><div class="feature-icon">'+icon('telegram')+'</div><button type="button" class="telegram-guide-close" aria-label="'+escape(t('cancel'))+'">×</button></div><h2 id="telegram-guide-title" tabindex="-1" autofocus>'+escape(t(link?'guideLinkTitle':'guideLoginTitle'))+'</h2><p class="telegram-guide-sub">'+escape(t('guideSub'))+'</p><ol class="instruction">'+keys.map((k,i)=>'<li><span>'+(i+1)+'</span><p>'+escape(t(k))+'</p></li>').join('')+'</ol><p class="telegram-guide-note">'+escape(t(link?'guideLinkNote':'guideLoginNote'))+'</p>'+button('understood','understood');
 const close=()=>{if(d.open)d.close();d.remove();if(guideDialog===d)guideDialog=null};
 d.querySelector('.telegram-guide-close').onclick=close;
 d.addEventListener('cancel',e=>{e.preventDefault();close()});
 d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
 d.querySelector('#understood').onclick=()=>{close();action(()=>beginTelegram(link))()};
 document.body.append(d);guideDialog=d;d.showModal();d.querySelector('h2').focus({preventScroll:true});
}
function loading(wait,retry){
 const title=t(wait?'waiting':'loading'),note=wait?t('waitSub'):'';
 if(current?.kind==='loading'){
  clearTimeout(navigationTimer);
  current.retry=retry;
  const heading=$('.auth-loading .heading');
  const label=heading.querySelector('h2'),detail=heading.querySelector('p');
  if(label.textContent!==title)label.textContent=title;
  if(detail.textContent!==note)detail.textContent=note;
  return;
 }
 render('loading','<img class="auth-loading-owl" src="/loading-owl.webp" alt="" width="320" height="292"><div class="heading"><h2>'+escape(title)+'</h2><p>'+escape(note)+'</p></div><div class="auth-loading-dots" aria-hidden="true"><i></i><i></i><i></i></div>',{},null,retry);
 const owl=$('.auth-loading-owl');
 current.owlFlight=Promise.resolve(owl.decode?.()).then(()=>{
  if(!owl.isConnected)return;
  owl.classList.add('is-flying');
  if(!document.hidden)return owl.getAnimations?.().find(animation=>animation.animationName==='owl-fly-in')?.finished;
 }).catch(()=>{});
}
async function beginTelegram(link){
 const recovery=()=>{if(link)protect();else credentials(false);guide(link)};loading(true,recovery);
 if(mini){if(link){await api('link_mini',{initData:tg.initData})}else{save((await api('telegram_login',{initData:tg.initData})).session)}await loadProfile(recovery);return}
 if(link){if(!session)throw fail('expired');if(session.expires_at<=Date.now()/1000+30)await refreshSession();const d=await request('/api/telegram?action=link',{method:'POST',headers:{Authorization:'Bearer '+session.access_token}},'tgFailed');const url=new URL(d.url);if(url.origin!=='https://oauth.telegram.org')throw fail('tgFailed');location.assign(url.href)}
 else location.assign('/api/telegram?action=start');
 navigationTimer=setTimeout(()=>{if(current?.kind==='loading'){recovery();setError('timeout');setBusy(false)}},25000);
}
async function loadProfile(retry=home){loading(false,retry);const p=await api('profile');if(session&&p.session_expires_at)save({...session,yuristim_expires_at:p.session_expires_at});const step=nextProfileStep(p,pendingOwner===p.id);
 if(step==='protect'){protect();return}
 if(step==='name'){setPending(true);nameScreen();return}
 if(step==='success'){await api('logout');save(null);setPending(false);success();return}
 if(step==='welcome'){await welcome();return}
 throw fail('failed');
}
function nameScreen(){render('name','<div class="feature-icon">'+icon('user')+'</div>'+heading('nameTitle','nameSub',4)+'<form novalidate>'+field('name','name')+button('submit','finish')+'</form>',{submit:async()=>{const name=$('#name').value.trim();if(!name||name.length>100)throw fail('invalidName');await api('name',{name});await loadProfile(nameScreen)}})}
function success(){render('success','<div class="feature-icon">'+icon('check')+'</div>'+heading('success','successSub')+button('continue','goLogin'),{continue:()=>credentials(false)})}
async function chatToken(){
 if(!session)throw Error('unauthorized');
 if(session.yuristim_expires_at&&session.yuristim_expires_at<=Date.now()/1000){save(null);credentials(false);setError('expired');throw Error('unauthorized')}
 if(session.expires_at<=Date.now()/1000+60){try{await refreshSession()}catch(e){if(e.key==='expired'){credentials(false);setError('expired');throw Error('unauthorized')}throw Error(e.key||'unavailable')}}
 return session.access_token;
}
function workspaceAsset(url,stylesheet){
 if(workspaceAssets.has(url))return workspaceAssets.get(url);
 const asset=document.createElement(stylesheet?'link':'script');
 if(stylesheet){asset.rel='stylesheet';asset.href=url}else asset.src=url;
 const flight=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('asset_timeout')),12000);
  asset.onload=()=>{clearTimeout(timer);resolve()};
  asset.onerror=()=>{clearTimeout(timer);reject(Error('asset_failed'))};
  document.head.append(asset);
 }).catch(error=>{asset.remove();workspaceAssets.delete(url);throw error});
 workspaceAssets.set(url,flight);
 return flight;
}
async function welcome(){
 const loadingState=current?.kind==='loading'?current:null;
 let mountChat;
 try{
  const math=Promise.all([
   workspaceAsset('/katex/katex.min.css',true),
   workspaceAsset('/katex/katex.min.js').then(()=>workspaceAsset('/katex/auto-render.min.js'))
  ]).catch(()=>{});
  [{mountChat}]=await Promise.all([import('./chat-ui.js'),workspaceAsset('/chat.css',true),math]);
 }catch{throw fail('unavailable')}
 if(loadingState?.owlFlight&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  let deadline;
  await Promise.race([loadingState.owlFlight,new Promise(resolve=>{deadline=setTimeout(resolve,950)})]);
  clearTimeout(deadline);
 }
 if(loadingState&&current!==loadingState)return;
 if(!session)throw fail('expired');
 if(disposeChat){disposeChat();disposeChat=null;}
 clearTimeout(usernameTimer);clearTimeout(navigationTimer);checkSeq++;current={kind:'chat'};backAction=null;setError(null);
 disposeChat=mountChat({root:screen,token:chatToken,accountId:session?.user?.id,lang,platform:mini?'mini':'web',onLanguage:l=>{lang=l;try{localStorage.setItem('yuristim.language',l)}catch{}},onSessionExpired:()=>{save(null);setPending(false);credentials(false);setError('expired')},onLogout:async()=>{await api('logout');save(null);setPending(false);home()}});
}
const diagnostic={callback_cookie:'TG-01',callback_state:'TG-02',token_exchange:'TG-03',token_format:'TG-04',jwks:'TG-05',signature:'TG-06',issuer:'TG-07',audience:'TG-08',expiry:'TG-09',telegram_id:'TG-10',link_profile:'TG-11',lookup_profile:'TG-12',session_issue:'TG-13',configuration:'TG-14',account_create:'TG-15'};
async function boot(){try{session=JSON.parse(store.get('yuristim.session')||'null')}catch{save(null)}
 const params=new URLSearchParams(location.search),result=params.get('telegram'),reason=params.get('reason');if(result)history.replaceState(null,'',location.pathname);
 setBusy(true);try{
 if(result==='success'){loading(false,()=>credentials(false));save((await request('/api/telegram?action=exchange',{method:'POST'},'tgFailed')).session);setPending(false);await loadProfile(()=>credentials(false));return}
 if(result==='error'){if(session){await loadProfile(()=>credentials(false))}else credentials(false);setError('tgFailed',diagnostic[reason]||'TG-00');return}
 if(result==='unlinked'){credentials(false);setError('unlinked');return}
 if(result==='linked'&&!session){credentials(false);setError('resumeLogin');return}
 if(mini){
  loading(false,home);
  try{const d=await api('mini_resume');if(d.session)save(d.session);else if(d.existing&&session)save({...session,yuristim_expires_at:d.session_expires_at});else throw fail('expired');await loadProfile(()=>credentials(false));return}
  catch(e){if(['unlinked','miniSignedOut'].includes(e.key)){save(null);home();return}if(e.key==='miniReopen'||e.key==='expired'){save(null);credentials(false);setError(e.key);return}throw e}
 }
 if(session){await loadProfile(()=>credentials(false));return}
 home();
 }catch(e){if(e.key==='expired')save(null);const retry=current?.retry;if(retry)retry();else credentials(false);setError(e.key||'failed',e.suffix||'')}finally{setBusy(false)}}
function syncAuthViewport(){
 const height=window.visualViewport?.height||window.innerHeight;
 if(Number.isFinite(height)&&height>0)document.documentElement.style.setProperty('--auth-viewport',Math.floor(height)+'px');
 const shell=document.getElementById('shell'),focused=document.activeElement;
 const editing=current?.kind!=='chat'&&focused?.matches('input')&&screen.contains(focused);
 shell.classList.toggle('auth-editing',Boolean(editing));
 if(editing)requestAnimationFrame(()=>{
  if(document.activeElement!==focused||!screen.contains(focused))return;
  const box=(focused.closest('.field')||focused).getBoundingClientRect(),view=screen.getBoundingClientRect();
  if(box.bottom>view.bottom-14)screen.scrollTop+=box.bottom-view.bottom+14;
  else if(box.top<view.top+14)screen.scrollTop+=box.top-view.top-14;
 });
}
syncAuthViewport();
window.addEventListener('resize',syncAuthViewport);
window.visualViewport?.addEventListener('resize',syncAuthViewport);
document.addEventListener('focusin',syncAuthViewport);
document.addEventListener('focusout',()=>requestAnimationFrame(syncAuthViewport));
function safeArea(){if(!mini)return;const s=tg.safeAreaInset||{},c=tg.contentSafeAreaInset||{};document.documentElement.style.setProperty('--tg-top',(Math.max(0,Number(s.top)||0)+Math.max(0,Number(c.top)||0))+'px');document.documentElement.style.setProperty('--tg-bottom',(Math.max(0,Number(s.bottom)||0)+Math.max(0,Number(c.bottom)||0))+'px')}
if(mini){try{tg.ready();tg.expand();safeArea();tg.onEvent('safeAreaChanged',safeArea);tg.onEvent('contentSafeAreaChanged',safeArea)}catch{}}
window.addEventListener('pageshow',e=>{if(e.persisted&&current?.kind==='loading'){busy=false;const retry=current.retry||home;retry();setBusy(false)}});
boot();

/* Seasonal decoration. Embedded 60px optimization of the Owner's uploaded emerald sticker.
 * Decorative only; no auth state, network requests or interactive elements. */
function mountSeasonalSnow(){
 const shell=document.getElementById('shell');
 if(!shell||document.getElementById('snow-layer'))return;
 const style=document.createElement('style');
 style.textContent='#shell{isolation:isolate}#snow-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:-1;user-select:none;-webkit-mask-image:linear-gradient(90deg,#000 0%,transparent 24%,transparent 76%,#000 100%);mask-image:linear-gradient(90deg,#000 0%,transparent 24%,transparent 76%,#000 100%)}.seasonal-flake{position:absolute;top:0;left:0;width:0.9cm;height:0.9cm;object-fit:contain;opacity:0;will-change:transform,opacity;user-select:none;-webkit-user-drag:none}@media(prefers-reduced-motion:reduce){#snow-layer{display:none!important}}';
 document.head.appendChild(style);
 const layer=document.createElement('div');layer.id='snow-layer';layer.setAttribute('aria-hidden','true');shell.prepend(layer);
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const source='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADwAAAA7CAMAAAAQJxn4AAAASFBMVEUAAAD0+PYSlV319fUDZzQKd0Vjr42Uy7Lk5uWw2sfp6+pIm3RnyqKysrIoyY+JuqQxtoN/f39j78kAhzsNwXp/f/+q1NT/AADQNkteAAAAGHRSTlMA+vwM/Pz8+2H7nfz8BPz8/QL9/fwCBgEwV0ABAAAECUlEQVR42p1XCZLiMAzElo/4yAF7/f+n2y05IcDM1oKrBkhsWXKr1fJcLv8YIjJfPhxyfLw/5svk3HSZP/MLW1rLJ7biXErOyQfWcqmuhFBc/SMfBe0xPggcSULQflkCAp9F3k0SHIfeA1y/lzDEXAF0DhgZP+obkSvQHD7QMYf8T7pxVlGwsofL7PlZ8EHXmLp+a6SG+hvG3fvmVho377url31OZnnC73iSOplnpDh42KUtMNn0PE/TTpizOSawHeZkEFIYbIiBiQ6x4MwDBw1efp/dGYt15KzWBDsFv8A2EW61LdnVqqvqwdmxaSnMCgLF3NgoekVMl1fCd/hw+8EV3Ii00EmzFUVXdGJ1PCpXnY8hKvzzPerofy4hMtZQdGF2qQDttWw4vvoPoTH1hOFOeCu+4G8836qcyliCDaJn4HTJg0dM9xBvyvfToSt9MTlbMmM4wD4DMK8+i48pIWhlXT0Yd2Vquo+RMS3qpfB8OWxbXLlv3+Gjh9CJ1/UlVww+eZhiLR8tXvzsBQ/YvxmSD4UChlhyvI7EMGkcYxqbIuINIJSR5keKibPIMYhnZOSFnlkWbkSMST3Bo6wRMiAMNBBXDrFvjRZRAXcWcSKMyDE2qy/GpSlLjtgbwY5+C82es8UffHkxloNWyExsxoXb5m9R3SOowc3yKg3XXTxcLjq/MkC/bERJAypaMwPr64vkTRSuRhEwWi8LrfmpBLeZOk1fyCHBn5hoDdD/8Kfxw+thoKZuelSCw7PQc/KW2mxKYGqgb1STHJXm2bNY/Y9jcylB+umVsaSoy8d0fepeswpQMrhJcuWE/kV++4Z3950fJVBJwjVZtT4uTJfqA6xb0FRZnrGoPHUvETJMyy3rAq17M/ZDARJoRBUJ+dlYyyrROhqLjdtIMb6oA2HUo4Inj0U14ELNdnhNYRSTv1cVTrF4i13F+eHIJBGPzTTn/lDPcN3RORS4l3q2ZqwRB9NQk9k86sGKYiUmkeinM952g0Cx431WDSNm5AmKO/YhgGhAK4sK5u5eV1pSzd86VXdV6e0UwF0ayMyu0rtyh9tCjh9di33Nj3iSKnuGglC3Y8ylUQTK3kySwl5Ouo2O0Zr1ihROPWUA9tAxOhy3e6qvIqf1dDJorhLSjl5VzvseesCqqGOFJWLSnKuIIHK+EpOavUue9EBGdVxO/bkpWWO03Gmxj/48P91ncVf4pXUq1v0rqxd58zGj6ZDNcsw93wwOLZERQSVwmZkuxDoxr8OhfH+jk3k2z9rp06CbZeY6f3Mb+voeRrLu4L5zi5umcffkzbXKe/dHu3tuy/t3z73Cg94g6pu33kE7KFN+lrt3busf/pMxm7zUj/45smNXuV4vn1gbDf/h+C+SgiC96mYmcwAAAABJRU5ErkJggg==';
 let animations=[];
 let sizeKey='';
 const range=(a,b)=>a+Math.random()*(b-a);
 function stop(){animations.forEach(a=>a.cancel());animations=[];layer.replaceChildren();sizeKey=''}
 function refresh(){
  const month=new Date().getMonth();
  const winter=month===11||month<=1;
  const mark=screen.querySelector('.auth-seasonal-mark');
  if(mark){mark.hidden=!winter;if(winter)mark.style.backgroundImage='url('+source+')'}
  const loading=screen.classList.contains('auth-loading');
  const home=screen.classList.contains('home')&&!screen.classList.contains('auth-busy');
  if(!winter||(!loading&&!home)||motion.matches||typeof Element.prototype.animate!=='function'){stop();return}
  const w=layer.clientWidth,h=layer.clientHeight;if(w<1||h<1)return;
  const key=(loading?'loading:':'home:')+Math.round(w/25)+':'+Math.round(h/25);
  if(key===sizeKey)return;stop();sizeKey=key;
  const count=loading?6:Math.min(18,Math.max(8,Math.round(w*h/23000)));
  for(let i=0;i<count;i++){
   const img=document.createElement('img');img.className='seasonal-flake';img.src=source;img.alt='';img.draggable=false;layer.append(img);
   if(loading)img.classList.add('loading-flake');
   const side=i%4===0;
   const edge=i%2===0?range(w*.025,w*.09):range(w*.86,w*.94);
   const x0=loading?edge:side?-38:range(-w*.42,w*.96),y0=loading||!side?-38:range(0,h*.7);
   const x1=x0+(loading?range(-7,7):range(w*.28,w*.65)),y1=h+38;
   const angle=range(-50,50),spin=range(-150,150),sway=loading?range(3,8):range(8,22),alpha=loading?range(.28,.48):range(.22,.44);
   const frames=Array.from({length:9},(_,j)=>{
    const p=j/8,x=x0+(x1-x0)*p+Math.sin(p*Math.PI*4+i)*sway,y=y0+(y1-y0)*p;
    return {offset:p,transform:'translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) rotate('+(angle+spin*p).toFixed(1)+'deg)',opacity:j===0||j===8?0:alpha};
   });
   const duration=range(13000,21000);
   const animation=img.animate(frames,{duration,delay:-duration*((i*.61803398875)%1),iterations:Infinity,easing:'linear'});
   animations.push(animation);
  }
  if(document.hidden)animations.forEach(a=>a.pause());
 }
 refresh();
 new MutationObserver(refresh).observe(screen,{attributes:true,attributeFilter:['class']});
 if(typeof ResizeObserver==='function'){new ResizeObserver(refresh).observe(layer)}else window.addEventListener('resize',refresh);
 motion.addEventListener?.('change',refresh);
 document.addEventListener('visibilitychange',()=>{animations.forEach(a=>document.hidden?a.pause():a.play())});
}
mountSeasonalSnow();
