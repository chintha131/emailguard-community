# EMAILGUARD V31.2030.6 commands

Run these commands in the folder containing package.json:

```powershell
npm.cmd install
npm.cmd run check
npm.cmd run self-test
powershell -File .\setup-auth.ps1
cmd /c start.bat
```

Local site: `http://127.0.0.1:8787/`

`stop.bat` stops only the matching EMAILGUARD version on port 8787. Admin allowlist settings and Google/Twilio provider configuration are in `.env`; never commit that file. See `AUTH_SETUP.md`.

