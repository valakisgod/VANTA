'use strict';
const { linkPropertyPublicationsWithToken } = require('./admin-property-link-auth');

async function handleAdminPropertyLink(req, res, {db, auth, allowedOrigins = []}) {
  // Explicit origin allowlist: never reflect an arbitrary browser Origin.
  const origin=typeof req.headers.origin==='string' ? req.headers.origin : '';
  const allowed=Array.isArray(allowedOrigins) && allowedOrigins.includes(origin);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'};
  if(allowed) {
    headers['Access-Control-Allow-Origin']=origin;
    headers['Access-Control-Allow-Methods']='POST, OPTIONS';
    headers['Access-Control-Allow-Headers']='Authorization, Content-Type';
  }
  const reply=(status,body)=>{
    res.writeHead(status,headers);
    res.end(JSON.stringify(body));
  };
  if(origin && !allowed) return reply(403,{ok:false,error:'origin-not-allowed'});
  if(req.method==='OPTIONS') return reply(204,{});
  if (req.method !== 'POST') return reply(405,{ok:false,error:'method-not-allowed'});
  const header=req.headers.authorization;
  if (typeof header !== 'string' || !/^Bearer [^\s]+$/.test(header)) {
    return reply(401,{ok:false,error:'authentication-required'});
  }
  const length=Number(req.headers['content-length'] || 0);
  if (!Number.isFinite(length) || length>4096) return reply(413,{ok:false,error:'payload-too-large'});
  let raw='';
  try {
    for await (const chunk of req) {
      raw+=chunk.toString();
      if (Buffer.byteLength(raw,'utf8')>4096) return reply(413,{ok:false,error:'payload-too-large'});
    }
    let body;
    try { body=JSON.parse(raw); }
    catch (_) { return reply(400,{ok:false,error:'invalid-json'}); }
    if (!body || Array.isArray(body) || typeof body!=='object' ||
        Object.keys(body).sort().join(',')!=='firstId,propertyId,secondId' ||
        ![body.firstId,body.secondId,body.propertyId].every(v=>typeof v==='string')) {
      return reply(400,{ok:false,error:'invalid-request'});
    }
    const result=await linkPropertyPublicationsWithToken({
      db,auth,idToken:header.slice(7),
      firstId:body.firstId,secondId:body.secondId,propertyId:body.propertyId,
    });
    return reply(200,{ok:true,...result});
  } catch (e) {
    // No internal data or Firebase error messages are returned to clients.
    const msg=String(e && e.message);
    const authCode=String(e && e.code || '');
    const unauthorized=msg==='admin-authentication-required'||msg==='admin-authorization-required'||
      authCode.startsWith('auth/id-token-')||authCode==='auth/argument-error'||
      msg.startsWith('Firebase ID token')||msg.startsWith('Decoding Firebase ID token');
    const invalid=msg==='invalid-publication-ids'||msg==='invalid-property-id'||
      msg==='distinct-record-ids-required';
    const conflict=msg==='already-linked-to-other-property'||msg==='different-property-id'||
      msg.endsWith('-conflict');
    return reply(unauthorized?403:invalid?400:conflict?409:500,{
      ok:false,error:unauthorized?'forbidden':invalid?'invalid-request':conflict?'conflict':'operation-failed',
    });
  }
}
module.exports={handleAdminPropertyLink};
