// Stage 03 navigation. Desktop dock, mobile modal drawer, account-scoped history.
const L={
uz:{search:'Suhbatlarni qidirish',comingSoon:'Tez orada',new:'Yangi suhbat',ai:'Yuristim AI',lawyer:'Yurist topish',research:'Yuridik izlanish',services:'Interaktiv xizmatlar',campus:'Yuristim Campus',history:'Suhbatlar tarixi',archive:'Arxiv',active:'Faol suhbatlar',pinned:'Qadalgan',today:'Bugun',yesterday:'Kecha',older:'Avvalgi suhbatlar',empty:'Suhbatlar topilmadi',loading:'Yuklanmoqda…',error:'Suhbatlarni yuklab bo‘lmadi',more:'Yana yuklash',rename:'Nomini o‘zgartirish',pin:'Qadash',unpin:'Qadashni bekor qilish',restore:'Arxivdan chiqarish',delete:'O‘chirish',confirm:'Suhbatni ro‘yxatdan o‘chirasizmi? Uni qayta ochib bo‘lmaydi.',failed:'Amal bajarilmadi.',close:'Yopish',actions:'Suhbat amallari',pending:'Bu xizmat hali tayyorlanmoqda.',return:'Yuristim AI’ga qaytish',archivedNotice:'Arxivlangan suhbat. Davom ettirish uchun arxivdan chiqaring.'},
ru:{search:'Поиск чатов',comingSoon:'Скоро',new:'Новый чат',ai:'Yuristim AI',lawyer:'Найти юриста',research:'Юридический поиск',services:'Интерактивные услуги',campus:'Yuristim Campus',history:'История чатов',archive:'Архив',active:'Активные чаты',pinned:'Закреплённые',today:'Сегодня',yesterday:'Вчера',older:'Ранее',empty:'Чаты не найдены',loading:'Загрузка…',error:'Не удалось загрузить чаты',more:'Загрузить ещё',rename:'Переименовать',pin:'Закрепить',unpin:'Открепить',restore:'Разархивировать',delete:'Удалить',confirm:'Удалить чат из списка? Открыть его снова будет нельзя.',failed:'Не удалось выполнить действие.',close:'Закрыть',actions:'Действия чата',pending:'Этот сервис ещё разрабатывается.',return:'Вернуться в Yuristim AI',archivedNotice:'Чат в архиве. Для продолжения разархивируйте его.'},
en:{search:'Search chats',comingSoon:'Coming soon',new:'New chat',ai:'Yuristim AI',lawyer:'Find a lawyer',research:'Legal research',services:'Interactive services',campus:'Yuristim Campus',history:'Chat history',archive:'Archive',active:'Active chats',pinned:'Pinned',today:'Today',yesterday:'Yesterday',older:'Earlier',empty:'No chats found',loading:'Loading…',error:'Could not load chats',more:'Load more',rename:'Rename',pin:'Pin',unpin:'Unpin',restore:'Unarchive',delete:'Delete',confirm:'Remove this chat from your list? It cannot be opened again.',failed:'Action failed.',close:'Close',actions:'Chat actions',pending:'This service is still being developed.',return:'Back to Yuristim AI',archivedNotice:'Archived chat. Restore it to continue.'}
};
export const menuText=(lang,key)=>(L[lang]||L.uz)[key]||key;
export const serviceKeys=['ai','lawyer','research','services','campus'];
const sectionLabels={uz:'Xizmatlar',ru:'Сервисы',en:'Services'};
const upcomingServices=new Set(['lawyer','research']);
const icons={new:'M12 20H5V5h10m-3 11 8-8-3-3-8 8v3z',ai:'M21 11a8 8 0 0 1-8 8H4l2-5a8 8 0 1 1 15-3z',lawyer:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m13-17a4 4 0 0 1 0 8m6 9v-2a4 4 0 0 0-3-4M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',research:'M12 7v14M3 4c4-1 7 0 9 3 2-3 5-4 9-3v14c-4-1-7 0-9 3-2-3-5-4-9-3z',services:'M5 3h14v18H5zM8 7h8M8 11h1m6 0h1m-8 4h1m6 0h1m-8 3h8',campus:'m2 9 10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6M22 9v7',close:'M6 6l12 12M18 6 6 18',archive:'M4 4h16v4H4zM6 8v12h12V8m-9 4h6',search:'M15 15l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z'};
export function historyGroup(row,now=new Date()){
 if(row.pinned_at&&!row.archived_at)return 'pinned';
 const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'});
 const date=new Date(row.updated_at);if(!Number.isFinite(+date))return 'older';
 const a=fmt.format(date),b=fmt.format(now),c=fmt.format(new Date(+now-86400000));
 return a===b?'today':a===c?'yesterday':'older';
}
export function mountMenu(shell,{lang,api,onNew,onOpen,onService,onMutation,isBusy,isSelected}){
 const t=k=>menuText(lang(),k);const el=(tag,cls,txt,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;if(parent)parent.append(n);return n};
 const d=el('dialog','stage3-menu',undefined,shell);d.setAttribute('aria-label','Yuristim');
 const desktop=matchMedia('(min-width:1000px)');let disposed=false,archived=false,version=0,timer=null,rows=[],offset=0,lastQuery='',more=false;
 const btn=(txt,fn,cls='stage3-menu-button',parent)=>{const b=el('button',cls,txt,parent);b.type='button';b.onclick=fn;return b};
 const icon=(key,b)=>{const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('width','22');n.setAttribute('height','22');n.setAttribute('fill','none');n.setAttribute('stroke','currentColor');n.setAttribute('stroke-width','1.7');n.setAttribute('stroke-linecap','round');n.setAttribute('stroke-linejoin','round');n.setAttribute('aria-hidden','true');const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',icons[key]);n.append(p);b.prepend(n)};
 const top=el('div','stage3-menu-top',undefined,d);const logo=el('img','stage3-menu-logo',undefined,top);logo.src='/logo.svg';logo.alt='';const brand=el('strong','','Yuristim',top);brand.tabIndex=-1;brand.setAttribute('autofocus','');const close=btn('',()=>hide(),'stage3-menu-close',top);icon('close',close);const content=el('div','stage3-menu-content',undefined,d);
 const searchWrap=el('div','stage3-search',undefined,content);icon('search',searchWrap);const input=el('input','',undefined,searchWrap);input.type='search';input.maxLength=120;input.autocomplete='off';
 const newBtn=btn('',()=>{if(isBusy())return;hideMobile();onNew()},'stage3-menu-button stage3-new',content);
 const services=el('details','stage3-services',undefined,content);
 const servicesToggle=el('summary','stage3-services-toggle',undefined,services);
 const main=el('nav','stage3-nav',undefined,services);
 const nav=Object.fromEntries(serviceKeys.map(k=>[k,btn('',()=>{if(isBusy())return;hideMobile();onService(k)},'stage3-menu-button',main)]));
 const hist=el('div','stage3-history-header',undefined,content);const title=el('strong','',undefined,hist);const archiveBtn=btn('',()=>{archived=!archived;refresh()},'stage3-archive',hist);
 const list=el('div','stage3-history',undefined,content);const note=el('p','stage3-menu-note',undefined,content);note.setAttribute('role','status');
 function labels(){
  close.setAttribute('aria-label',t('close'));input.placeholder=t('search');input.setAttribute('aria-label',t('search'));
  newBtn.textContent=t('new');icon('new',newBtn);
  servicesToggle.textContent=sectionLabels[lang()]||sectionLabels.uz;
  for(const key of serviceKeys){
   const button=nav[key];
   button.replaceChildren();
   const label=el('span','stage3-nav-label',t(key),button);
   if(upcomingServices.has(key))el('small','stage3-nav-status',t('comingSoon'),label);
   icon(key,button);
   button.setAttribute('aria-current',isSelected(key)?'page':'false');
  }
  title.textContent=t('history');archiveBtn.textContent=t(archived?'active':'archive');icon('archive',archiveBtn);archiveBtn.setAttribute('aria-pressed',String(archived));
 }
 function render(){if(disposed)return;list.replaceChildren();if(!rows.length)el('p','stage3-menu-note',t('empty'),list);let group='';for(const row of rows){const g=archived?'archive':historyGroup(row);if(g!==group){group=g;el('h3','stage3-history-group',t(g),list)}const line=el('div','stage3-thread',undefined,list);const b=btn(row.title||t('new'),()=>{if(isBusy())return;hideMobile();onOpen(row)},'stage3-thread-title',line);b.title=row.title||t('new');const actions=el('details','stage3-thread-actions',undefined,line);const sum=el('summary','','⋯',actions);sum.setAttribute('aria-label',t('actions'));const pop=el('div','stage3-action-list',undefined,actions);
 const ops=[['rename','rename'],...(archived?[['restore','restore']]:[[row.pinned_at?'unpin':'pin',row.pinned_at?'unpin':'pin'],['archive','archive']]),['delete','delete']];
 for(const [op,label] of ops)btn(t(label),async()=>{if(isBusy())return;actions.open=false;let name;if(op==='rename'){name=window.prompt(t('rename'),row.title||'');if(name===null||!name.trim()||name.trim().length>100)return}if(op==='delete'&&!window.confirm(t('confirm')))return;try{await api('conversation_mutate',{conversation_id:row.id,operation:op,title:name});onMutation(row,op);await refresh()}catch{note.textContent=t('failed')}},'stage3-action-button',pop);
 }if(more)btn(t('more'),()=>load(true),'stage3-more',list)}
 async function load(append=false){if(disposed||!d.open)return;const v=++version;const query=input.value.trim();if(!append){rows=[];offset=0;lastQuery=query;list.replaceChildren(el('p','stage3-menu-note',t('loading')))}note.textContent='';try{const data=await api('list',{query:lastQuery,archived,offset});if(disposed||v!==version||!d.open)return;const found=Array.isArray(data.conversations)?data.conversations:[];rows=append?[...rows,...found.filter(x=>!rows.some(y=>y.id===x.id))]:found;offset+=found.length;more=found.length===100;render()}catch{if(!disposed&&v===version){list.replaceChildren(btn(t('error')+' · ↻',()=>load(),'stage3-more'))}}}
 function refresh(){labels();return load()}
 input.oninput=()=>{clearTimeout(timer);version++;timer=setTimeout(()=>load(),320)};
 function show(){if(disposed||d.open)return;labels();services.open=desktop.matches;if(desktop.matches){d.show();shell.classList.add('stage3-docked')}else {d.showModal();brand.focus({preventScroll:true})}refresh()}
 function hide(){if(d.open)d.close();shell.classList.remove('stage3-docked');version++}
 function hideMobile(){if(!desktop.matches)hide()}
 d.addEventListener('close',()=>{if(!d.open)shell.classList.remove('stage3-docked')});d.addEventListener('cancel',e=>{e.preventDefault();hide()});d.addEventListener('click',e=>{if(e.target===d&&!desktop.matches){const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)hide()}});
 function resize(){hide();if(desktop.matches)show()}desktop.addEventListener?.('change',resize);
 if(desktop.matches)show();
 return {toggle:()=>d.open?hide():show(),refresh:()=>{if(d.open)return refresh()},relabel:()=>{labels();if(d.open)render()},dispose:()=>{disposed=true;clearTimeout(timer);desktop.removeEventListener?.('change',resize);hide();d.remove()}};
}
