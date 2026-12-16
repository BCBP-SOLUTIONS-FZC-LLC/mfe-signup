# Versioning

`package.json` is private and nothing is published to npm. A release is a `vX.Y.Z` tag: the container image `ghcr.io/bcbp-solutions-fzc-llc/mfe-signup` (by digest, with SBOM and SLSA provenance, Cosign-signed) and the `dist` tarball.

This app shares no runtime with web-shell, so its version is independent of the shell's. They share only URLs (`auth.signInUrl`, `/t/<slug>/`) and the Signup BFF's contract; a BFF change is caught by `npm run test:contract` against the pinned Swagger.

- **Major:** a change that needs the environment to change with it (a new required runtime flag, a new third-party origin in the CSP).
- **Minor:** a new screen, state or option that is off or harmless by default.
- **Patch:** everything else.
