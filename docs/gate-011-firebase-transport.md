# Gate 011 — Firebase transport

The Operator receiver is an isolated Firebase HTTPS Function named `operatorLead`.
It writes only to `operator_listings`; existing Bale ingestion and `bale_listings` are unchanged.

## Deployment safety
No Firebase project id is committed. Select the intended Firebase project interactively with Firebase CLI.
The bridge credential is a Firebase Functions secret named `OPERATOR_BRIDGE_KEY`; never place its value in GitHub.

Region: `europe-west1`.
After deployment, copy the exact HTTPS function URL printed by Firebase into the Android Gate 011 URL field.
The Android client currently appends `/api/operator/v1/leads`, which was designed for the earlier Node receiver. Before the Firebase end-to-end test, update the Android transport to call the Function URL directly.

Do not test Send until that Android URL behavior is updated.
