import {services,RATES,calculate} from './interactive-engine.js';
const words={
 intro:['Kredit sarflanmaydi.','Без списания кредитов.','No credits used.'],
 search:['Xizmatni qidiring','Поиск услуг','Find a service'],
 noResults:['Mos xizmat topilmadi. Boshqa so‘z yozib ko‘ring.','Услуги не найдены. Попробуйте другой запрос.','No services found. Try another search.'],
 family:['Oila va ijtimoiy yordam','Семья и социальная помощь','Family and social support'],
 proceeding:['Sud va murojaatlar','Суд и обращения','Courts and requests'],
 payments:['Ish haqi va moliya','Оплата труда и финансы','Pay and finance'],
 back:['Barcha xizmatlar','Все услуги','All services'],calculate:['Hisoblash','Рассчитать','Calculate'],reset:['Tozalash','Очистить','Reset'],result:['Natija','Результат','Result'],invalid:['Qiymatlarni to‘g‘ri kiriting.','Проверьте введённые значения.','Check the input values.'],money:['so‘m','сум','UZS'],source:['Huquqiy asos','Правовое основание','Legal basis'],notice:['Dastlabki hisob. Maxsus holatlar va imtiyozlar alohida tekshiriladi.','Предварительный расчёт. Особые случаи и льготы проверяются отдельно.','Preliminary estimate. Special cases and exemptions require separate review.'],
 alimony:['Aliment','Алименты','Child support'],fee:['Davlat boji','Государственная пошлина','State duty'],labor:['Mehnat','Оплата труда','Payroll'],deadline:['Huquqiy muddatlar','Правовые сроки','Legal deadlines'],inheritance:['Meros','Наследство','Inheritance'],fine:['Jarimalar','Штрафы','Fines'],court:['Sudlovlilik','Подсудность','Jurisdiction'],mortgage:['Ipoteka','Ипотека','Mortgage'],bhm:['BHM kalkulyatori','Калькулятор БРВ','Basic calculation amount'],minimum:['Eng kam ish haqi','Минимальная оплата труда','Minimum wage'],pension:['Pensiya','Пенсия','Pension'],benefit:['Nafaqa','Пособия','Benefits'],guidance:['Huquqiy yo‘naltirish','Правовая навигация','Legal guidance'],
 income:['Aliment hisoblanadigan oylik daromad','Месячный доход для алиментов','Monthly eligible income'],children:['Farzandlar soni','Количество детей','Number of children'],claim:['Da’vo bahosi (so‘m)','Цена иска (сум)','Claim value (UZS)'],salary:['Oylik ish haqi (so‘m)','Месячная зарплата (сум)','Monthly salary (UZS)'],norm:['Oylik ish soati normasi','Норма часов за месяц','Monthly contracted hours'],hours:['Ishlangan soat','Отработанные часы','Hours worked'],start:['Boshlanish sanasi','Начальная дата','Start date'],days:['Kalendar kunlari','Календарные дни','Calendar days'],estate:['Taqsimlanadigan sof meros (so‘m)','Чистая наследственная масса (сум)','Net estate (UZS)'],heirs:['Teng huquqli merosxo‘rlar soni','Число равноправных наследников','Equal-share heirs'],units:['BHM baravari','Количество БРВ','BCA multiples'],type:['Holat turi','Вид ситуации','Situation'],price:['Uy narxi (so‘m)','Стоимость жилья (сум)','Property price (UZS)'],down:['Boshlang‘ich badal (so‘m)','Первоначальный взнос (сум)','Down payment (UZS)'],months:['Muddat (oy)','Срок (месяцев)','Term (months)'],rate:['Yillik foiz (%)','Годовая ставка (%)','Annual rate (%)'],direction:['Hisoblash yo‘nalishi','Направление расчёта','Conversion direction'],toMoney:['Baravardan so‘mga','Из кратности в сумы','Multiples to UZS'],toUnits:['So‘mdan baravarga','Из сумов в кратность','UZS to multiples'],amountInput:['Qiymat','Значение','Value'],sex:['Jins','Пол','Sex'],male:['Erkak','Мужчина','Male'],female:['Ayol','Женщина','Female'],age:['Yosh','Возраст','Age'],years:['Tasdiqlangan to‘liq ish staji (yil)','Подтверждённый полный стаж (лет)','Verified full years of service'],pensionSalary:['Pensiya uchun qayta hisoblangan o‘rtacha ish haqi (so‘m)','Пересчитанный средний заработок для пенсии (сум)','Adjusted pensionable average salary (UZS)'],young:['Eng kichik bola 3 yoshga to‘lmaganmi?','Младшему ребёнку меньше 3 лет?','Is the youngest child under 3?'],yes:['Ha','Да','Yes'],no:['Yo‘q','Нет','No'],childBenefit:['Ijtimoiy reyestrdagi oilaga bolalar nafaqasi','Детское пособие семье из социального реестра','Child benefit for registered eligible family'],aid:['Ijtimoiy reyestrdagi oilaga moddiy yordam','Материальная помощь семье из социального реестра','Material aid for registered family'],disability:['Nogironlik nafaqasi (tegishli toifa)','Пособие по инвалидности (соответствующая категория)','Disability benefit (eligible category)'],oldAge:['Zarur staji bo‘lmagan keksa fuqaroga nafaqa','Пособие пожилому без необходимого стажа','Old-age benefit without required service'],care:['Nogironligi bo‘lgan bolani parvarishlash nafaqasi','Пособие по уходу за ребёнком с инвалидностью','Eligible disabled-child caregiver benefit'],survivor:['Boquvchisini yo‘qotganlik nafaqasi','Пособие по потере кормильца','Survivor benefit'],members:['Mehnatga qobiliyatsiz oila a’zolari soni','Число нетрудоспособных членов семьи','Eligible dependent family members'],
 civil:['Oilaviy, mehnat yoki xususiy mulk nizosi','Семейный, трудовой или частный имущественный спор','Family, employment or private property dispute'],economic:['Tadbirkorlar o‘rtasidagi iqtisodiy nizo','Экономический спор между предпринимателями','Business dispute between entrepreneurs'],administrative:['Davlat organining ommaviy-huquqiy qarori ustidan shikoyat','Оспаривание публично-правового решения госоргана','Challenge to public-law government decision'],criminal:['Jinoyat ishini ko‘rish','Рассмотрение уголовного дела','Criminal case'],social:['Pensiya yoki ijtimoiy yordam','Пенсия или социальная помощь','Pension or social assistance'],execution:['Ijro hujjati bajarilmagan','Не исполнен исполнительный документ','Enforcement document not executed'],crime:['Jinoyat haqida xabar','Сообщение о преступлении','Report a crime'],public:['Davlat organi qarori ustidan shikoyat','Жалоба на решение госоргана','Complaint about government decision'],laborIssue:['Mehnat huquqi buzilishi','Нарушение трудовых прав','Employment rights violation'],
 amount:['Hisoblangan summa','Расчётная сумма','Estimated amount'],base:['Bazaviy miqdor','Базовая величина','Base amount'],unitsResult:['Baravar','Кратность','Multiples'],share:['Ulush (%)','Доля (%)','Share (%)'],minimumResult:['Minimal miqdor','Минимум','Minimum'],hourly:['Soatlik stavka','Часовая ставка','Hourly rate'],date:['Hisoblangan sana','Расчётная дата','Calculated date'],principal:['Kredit summasi','Сумма кредита','Principal'],interest:['Jami foiz','Всего процентов','Total interest'],total:['Jami kredit to‘lovi','Всего по кредиту','Total loan payments'],salaryBase:['Hisobga olingan ish haqi','Учтённый заработок','Pensionable salary'],extraYears:['Ortiqcha to‘liq staj (yil)','Дополнительный стаж (лет)','Extra full years'],pensionReview:['Umumiy yosh yoki to‘liq staj sharti bajarilmagan. Qisman staj, imtiyoz va boshqa pensiyalarni alohida tekshirish kerak.','Общие условия возраста или полного стажа не выполнены. Частичный стаж и льготы требуют отдельной проверки.','General age or full-service requirement not met. Partial service and special eligibility need review.'],
 civilRoute:['Fuqarolik ishlari bo‘yicha sud — hududiy va maxsus qoidalarni tekshiring.','Суд по гражданским делам — уточните территориальные и специальные правила.','Civil court — check territorial and special rules.'],economicRoute:['Iqtisodiy sud — taraflarning maqomini va istisnolarni tekshiring.','Экономический суд — уточните статус сторон и исключения.','Economic court — verify party status and exceptions.'],administrativeRoute:['Ma’muriy sud — ommaviy-huquqiy nizo va istisnolarni tekshiring.','Административный суд — уточните публично-правовой характер и исключения.','Administrative court — verify public-law dispute and exceptions.'],criminalRoute:['Jinoyat ishlari bo‘yicha sud. Jinoyat haqida dastlabki xabar vakolatli organga beriladi.','Суд по уголовным делам. Первичное сообщение направляется компетентному органу.','Criminal court. Initial crime reports go to the competent authority.'],laborRoute:['Davlat mehnat inspeksiyasi yoki tegishli sud.','Государственная трудовая инспекция или соответствующий суд.','State labour inspectorate or competent court.'],socialRoute:['Pensiya jamg‘armasi yoki hududiy Inson ijtimoiy xizmatlar markazi — masalaga qarab.','Пенсионный фонд или территориальный центр социальных услуг Inson — в зависимости от вопроса.','Pension Fund or local Inson social services centre, depending on the issue.'],executionRoute:['Majburiy ijro byurosi (MIB).','Бюро принудительного исполнения (БПИ).','Compulsory Enforcement Bureau.'],crimeRoute:['Ichki ishlar yoki prokuratura organlari. Bevosita xavfda 102 ga murojaat qiling.','Органы внутренних дел или прокуратура. При непосредственной опасности звоните 102.','Police or prosecutor. In immediate danger, call 102.'],publicRoute:['Yuqori turuvchi vakolatli organ yoki ma’muriy sud — shikoyat tartibini tekshiring.','Вышестоящий орган или административный суд — уточните порядок обжалования.','Higher competent authority or administrative court — verify appeal procedure.'],
 alimonyNote:['Oila kodeksi 99-modda: voyaga yetmagan bolalar uchun umumiy ulush va minimal miqdor. Sud belgilagan istisnolar, qarz va qat’iy summa kiritilmagan.','Ст. 99 Семейного кодекса: общая доля и минимум для несовершеннолетних. Без долгов, твёрдой суммы и судебных исключений.','Family Code art. 99: ordinary minor-child share and minimum. Excludes arrears, fixed amounts and court exceptions.'],
 feeNote:['Faqat fuqarolik sudiga mulkiy da’vo: 4%, kamida 1 BHM. Imtiyozlar va boshqa boj turlari kiritilmagan.','Только имущественный иск в гражданский суд: 4%, минимум 1 БРВ. Без льгот и других пошлин.','Civil property claim only: 4%, at least 1 BCA. Excludes exemptions and other duties.'],
 laborNote:['Oddiy soatbay proporsiya, soliqlardan oldin. Ta’til, tungi va ortiqcha ish, soliqlar kiritilmagan.','Простая пропорция часов до налогов. Без отпускных, ночных и сверхурочных, налогов.','Simple gross pro-rata hourly pay; excludes leave, night work, overtime and taxes.'],
 deadlineNote:['Boshlanish kuni hisoblanmaydi. Faqat kalendar sana arifmetikasi; bayram, dam olish, protsessual istisnolar hisoblanmaydi.','Начальный день не считается. Только календарная арифметика; без праздников, выходных и процессуальных исключений.','Start date excluded. Calendar arithmetic only; no holiday, weekend or procedural adjustment.'],
 inheritanceNote:['Faqat teng ulushli vorislar; avval qarzlar va er-xotin ulushi ajratilgan bo‘lishi kerak. Vasiyat, majburiy ulush va boshqa istisnolar kiritilmagan.','Только равные доли; долги и доля супруга уже выделены. Без завещания, обязательной доли и исключений.','Equal-share heirs only; debts and marital share already deducted. Excludes wills, compulsory shares and exceptions.'],
 fineNote:['Qonunda yoki qarorda belgilangan BHM baravarini kiriting. Huquqbuzarlik turini yoki sanksiyani aniqlamaydi.','Введите установленную законом или решением кратность БРВ. Не определяет состав или санкцию.','Enter the legally specified BCA multiple. Does not determine the offence or sanction.'],
 courtNote:['Dastlabki sud turi bo‘yicha yo‘nalish, yakuniy sudlovlilik emas. Hudud, taraflar, birlashtirilgan talab va istisnolar alohida tekshiriladi.','Предварительное направление, не окончательная подсудность. Территория, стороны и исключения проверяются отдельно.','Initial court-type guidance, not a definitive jurisdiction decision. Check venue, parties and exceptions.'],
 mortgageNote:['Annuitet: o‘zgarmas stavka, oylik to‘lov. Sug‘urta, komissiya, subsidiya kiritilmagan.','Аннуитет: фиксированная ставка, ежемесячный платёж. Без страховки, комиссий и субсидий.','Fixed-rate monthly annuity; excludes insurance, fees and subsidies.'],
 bhmNote:['PF-115, 2026-yil 1-sentabrdan amal qiluvchi BHM.','УП-115, БРВ с 1 сентября 2026 года.','PF-115, BCA effective 1 September 2026.'],
 minimumNote:['PF-115, 2026-yil 1-sentabrdan amal qiluvchi mehnatga haq to‘lashning eng kam miqdori. BHMdan farq qiladi.','УП-115, МРОТ с 1 сентября 2026 года. Отличается от БРВ.','PF-115, minimum wage effective 1 September 2026; distinct from BCA.'],
 pensionNote:['Umumiy yoshga doir to‘liq stajli pensiya uchun dastlabki hisob. Qayta hisoblangan ish haqi, maxsus ustamalar va imtiyozlar alohida tekshiriladi. PF-115 stavkalari 01.07.2026.','Предварительный расчёт обычной пенсии по возрасту с полным стажем. Особые надбавки и льготы проверяются отдельно. Ставки УП-115 с 01.07.2026.','Ordinary full-service old-age pension estimate only. Special allowances and eligibility require review. PF-115 rates effective 1 July 2026.'],
 benefitNote:['PF-115, 01.07.2026 dan miqdorlar. Faqat nafaqa olish huquqi mavjud deb faraz qilingan summa; huquqni yoki reyestrga kiritilishni tasdiqlamaydi.','УП-115, суммы с 01.07.2026. Расчёт при наличии права, не подтверждает право или включение в реестр.','PF-115 amounts effective 1 July 2026. Assumes eligibility; does not establish entitlement or registry inclusion.'],
 guidanceNote:['Umumiy murojaat yo‘nalishi. Aniq vakolat, murojaat muddati va tartibi holatga bog‘liq.','Общее направление обращения. Компетенция, сроки и порядок зависят от обстоятельств.','General referral only. Authority, deadlines and process depend on the facts.']
};
const refs={alimony:[['Oila kodeksi / Family Code, 99','https://lex.uz/docs/-104720'],['PF-115',RATES.source]],fee:[['O‘RQ-600','https://lex.uz/docs/-4680944'],['PF-115',RATES.source]],labor:[['Mehnat kodeksi / Labour Code','https://lex.uz/docs/-6257288']],inheritance:[['Fuqarolik kodeksi / Civil Code, 1135','https://lex.uz/docs/-180552']],fine:[['PF-115',RATES.source]],court:[['FPK / Civil Procedure Code','https://lex.uz/docs/-3517337'],['IPK / Economic Procedure Code','https://lex.uz/docs/-3523891']],bhm:[['PF-115',RATES.source]],minimum:[['PF-115',RATES.source]],pension:[['938-XII, 7, 26, 27, 31','https://lex.uz/docs/-112314'],['PF-115',RATES.source]],benefit:[['PF-115',RATES.source]]};
const icons={
 alimony:'M14 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3m20 0v-2a3 3 0 0 0-3-3h-2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm9 3a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 fee:'M5 3l2 2 2-2 3 2 3-2 2 2 2-2v18l-2-2-2 2-3-2-3 2-2-2-2 2Zm4 6h6m-6 4h6',
 labor:'M3 7h18v13H3Zm5 0V4h8v3M3 12a21 21 0 0 0 18 0m-9 0v3',
 deadline:'M10 21H4V5h16v5M7 3v4m10-4v4M4 9h16m1 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4-2v2l1 1',
 inheritance:'M10 3h4v4h-4Zm2 4v5m-6 4v-4h12v4M4 16h4v4H4Zm12 0h4v4h-4Z',
 fine:'M6 3h8l4 4v14H6Zm8 0v5h4m-6 3v3m0 3h.01',
 court:'M12 3v17m-5 1h10M4 7h16M6 7l-3 6h6Zm12 0-3 6h6Z',
 mortgage:'m3 10 9-7 9 7m-2-1v12H5V9m5 12v-7h4v7',
 bhm:'M5 3h14v18H5Zm3 4h8m-8 5h.01m4 0h.01m4 0h.01m-8 4h.01m4 0h.01m4 0h.01',
 minimum:'M3 6h18v12H3Zm12 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-9 0h.01m12 0h.01',
 pension:'M4 5h16v16H4Zm3-2v4m10-4v4M4 9h16m-12 6 3 3 5-5',
 benefit:'M3 14h3l3-2h4a2 2 0 0 1 0 4h-2m3 0 4-2a2 2 0 0 1 2 3l-5 3H9l-3-1H3Zm18-7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 guidance:'M12 3v2m0 5v3m0 5v3M5 5h12l3 2.5-3 2.5H5Zm2 8h12v5H7l-3-2.5Z'
};
const outline=path=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="${path}"/></svg>`;
const searchKey=text=>text.normalize('NFKC').toLowerCase().replace(/['`‘’ʻʼ]/g,'').trim();
const n=(key,label,def='',step='1')=>({key,label,type:'number',def,step});
const sel=(key,label,options)=>({key,label,type:'select',options});
const configs={
 alimony:[n('income','income'),n('children','children',1)],fee:[n('claim','claim')],labor:[n('salary','salary'),n('norm','norm'),n('hours','hours','', '0.01')],deadline:[{key:'start',label:'start',type:'date'},n('days','days',1)],inheritance:[n('estate','estate'),n('heirs','heirs',2)],fine:[n('units','units',1,'any')],
 court:[sel('type','type',[['civil','civil'],['economic','economic'],['administrative','administrative'],['criminal','criminal']])],
 mortgage:[n('price','price'),n('down','down',0),n('months','months',240),n('rate','rate','','any')],
 bhm:[sel('direction','direction',[['units','toMoney'],['sum','toUnits']]),n('amount','amountInput',1,'any')],
 minimum:[sel('direction','direction',[['units','toMoney'],['sum','toUnits']]),n('amount','amountInput',1,'any')],
 pension:[sel('sex','sex',[['male','male'],['female','female']]),n('age','age'),n('years','years'),n('salary','pensionSalary')],
 benefit:[sel('type','type',[['children','childBenefit'],['aid','aid'],['disability','disability'],['oldAge','oldAge'],['care','care'],['survivor','survivor']]),n('children','children',1),sel('young','young',[['yes','yes'],['no','no']])],
 guidance:[sel('type','type',[['labor','laborIssue'],['social','social'],['execution','execution'],['crime','crime'],['civil','civil'],['public','public']])]
};
const groups={
 family:['alimony','inheritance','pension','benefit'],
 proceeding:['fee','deadline','fine','court','guidance'],
 payments:['labor','mortgage','bhm','minimum']
};

