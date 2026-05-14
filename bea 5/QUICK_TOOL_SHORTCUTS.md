# One-tap function tool shortcuts

The shortcut rail below the header now contains only real function-tool-backed commands. Each chip sends a complete command prompt with sample arguments so the model can call the tool immediately without asking the user for more details first.

Included shortcuts:

- Belgian signature advisor: `belgium_signature_advisor`
- Belgian company lookup: `belgium_company_lookup`
- Belgian VAT helper: `belgium_vat_check`
- Belgian Peppol readiness: `belgium_peppol_readiness`
- Google Tasks create task: `tasks` with `action=create`
- Google Tasks list tasks: `tasks` with `action=list`
- Google Calendar list: `calendar` with `action=list`
- Google Drive search: `drive` with `action=search`
- Gmail search: `gmail` with `action=search`
- Google Sheets list: `sheets` with `action=list`
- Google Slides list: `slides` with `action=list`
- Browser location: `geolocation` with `action=get_current_location`

Notes:

- Belgium business tools do not need OAuth or document uploads.
- Google workspace tools require the user to be connected and authenticated with Google OAuth.
- Location requires browser geolocation permission.
- Removed the previous mock/general chips such as Content, Image, Ride, Call, Profile, and Settings from this rail because they were not backed by actual function tools.
