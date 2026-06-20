---
name: security-analysis
description: Security-focused review checklist covering injection risks, authentication, secrets handling, and common web vulnerabilities.
---

# Security Analysis

Use this skill when analyzing any source file for security vulnerabilities, regardless of language.

## Injection Risks

- SQL: flag any string-concatenated or template-interpolated SQL query. Require parameterized queries or an ORM.
- Command injection: flag any use of `exec`, `spawn`, or shell calls built from user input.
- Flag unsanitized input passed into `eval`, `new Function()`, or dynamic `require`/`import`.

## Secrets and Credentials

- Flag hardcoded API keys, tokens, passwords, or connection strings in source code.
- Flag secrets logged to console or written to non-secure storage.
- Flag `.env` values committed to the repository.

## Authentication and Authorization

- Flag missing authorization checks on routes/endpoints that mutate data.
- Flag comparison of secrets/tokens using non-constant-time comparison (timing attack risk).
- Flag missing input validation on identifiers used to fetch user-specific resources (IDOR risk).

## Web-Specific Vulnerabilities

- XSS: flag unsanitized user input rendered directly into HTML/DOM.
- CSRF: flag state-changing endpoints without CSRF protection.
- Flag overly permissive CORS configuration (`Access-Control-Allow-Origin: *` on authenticated routes).

## Dependency and Data Handling

- Flag deserialization of untrusted data without validation.
- Flag use of outdated cryptographic primitives (MD5, SHA1 for security purposes).

## Severity Guidance

Security issues should generally be classified as `critical` or `high` severity in the `security` category, since exploitation risk and blast radius are typically larger than other code quality concerns.

## How to Apply

Be conservative: only flag a finding as `critical` when there is a clear, demonstrable exploitation path. Always provide the specific line number, the risk, and a concrete remediation.
