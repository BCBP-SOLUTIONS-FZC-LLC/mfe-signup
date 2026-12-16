# ADR 0002: Client state lives in React state

## Status

Carried over from `mfe-me` ADR 0002.

## Context

The draft, the field errors and the screen are client state.

## Decision

`useReducer` over the pure `signupReducer`. No store library, no context for state.

## Consequences

The machine is testable without React; the page has nothing to persist (ADR 0011).
