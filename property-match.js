'use strict';

// Cross-source publication matching is deliberately opt-in.
// Similar listing attributes (even phone + block + price) are not a property ID.
function normalizedPropertyId(value) {
  if (typeof value !== 'string') return null;
  const id = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{7,127}$/.test(id) ? id : null;
}

function propertyMatch(a, b) {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return { match: false, reason: 'invalid' };
  }
  // An explicit shared stable property identifier is the only safe automatic
  // cross-source join. Fingerprints and message IDs identify observations.
  const aId = normalizedPropertyId(a.propertyId);
  const bId = normalizedPropertyId(b.propertyId);
  if (!aId || !bId) return { match: false, reason: 'missing-property-id' };
  if (aId !== bId) return { match: false, reason: 'different-property-id' };
  if (a.phase != null && b.phase != null && Number(a.phase) !== Number(b.phase)) {
    return { match: false, reason: 'phase-conflict' };
  }
  for (const field of ['zone', 'block']) {
    if (a[field] != null && b[field] != null && String(a[field]) !== String(b[field])) {
      return { match: false, reason: field + '-conflict' };
    }
  }
  return { match: true, reason: 'shared-property-id' };
}

module.exports = { normalizedPropertyId, propertyMatch };
