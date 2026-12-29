# Working on modelrace

Keep measurements reproducible and distinguish real trials from deterministic test data.

## Reproducing a bug

Include the suite, sampling settings and sanitized timing fields. Include your Node version and server type, steps to reproduce, expected result and actual result. Use synthetic data. Remove identifiers, credentials and private paths from reports.

## Before opening a pull request

Run npm test with Node.js 24 or newer. Keep the tests local and independent of model downloads. Add a small regression test alongside the fix and document any format changes.
