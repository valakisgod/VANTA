'use strict';
const assert=require('assert').strict;
const {planVerifiedPropertyLink}=require('./verified-property-link');
const a={id:'bale_1',phase:11,zone:1,block:23,price:3000};
const b={id:'operator_2',phase:11,zone:1,block:23,price:3200};
const id='unit_12345678';
const good=planVerifiedPropertyLink(a,b,id);
assert.equal(good.ok,true);
assert.equal(good.propertyId,id);
assert.deepEqual(good.patch,{propertyId:id});
assert.equal(planVerifiedPropertyLink(a,{...b,zone:2},id).reason,'zone-conflict');
assert.equal(planVerifiedPropertyLink(a,{...b,block:24},id).reason,'block-conflict');
assert.equal(planVerifiedPropertyLink(a,{...b,phase:10},id).reason,'phase-conflict');
for (const [field,first,second] of [
  ['floor',2,3],['area',85,90],['rooms',2,3],['direction','north','south']
]) {
  assert.equal(planVerifiedPropertyLink({...a,[field]:first},{...b,[field]:second},id).reason,field+'-conflict');
}
assert.equal(planVerifiedPropertyLink({...a,phone:'09120000000'},{...b,phone:'09121111111'},id).ok,true);
assert.equal(planVerifiedPropertyLink({...a,price:3000},{...b,price:3200},id).ok,true);

assert.equal(planVerifiedPropertyLink({...a,propertyId:'unit_87654321'},b,id).reason,'already-linked-to-other-property');
assert.equal(planVerifiedPropertyLink(a,b,'bad').reason,'invalid-property-id');
assert.equal(planVerifiedPropertyLink(a,{...b,id:a.id},id).reason,'distinct-record-ids-required');
assert.equal(a.propertyId,undefined,'never mutate inputs');
assert.equal(b.propertyId,undefined,'never mutate inputs');
console.log('Verified property link plan tests passed');
