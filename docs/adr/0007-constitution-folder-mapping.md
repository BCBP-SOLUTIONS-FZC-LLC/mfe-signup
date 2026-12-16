# ADR 0007: Constitution folder mapping

## Status

Carried over from `mfe-me` ADR 0007.

## Context

The constitution names folders; this app has different needs.

## Decision

Absent: `infrastructure/auth`, `infrastructure/storage`, `infrastructure/federation`, `application/queries`. Added: `infrastructure/captcha`, `infrastructure/payment`, `domain/machine`.

## Consequences

`test/unit/architecture/layers.test.ts` pins the six components.
