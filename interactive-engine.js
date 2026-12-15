// Deterministic, local calculations. Scope and rate dates are displayed in UI.
export const RATES=Object.freeze({bhm:440000,minimumWage:1360000,pensionBase:504000,pensionMin:983000,pensionSupplementFloor:1083000,disabilityBenefit:1083000,childUnder3:386000,child3to18:295000,childSecond:177000,childFurther:118000,materialAid:450000,oldAgeBenefit:878000,careBenefit:878000,survivorBase:878000,survivorAdditional:290000,baseEffective:'2026-09-01',socialEffective:'2026-07-01',source:'https://lex.uz/docs/-8283656'});
const fail=()=>{throw Error('invalid')};
const num=(v,min=0,max=1e12)=>{if(typeof v==='string'&&!/^\d+(\.\d+)?$/.test(v.trim())||!['string','number'].includes(typeof v))fail();const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)fail();return n};
const int=(v,min,max)=>{const n=num(v,min,max);if(!Number.isInteger(n))fail();return n};
const money=n=>{if(!Number.isFinite(n)||n<0||n>Number.MAX_SAFE_INTEGER)fail();return Math.round(n)};
const choice=(v,values)=>{if(!values.includes(v))fail();return v};
export const services=['alimony','fee','labor','deadline','inheritance','fine','court','mortgage','bhm','minimum','pension','benefit','guidance'];
export function calculate(id,v){
 switch(id){
 case 'bhm':case 'minimum':{
  const base=id==='bhm'?RATES.bhm:RATES.minimumWage,n=num(v.amount);
  return choice(v.direction,['sum','units'])==='sum'?{units:n/base,base}:{amount:money(n*base),base};
 }
 case 'alimony':{
  const children=int(v.children,1,30),income=num(v.income),share=children===1?.25:children===2?1/3:.5,min=children*RATES.minimumWage*.265;
  return {amount:money(Math.max(income*share,min)),share:share*100,minimum:money(min)};
 }
 case 'fee':{const claim=num(v.claim,1);return {amount:money(Math.max(claim*.04,RATES.bhm)),base:RATES.bhm}}
 case 'labor':{const salary=num(v.salary),norm=num(v.norm,1,744),hours=num(v.hours,0,norm);return {amount:money(salary*hours/norm),hourly:salary/norm}}
 case 'deadline':{
  if(typeof v.start!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.start))fail();const d=new Date(v.start+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v.start)fail();
  const days=int(v.days,1,3650);d.setUTCDate(d.getUTCDate()+days);if(d.getUTCFullYear()>9999)fail();return {date:d.toISOString().slice(0,10)};
 }
 case 'inheritance':{const estate=num(v.estate),heirs=int(v.heirs,1,100);return {amount:money(estate/heirs),share:100/heirs}}
 case 'fine':{const units=num(v.units,0,100000);return {amount:money(units*RATES.bhm),base:RATES.bhm}}
 case 'mortgage':{
  const price=num(v.price,1),down=num(v.down,0,price),months=int(v.months,1,600),rate=num(v.rate,0,100)/1200,principal=price-down;
  const payment=rate===0?principal/months:principal*rate/(-Math.expm1(-months*Math.log1p(rate)));
  return {amount:money(payment),principal:money(principal),interest:money(Math.max(0,payment*months-principal)),total:money(payment*months)};
 }
 case 'pension':{
  const sex=choice(v.sex,['male','female']),age=int(v.age,0,120),years=int(v.years,0,80),salary=num(v.salary);
  const required=sex==='male'?25:20,ageRequired=sex==='male'?60:55;
  if(age<ageRequired||years<required)return {review:'pensionReview'};
  const base=Math.min(Math.max(salary,RATES.pensionBase),RATES.pensionBase*12);
  return {amount:money(Math.max(RATES.pensionSupplementFloor,Math.max(base*.55,RATES.pensionMin)+base*.01*(years-required))),salaryBase:money(base),extraYears:years-required};
 }
 case 'benefit':{
  const type=choice(v.type,['children','aid','disability','oldAge','care','survivor']);
  if(type==='aid')return {amount:RATES.materialAid};
  if(type==='disability')return {amount:RATES.disabilityBenefit};
  if(type==='oldAge'||type==='care')return {amount:type==='oldAge'?RATES.oldAgeBenefit:RATES.careBenefit};
  if(type==='survivor')return {amount:RATES.survivorBase+(int(v.children,1,30)-1)*RATES.survivorAdditional};
  const count=int(v.children,1,30),young=choice(v.young,['yes','no']);
  return {amount:(young==='yes'?RATES.childUnder3:RATES.child3to18)+(count>=2?RATES.childSecond:0)+Math.max(0,count-2)*RATES.childFurther};
 }
 case 'court':return {route:choice(v.type,['civil','economic','administrative','criminal'])};
 case 'guidance':return {route:choice(v.type,['labor','social','execution','crime','civil','public'])};
 default:fail();
 }
}

 // Optional amortization schedule; final payment reconciles rounding.
export function mortgageSchedule(v){
 const r=calculate('mortgage',v),months=int(v.months,1,600),rate=num(v.rate,0,100)/1200;
 let balance=money(num(v.price,1)-num(v.down,0,num(v.price,1)));
 const rows=[];
 for(let month=1;month<=months&&balance>0;month++){
  const interest=money(balance*rate);
  const principal=month===months?balance:Math.min(balance,Math.max(0,r.amount-interest));
  balance-=principal;
  rows.push({month,payment:principal+interest,principal,interest,balance});
 }
 return {rows,total:rows.reduce((s,x)=>s+x.payment,0),interest:rows.reduce((s,x)=>s+x.interest,0)};
}
