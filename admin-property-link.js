'use strict';
const { planVerifiedPropertyLink } = require('./verified-property-link');

// Server-side only. Caller must verify the Firebase admin ID token; a browser
// must never receive Admin SDK credentials. No public endpoint is exposed.
async function linkPropertyPublications(db, { adminAuthorized, firstId, secondId, propertyId }) {
  if (adminAuthorized !== true) throw new Error('admin-authorization-required');
  const validDocId = id => typeof id === 'string' && /^(bale|operator)_[a-zA-Z0-9_-]{1,180}$/.test(id);
  if (!validDocId(firstId) || !validDocId(secondId) || firstId === secondId) {
    throw new Error('invalid-publication-ids');
  }
  const col = db.collection('listing_publications');
  return db.runTransaction(async tx => {
    const firstRef = col.doc(firstId), secondRef = col.doc(secondId);
    const [first, second] = await Promise.all([tx.get(firstRef), tx.get(secondRef)]);
    if (!first.exists || !second.exists) throw new Error('publication-not-found');
    const a = { ...first.data(), id:firstId };
    const b = { ...second.data(), id:secondId };
    const plan = planVerifiedPropertyLink(a,b,propertyId);
    if (!plan.ok) throw new Error(plan.reason);
    // Verify that the event's source matches the trusted document namespace.
    if (!((firstId.startsWith('bale_') && a.source === 'bale') ||
          (firstId.startsWith('operator_') && a.source === 'whatsapp')) ||
        !((secondId.startsWith('bale_') && b.source === 'bale') ||
          (secondId.startsWith('operator_') && b.source === 'whatsapp'))) {
      throw new Error('source-id-mismatch');
    }
    tx.update(firstRef,plan.patch);
    tx.update(secondRef,plan.patch);
    return { propertyId:plan.propertyId, publicationIds:plan.recordIds };
  });
}
module.exports = { linkPropertyPublications };
