# ADR 0003: Interim UI: Tailwind, daisyUI, Aura tokens

## Status

Carried over from `mfe-me` ADR 0003, without the identity components, which this app does not need.

## Context

The platform has no design system package yet. daisyUI's own colours failed WCAG AA on Aura surfaces.

## Decision

Tailwind 4 and daisyUI 5 with the Aura tokens, copied from `mfe-me`. Text in brand colours uses the `*-ink` tokens, not the brand fills. The page follows the browser's colour scheme.

## Consequences

The browser suite checks contrast in both themes. Replace with the design system when it exists (LLD §16 #16).
