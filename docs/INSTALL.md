# Run locally

1. Install Node.js 24 with npm. Download and extract the source. Open a terminal alongside package.json. Check node --version.
2. Run `npm ci --ignore-scripts` and `npm test`. On Windows use npm.cmd if PowerShell blocks npm.ps1. The self-test starts an isolated temporary server. Network-dependent checks may vary.
3. For ordinary use, run npm start and open http://127.0.0.1:8787/ and select **Sign in** to register a local user. Use a unique password of at least 12 characters.
4. Optional admin setup on Windows: run .\setup-auth.ps1 from a trusted PowerShell session. If .env exists, edit it locally instead. Use a unique admin password of at least 16 characters. Restart after changes.
5. Stop with Ctrl+C. If 8787 is occupied, set $env:PORT = "8788" in PowerShell before starting and open that port instead. Update any OAuth redirect configuration accordingly.

Keep .env and .emailguard-users.json on your own computer. This release is for loopback use. If the dashboard redirects, sign in again after restarting.
