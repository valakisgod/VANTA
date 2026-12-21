'use strict';
const admin = require('firebase-admin');
admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
const db=admin.firestore();
function key(d){
 const raw=String(d.raw||d.rawText||'').normalize('NFKC').replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=1776?1776:1632))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ').trim();
 return raw&&d.phone&&d.price!=null?JSON.stringify([d.zone,d.block,d.floor??null,d.direction??null,d.area??null,d.rooms??null,String(d.price),String(d.phone),raw]):null;
}
async function main(){
 const saved=new Set();
 for(const user of await db.doc('data/users').listCollections()){
  const snap=await user.doc('saved').get();
  if(!snap.exists)continue;
  const ids=snap.data().listingIds;
  if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'))throw Error('Invalid saved data');
  for(const id of ids)saved.add(id);
 }
 const day=86400000,offset=12600000,cutoff=Math.floor((Date.now()+offset)/day)*day-offset-3*day;
 const counts={savedIds:saved.size,protected:0,oldUnsaved:0,duplicateUnsaved:0,unknownDate:0,retained:0};
 const groups=new Map();
 for(const [col,prefix] of [['listings',''],['bale_listings','bale_'],['operator_listings','operator_']]){
  for(const doc of (await db.collection(col).get()).docs){
   const d=doc.data(), protectedId=saved.has(prefix+doc.id), t=d.createdAt;
   const ms=typeof t==='string'?Date.parse(t):typeof t==='number'?t:t?.toMillis?.();
   if(protectedId)counts.protected++;
   else if(!Number.isFinite(ms)){counts.unknownDate++;continue;}
   else if(ms<cutoff){counts.oldUnsaved++;continue;}
   const k=key(d);
   if(!k){if(!protectedId)counts.retained++;continue;}
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(protectedId);
  }
 }
 for(const g of groups.values()){
  const n=g.filter(x=>!x).length,keep=g.some(Boolean)?0:Math.min(1,n);
  counts.duplicateUnsaved+=n-keep;counts.retained+=keep;
 }
 console.log(JSON.stringify({mode:'read-only',cutoff:new Date(cutoff).toISOString(),...counts}));
}
main().catch(e=>{console.error('Audit failed:',e.code||e.name);process.exitCode=1;});