export function mountInteractive(root,{lang='uz'}={}){
 const index=lang==='ru'?1:lang==='en'?2:0,t=k=>words[k]?.[index]||k;
 const nf=new Intl.NumberFormat(lang==='ru'?'ru-RU':lang==='en'?'en-US':'uz-UZ',{maximumFractionDigits:4});
 const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
 const container=el('div','interactive-home');root.append(container);
 const button=(label,fn,cls='interactive-button')=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b};
 let expanded=new Set(matchMedia('(min-width:740px)').matches?Object.keys(groups):['family']);
 let query='';
 function home(previous){
  const search=el('input','interactive-search');search.type='search';search.placeholder=t('search');search.setAttribute('aria-label',t('search'));search.value=query;
  const searchBox=el('div','interactive-search-box'),searchIcon=el('span');searchIcon.setAttribute('aria-hidden','true');searchIcon.innerHTML=outline('m15 15 5 5m-3-9a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z');searchBox.append(searchIcon,search);
  const empty=el('p','interactive-intro interactive-no-results');empty.setAttribute('role','status');
  container.replaceChildren(el('p','interactive-intro',t('intro')),searchBox);
  const sections=[];
  let returnFocus;
  for(const [key,ids] of Object.entries(groups)){
   const group=el('details','interactive-group');
   const grid=el('div','interactive-grid');
   group.append(el('summary','interactive-group-toggle',t(key)),grid);
   container.append(group);
   const tiles=[];sections.push({key,group,tiles});
   for(const id of ids){
    if(!services.includes(id))continue;
    const tile=button('',()=>{
     if(!searchKey(query))rememberExpanded();
     open(id);
    },'interactive-tile');
    tile.setAttribute('aria-label',t(id));
    const icon=el('span','interactive-icon'),chevron=el('span','interactive-chevron');
    icon.innerHTML=outline(icons[id]);
    chevron.innerHTML=outline('m9 6 6 6-6 6');
    icon.setAttribute('aria-hidden','true');chevron.setAttribute('aria-hidden','true');
    tile.append(icon,el('strong','',t(id)),chevron);grid.append(tile);
    tiles.push({tile,label:searchKey(t(id))});
    if(id===previous)returnFocus=tile;
   }
  }
  container.append(empty);
  function rememberExpanded(){expanded=new Set(sections.filter(({group})=>group.open).map(({key})=>key))}
  function filter(){
   const key=searchKey(query);
   let matches=0;
   for(const {key:groupKey,group,tiles} of sections){
    for(const {tile,label} of tiles)tile.hidden=!label.includes(key);
    group.hidden=tiles.every(({tile})=>tile.hidden);
    group.open=key?!group.hidden:expanded.has(groupKey);
    if(!group.hidden)matches++;
   }
   empty.textContent=matches?'':t('noResults');
  }
  search.addEventListener('input',()=>{
   if(!searchKey(query))rememberExpanded();
   query=search.value;
   filter();
  });
  filter();
  root.scrollTop=0;
  returnFocus?.focus();
 }
 function open(id){
  container.replaceChildren(button('‹ '+t('back'),()=>home(id),'interactive-back'),el('h2','',t(id)),el('p','interactive-intro',t(id+'Note')));
  const form=el('form','interactive-form'),controls={};container.append(form);
  for(const field of configs[id]){
   const label=el('label','interactive-field'),name=el('span','',t(field.label));let input;
   if(field.type==='select'){input=el('select');for(const [value,key] of field.options){const opt=el('option','',t(key));opt.value=value;input.append(opt)}}
   else{input=el('input');input.type=field.type;input.required=true;if(field.type==='number'){input.min='0';input.step=field.step;input.inputMode='decimal';input.value=field.def}}
   label.append(name,input);form.append(label);controls[field.key]={input,label,name,field};
  }
  const actions=el('div','interactive-actions'),submit=el('button','interactive-primary',t('calculate'));submit.type='submit';actions.append(submit,button(t('reset'),()=>{form.reset();for(const {input,field} of Object.values(controls))if(field.type==='number')input.value=field.def;adjust();result.hidden=true;result.replaceChildren()}));form.append(actions);
  const result=el('section','interactive-result');result.hidden=true;result.setAttribute('role','status');container.append(result);
  function adjust(){if(id!=='benefit')return;const type=controls.type.input.value,children=controls.children,young=controls.young;children.label.hidden=!['children','survivor'].includes(type);children.input.disabled=children.label.hidden;children.name.textContent=t(type==='survivor'?'members':'children');young.label.hidden=type!=='children';young.input.disabled=young.label.hidden}
  form.addEventListener('change',()=>{adjust();result.hidden=true;result.replaceChildren()});form.addEventListener('input',()=>{result.hidden=true;result.replaceChildren()});adjust();
  form.onsubmit=e=>{e.preventDefault();result.hidden=false;result.replaceChildren(el('h3','',t('result')));try{
   const values=Object.fromEntries(Object.entries(controls).map(([key,{input}])=>[key,input.value]));const r=calculate(id,values);
   if(r.review)result.append(el('p','',t(r.review)));
   else if(r.route)result.append(el('p','interactive-answer',t(r.route+'Route')));
   else for(const [key,value] of Object.entries(r)){const line=el('div','interactive-output');const label=key==='units'?'unitsResult':key==='minimum'?'minimumResult':key;const isMoney=['amount','base','minimum','hourly','principal','interest','total','salaryBase'].includes(key);line.append(el('span','',t(label)),el('strong','',typeof value==='number'?nf.format(value)+(isMoney?' '+t('money'):''):value));result.append(line)}
   result.append(el('p','interactive-intro',t('notice')));
   }catch{result.append(el('p','',t('invalid')))}
   result.scrollIntoView({block:'start'});
  };
  if(refs[id]){const links=el('div','interactive-sources');links.append(el('span','',t('source')+': '));for(const [label,url] of refs[id]){const a=el('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';links.append(a)}container.append(links)}
  root.scrollTop=0;
 }
 home();return ()=>container.remove();
}
