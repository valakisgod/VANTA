'use strict';
const assert=require('assert');
const {validateOperatorLead,saveOperatorLead}=require('./operator-receiver');
const base={schema:'pardis.operator.lead.v1',source:'whatsapp_accessibility',phase:11,zone:2,block:15,area:87,rooms:2,floor:null,direction:'north',price:3200,phone:'09121234567',fingerprint:'a'.repeat(64),capturedAt:1790000000000};
assert(validateOperatorLead(base).ok);
for (const [k,v] of [['phase',3],['zone',6],['area',0],['phone','912'],['fingerprint','x'],['capturedAt','bad']]) assert(!validateOperatorLead({...base,[k]:v}).ok,k);
assert(validateOperatorLead({...base,rooms:null,direction:null,price:null}).ok);
console.log('operator receiver tests OK');

(async () => {
  const store = new Map();
  const doc = (path) => ({ id: path.split('/').pop(), path });
  const db = {
    collection: (name) => ({ doc: (id) => doc(name + '/' + id) }),
    runTransaction: async (fn) => {
      const writes = [];
      const tx = {
        get: async (ref) => ({ exists: store.has(ref.path) }),
        create: (ref, data) => writes.push([ref.path, data]),
      };
      const result = await fn(tx);
      for (const [path, data] of writes) {
        if (store.has(path)) throw Error('duplicate create');
        store.set(path, data);
      }
      return result;
    },
  };
  const admin = { firestore: { FieldValue: { serverTimestamp: () => 'server-time' } } };
  const first = await saveOperatorLead(db, admin, base);
  assert(first.created && store.size === 2);
  assert(store.get('listing_publications/operator_' + base.fingerprint).uploadCount === 1);
  const retry = await saveOperatorLead(db, admin, base);
  assert(!retry.created && store.size === 2, 'retry must not create another event');
  store.delete('listing_publications/operator_' + base.fingerprint);
  const backfill = await saveOperatorLead(db, admin, base);
  assert(!backfill.created && store.size === 2, 'existing lead should backfill missing event');
  console.log('operator publication event tests OK');
})().catch(err => { console.error(err); process.exitCode = 1; });
