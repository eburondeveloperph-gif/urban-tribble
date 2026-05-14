# Document Artifacts Upgrade

This build adds the `create_document_artifact` function tool and real one-tap document commands for contracts, invoices, NDAs, and proposals.

Generated documents render in the full-screen task stage as a live HTML document preview. The result screen includes actions for PDF print/save, Word download, HTML download, CSV download, PPT-style download, copy, mailto share, and Gmail send support.

The assistant persona is instructed not to reveal the implementation pipeline. It should speak like a human aide: acknowledge the task, say the finished document is ready, and point to the visible result/actions.

Gmail attachment sending is available through the `gmail` function with `action: send_document` after Google OAuth is connected. It attaches the latest or specified local document artifact in Word/HTML/CSV/PPT format.
