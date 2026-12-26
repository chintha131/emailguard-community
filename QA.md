# EmailGuard dashboard edition • QA and change report

**Scope** • Local Node 24 and headless Chromium, temporary test identities and SQLite. No production access, customer messages or outbound mail. Render deployment was not performed. Layout was interpreted from the supplied text specification. Pixel equality with reference images was not tested.

**Results** • 80 of 80 server self-tests passed. Hosted-mode, workspace isolation, demo and DNS parser suites passed. Four browser scripts recorded 499 actions and observations, including repeated clicks, navigation and 48 responsive checks. This is not a count of distinct buttons. PASS applies to the exact scenario named. Click logs alone do not establish correctness. Some external, disabled and dynamically generated controls remain unverified.

## Coverage by workstream

| Dashboard | Feature | Desktop | Mobile | Backend | Remarks |
|---|---|---|---|---|---|
| 01 Design | Dashboard and workspace layout | PASS | PASS | N/A | Local fonts, icons, dark and light styles. Screenshots from Chromium |
| 02 Sidebar | Main navigation and menu | PASS | PASS | N/A | Desktop width and reload checked, mobile opened repeatedly |
| 02 Sidebar | Every submenu and external link | NOT TESTED | NOT TESTED | N/A | Partial click coverage in actions log |
| 03 Header | Search, profile and theme switch | PASS | PASS | N/A | Scanner opened via search. Theme and profile toggled |
| 03 Header | Session expiry after real timeout | NOT TESTED | NOT TESTED | NOT TESTED | 401 redirect implemented |
| 04 Overview | Refresh, date selection, issue badge | PASS | PASS | PASS | Checked count against dashboard. Test scans excluded |
| 04 Overview | All date boundaries and every chart value | NOT TESTED | NOT TESTED | NOT TESTED | Synthetic scans on one day |
| 05 Scanner | Sample, clear, file upload, scan, history load | PASS | PASS | PASS | Offline scan, authenticated API, exact saved report check |
| 05 Scanner | Interrupted request and new scan | PASS | PASS | PASS | Browser intentionally aborted a request then retried |
| 05 Scanner | Drag/drop, cancel mid-flight and every nested result action | NOT TESTED | NOT TESTED | NOT TESTED | Cancel stops browser wait. Server may finish |
| 06 Bulk | CSV, TXT, XLSX and invalid inputs | PASS | PASS | PASS | First worksheet, simple delimited files. Invalid addresses used |
| 06 Bulk | Interruption and Retry | PASS | PASS | PASS | Forced transport failure followed by a real API retry |
| 06 Bulk | Pause, resume and stop controls | PASS | PASS | N/A | Clicked during a batch. In-flight DNS may finish |
| 06 Bulk | Filter, sort, select all, detail, pagination | PASS | PASS | N/A | Page sizes 10 and 5. Search narrowed to one row |
| 06 Bulk | Selected Excel XML, JSON, CSV | PASS | PASS | N/A | Download contents include selected address and exclude neighbor |
| 07 Issues | Counts, finding and evidence popup | PASS | PASS | PASS | Opened and closed evidence for sample |
| 07 Issues | Every severity and filter combination | NOT TESTED | NOT TESTED | N/A | Requires wider campaign fixtures |
| 08 AI Labs | Local advisor, clear, copy action, download | PASS | PASS | PASS | Local response completed. Clipboard contents not validated |
| 08 AI Labs | Copy evaluator | PASS | PASS | N/A | Verified word-count output |
| 08 AI Labs | PNG and redacted JSON content | NOT TESTED | NOT TESTED | N/A | Buttons clicked, files not independently validated |
| 08 AI Labs | External AI model | BLOCKED | BLOCKED | BLOCKED | Local rules only |
| 09 Domain | Dialog, empty input, missing DKIM selector | PASS | PASS | N/A | Selector error verified |
| 09 Domain | Real SPF, DKIM, DMARC, TLS, RDAP, DNSBL | BLOCKED | BLOCKED | BLOCKED | No authorized live test target or provider credentials |
| 10 Tools | Empty targets, copy action, clear, close | PASS | PASS | N/A | Empty-target feedback and clear checked |
| 10 Tools | Windows terminal, live network tests, Gmail | BLOCKED | BLOCKED | BLOCKED | Linux runner. Connector status is not a mailbox placement test |
| 10 Tools | Warmup record and list | PASS | PASS | PASS | Test IP and volumes. Temporary server observations |
| 11 Reports | Two-email and two-campaign comparisons | PASS | PASS | PASS | Confirmed API response count |
| 11 Reports | Evidence graph, selected deletion | PASS | PASS | PASS | Relationships rendered. Deleted test report and confirmed empty list |
| 11 Reports | Scanner CSV and JSON | PASS | PASS | N/A | Parsed download, four CSV fields and JSON scan ID |
| 11 Reports | Printed PDF fidelity and every export format in every view | NOT TESTED | NOT TESTED | N/A | Print invoked. No OS print or Excel application test |
| 12 Settings | Save, cancel, reset, provider status and restart | PASS | PASS | PASS | Timezone restored in fresh browser. Local preferences take priority |
| 12 Settings | Per-setting effects across all workflows | NOT TESTED | NOT TESTED | NOT TESTED | UI English. Clock supports UTC and India. Server retention fixed at 50 |
| 13 Accounts | Registration, user login, admin login, logout | PASS | PASS | PASS | Includes password visibility and separate user and administrator fixtures |
| 13 Accounts | Google, SMS delivery, self-service password reset | BLOCKED | BLOCKED | BLOCKED | No external credentials. Recovery instructions only. Profile is read-only |
| 14 Backend | SQLite persistence and account separation | PASS | PASS | PASS | Two reports and settings recovered after process restart |
| 14 Backend | PostgreSQL migration, backup restore and live Render | NOT TESTED | NOT TESTED | NOT TESTED | Instructions in SETUP.md. Single instance required |
| 15 Responsive | Page width across six workspace views | PASS | PASS | N/A | 320×568, 360×800, 390×844, 430×932, 768×1024, 1366×768, 1920×1080, 2048×1152. Tables can scroll internally |
| 15 Responsive | Physical devices, all modals in every size, Safari, Firefox | NOT TESTED | NOT TESTED | N/A | Mobile means a Chromium viewport |
| 16 Regression | Browser errors | PASS | PASS | PASS | No captured uncaught page errors. Two suites deliberately inject transport failures. No claim of universal network success |
| 16 Regression | Every original and dynamic button individually | NOT TESTED | NOT TESTED | NOT TESTED | Use original-controls.csv and the action logs for remaining coverage. Public pages and off-site links were not fully exercised |
| 17 Package | Local build and startup | PASS | N/A | PASS | Node source runs directly. No frontend build tool required |

