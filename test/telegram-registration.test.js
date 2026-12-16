import test from 'node:test';
import assert from 'node:assert/strict';
import {accountEmail,isGeneratedUsername,needsFirstPassword,registerTelegramProfile,telegramLoginLink} from '../server/telegram-registration.js';

const telegramId=123456789;
const duplicate={error:{code:'23505'}};
function fixture(){
 const profiles=new Map(),users=new Map(),calls=[];
 let failNextProfileInsert=false;
 const admin={
  from(table){
   assert.equal(table,'profiles');
   return {
    select:()=>({eq:(column,id)=>{
     assert.equal(column,'telegram_id');
     return {maybeSingle:async()=>({data:profiles.get(id)||null})};
    }}),
    insert:profile=>({select:()=>({single:async()=>{
     calls.push('insert');
     if(failNextProfileInsert){failNextProfileInsert=false;return {error:{code:'transient'}}}
     if(profiles.has(profile.telegram_id))return duplicate;
     const row={...profile,onboarding_completed:true};
     profiles.set(row.telegram_id,row);
     return {data:row};
    }})}),
   };
  },
  auth:{admin:{
   async createUser(user){
    calls.push('createUser');
    if(users.has(user.id))return duplicate;
    users.set(user.id,user);
    return {data:{user}};
   },
   async getUserById(id){calls.push('getUserById');return {data:{user:users.get(id)}}},
   async generateLink({email,type}){
    assert.equal(type,'magiclink');
    return {data:{properties:{hashed_token:'fixture-hash'},user:[...users.values()].find(user=>user.email===email)}};
   },
  }},
 };
 return {admin,calls,profiles,users,interruptProfileWrite:()=>{failNextProfileInsert=true}};
}

test('Telegram onboarding reuses linked profiles without changing their settings',async()=>{
 const f=fixture();
 const existing={id:'existing',username:'oldname12',display_name:'My chosen name',onboarding_completed:true,telegram_id:telegramId};
 f.profiles.set(telegramId,existing);
 assert.deepEqual(await registerTelegramProfile(f.admin,{id:telegramId,name:'Other name'}),existing);
 assert.deepEqual(f.calls,[]);
});

test('concurrent website and Mini App signups converge on one Auth user and profile',async()=>{
 const f=fixture();
 const [web,mini]=await Promise.all([
  registerTelegramProfile(f.admin,{id:telegramId,name:'Dilnoza Aliyeva'}),
  registerTelegramProfile(f.admin,{id:telegramId,first_name:'Dilnoza',last_name:'Aliyeva'}),
 ]);
 assert.deepEqual(web,mini);
 assert.equal(f.profiles.size,1);
 assert.equal(f.users.size,1);
 assert.equal(web.display_name,'Dilnoza Aliyeva');
 assert.equal(web.onboarding_completed,true);
 assert.equal(isGeneratedUsername(web.username),true);
 assert.equal(isGeneratedUsername('legacy_account'),false);
 const auth=f.users.get(web.id);
 assert.equal(auth.email,accountEmail(web.username));
 assert.equal(needsFirstPassword(auth),true);
 assert.equal(needsFirstPassword({app_metadata:{yuristim_password_pending:false}}),false);
 assert.equal(auth.email_confirm,true);
 assert.equal(Object.hasOwn(auth,'password'),false);
 assert.equal(await telegramLoginLink(f.admin,web),'fixture-hash');
 await assert.rejects(telegramLoginLink(f.admin,{...web,id:'unexpected'}),{code:'unavailable'});
});

test('retry finishes a partial signup and checks ownership of the Auth user',async()=>{
 const f=fixture();
 f.interruptProfileWrite();
 await assert.rejects(registerTelegramProfile(f.admin,{id:telegramId,first_name:'Diyorbek'}),{code:'unavailable'});
 assert.equal(f.users.size,1);
 const reserved=[...f.users.values()][0];
 reserved.app_metadata.yuristim_telegram_id='99';
 await assert.rejects(registerTelegramProfile(f.admin,{id:telegramId,first_name:'Diyorbek'}),{code:'unavailable'});
 assert.equal(f.profiles.size,0);
 reserved.app_metadata.yuristim_telegram_id=String(telegramId);
 const profile=await registerTelegramProfile(f.admin,{id:telegramId,first_name:'Diyorbek',last_name:'Nematov'});
 assert.equal(profile.id,reserved.id);
 assert.equal(profile.display_name,'Diyorbek Nematov');
 assert.equal(f.users.size,1);
 await assert.rejects(registerTelegramProfile(f.admin,{id:0}),{code:'unavailable'});
});
