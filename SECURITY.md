# Security

Use the latest community version locally. Keep the server bound to loopback. Treat uploaded messages and URLs as untrusted. Remove identifiers and tracking parameters before testing. Avoid real data in screenshots, exports and issues.

## Report a vulnerability

Open the [repository Security tab](https://github.com/chintha131/emailguard-community/security) and use GitHub private vulnerability reporting if enabled. If it is unavailable, open a minimal issue asking the maintainer for a private reporting channel. Do not post exploit details or sensitive data publicly. Share the affected version or commit, expected behavior, impact and a redacted reproduction privately. Do not test against accounts, systems or domains you do not have permission to use.

Rotate any exposed credentials promptly. Do not attach .env files, session cookies, database exports, raw customer mail, recovery codes or provider secrets to any issue or PR.

## Deployment boundaries

Use a trusted local machine by default. Hosted deployments require HTTPS, protected admin credentials, defined retention and a private database if reports must survive restarts. Review [setup guidance](SETUP.md) and [README storage limits](README.md#dashboard-storage-and-limits). Sessions, audit and warmup observations are not durable report history. An automated check or MIT license is not a security certification.
