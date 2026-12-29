# EmailGuard Community dashboard QA

Tested on 29 December 2026 using Linux, Node 24.24.0 and headless Chromium.
Source baseline 48f015bcaa500b8ca95f47b1282f48012530babc. This is a local source build.

## Results

- npm test passed. Server self-test passed 88 of 88, including five new checks covering CID resolution, duplicate pixel references, two redirect formats, encoded subjects and offline diagnostics. Syntax, synthetic header and DNS fixtures, account isolation, mocked email codes, hosted access and community checks completed.
- Chromium at 1366×768, 768×1024 and 390×844 passed gallery checks. A synthetic message produced two unique images from three references and two tracking link candidates. Preview, zoom, fit, fullscreen toggle, download filename, navigation, close, Escape and image URL reopening were exercised. The test used a simulated successful external response. The backend rejected an HTTP URL and a loopback HTTPS URL. The browser made no requests to the sample tracking host.
- Dashboard, history, bulk verification, issues, AI Labs and scanner reported document widths matching each viewport. This does not rule out clipping in every nested component. The previews directory shows the dashboard after a synthetic scan.
- A separate desktop and phone workflow recorded 118 actions including repeated navigation, login, failed scan recovery, downloads, copy controls, AI modes, settings controls, diagnostic panels and logout. No uncaught page errors or unexpected HTTP errors were recorded by this workflow. It intentionally aborted one scan request per viewport, producing two expected network console errors before successful retries.

## Reproduction

Run npm test. For optional browser tests install Python Playwright and Chromium in a test environment, then run these separately from the project root.

    python -m pip install playwright
    python -m playwright install chromium
    python tests/gallery.py
    python tests/workspace-ui.py

The browser scripts use local ports 18862 and 18861, disposable users and synthetic inputs. CHROME may specify a local Chromium executable. The workspace test writes screenshots and an action log under qa. The test build used longer timeouts for slow environments where needed.

## Limits and operational changes

- API callers must explicitly pass confirmTrackingRequests=true with live=true for email URL, image and landing probes. Browser users can decline the prompt. Live domain checks can still contact DNS providers. Manual previews can trigger recorded opens.
- Raster previews cover supported base64 data and CID images. HTTPS previews require a supported response type. HTTP-only images, redirects, SVG, missing attachments, invalid data, blocked hosts and oversized remote images may remain unavailable.
- URL patterns provide indicators only. Real opens, clicks and unique recipients require authorized provider evidence. The admin Mailjet adapter was tested with fixtures only.
- No real provider credentials, live inboxes, customer tracking URLs, production PostgreSQL durability, Render deployment, native mobile devices, Firefox or Safari were tested. Not every button, input or integration was exercised. Provider setup, production security review, load testing and accessibility sign-off remain outstanding.

## Deployment

Deploy from main with Node 24. Run npm ci --ignore-scripts before npm run check when using PostgreSQL. The existing Render service uses npm run check and has no provisioned database at review time. Set EMAILGUARD_DATABASE_URL only after backing up and verifying the intended private PostgreSQL database. Reports and preferences use owner-scoped storage. Accounts use the existing admin configuration or local account store. Sessions, observations, API sync time and audit state are volatile. Export full reports before any restart. Rollback source is recovery/pre-gallery-48f015b. Code rollback cannot recover RAM.

Use Render secrets MJ_APIKEY_PUBLIC and MJ_APIKEY_PRIVATE for the standard Mailjet API host. Open Delivery > Mailjet integration as admin, then Test / reconnect. Refresh reads lifetime counters for this key or a numeric campaign ID. The optional timer only runs while the dialog and document are visible. Missing fields stay unavailable. No send endpoint is called. Disconnect pauses reads in the single server process until reconnect or restart.

Optional POST /api/mailjet/webhook requires PostgreSQL and HTTPS Basic authentication with user mailjet and a random MAILJET_HOOK_SECRET of 32 or more characters. Configure the callback separately in Mailjet. A receipt stores only a fingerprint, event type and receipt timestamp. Identical message, type, timestamp, URL and address combinations collapse, including legitimate repeats in the same second. Receipts do not establish human interaction. Verify with authorized provider test events before relying on it.

No production API keys, database migration, durability or webhook delivery were tested in the automated suite. The adapter test uses fixture responses and a query stub. Gallery rotation and admin missing-key state were exercised in Chromium. Deployment and authentication on a live environment require separate verification.
