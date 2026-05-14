# Belgium live tools and layout fixes

## What changed

- Belgium VAT checks now call the app backend, which uses the live European Commission VIES public validation service when deployed.
- Belgium company lookup now uses enterprise/VAT number live validation through VIES and returns company name/address where the public service provides it.
- Belgium Peppol readiness can run a public Peppol Directory lookup when a Belgian enterprise number is provided.
- One-tap sample commands now use enterprise/VAT numbers so the tools can execute immediately instead of only preparing links.
- Shortcut rail side shading was rebuilt with balanced left/right gradients.
- Bottom mic/video/share/input dock now uses the same left/right frame spacing as the header/main shell instead of spanning the full width.

## Notes

These tools require the `/api/belgium` backend route to be deployed for live public lookups. If the frontend is opened directly from the file system without the backend, the tools return a clear backend-unavailable result instead of pretending to have checked live data.
