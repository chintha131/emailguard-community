# Contributing

[Browse open tasks](https://github.com/chintha131/emailguard-community/issues). For a first contribution, try the [glossary](https://github.com/chintha131/emailguard-community/issues/1) or [forwarding comparison](https://github.com/chintha131/emailguard-community/issues/2). Check for an existing PR and leave a comment describing your approach to avoid duplicate work. Demo-only edits need no account setup in EmailGuard and no API keys.

Start with a reproducible issue. Include the Node version, OS, expected finding, actual finding and a synthetic example. For security concerns use SECURITY.md.

Fork the project, use a short branch and add a failing regression check before fixing the issue. Keep client files synchronized with their public/ copies. Run npm run check and npm run self-test. Describe the tests and any network dependencies in your pull request.

Good first contributions include synthetic folded headers, clearer explanations of missing records and keyboard navigation. Use reserved example domains. Never post raw client messages or credentials. Submit only contributions you can license under MIT.

## Work on the demo

Open docs/index.html locally. Edit the synthetic cases in docs/evidence.js and run `node tests/demo.cjs`. Check keyboard selection, both reporting servers, the raw headers and the downloaded sample. Keep real mail out of issues and fixtures.
