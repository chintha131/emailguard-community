# EmailGuard dashboard edition

## Run locally on Windows

Use Node.js 24 and a current Chrome or Edge browser. Extract the complete ZIP to a writable private folder. Open PowerShell in the directory containing package.json.

```powershell
node --version
npm.cmd ci --ignore-scripts
npm.cmd run check
.\setup-auth.ps1
npm.cmd start
```

Use setup-auth only for a new install. If PowerShell cannot run it, copy .env.example to .env and set EMAILGUARD_ADMIN_EMAIL and EMAILGUARD_ADMIN_PASSWORD with a unique password of at least 16 characters. Keep the terminal open. Open http://127.0.0.1:8787/login.html?mode=admin and sign in. Local users can instead use Create account. No bundler is needed. The server serves local CSS, icons, Inter and the workbook reader. On macOS/Linux use npm instead of npm.cmd and prepare .env manually. To stop press Ctrl+C once.

Open Email scanner, choose Load sample, leave live checks off and run the scan. Recent scans, counters and severity come from your account. Expand V31 Operations on Dashboard. Check Scan history to load a report. Bulk import accepts simple delimiter-separated lists or the first XLSX sheet with an Email heading. Use trusted files. Excel exports use SpreadsheetML XML. PDF uses your browser's print dialog.

## Updating, backup and recovery

Stop the old server. Back up its entire folder, including hidden files, before updating. Export any in-memory reports before stopping. Extract to a separate directory. Preserve your existing .env and .emailguard-users.json and copy the matching .emailguard-users.json.sqlite if present. A custom EMAILGUARD_AUTH_STORE changes both paths. Keep the same account identity and role. Existing memory-only reports cannot be recovered after process exit. Do not commit these private files. Restrict directory access to your own OS account.

Local Node 24 creates the SQLite reports and preferences tables automatically. EMAILGUARD_MEMORY=1 disables local SQLite. PostgreSQL takes precedence when EMAILGUARD_DATABASE_URL is set. A single server process uses an account cache. Each account retains the latest 50 scans. Settings save to the browser and server. On a new browser, saved server preferences populate the local settings. The last selected ID and immediate header preferences are browser specific. Audit events, warmup entries and login sessions remain temporary.

For a SQLite restore stop the service, back up the current files and replace the account store and matching database from the same stopped snapshot. Restart, sign in and check a known scan ID. For PostgreSQL take an encrypted provider snapshot or pg_dump -Fc before upgrade. Restore into a separate database with pg_restore, then set the connection string and verify the owner and counts before switching. Existing eg_history rows are retained. Startup creates eg_preferences if absent. The DB account must be allowed to create these tables. Changing storage engines does not migrate records. Report JSON is an export, not a database backup.

## Render

Push the reviewed files to your own repo without .env, accounts, reports or dependencies. Use render.yaml or a Node 24 Web Service with build command npm ci --ignore-scripts && npm run check, start command node server.js and health endpoint /api/health. Set EMAILGUARD_HOSTED=1 and both admin secrets in Render. Use one instance, HTTPS and a private PostgreSQL URL for durable history. Hosted mode restricts sign-in to admins. Without PostgreSQL on Render, restarting clears reports. Verify /api/health, sign-in and a sample scan in staging. Roll back to the prior commit and snapshot if needed. No production deployment is part of this package.

## Reproduce checks

Run the supported automated test suite from the repository root in a clean environment without a personal `.env`:

```sh
npm ci --ignore-scripts
npm test
```

`npm test` executes the active syntax checks, Node self-tests, sample/DNS fixtures, workspace isolation, mocked OTP and hosted-mode checks, as well as repository regressions. On PR #4 it also includes CSV import parsing and dashboard quick-start regression checks.

Older QA notes mention Python browser suites under `qa/`, but those scripts are **not present in the current repository**. Do not run those historical commands or claim full browser verification based on them. Real user interactions, responsive layouts, live email delivery and production storage behavior need separate staging/browser tests.

## Frosted Aura and verified email access

Set RESEND_API_KEY, EMAILGUARD_FROM (verified sender address) and EMAILGUARD_OTP_EMAILS (comma-separated approved mailbox addresses) in server secrets. Never include the administrator address. Restart after configuration. Open Create account or sign in with email OTP. Each approved address gets a separate workspace on first verification. It cannot access an existing local password account or administrator workspace. There is no public registration on Render. Codes expire after 10 minutes and five guesses, with a one-minute resend cooldown and five sends per address per hour. Restarts invalidate codes. Run node tests/email-code.cjs for an isolated delivery-adapter test. Production mail delivery requires separate verification.

The UI uses Frosted Aura by default. Saved theme choices take precedence. Select Dashboard, then Tool availability to inspect the current storage mode. On Render, provision and configure a private PostgreSQL connection before relying on persistent reports.
