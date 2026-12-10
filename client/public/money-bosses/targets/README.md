# Money Bosses — Atlanta Archives scanner targets

Use the exact original, approved artwork sent to the garment manufacturer. Do not use the other Story of Atlanta gallery portraits or AI-restyled photos.

Place three real JPEG files in this directory before release:
- rod-tracy.jpg — burgundy / Rod & Tracy / Herndon Homes
- tony-tripp.jpg — dark green / Tony Tripp
- cal-pack.jpg — navy / Cal Pack

The scanner disables camera recognition unless all three targets successfully load and generate descriptors. Visitors can browse the three tribute entries manually in the meantime. No image upload is required from a customer. No paid vision API is used.

## Release gate
- Verify each image against the actual printed chest artwork and the owner's approved naming.
- Run the existing client typecheck and build. Review mobile layout and camera permissions on current iPhone Safari and Android Chrome.
- Test each real garment in multiple lighting conditions, at varied distance and angle, with wrinkles, partial visibility, and unrelated photos. Confirm no incorrect story unlocks and camera shuts off on recognition, manual selection and navigation.
- Test rejected camera permissions, unavailable engine/target files, and the manual archive path.
- Add approved historical content and media. Do not invent biography or imply verification.
- Integrate consent-based Culture Club registration through the verified membership backend; do not mark an email as enrolled or issue a member card before successful backend confirmation.
- Preserve the printed QR URL /atlanta-archives. Do not redirect it to a password-protected Shopify page or change other Turbo Response routes.
- Coordinate with the Shopify implementer; no Shopify theme changes are part of this branch.
- Do not merge/deploy until release checks pass.
