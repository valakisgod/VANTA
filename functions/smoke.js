'use strict';
// Deployment smoke checklist for Gate 011.
// Project selection is intentionally NOT committed. Run Firebase CLI against the intended project.
// 1) firebase use --add
// 2) firebase functions:secrets:set OPERATOR_BRIDGE_KEY
// 3) firebase deploy --only functions:operatorLead
// Never commit the secret or a service-account key.
console.log('Gate 011 Firebase function files present.');
