const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e};
let offset=0,search='',matched=0,epoch=0,busy=false;
let displayedOffset=0,displayedSearch='';
const number=n=>new Intl.NumberFormat('uz-UZ').format(Number(n)||0);
const date=s=>s?new Intl.DateTimeFormat('uz-UZ',{timeZone:'Asia/Tashkent',dateStyle:'medium',timeStyle:'short'}).format(new Date(s)):'—';
const messages={not_configured:'Admin kirishi hali sozlanmagan.',invalid_password:'Parol noto‘g‘ri.',rate_limited:'Juda ko‘p urinish. Keyinroq qayta urinib ko‘ring.',unauthorized:'Sessiya tugagan. Qayta kiring.',unavailable:'Xizmat vaqtincha mavjud emas.',origin:'Faqat asosiy domen orqali kiring.'};
async function api(action,body={}){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),15000);
 try{
  const r=await fetch('/api/admin',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body}),signal:controller.signal});
  const d=await r.json();
  if(!r.ok)throw Error(d.error||'unavailable');
  return d;
 }finally{clearTimeout(timer)}
}
function showLogin(message=''){
 epoch++;busy=false;$('dashboard').hidden=true;$('logout').hidden=true;$('login').hidden=false;$('password').value='';$('login-status').textContent=message;$('users').replaceChildren();$('stats').replaceChildren();$('search').value='';search='';offset=0;matched=0;
 displayedOffset=0;displayedSearch='';
}
function render(d){
 $('login').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;
 $('stamp').textContent='Yangilangan: '+date(d.as_of)+' (Toshkent)';
 const labels=[['Jami hisoblar',d.total],['Yakunlangan',d.completed],['Telegram bog‘langan',d.linked],['Yangi · 7 kun',d.new_7d],['Kirish qilgan · 7 kun',d.login_active_7d],['AI so‘rovlari · 24 soat',d.requests_24h],['Jami AI so‘rovlari',d.requests_total],['Ovoz sessiyalari (kredit)',d.voice_sessions_total]];
 $('stats').replaceChildren(...labels.map(([label,value])=>{const e=node('div','stat');e.append(node('span','',label),node('strong','',number(value)));return e}));
 $('users').replaceChildren(...d.users.map(u=>{
  const card=node('article','user'),head=node('div','user-head'),identity=node('div');
  identity.append(node('h3','',u.display_name||'Ism belgilanmagan'),node('p','', '@'+(u.username||'—')));head.append(identity,node('span','tag',u.onboarding_completed?'Ro‘yxatdan o‘tgan':'Tugallanmagan'));card.append(head);
  const fields=node('div','fields');
  const data=[['Telegram ID',u.telegram_id||'Bog‘lanmagan'],['Telegram bog‘langan',date(u.telegram_linked_at)],['Ro‘yxatdan o‘tgan',date(u.created_at)],['Oxirgi kirish',date(u.last_login)],['Kirishlar',number(u.login_count)],['AI so‘rovlari',number(u.request_count)],['Bajarilgan',number(u.completed_count)],['Xato bilan tugagan',number(u.failed_count)],['Ovoz sessiyalari',number(u.voice_count)],['Sarflangan kredit',number(u.charged)],['Kredit qoldig‘i',number(u.balance)]];
  for(const [label,value] of data){const f=node('div','field');f.append(node('span','',label),node('strong','',value));fields.append(f)}card.append(fields);return card
 }));
 matched=Number(d.matched)||0;$('page-info').textContent=matched?number(offset+1)+'–'+number(Math.min(offset+25,matched))+' / '+number(matched):'0';$('prev').disabled=offset===0;$('next').disabled=offset+25>=matched;$('status').textContent=matched?'':'Foydalanuvchi topilmadi.';
 displayedOffset=offset;displayedSearch=search;
}
async function load(initial=false){
 if(busy)return;busy=true;const n=epoch;$('refresh').disabled=true;
 try{const d=await api('snapshot',{offset,search});if(n===epoch){if(offset>0&&offset>=Number(d.matched)){offset=0;busy=false;return load()}render(d)}}
 catch(e){if(n===epoch){if(initial||e.message==='unauthorized'||e.message==='not_configured')showLogin(initial&&e.message==='unauthorized'?'':messages[e.message]||messages.unavailable);else{offset=displayedOffset;search=displayedSearch;$('status').textContent=messages[e.message]||messages.unavailable}}}
 finally{if(n===epoch){busy=false;$('refresh').disabled=false}}
}
$('login-form').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;busy=true;const button=e.currentTarget.querySelector('button');button.disabled=true;const password=$('password').value;$('password').value='';$('login-status').textContent='';
 try{await api('login',{password});busy=false;await load(true)}catch(e){$('login-status').textContent=messages[e.message]||messages.unavailable}finally{busy=false;button.disabled=false}
});
$('logout').addEventListener('click',async()=>{showLogin();try{await api('logout')}catch{$('login-status').textContent='Serverda chiqish tasdiqlanmadi. Sessiya ko‘pi bilan 24 soatda tugaydi.'}});
$('refresh').addEventListener('click',()=>load());
$('search-form').addEventListener('submit',e=>{e.preventDefault();if(busy)return;search=$('search').value.trim();offset=0;load()});
$('prev').addEventListener('click',()=>{if(!busy&&offset>0){offset=Math.max(0,offset-25);load()}});
$('next').addEventListener('click',()=>{if(!busy&&offset+25<matched){offset+=25;load()}});
window.addEventListener('pagehide',()=>showLogin());
window.addEventListener('pageshow',e=>{if(e.persisted)load(true)});
load(true);
