'use strict';

const SCHEMA = 'pardis.operator.lead.v1';
const DIRECTIONS = new Set(['north','south','east','west','north_east','north_west','south_east','south_west',null]);

function intOrNull(v) {
  if (v === null || v === undefined) return null;
  return Number.isInteger(v) ? v : NaN;
}

function validateOperatorLead(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok:false, error:'body' };
  if (body.schema !== SCHEMA) return { ok:false, error:'schema' };
  if (body.source !== 'whatsapp_accessibility') return { ok:false, error:'source' };
  if (body.phase !== 11) return { ok:false, error:'phase' };
  const zone=intOrNull(body.zone), block=intOrNull(body.block), area=intOrNull(body.area);
  if (!(zone >= 1 && zone <= 5)) return { ok:false, error:'zone' };
  if (!(block >= 1 && block <= 999)) return { ok:false, error:'block' };
  if (!(area >= 20 && area <= 500)) return { ok:false, error:'area' };
  const rooms=intOrNull(body.rooms), floor=intOrNull(body.floor), price=intOrNull(body.price);
  if (Number.isNaN(rooms) || (rooms !== null && (rooms < 0 || rooms > 10))) return { ok:false, error:'rooms' };
  if (Number.isNaN(floor) || (floor !== null && (floor < -5 || floor > 100))) return { ok:false, error:'floor' };
  if (Number.isNaN(price) || (price !== null && (price < 1 || price > 1000000))) return { ok:false, error:'price' };
  if (!DIRECTIONS.has(body.direction ?? null)) return { ok:false, error:'direction' };
  if (!/^09\d{9}$/.test(body.phone || '')) return { ok:false, error:'phone' };
  if (!/^[a-f0-9]{64}$/i.test(body.fingerprint || '')) return { ok:false, error:'fingerprint' };
  if (!Number.isSafeInteger(body.capturedAt) || body.capturedAt <= 0) return { ok:false, error:'capturedAt' };
  return { ok:true, value:{schema:SCHEMA,source:body.source,phase:11,zone,block,area,rooms,floor,direction:body.direction??null,price,phone:body.phone,fingerprint:body.fingerprint.toLowerCase(),capturedAt:body.capturedAt} };
}

async function saveOperatorLead(db, admin, lead) {
  const ref = db.collection('operator_listings').doc(lead.fingerprint);
  const eventRef = db.collection('listing_publications').doc('operator_' + lead.fingerprint);
  // One fingerprint is one observation in the v1 bridge contract.
  // Both documents are committed atomically, and retries cannot add events.
  return db.runTransaction(async tx => {
    const [existing, event] = await Promise.all([tx.get(ref), tx.get(eventRef)]);
    if (!existing.exists) {
      tx.create(ref, { ...lead, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    }
    if (!event.exists) {
      tx.create(eventRef, {
        originalId: 'operator_' + lead.fingerprint,
        identityKey: lead.fingerprint,
        source: 'whatsapp',
        fingerprint: lead.fingerprint,
        createdAt: new Date(lead.capturedAt).toISOString(),
        uploadCount: 1,
        zone: lead.zone, block: lead.block, floor: lead.floor,
        area: lead.area, rooms: lead.rooms, direction: lead.direction,
        price: lead.price, phone: lead.phone,
      });
    }
    return { created: !existing.exists, id: ref.id };
  });
}

module.exports={SCHEMA,validateOperatorLead,saveOperatorLead};
