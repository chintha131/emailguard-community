# Contributing

[Browse open tasks](https://github.com/chintha131/emailguard-community/issues). Check for an existing PR and leave a comment describing your approach to avoid duplicate work. Demo-only edits need no account setup in EmailGuard and no API keys.

Start with a reproducible issue. Include the Node version, OS, expected finding, actual finding and a synthetic example. For security concerns use SECURITY.md.

Fork the project, use a focused branch and add a regression check before fixing the issue when possible. The Node dashboard uses the root HTML, client.js and studio.js; the static Pages demo lives in docs/. They are separate entry points. Keep shared evidence schemas consistent.

```sh
npm ci --ignore-scripts
npm test
```

Describe the entry point tested, the browser/device widths, results and any network dependencies in your pull request. Clearly mark untested or unavailable integrations. Never deploy changes or run destructive tests against a production account to prove a PR.

Good first contributions include synthetic folded headers, clearer explanations of missing records and keyboard navigation. Use reserved example domains. Never post raw client messages or credentials. Submit only contributions you can license under MIT.

## Work on the demo

Open docs/index.html locally. Edit the synthetic cases in docs/evidence.js and run `node tests/demo.cjs`. Check keyboard selection, both reporting servers, the raw headers and the downloaded sample. Keep real mail out of issues and fixtures.
