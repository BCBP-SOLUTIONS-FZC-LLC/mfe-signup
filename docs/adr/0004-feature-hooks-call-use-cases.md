# ADR 0004: Feature hooks call use cases

## Status

Carried over from `mfe-me` ADR 0004.

## Context

Presentation may not import infrastructure.

## Decision

Implementations are built in `app/providers/composition.ts` and reach screens through `SignupServicesProvider`; hooks call use cases and ports only.

## Consequences

Tests swap every adapter for a fake with no mocking of modules.
