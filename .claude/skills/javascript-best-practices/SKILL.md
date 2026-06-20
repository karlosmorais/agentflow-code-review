---
name: javascript-best-practices
description: Best practices for reviewing JavaScript files (.js, .jsx, .mjs, .cjs), covering modern syntax, async patterns, and common pitfalls.
---

# JavaScript Best Practices

Use this skill when analyzing `.js`, `.jsx`, `.mjs`, or `.cjs` files during code review.

## Modern Syntax

- Prefer `const`/`let` over `var`. Flag any `var` usage as a style issue.
- Prefer arrow functions for callbacks, but flag arrow functions used as object methods that need `this`.
- Prefer template literals over string concatenation.
- Prefer optional chaining (`?.`) and nullish coalescing (`??`) over manual null checks where applicable.

## Async Patterns

- Flag unhandled promise rejections (a `.then()` without a matching `.catch()`, or an `async` function called without `await` or error handling).
- Flag `async` functions that don't actually use `await` (likely unnecessary).
- Flag callback-based code mixed with promises in the same function (callback hell candidates).

## Common Pitfalls

- Equality: flag `==` where `===` should be used, unless intentionally checking for null/undefined.
- Mutation: flag direct mutation of function parameters or shared state.
- Loops: flag `for...in` used on arrays (should use `for...of` or array methods).
- Flag `console.log` statements left in non-debug code paths.

## Performance

- Flag array operations chained unnecessarily (e.g. multiple `.map().filter().map()` that could be combined).
- Flag re-creation of functions or objects inside render/loop bodies when it could be hoisted.

## How to Apply

Cross-reference findings with the general `code-review-best-practices` skill for severity classification. Always provide the specific line number and a corrected code suggestion.
