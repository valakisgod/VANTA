'use strict';
const { propertyMatch } = require('./property-match');

// Evidence for a human review, never a property identifier.
// No automatic merges, counts, or writes are performed here.
function reviewPropertyCandidate(a, b) {
  const verified = propertyMatch(a, b);
  if (verified.match) return { status:'verified', reasons:['shared-property-id'] };
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return { status:'insufficient', reasons:['invalid-record'] };
  }
  if (verified.reason === 'different-property-id') return { status:'conflict', reasons:['different-property-id'] };
  const reasons = [];
  for (const field of ['phase','zone','block','floor','area','rooms','direction']) {
    if (a[field] != null && b[field] != null && String(a[field]) !== String(b[field])) {
      return { status:'conflict', reasons:[field + '-conflict'] };
    }
  }
  for (const field of ['zone','block','floor','area','rooms']) {
    if (a[field] == null || b[field] == null) {
      return { status:'insufficient', reasons:[field + '-missing'] };
    }
  }
  reasons.push('matching-location-and-layout');
  if (a.phone != null && b.phone != null && String(a.phone) === String(b.phone)) {
    reasons.push('same-contact-not-proof');
  }
  if (a.price != null && b.price != null && String(a.price) !== String(b.price)) {
    reasons.push('price-changed');
  }
  return { status:'review', reasons };
}
module.exports = { reviewPropertyCandidate };