## Before and after

The former top navigation and crowded operations grid are now a grouped side menu and collapsible dashboard console. Scan activity, severity and selected-scan authentication distinguish history from the loaded message. A filtered grid supports search, sorting, paging, selection, downloads and detail inspection. The original evidence pipeline remains in client.js and server.js. The new layout uses studio.js, studio.css and local assets.

Test runs exposed horizontal overflow of 75, 35 and 5 pixels at 320, 360 and 390 widths. Scanner tables now scroll within their cards. All 48 page-width reruns passed. The scanner CSV originally placed fields on separate lines. Parsed rows now have four columns. Automatic external preview requests generated 403 responses for synthetic assets. External image retrieval now requires a deliberate click. The per-scan live checkbox now controls the request. Live probes may trigger tracking.

The earlier issue-count, exact-load, health-version and self-test isolation fixes were retained and regression tested. A provider count of zero indicates no connected provider in the capability response. A configured endpoint is not a completed verification. The local database persists reports and saved preferences. No prior in-memory report can be reconstructed.

## Preservation and reproducibility

All original source paths are included. The old fallback stylesheet remains available. Original dashboard button markup is retained, with navigation reparented and the bulk table replaced at runtime. The public landing page and GitHub Pages demo remain separate from the authenticated workspace. The change is focused on application dashboards. No exact visual comparison was possible.

See qa/original-controls.csv for the pre-change inventory, qa/backend.csv for individual assertions, qa/*results.json for the recorded interaction labels, qa/screenshots for 20 captures, and SETUP.md for install, storage, recovery and rerun instructions. Read the scripts to distinguish an asserted outcome from a recorded click. Test browsers run with sandboxing disabled in the isolated runner. Use only the local test app.
