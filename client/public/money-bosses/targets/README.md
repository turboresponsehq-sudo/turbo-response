# Money Bosses — Atlanta Archives scanner targets

The three JPEGs are installed in this branch, extracted without changing their image bytes from the retained Money Bosses v4 preview. They were visually cross-checked with the manufacturer artwork package and founder's latest garment/name assignments:
- rod-tracy.jpg — burgundy / Rod & Tracy / Herndon Homes
- tony-tripp.jpg — dark green / Tony Tripp
- cal-pack.jpg — navy / Cal Pack

The official wordmark is also bundled, matching the supplied official arched PNG byte-for-byte. Historical name spellings follow the founder's current instructions, not older preview copy.

## Offline QA (2026-12-10)
Using native OpenCV ORB (not the browser build), with three reference sizes (350/550/850), full frame and centered 70%/50% crops, 1500 features, ratio .72, distance <72, minimum 20 matches, runner-up margin >=6 and ratio >=1.35:
- Reference sanity checks: 3/3 correct.
- Four real burgundy full-body photos: 4/4 correct.
- Six real navy outfit photos: 3/6 correct; 3 safely rejected. No incorrect archive matches in these ten samples.
- Three non-target controls (official wordmark, garment QR graphic, unrelated archive photo): 3/3 rejected.
- No physical green garment photo in the test set.
- This is not a browser test. Camera permission, two consecutive frames, device performance, actual garment distance and lighting remain unverified.
- The digital QR-only reference decoded to https://turboresponsehq.ai/atlanta-archives; printed cuff QR still requires real-device confirmation.

## Release gate
- Build/typecheck and preview the scanner on an isolated review deployment. Check live browser memory and responsiveness.
- Test each physical garment in varied lighting, distances and angles using iPhone Safari and Android Chrome. Fill the guide with the artwork. No wrong-story unlocks; stop camera on recognition, manual selection, or navigation.
- Test permission denial, unavailable target/engine and manual archive browsing.
- Complete approved historical content and media before calling this a finished archive.
- Install and test Shopify Culture Club signup in coordination with Manus. Do not point customers at a password-protected signup page. Keep the printed QR URL unchanged.
- Verify privacy/consent, membership eligibility and credential issuance before presenting a live membership card. No paid vision API.
- Do not merge/deploy until release gates pass. No other Turbo Response routes or production services should change.
