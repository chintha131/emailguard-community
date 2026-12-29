# EmailGuard Community

See [Quick start](RUN_FIRST.txt), [test coverage](TEST-REPORT.md) and [deployment notes](TEST-REPORT.md#deployment).


[![EmailGuard checks](https://github.com/chintha131/emailguard-community/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/chintha131/emailguard-community/actions/workflows/check.yml)

Investigate a delivery problem by comparing what each mail server reported. EmailGuard shows the domains behind SPF, DKIM and DMARC results, traces changes after forwarding, and highlights tracking links and pixels.

**[Open the website](https://emailguard-community.onrender.com/)** · [Try the demo without signing in](https://chintha131.github.io/emailguard-community/) · [Install locally](docs/INSTALL.md) · [Report a problem](https://github.com/chintha131/emailguard-community/issues/new/choose)

[![EmailGuard landing page with links to the workspace and public demo](docs/index.webp)](https://emailguard-community.onrender.com/)

## Choose where to start

| Your goal | Where to go |
| --- | --- |
| Explore an example without sharing mail | Open the [interactive demo](https://chintha131.github.io/emailguard-community/). It reads synthetic headers in your browser. |
| Review a message you are authorized to inspect | Open the [website](https://emailguard-community.onrender.com/), choose **Sign in**, then open your dashboard. Hosted access requires an authorized account. |
| Create your own workspace | [Run the Node.js app locally](#run-locally) and create a local account. |

### Follow a message

| Question | Open a sample |
| --- | --- |
| Can SPF and DKIM pass while DMARC fails? | [Sender mismatch](https://chintha131.github.io/emailguard-community/#mismatch) |
| Why did SPF change after forwarding? | [Forwarded mail](https://chintha131.github.io/emailguard-community/#forwarded) |
| What if the receiver omitted a result? | [Missing evidence](https://chintha131.github.io/emailguard-community/#missing) |

Start with [Forwarded mail](https://chintha131.github.io/emailguard-community/#forwarded). Compare the relay with the final receiver. SPF can change when the sending IP changes, while a passing DKIM signature aligned with the From domain can still satisfy DMARC.

[Check public DNS](https://chintha131.github.io/emailguard-community/#dns) by entering one domain or two separated by a comma in the same field. **Check DNS** sends the queried names to Google Public DNS. MX, SPF and DMARC results describe records at the exact names queried. They cannot establish inherited policy, authenticate a particular message or predict inbox placement.

## Run locally

Install Node.js 24 and npm. Clone or extract the repository and run each command in the folder containing `package.json`.

```sh
npm ci --ignore-scripts
npm test
npm start
```

1. Open the [local homepage](http://127.0.0.1:8787/) and choose **Sign in**.
2. Select **Create account** on the local sign-in page. Hosted sign-in options differ.
3. In the dashboard, open the email scanner and paste the entire [sample message](examples/sample.eml), including the headers. Leave live diagnostics off for this example.
4. Run the scan. The sample receiver reports SPF pass, DKIM none and DMARC none. These are header claims from a synthetic message.

### Sign-in and dashboard

These screenshots show a local test workspace with no customer data.

[![Local sign-in page with account creation and administrator options](docs/login.webp)](docs/login.webp)

[![Authenticated dashboard with navigation, evidence status and campaign activity](docs/dashboard.webp)](docs/dashboard.webp)

Use redacted data and investigate only authorized messages and domains. Live diagnostics can contact DNS resolvers, web servers and other providers. Some assets may load from public CDNs. EmailGuard does not send campaigns or determine why a recipient did not open an email.

## Authentication evidence JSON

Try [Forwarded mail](https://chintha131.github.io/emailguard-community/#forwarded), select **Export JSON**. In the local dashboard run a campaign scan and expand **Reported delivery path** below the raw email input. The authenticated POST endpoint `/api/campaign/scan` returns the same schema under `data.authentication.insights` for the supplied `rawEmail`. Keep the docs folder with the server.

Schema version 1 includes the From domain, reported hops in header order (newest assumed first), strict DKIM domain comparisons, ARC history and seal claims, a forwarding hint and risk explanations. Domain names may be sensitive. Review exports before sharing. Raw mail and message bodies are excluded from this export.

This is a limited header parser. It does not establish receiver trust, calculate relaxed alignment, validate signatures or verify ARC chains. The synthetic ARC example illustrates reported results only. A change from SPF pass to fail across different servers with exact aligned DKIM passes suggests possible forwarding. Never use this hint alone to reduce phishing penalties or allow mail.

## Dashboard storage and limits

Use Node 24 and `npm ci --ignore-scripts`. History is scoped to the authenticated account. On Node 24 local installs, SQLite stores reports and saved preferences beside the account store. Render without PostgreSQL and memory mode clear server reports on restart. For persistent storage set EMAILGUARD_DATABASE_URL in the server environment to a private PostgreSQL connection string and install dependencies before starting. The app creates eg_history and retains the most recent 50 scan reports per account. Reports may contain sensitive email content. Use only an authorized database, limit access and use encrypted connections across networks. Run one server instance. Audit events, warmup observations and sessions remain in memory. Browser restore stores only a selected scan ID.

Batch verification accepts 500 unique entries. Pause takes effect after the current group of up to eight. Stop cancels the browser request, while server DNS checks already started may finish. Retry targets temporary DNS or request failures. No MX, null MX and transient errors are distinct. Mailbox existence is not inferred. Export Excel XML or CSV, and download UTC daily totals for retained reports. AI Labs uses local rules and canvas rendering. Mailjet reporting requires server credentials. No email sending or external AI is enabled.

## Verification

`npm test` runs syntax, server self-test, synthetic header and DNS fixtures, account-workspace isolation, mocked OTP, hosted-mode access checks, and repository navigation regression checks. These tests use disposable fixtures and do not establish live OTP delivery, production storage durability, browser layout at every width, or real-world mail delivery. CI and GitHub Pages results also do not prove a live hosted dashboard works.

Open [GitHub Actions](https://github.com/chintha131/emailguard-community/actions) for current checks, [issues](https://github.com/chintha131/emailguard-community/issues) for current work, and [releases](https://github.com/chintha131/emailguard-community/releases) for tagged downloads. The release may be older than main; use the desired commit for reproducible builds. No adoption statistics are inferred from these links.

## Project resources

[Setup and backups](SETUP.md) · [Authentication](AUTH_SETUP.md) · [QA notes](QA.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

[Share feedback](https://github.com/chintha131/emailguard-community/issues/new?template=feedback.md) · [Good first issues](https://github.com/chintha131/emailguard-community/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) · [Help wanted](https://github.com/chintha131/emailguard-community/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22)

Share a synthetic example or a case link when reporting an issue. Keep real messages, credentials and customer details private.
