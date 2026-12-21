'use strict';
const { linkPropertyPublications } = require('./admin-property-link');

// Trusted server-side entry point. The caller supplies a Firebase ID token,
// never an email or a caller-controlled authorization boolean.
const ADMIN_EMAILS = new Set(['valakisgod@gmail.com', 'khashayarkeshwary@gmail.com']);
async function linkPropertyPublicationsWithToken({ db, auth, idToken, firstId, secondId, propertyId }) {
  if (!auth || typeof auth.verifyIdToken !== 'function' ||
      typeof idToken !== 'string' || !idToken.trim()) {
    throw new Error('admin-authentication-required');
  }
  // Firebase Admin verifies signature, issuer, audience and expiry.
  const claims = await auth.verifyIdToken(idToken, true);
  if (!claims || claims.email_verified !== true ||
      typeof claims.email !== 'string' ||
      !ADMIN_EMAILS.has(claims.email.toLowerCase())) {
    throw new Error('admin-authorization-required');
  }
  return linkPropertyPublications(db, {
    adminAuthorized:true, firstId, secondId, propertyId,
  });
}
module.exports = { linkPropertyPublicationsWithToken };
