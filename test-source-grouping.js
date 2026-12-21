'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert').strict;
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const start = html.indexOf('function groupListings(list){');
assert(start >= 0);
const end = html.indexOf('\nfunction listingCardHtml(', start);
assert(end > start);
const source = html.slice(start, end);
const ctx = {
  Map,
  publicationHistory: [],
  dedupKey: l => [l.zone, l.block, l.floor, l.direction, l.price, l.phone].join('|'),
  buildGroup: docs => ({ count: docs.length, source: docs[0].source }),
  withPublicationHistory: group => group,
};
vm.createContext(ctx);
vm.runInContext(source, ctx);
const base = { zone:1, block:23, floor:2, direction:'north', price:3000, phone:'09121234567' };
const distinctSources = ctx.groupListings([{...base,source:'bale'},{...base,source:'operator'}]);
assert.equal(distinctSources.length, 2, 'similar Bale and WhatsApp ads must remain separate');
const repeatedBale = ctx.groupListings([{...base,source:'bale'},{...base,source:'bale'}]);
assert.equal(repeatedBale.length, 1, 'same-source legacy grouping preserved');
assert.equal(repeatedBale[0].count, 2);
console.log('Source-safe live grouping tests passed');
