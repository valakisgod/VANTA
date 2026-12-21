'use strict';
const assert=require('assert').strict;
const {linkPropertyPublications}=require('./admin-property-link');
const id1='bale_-100_10_0',id2='operator_abcdef123456';
const base={phase:11,zone:1,block:23,price:3000};
const docs={
 [id1]:{...base,source:'bale'},
 [id2]:{...base,source:'whatsapp',price:3200},
};
function fakeDb(data){
  return {
    collection:()=>({doc:id=>({id})}),
    runTransaction:async fn=>{
      const changes=[];
      const tx={
        get:async ref=>({exists:!!data[ref.id],data:()=>({...data[ref.id]})}),
        update:(ref,patch)=>changes.push([ref.id,patch]),
      };
      const result=await fn(tx);
      for(const [id,patch] of changes) Object.assign(data[id],patch);
      return result;
    },
  };
}
(async()=>{
  const data=structuredClone(docs);
  await assert.rejects(linkPropertyPublications(fakeDb(data),{firstId:id1,secondId:id2,propertyId:'unit_12345678'}),/admin-authorization-required/);
  assert.equal(data[id1].propertyId,undefined);
  const input={adminAuthorized:true,firstId:id1,secondId:id2,propertyId:'unit_12345678'};
  const r=await linkPropertyPublications(fakeDb(data),input);
  assert.equal(r.propertyId,'unit_12345678');
  assert.equal(data[id1].propertyId,data[id2].propertyId);
  await assert.rejects(linkPropertyPublications(fakeDb(data),{...input,propertyId:'unit_87654321'}),/already-linked-to-other-property/);
  const conflict=structuredClone(docs);conflict[id2].zone=2;
  await assert.rejects(linkPropertyPublications(fakeDb(conflict),input),/zone-conflict/);
  assert.equal(conflict[id1].propertyId,undefined);
  const missing=structuredClone(docs);delete missing[id2];
  await assert.rejects(linkPropertyPublications(fakeDb(missing),input),/publication-not-found/);
  const forged=structuredClone(docs);forged[id1].source='whatsapp';
  await assert.rejects(linkPropertyPublications(fakeDb(forged),input),/source-id-mismatch/);
  await assert.rejects(linkPropertyPublications(fakeDb(data),{...input,firstId:id2,secondId:id2}),/invalid-publication-ids/);
  console.log('Atomic admin property link tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
