# ADR 0008: A standalone host page on the platform stack

## Status

Proposed in the LLD (§2.3), accepted with it.

## Context

The BFF and its cookie live on `signup.bcbpsolutions.com` (`SameSite=Strict`, `Origin` check); a page on the app origin would need CORS and cross-site cookies, which the BFF refuses.

## Decision

The app is its own SDK host: the preset runs with role `shell`, the SDK is bundled, there is no federation, no `/auth`, no manifest entry.

## Consequences

The SDK and preset are built for a shell: three interim gaps are open with platform-reactcommon (LLD §16 #8, #9, #10).
