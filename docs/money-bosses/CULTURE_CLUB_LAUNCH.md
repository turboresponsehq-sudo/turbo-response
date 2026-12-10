# Money Bosses Culture Club — launch handoff

## Implemented in this branch
The standalone Shopify Liquid section at shopify/sections/money-bosses-culture-club.liquid uses Shopify's native customer email form and tags new interest signups with newsletter, culture-club-interest and atlanta-archives. It does not issue a credential, make a paid membership claim, or call a paid AI API. It is a storefront handoff, not installed in Shopify yet.

## Storefront owner (Manus)
Copy the section into the Money Bosses theme's sections directory and add it once to the homepage. Create a Culture Club page or reuse the homepage section anchor #culture-club after checking navigation behavior. Test the form on the draft/password-protected storefront using an owner-approved test address. Verify the customer record, consent and tags in Shopify, including duplicate signups, errors, and unsubscribe behavior. Configure the privacy policy and email sender before opening signup to the public. Do not publish without owner approval. The existing garment QR route must not point at a locked store.

## Member lifecycle
1. Visitor explores archive content without an email gate.
2. Visitor explicitly signs up for emails in Shopify; interest is not verified premium membership.
3. Invite the initial ten founding members as specified by the roadmap. Owner must confirm eligibility rules, including whether a qualifying purchase is required or invitation alone is sufficient for any founding tier.
4. Verify identity and eligibility server-side before issuance; approved standard and personalized card options use the same membership identity.
5. Use the existing credential design: opaque nonsequential cryptographically random token, protected token hash at rest, minimal verification response, revocation/replacement, authorization, rate limits, and audit records. No PII in QR payloads. Garment QR remains separate.
6. Google Wallet remains disabled until issuer onboarding, service account, signing and production publishing requirements are met. Personal photo upload remains off until consent, private storage, access controls and deletion are implemented.
7. Track consented signups and verified members separately; no points or benefits balance is created until the owner approves the rules and a real ledger exists.

## Existing sources
- Membership Vision & Launch Roadmap: https://docs.google.com/document/d/112b_IRSULr7Y82WVmlU-Ef8t1MOnK1QfiEUFr0iVze0/edit
- Card source assets and implementation specifications: https://drive.google.com/drive/folders/1PxnDm8CzPCw-THRQlT4e4qH22YtupXaz
- Earlier membership development repository as named in the implementation reference: https://github.com/turboresponsehq-sudo/money-bosses (currently not accessible through this connector; do not recreate or overwrite it).
- Shopify native customer email form: https://shopify.dev/docs/storefronts/themes/customer-engagement/email-consent

## Release status
Draft only. No Shopify theme changes or customer writes performed. No membership credentials or wallet passes issued. The scanner branch still needs exact artwork, real-device tests, build and review before deployment.
