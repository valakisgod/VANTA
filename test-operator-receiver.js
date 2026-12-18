'use strict';
const assert=require('assert');
const {validateOperatorLead}=require('./operator-receiver');
const base={schema:'pardis.operator.lead.v1',source:'whatsapp_accessibility',phase:11,zone:2,block:15,area:87,rooms:2,floor:null,direction:'north',price:3200,phone:'09121234567',fingerprint:'a'.repeat(64),capturedAt:1790000000000};
assert(validateOperatorLead(base).ok);
for (const [k,v] of [['phase',3],['zone',6],['area',0],['phone','912'],['fingerprint','x'],['capturedAt','bad']]) assert(!validateOperatorLead({...base,[k]:v}).ok,k);
assert(validateOperatorLead({...base,rooms:null,direction:null,price:null}).ok);
console.log('operator receiver tests OK');
