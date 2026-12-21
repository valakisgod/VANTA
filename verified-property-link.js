'use strict';
const { normalizedPropertyId, propertyMatch } = require('./property-match');

// A side-effect-free plan for an explicit, admin-reviewed property link.
// The caller must authenticate/authorize the administrator before persisting.
function planVerifiedPropertyLink(a, b, propertyId) {
  const id = normalizedPropertyId(propertyId);
  if (!id) return { ok:false, reason:'invalid-property-id' };
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return { ok:false, reason:'invalid-record' };
  }
  for (const record of [a, b]) {
    const current = normalizedPropertyId(record.propertyId);
    if (current && current !== id) return { ok:false, reason:'already-linked-to-other-property' };
  }
  // Existing shared IDs and conflicting phase/zone/block must be checked.
  const result = propertyMatch({...a, propertyId:id}, {...b, propertyId:id});
  if (!result.match) return { ok:false, reason:result.reason };
  // A shared identifier is not permission to override contradictory physical
  // attributes. Price and contact may change; unit layout must be reviewed.
  for (const field of ['floor','area','rooms','direction']) {
    if (a[field] != null && b[field] != null &&
        String(a[field]).trim() !== String(b[field]).trim()) {
      return { ok:false, reason:field+'-conflict' };
    }
  }
  if (!a.id || !b.id || String(a.id) === String(b.id)) {
    return { ok:false, reason:'distinct-record-ids-required' };
  }
  return {
    ok:true,
    propertyId:id,
    recordIds:[String(a.id),String(b.id)],
    // No implicit persistence: only the verified ID may be written by a
    // separate authorized workflow. Other listing fields remain unchanged.
    patch:{propertyId:id},
  };
}
module.exports = { planVerifiedPropertyLink };
