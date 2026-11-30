# ADR 0011: No browser storage; the password in memory only

## Status

Proposed in the LLD, accepted with it.

## Context

A public page handles a new owner's password.

## Decision

Nothing is written to storage, cookies (other than the BFF's HttpOnly one) or the URL. The password lives in the draft in React state and is cleared on the exits in LLD §10 and on page hide. Lint rejects raw storage.

## Consequences

No draft autosave and no remembered email: by design.
