# Money Bosses: manual membership pilot
Status: prepared SQL and test script, not deployed or executed. No card issued.
Store: Money Bosses only (Shopify shop GID 79479046218; 56ih-x3di79-jx.myshopify.com). The live storefront and scanner remain on Shopify.
## Owner flow
1. Customer opts into Culture Club in the existing Shopify form. Interest is not membership or identity verification.
2. Sync Shopify customer identity and consent into the isolated money_bosses.customers table. Use shop ID and customer GID, never email as membership key. Do not activate marketing.
3. Sync permitted CRM fields via a server-side HubSpot worker using a durable queue and email deduplication; preserve other brands' existing contact properties and do not overwrite consent or names. Existing HubSpot lead_source options lack Money Bosses, so obtain approval for dedicated brand/source properties before assigning them. The worker is not implemented by this migration.
4. Owner reviews one customer and validates identity using an authenticated Shopify customer session or an explicitly documented owner-controlled test. Neither a typed email nor a public member number is proof of identity.
5. Authenticated owner-only admin API invokes issue_one for that exact customer. It returns the existing UUID on repeat approval; a second person receives a different UUID. SQL role is restricted; p_admin_id must come from server-side verified admin session, never a browser-supplied value. No public routes currently exist.
6. Private customer card page verifies the session's exact Shopify customer GID before selecting its record; returns only that record. Reuse approved Premium Member artwork, no visible number required. Display name and photo are optional and consent-controlled. No public lookup by UUID/number, no wallet passes, no automatic cards or points.
## Prior work
Earlier feature/money-bosses-command-center contains a development-only public.mb_memberships prototype and approved premium card reference. Do not deploy the entire earlier branch or overwrite archive/scanner workflows. Reconcile the prototype with this isolated schema before implementing the private owner interface; use this schema as the proposed single membership source of truth, not a second live registry.
## Release gate
Dedicated Shopify read authorization and protected customer-data access; staging DB and rollback-only SQL test; authenticated admin and customer authorization; CRM worker including retry and unsubscribe propagation; two separate test identities, repeated issue and revoked member checks; confirm no cross-account card exposure. No production database writes, paid service, customer emails, points, or wallet setup in this change.
