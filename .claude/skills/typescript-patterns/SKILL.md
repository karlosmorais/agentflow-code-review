---
name: typescript-patterns
description: Best practices for reviewing TypeScript files (.ts, .tsx), covering type safety, generics, and idiomatic patterns.
---

# TypeScript Patterns

Use this skill when analyzing `.ts` or `.tsx` files during code review.

## Type Safety

- Flag usage of `any` where a more specific type, generic, or `unknown` would work.
- Flag non-null assertions (`!`) that aren't clearly justified by surrounding logic.
- Flag missing return type annotations on exported functions (implicit `any` return risk).
- Prefer `interface` for object shapes that may be extended; `type` for unions, intersections, and primitives.

## Generics

- Flag generic functions that don't actually need to be generic (over-engineering).
- Flag missing generic constraints when a function assumes a shape it doesn't enforce.

## Idiomatic Patterns

- Prefer discriminated unions over optional fields with implicit relationships.
- Flag enums where a union of string literals would be simpler and more tree-shakeable.
- Flag type assertions (`as`) that bypass legitimate type errors rather than fixing the underlying type.

## Null Safety

- Flag places where optional chaining or explicit null checks are missing before property access.
- Flag functions that accept `T | undefined` but don't handle the `undefined` case.

## How to Apply

Cross-reference findings with the general `code-review-best-practices` skill for severity classification. Always provide the specific line number and a corrected code suggestion that preserves type safety.
