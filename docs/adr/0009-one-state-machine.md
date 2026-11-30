# ADR 0009: The A1 flow is one explicit state machine

## Status

Proposed in the LLD, accepted with it.

## Context

A1 has ten screens and many answers; scattered transitions drift.

## Decision

A pure reducer in `domain/machine` driven by classified BFF answers; screens render a state. One route.

## Consequences

Every BFF answer maps to exactly one transition, tested over the whole table (including the Swagger's 3-D Secure, expired charge and field errors).
