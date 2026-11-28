# ADR 0010: Third-party script only through ports

## Status

Proposed in the LLD, accepted with it.

## Context

Turnstile and Stripe are the only third-party code on the platform's pages.

## Decision

`CaptchaPort` and `PaymentPort`; their adapters load the vendor script lazily from one fixed URL each through the `signup-third-party` Trusted Types policy. No npm copy of either. The Stripe adapter is only wired when paid sign-up is on.

## Consequences

Screens and use cases are tested with fakes; the CSP names two extra origins and no more.
