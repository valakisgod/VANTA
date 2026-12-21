'use strict';
const { linkPropertyPublicationsWithToken } = require('./admin-property-link-auth');

async function handleAdminPropertyLink(req, res, {db, auth}) {
  const reply=(status,body)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(body));
  };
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
    const body=JSON.parse(raw);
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
    const unauthorized=msg==='admin-authentication-required'||msg==='admin-authorization-required'||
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
