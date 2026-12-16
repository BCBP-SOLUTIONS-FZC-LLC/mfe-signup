# ADR 0001: Server state uses TanStack Query

## Status

Carried over from `mfe-me` ADR 0001.

## Context

The constitution makes TanStack Query mandatory for server state. This app has one polled read (SB-3).

## Decision

Use TanStack Query for SB-3 polling (`refetchInterval` from the last answer, `refetchIntervalInBackground`, initial data so the first poll waits `poll_after_ms`). HTTP and its retries stay in the SDK `ApiClient` (GETs only); TanStack Query retries nothing. One `QueryClient` for the page. The session (SB-1) is not a query: it lives in the machine state (docs/lld-deviations.md #16).

## Consequences

One cache, private to the page. A POST is never a mutation here either: the use cases own it, because a re-submit is always the user's action with a new CAPTCHA token.
