'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert').strict;
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
function grab(name){
  const start = html.indexOf('async function ' + name + '(');
  assert(start >= 0, 'Missing ' + name);
  const brace = html.indexOf('{', start);
  let depth = 0;
  for(let i=brace;i<html.length;i++){
    if(html[i]==='{') depth++;
    else if(html[i]==='}' && --depth===0) return html.slice(start,i+1);
  }
  throw Error('Unclosed function: ' + name);
}
async function main(){
  const calls = [];
  let archiveAllowed = false;
  const listing = {id:'abc',zone:1,block:2,floor:3,direction:'north',price:100,phone:'0912',createdAt:'2026-01-01T00:00:00Z',uploadCount:3};
  const ctx = {
    console, Number, Date, String, Array, Math,
    db:{doc:path=>({set:async data=>{calls.push(['archive',path,data]);if(!archiveAllowed) throw Error('permission denied');},delete:async()=>{calls.push(['delete',path]);}})},
    canEdit:true,savedListingIds:new Set(),isExternalListingId:id=>String(id).startsWith('operator_'),
    dedupKey:l=>[l.zone,l.block,l.floor,l.direction,l.price,l.phone].join('|'),
  };
  vm.createContext(ctx);
  vm.runInContext(grab('archiveBeforeDelete')+'\n'+grab('archiveAndDeleteListing'),ctx);
  await ctx.archiveAndDeleteListing(listing);
  assert.equal(calls.filter(x=>x[0]==='delete').length,0,'Never delete if history write fails');
  archiveAllowed=true;calls.length=0;
  await ctx.archiveAndDeleteListing(listing);
  assert.equal(calls[0][1],'listing_publications/abc');
  assert.equal(calls[0][2].uploadCount,3);
  assert.equal(calls[1][1],'listings/abc');
  ctx.savedListingIds.add('abc');calls.length=0;
  await ctx.archiveAndDeleteListing(listing);
  assert.equal(calls.length,0,'Saved listings are protected');
  // Verify archived publication metadata adds to count without adding cards.
  const source = fs.readFileSync(__dirname + '/index.html', 'utf8');
  assert(source.includes('withPublicationHistory(buildGroup(docs), docs, lookup)'));
  assert(source.includes('if (index.liveIds.has(String(h.originalId))) return false;'));
  assert(source.includes("db.collection('listing_publications').onSnapshot"));
  assert(source.includes('const sameSource = groupSources.has(sourceOf(h))'), 'History must check source before matching');
  assert(source.includes('d.propertyId.trim().toLowerCase() === id'), 'Cross-source matching requires shared property ID');
  console.log('Publication history cleanup safety tests passed');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
