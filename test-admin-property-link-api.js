'use strict';
const assert=require('assert').strict;
const {handleAdminPropertyLink}=require('./admin-property-link-api');
const ids=['bale_-100_10_0','operator_abc123'];
const docs={
 [ids[0]]:{source:'bale',zone:1,block:23},
 [ids[1]]:{source:'whatsapp',zone:1,block:23},
};
let writes=0, verified=0;
const db={
 collection:()=>({doc:id=>({id})}),
 runTransaction:async fn=>{
   const pending=[];
   const result=await fn({
     get:async ref=>({exists:!!docs[ref.id],data:()=>({...docs[ref.id]})}),
     update:(ref,patch)=>pending.push([ref.id,patch]),
   });
   for(const [id,patch] of pending){Object.assign(docs[id],patch);writes++;}
   return result;
 },
};
const auth={verifyIdToken:async (token,revoked)=>{
 verified++;assert.equal(revoked,true);
 if(token==='expired-code'){const err=Error('expired');err.code='auth/id-token-expired';throw err;}
 if(token!=='good')throw Error('Firebase ID token has expired');
 return {email:'valakisgod@gmail.com',email_verified:true};
}};
async function call(method,authorization,body,origin){
 const req={
   method,headers:{...(origin?{origin}:{}),...(authorization?{authorization}:{}),'content-length':String(Buffer.byteLength(body))},
   async *[Symbol.asyncIterator](){yield Buffer.from(body);},
 };
 const res={writeHead(status){this.status=status;},end(text){this.body=JSON.parse(text);}};
 await handleAdminPropertyLink(req,res,{db,auth,allowedOrigins:['https://pardis.example']});
 return res;
}
(async()=>{
 const body=JSON.stringify({firstId:ids[0],secondId:ids[1],propertyId:'unit_12345678'});
 assert.equal((await call('OPTIONS',null,'','https://evil.example')).status,403);
 assert.equal((await call('POST','Bearer good',body,'https://evil.example')).status,403);
 assert.equal((await call('OPTIONS',null,'','https://pardis.example')).status,204);
 assert.equal(writes,0);
 assert.equal((await call('POST',null,body)).status,401);
 assert.equal((await call('GET','Bearer good',body)).status,405);
 assert.equal((await call('POST','Bearer good','{}')).status,400);
 assert.equal((await call('POST','Bearer good','{bad-json')).status,400);
 assert.equal((await call('POST','Bearer expired-code',body)).status,403);
 assert.equal((await call('POST','Bearer bad',body)).status,403);
 assert.equal(writes,0);
 const ok=await call('POST','Bearer good',body);
 assert.equal(ok.status,200);assert.equal(ok.body.ok,true);assert.equal(writes,2);
 const conflict=await call('POST','Bearer good',JSON.stringify({firstId:ids[0],secondId:ids[1],propertyId:'unit_87654321'}));
 assert.equal(conflict.status,409);
 assert.equal(verified,4);
 console.log('Admin property link HTTP API tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
