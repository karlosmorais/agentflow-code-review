---
name: code-review-best-practices
description: General best practices for reviewing pull requests, covering readability, maintainability, and common anti-patterns across languages.
---

# Code Review Best Practices

Use this skill when reviewing any pull request, regardless of language, to apply a consistent baseline of review quality.

## Readability

- Variable, function, and class names should describe intent, not implementation.
- Functions should do one thing. If a function needs "and" to describe what it does, it likely should be split.
- Deep nesting (more than 3 levels) usually signals a missing early return or extracted function.

## Maintainability

- Flag magic numbers and strings that should be named constants.
- Flag duplicated logic that appears in more than two places.
- Flag missing error handling around I/O, network calls, or parsing.

## Common Anti-Patterns to Flag

- God objects/functions that take on too many responsibilities.
- Mutable shared state without clear ownership.
- Silent failure (catching errors without logging or rethrowing).
- Inconsistent naming conventions within the same file.

## Severity Guidance

- **critical**: Security vulnerability, data loss risk, or will cause production incidents.
- **high**: Likely bug, significant performance issue, or major maintainability debt.
- **medium**: Real but contained issue; worth fixing before merge.
- **low**: Style or minor improvement; not blocking.
- **info**: Observation or suggestion, no action required.

## How to Apply

When reviewing a file, walk through it top to bottom once for structure, then a second time for line-level issues. Always cite the specific line number and provide an actionable suggestion, not just a description of the problem.
