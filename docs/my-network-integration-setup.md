# My Network — staged integration setup

This branch is not a production deployment. Do not merge or deploy before the owner approves and the checks below pass.

## Screenshot capture
- Set NETWORK_CAPTURE_ENABLED=true only after approval of the image-processing provider and API costs.
- Configure OPENAI_API_KEY using the deployment secret store. NETWORK_CAPTURE_MODEL is optional (default gpt-4.1-mini).
- The authenticated add-contact screen sends a user-selected image to the extraction endpoint. The server bounds input, strips metadata, calls OpenAI, and returns a draft for human review. It does not create a contact.
- The normal authenticated contact POST performs the save and existing duplicate checks. The image is not stored by this feature.
- With feature disabled, manual entry, JSON and vCard imports remain available.

## Google Contacts
- Obtain a Google OAuth client and offline consent for the intended personal Google account, using the People API and https://www.googleapis.com/auth/contacts scope. Never paste refresh tokens in chat, commit them, or reuse unrelated credentials.
- In the isolated test environment, set NETWORK_GOOGLE_CLIENT_ID, NETWORK_GOOGLE_CLIENT_SECRET, NETWORK_GOOGLE_REFRESH_TOKEN as secrets. Set NETWORK_GOOGLE_SYNC_ENABLED=true only after confirming the account and approval to export newly created contact identity fields automatically.
- Existing saved contacts can be exported using the detail page button. New records are exported automatically when enabled. Exact matching phone/email prevents most duplicate creates; ambiguous or incomplete lookups fail closed. No existing Google contacts are overwritten. No notes, meeting locations, or follow-up information are exported. This is one-way create-only export, not bidirectional sync; edits are not propagated. Multi-process concurrency and external Google edits still require further reconciliation work before broader use.
- Local saves succeed even when Google export fails; check Google Contacts before retrying an unconfirmed write.

## Assistant writes
The existing authenticated admin API supports create and update; it requires a valid admin session. This branch does not grant ChatGPT access to it. For a future custom connector use a separately scoped OAuth identity restricted to network create/update/read, not a shared admin JWT or database credential. Require explicit user confirmation, stable contact identifiers, duplicate handling, audit logs, and revocation. No public anonymous write endpoint.

## Release checklist
1. Run pnpm check, pnpm test, and pnpm build against this branch.
2. Test signed-out, expired-session, and non-admin requests; verify no extraction or sync calls.
3. In an isolated database, test a synthetic screenshot, bad image, multiple contacts, review before saving, and duplicate phone/email. Verify provider failure and disabled mode.
4. Use a separate test Google account: create a synthetic contact, retry, verify already_exists, revoke permission and verify local save survives. Check no private notes are sent.
5. Test existing contact edits, follow-up queue and vCard export; confirm no regressions.
6. Obtain owner approval before production release or enabling paid/API features. Never use a real contact for a test without permission.
