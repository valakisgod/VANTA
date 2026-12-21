'use strict';
const assert=require('assert').strict;
const {linkPropertyPublicationsWithToken}=require('./admin-property-link-auth');
const docs={
 'bale_-100_10_0':{source:'bale',zone:1,block:23},
 'operator_abc123':{source:'whatsapp',zone:1,block:23},
};
let writes=0,verifications=0;
const db={
 collection:()=>({doc:id=>({id})}),
 runTransaction:async fn=>{
   const changes=[];
   const result=await fn({
     get:async ref=>({exists:!!docs[ref.id],data:()=>({...docs[ref.id]})}),
     update:(ref,patch)=>changes.push([ref.id,patch]),
   });
   for(const [id,patch] of changes){Object.assign(docs[id],patch);writes++;}
   return result;
 },
};
const input={db,idToken:'valid-token',firstId:'bale_-100_10_0',secondId:'operator_abc123',propertyId:'unit_12345678'};
const authFor=claims=>({verifyIdToken:async (token,checkRevoked)=>{
  verifications++;
  assert.equal(token,'valid-token');assert.equal(checkRevoked,true);
  return claims;
}});
(async()=>{
 await assert.rejects(linkPropertyPublicationsWithToken({...input,auth:authFor({email:'attacker@example.com',email_verified:true})}),/admin-authorization-required/);
 await assert.rejects(linkPropertyPublicationsWithToken({...input,auth:authFor({email:'valakisgod@gmail.com',email_verified:false})}),/admin-authorization-required/);
 await assert.rejects(linkPropertyPublicationsWithToken({...input,auth:authFor({email:'valakisgod@gmail.com',email_verified:true}),idToken:''}),/admin-authentication-required/);
 await assert.rejects(linkPropertyPublicationsWithToken({...input,auth:{verifyIdToken:async()=>{throw Error('expired-token');}}}),/expired-token/);
 assert.equal(writes,0,'unauthorized calls cannot write');
 const r=await linkPropertyPublicationsWithToken({...input,auth:authFor({email:'VALAKISGOD@GMAIL.COM',email_verified:true})});
 assert.equal(r.propertyId,'unit_12345678');
 assert.equal(writes,2);
 assert.equal(verifications,3);
 console.log('Firebase-admin-authenticated property link tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
