# EmailGuard Community

[![EmailGuard checks](https://github.com/chintha131/emailguard-community/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/chintha131/emailguard-community/actions/workflows/check.yml)

**Explore email authentication evidence with a public educational lab or an authenticated Node.js dashboard.**

[**Try the public demo**](https://chintha131.github.io/emailguard-community/) · [**Open the hosted dashboard**](https://emailguard-community.onrender.com/login.html) · [Install locally](docs/INSTALL.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

![EmailGuard Community: public educational lab versus authenticated dashboard](docs/workflow.svg)

> **Two separate experiences.** The GitHub Pages demo uses synthetic headers and optional DNS lookups; it does not access a mailbox. The Node.js dashboard requires authorization and is intended for investigations of messages and domains you have permission to analyze. Neither experience sends campaigns, signs in to Gmail on your behalf, or establishes inbox placement.

## Choose your workflow

| | Public Pages demo | Node.js investigation dashboard |
| --- | --- | --- |
| Open | [Interactive demo](https://chintha131.github.io/emailguard-community/) | [Hosted sign-in](https://emailguard-community.onrender.com/login.html) or [local install](docs/INSTALL.md) |
| Account required | No | Yes |
| Inputs | Bundled synthetic headers; optional public-domain DNS | Authorized raw message source, domains and batch email lists |
| Outputs | Authentication explanations and a downloadable sample | Evidence-backed findings, investigation history and exports |
| Persistence | Demo state in the browser | Depends on configured backend; see [storage limits](#storage-and-operational-limits) |
| Important limit | No live mailbox access | Opens/clicks and inbox placement cannot be inferred from headers or DNS |

## Try an investigation

**Public demo — no setup required.** Start with [Forwarded mail](https://chintha131.github.io/emailguard-community/#forwarded): inspect the reported relay and final receiver and compare SPF with DKIM/DMARC. Or try [Sender mismatch](https://chintha131.github.io/emailguard-community/#mismatch) and [Missing evidence](https://chintha131.github.io/emailguard-community/#missing). These are synthetic receiver-header examples, not live verification of signatures.

To check public records, open [DNS comparison](https://chintha131.github.io/emailguard-community/#dns). The **Check DNS** action sends queried names to Google Public DNS. MX, SPF and DMARC presence is not proof that a particular email authenticated or reached the inbox.

**Dashboard — authorized investigations.** Open the [hosted sign-in](https://emailguard-community.onrender.com/login.html) or run locally using the commands below. After logging in:

1. Open **Email scanner**, use **Load sample** or paste an authorized raw `.eml` message, and run a scan.
2. Review reported SPF/DKIM/DMARC claims, domain evidence, link diagnostics and findings. Interpret the evidence as receiver-reported unless independently verified.
3. Use **Scan history** to review retained reports, or **Bulk** to import email addresses for syntax/MX diagnostics. Bulk checks do **not** establish mailbox existence.
4. Use **AI Labs** for local rules-based analysis of a selected report; it is not an external AI agent.

The guided dashboard quick-start and improved CSV handling are proposed in [PR #4](https://github.com/chintha131/emailguard-community/pull/4). Until that PR is merged and deployed, these additions are **not** present on the hosted service.

## Run locally

Use **Node.js 24**, npm and a current browser. Clone or download the repository and run these commands **from the folder containing `package.json`**, one command at a time:

```sh
npm ci --ignore-scripts
npm test
npm start
```

Open [http://127.0.0.1:8787/login.html](http://127.0.0.1:8787/login.html) and create a local account. Windows users can use `npm.cmd` if PowerShell blocks `npm.ps1`. Detailed instructions are in [INSTALL.md](docs/INSTALL.md) and [SETUP.md](SETUP.md); authentication choices are described in [AUTH_SETUP.md](AUTH_SETUP.md).

Use only authorized inputs. Network diagnostics may contact DNS resolvers, domain servers or other providers. Keep private emails, credentials and report exports out of GitHub.

## Architecture

```mermaid
flowchart TD
    A[Public Pages demo] --> B[Bundled synthetic headers]
    A --> C[Optional public DNS query]
    D[Signed-in dashboard] --> E[Node.js API]
    E --> F[Session and workspace checks]
    F --> G[Message and domain analysis]
    G --> H[Findings and reports]
    H --> I[Configured history storage]
```

The public demo is static; the landing page, login, full dashboard and issue center run through the Node.js server. Optional Google/Twilio sign-in configuration does not mean that the app accesses Gmail inboxes. Sessions and some operational state are temporary.

## Screenshots and illustrations

The architecture graphic above is an **illustration**, not a screenshot or a working interface. The images below are **historical, non-interactive reference captures**, retained for visual context. They do not necessarily match the current hosted release or proposed PR changes.

| Landing page reference | Original empty-dashboard reference |
| --- | --- |
| ![Historical landing page capture](docs/index.webp) | ![Historical empty dashboard capture](docs/dashboard.webp) |

**To click real dashboard buttons**, use the [Node.js dashboard](https://emailguard-community.onrender.com/login.html) after signing in. The images in this README cannot be operated.

## Authentication evidence and scope

The [Forwarded mail example](https://chintha131.github.io/emailguard-community/#forwarded) can export a limited JSON interpretation of reported header evidence. In the authenticated dashboard, `POST /api/campaign/scan` includes the analysis at `data.authentication.insights` when a `rawEmail` is supplied.

The parser reports fields such as From domain, hop claims, DKIM domain comparisons, ARC information, and possible forwarding hints. **It does not validate DKIM or ARC cryptographically, establish receiver trust, compute relaxed DMARC alignment, or prove inbox placement.** Do not treat its phishing hints as authorization to permit mail.

## Storage and operational limits

- **History:** the newest 50 scan reports are retained per account where persistent storage is configured. Reports and preferences may be stored in local SQLite on supported Node 24 installations or in configured PostgreSQL.
- **Hosted storage:** on Render, without PostgreSQL, in-memory reports are lost when the service restarts. Set `EMAILGUARD_DATABASE_URL` to a private PostgreSQL connection and protect it as a secret before depending on retention. See [SETUP.md](SETUP.md).
- **Temporary state:** audit events, warmup observations and sessions are held in memory. Browser restore tracks a selected scan ID, not an archived message.
- **Bulk:** up to 500 entries. Pause takes effect after the current group (up to eight); stopping the browser request does not necessarily stop DNS lookups already started by the server. Retry is for temporary failures.
- **AI and delivery:** AI Labs uses local rules. The project does not send mail, schedule campaigns, connect to provider accounts or measure real recipient opens/clicks. Mailbox existence is not inferred.

## Verify and contribute

`npm test` runs syntax checks, server self-tests, synthetic mail/DNS fixtures, workspace and mocked OTP checks, hosted-mode checks, and repository regressions. On PR #4 it also tests CSV imports and dashboard quick-start wiring. Passing CI does **not** mean every live UI button, real email delivery, production OTP or Render persistence has been independently verified.

[GitHub Actions](https://github.com/chintha131/emailguard-community/actions) · [Issues](https://github.com/chintha131/emailguard-community/issues) · [Contributing guide](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Security policy](SECURITY.md) · [Releases](https://github.com/chintha131/emailguard-community/releases)

This repository is released under the [MIT license](LICENSE); third-party assets and services retain their own terms. See [CHANGELOG.md](CHANGELOG.md) for release history. Share feedback and reproducible issues without customer messages or secrets.
