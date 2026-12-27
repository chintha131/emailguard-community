# EmailGuard Community

[![EmailGuard checks](https://github.com/chintha131/emailguard-community/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/chintha131/emailguard-community/actions/workflows/check.yml)

[**Try the interactive demo**](https://chintha131.github.io/emailguard-community/) · [Install](docs/INSTALL.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE) · [Security](SECURITY.md) · [Report a problem](https://github.com/chintha131/emailguard-community/issues/new/choose)

**Two ways to use EmailGuard:** the public Pages demo is a no-login lab with synthetic email headers and opt-in DNS queries; the Node.js dashboard is a separate authenticated workspace for authorized investigations. The demo does not connect to your inbox. The local application has optional integrations and does not create or send campaigns.

See [SETUP.md](SETUP.md) for dashboard build, backup and deployment notes and [QA.md](QA.md) for previous test coverage and limitations.

[Compare one or two public domains](https://chintha131.github.io/emailguard-community/#dns) for MX, SPF and DMARC records. Clicking Check DNS sends the queried names to Google Public DNS. Results show record presence at the queried names only. They do not verify a message, inherited policy or inbox placement.

Start with **Forwarded mail**. Compare the relay and final receiver to see why SPF can fail while DMARC passes. The demo reads bundled synthetic headers in your browser. Download a sample to explore it in the local app.

Review the evidence behind a delivery issue before changing a campaign. EmailGuard brings message headers, sender authentication, domain records and link checks into a local dashboard. It cannot determine why a recipient did not open a message.

[Install](docs/INSTALL.md) · [Example email](examples/sample.eml) · [Roadmap](ROADMAP.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md)

## Try a case or contribute

| Question | Open a sample |
| --- | --- |
| Can SPF and DKIM pass while DMARC fails? | [Sender mismatch](https://chintha131.github.io/emailguard-community/#mismatch) |
| Why did SPF change after forwarding? | [Forwarded mail](https://chintha131.github.io/emailguard-community/#forwarded) |
| What if the receiver omitted a result? | [Missing evidence](https://chintha131.github.io/emailguard-community/#missing) |

[Share feedback](https://github.com/chintha131/emailguard-community/issues/new?template=feedback.md) · [Good first issues](https://github.com/chintha131/emailguard-community/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) · [Help wanted](https://github.com/chintha131/emailguard-community/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22)

If the examples helped you diagnose a problem, consider starring the repository or sharing a case link with a teammate. Please keep customer messages private.

## First investigation

Use Node.js 24 and npm. Clone or download the repository, then run these commands in the folder containing package.json. Node 24 is the tested baseline for local SQLite; optional PostgreSQL needs the installed dependency.

```sh
npm ci --ignore-scripts
npm test
npm start
```

Open [local sign-in](http://127.0.0.1:8787/login.html) and register a local user. Open the dashboard, paste the complete example email into the raw email input and run the scan. The synthetic header reports an SPF pass and no DKIM signature. The reserved domain has no production DNS records. Compare the header claim with what the tool can independently establish.

Use only messages and domains you have permission to investigate. Diagnostics can contact DNS resolvers, web servers and third-party services. The interface loads some assets from public CDNs. Use redacted data.

## How it works

```mermaid
flowchart TD
  A[Browser dashboard] --> B[Loopback Node.js server]
  B --> C[Session and role checks]
  C --> D[Local account file]
  C --> E[Message analysis]
  C --> F[DNS and network checks]
  E --> G[Findings and issue review]
  F --> G
```

The landing page, sign-in, dashboard and issue center share one server. Sessions end on restart. Google and Twilio sign-in are optional. See [authentication setup](AUTH_SETUP.md).

## Maintenance

The community edition starts from application version 31.2030.6. See the [changelog](CHANGELOG.md). The npm private flag prevents accidental registry publication. Original project code is available under the [MIT license](LICENSE). External services and third-party assets retain their own terms.

## Offline previews

These static previews use local styles with scripts disabled and no customer data.

![Landing page](docs/index.webp)

![Empty investigation dashboard](docs/dashboard.webp)

## Authentication evidence JSON

Try [Forwarded mail](https://chintha131.github.io/emailguard-community/#forwarded), expand the headers and select **Export JSON**. In the local dashboard run a campaign scan and expand **Reported delivery path** below the raw email input. The authenticated POST endpoint `/api/campaign/scan` returns the same schema under `data.authentication.insights` for the supplied `rawEmail`. Keep the docs folder with the server.

Schema version 1 includes the From domain, reported hops in header order (newest assumed first), strict DKIM domain comparisons, ARC history and seal claims, a forwarding hint and risk explanations. Domain names may be sensitive. Review exports before sharing. Raw mail and message bodies are excluded from this export.

This is a limited header parser. It does not establish receiver trust, calculate relaxed alignment, validate signatures or verify ARC chains. The synthetic ARC example illustrates reported results only. A change from SPF pass to fail across different servers with exact aligned DKIM passes suggests possible forwarding. Never use this hint alone to reduce phishing penalties or allow mail.

### Dashboard storage and limits

Use Node 24 and `npm ci --ignore-scripts`. History is scoped to the authenticated account. On Node 24 local installs, SQLite stores reports and saved preferences beside the account store. Render without PostgreSQL and memory mode clear server reports on restart. For persistent storage set EMAILGUARD_DATABASE_URL in the server environment to a private PostgreSQL connection string and install dependencies before starting. The app creates eg_history and retains the most recent 50 scan reports per account. Reports may contain sensitive email content. Use only an authorized database, limit access and use encrypted connections across networks. Run one server instance. Audit events, warmup observations and sessions remain in memory. Browser restore stores only a selected scan ID.

Batch verification accepts 500 unique entries. Pause takes effect after the current group of up to eight. Stop cancels the browser request, while server DNS checks already started may finish. Retry targets temporary DNS or request failures. No MX, null MX and transient errors are distinct. Mailbox existence is not inferred. Export Excel XML or CSV, and download UTC daily totals for retained reports. AI Labs uses local rules and canvas rendering. No sending, external AI, background scheduler or provider account access is enabled.

## Verification

`npm test` runs syntax, server self-test, synthetic header and DNS fixtures, account-workspace isolation, mocked OTP, hosted-mode access checks, and repository navigation regression checks. These tests use disposable fixtures and do not establish live OTP delivery, production storage durability, browser layout at every width, or real-world mail delivery. CI and GitHub Pages results also do not prove a live hosted dashboard works.

Open [GitHub Actions](https://github.com/chintha131/emailguard-community/actions) for current checks, [issues](https://github.com/chintha131/emailguard-community/issues) for current work, and [releases](https://github.com/chintha131/emailguard-community/releases) for tagged downloads. The release may be older than main; use the desired commit for reproducible builds. No adoption statistics are inferred from these links.
