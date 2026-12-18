'use strict';
const {onRequest}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const admin=require('firebase-admin');
const crypto=require('crypto');
admin.initializeApp();
const db=admin.firestore();
const BRIDGE_KEY=defineSecret('OPERATOR_BRIDGE_KEY');
const SCHEMA='pardis.operator.lead.v1';
const DIRECTIONS=new Set(['north','south','east','west','north_east','north_west','south_east','south_west',null]);

function validInt(v,min,max,nullable=false){
 if(nullable&&(v===null||v===undefined))return true;
 return Number.isInteger(v)&&v>=min&&v<=max;
}
function validate(b){
 if(!b||typeof b!=='object'||Array.isArray(b))return 'body';
 if(b.schema!==SCHEMA)return 'schema';
 if(b.source!=='whatsapp_accessibility')return 'source';
 if(b.phase!==11)return 'phase';
 if(!validInt(b.zone,1,5))return 'zone';
 if(!validInt(b.block,1,999))return 'block';
 if(!validInt(b.area,20,500))return 'area';
 if(!validInt(b.rooms,0,10,true))return 'rooms';
 if(!validInt(b.floor,-5,100,true))return 'floor';
 if(!validInt(b.price,1,1000000,true))return 'price';
 if(!DIRECTIONS.has(b.direction??null))return 'direction';
 if(!/^09\d{9}$/.test(b.phone||''))return 'phone';
 if(!/^[a-f0-9]{64}$/i.test(b.fingerprint||''))return 'fingerprint';
 if(!Number.isSafeInteger(b.capturedAt)||b.capturedAt<=0)return 'capturedAt';
 return null;
}
function safeEqual(a,b){
 const aa=Buffer.from(String(a||'')),bb=Buffer.from(String(b||''));
 return aa.length===bb.length&&aa.length>0&&crypto.timingSafeEqual(aa,bb);
}
exports.operatorLead=onRequest({region:'europe-west1',secrets:[BRIDGE_KEY],cors:false},async(req,res)=>{
 if(req.method!=='POST')return res.status(405).json({ok:false,error:'method'});
 if(!safeEqual(req.get('x-operator-key'),BRIDGE_KEY.value()))return res.status(401).json({ok:false,error:'unauthorized'});
 const error=validate(req.body);if(error)return res.status(400).json({ok:false,error});
 const b=req.body,ref=db.collection('operator_listings').doc(b.fingerprint.toLowerCase());
 try{
  await ref.create({schema:SCHEMA,source:b.source,phase:11,zone:b.zone,block:b.block,area:b.area,rooms:b.rooms??null,floor:b.floor??null,direction:b.direction??null,price:b.price??null,phone:b.phone,fingerprint:b.fingerprint.toLowerCase(),capturedAt:b.capturedAt,createdAt:admin.firestore.FieldValue.serverTimestamp()});
  return res.status(201).json({ok:true,created:true,id:ref.id});
 }catch(e){
  if(e.code===6||e.code==='already-exists')return res.status(200).json({ok:true,created:false,id:ref.id});
  console.error('operatorLead',e);return res.status(500).json({ok:false,error:'server'});
 }
});
