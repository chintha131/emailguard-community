# Account and verification setup

EMAILGUARD V31.2030.6 requires server-side authentication. Do not put secrets in HTML, source files, chat, or GitHub.

## Administrator

Run `powershell -File .\setup-auth.ps1`. It prompts for the one administrator email and a unique 16+ character password without echoing the password, then writes the ignored local `.env` file. Set the Google/Twilio values in that file if those sign-in methods are needed.

Registration only creates ordinary user accounts. Admin access is limited to the configured email and password. Google sign-in for that same verified address receives the administrator role.

## Google/Gmail sign-in

Create a Google OAuth web client in Google Cloud Console. Add `http://localhost:8787/auth/google/callback` as an authorized redirect URI and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `.env`. Google sign-in uses OpenID Connect and verifies the signed-in email; it does not request Gmail mailbox access.

## Phone one-time passwords

Create a Twilio Verify service, then set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID`. Users must first register their phone number with country code. OTPs expire after ten minutes at the application layer, and requests are rate-limited. Twilio Verify performs the code check.

For local UI development only, set `EMAILGUARD_OTP_MODE=console`; the generated code appears in the server terminal. Remove this setting before exposing the app to a network.

## Local storage and sessions

Account data is written to `.emailguard-users.json` with restrictive file mode where supported; passwords are stored as scrypt hashes. Session IDs are random, HTTP-only, SameSite=Strict cookies held in server memory and are revoked on logout. The server binds to `127.0.0.1`; restart clears sessions. Do not expose this HTTP-only local development server directly to the public internet.

The `.env` file and account database are excluded by `.gitignore`. Back up user data securely if needed; never add it to a project ZIP or repository.

