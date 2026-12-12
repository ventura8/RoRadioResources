# Lint tools, 2026-12-08

No station or logo changes. The CI's Node lint tools in `scripts/ci/package.json` move together, because two of
them could not move alone:

- stylelint 17.16.0 → 18.2.0 and stylelint-config-standard 40.0.0 → 41.1.0. Version 41 of the config needs
  stylelint 18, and version 40 refuses it, so Dependabot's two separate pull requests each failed `npm ci`
  (ERESOLVE).
- The `minimatch` override under ESLint 11.0.3 → 11.0.10, for GHSA-3924-r96c-gp9w (11.0.6 to 11.0.9). Dependabot's
  security update could not change an override, and failed.
- Also: ESLint 10.16.0, globals 17.15.0, cspell 10.7.0, markdownlint-cli2 0.24.2, html-validate 11.27.0 and
  postcss-html 2.0.1.

`npm audit` reports no vulnerabilities, and every check in `scripts/ci/Invoke-Lint.ps1` passes.
