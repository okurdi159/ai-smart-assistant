# Security review

## Scope

This review covers the repository's static chat interface and Vercel-style Gemini API function. It does not assess Google account settings, Vercel project settings, or the live deployment. The live URL could not be reached during this session because its hostname did not resolve.

## Finding

| # | Severity | File | Original issue | Status |
|---|---|---|---|---|
| 1 | High | `api/chat.js` | The public Gemini proxy had no input validation, request-size bound, timeout, output-token limit, origin check, or request throttling. Repeated requests could consume the configured Gemini quota and incur costs. | Mitigated in code; aggregate spend remains unbounded across serverless instances. |

### Remediation applied

- Validate message and history shape, length, and total content size.
- Reject cross-origin browser requests when an `Origin` header is supplied.
- Limit requests to 10 per client per minute within each running function instance.
- Abort Gemini requests after 15 seconds and cap generated output at 1,024 tokens.
- Keep provider errors generic and return no-store responses.
- Keep the Gemini key server-side and add browser security headers.

### Remaining risk

The in-memory rate limiter is not shared across serverless instances and is not an authentication mechanism. A distributed caller can exceed the nominal per-client allowance by reaching multiple instances, and this repository does not configure a global quota or spending limit. Before operating a public, high-traffic service, add a durable shared rate limiter and provider-side usage alerts/billing controls. The current controls reduce basic abuse but do not guarantee a maximum bill.

## Security-positive observations

- The Gemini API key is read from `GEMINI_API_KEY`, not embedded in browser code.
- The upstream endpoint is fixed to Google's HTTPS API.
- User and model text are rendered with `textContent`, not HTML interpretation.
- API errors do not expose stack traces or provider response details.
