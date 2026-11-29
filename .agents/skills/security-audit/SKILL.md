---
name: security-audit
description: Defensive security audit pipeline (based on Cloudflare's security-audit-skill) — identifies trust boundaries, hunts for vulnerabilities (authentication/authorization, injection, Supabase RLS, data leakage, client-side secrets) in depth, and produces safe patch guidance through adversarial verification (removing false positives). Use for requests like "보안 점검해줘" (run a security check), "취약점 찾아줘" (find vulnerabilities), "security audit", or "보안 리뷰" (security review).
---

# Security Audit

A multi-stage defensive security audit workflow based on the architecture of Cloudflare's `security-audit-skill`. Going beyond the simple warnings of static-analysis linters, it produces **minimal fix patches that verify real exploitability and remove false positives**.

---

## 1. Six-stage audit pipeline

```mermaid
flowchart TD
    S1["1. Reconnaissance & architecture mapping<br/>(trust boundaries · entry points)"] --> S2["2. In-depth hunting by attack surface<br/>(Auth, RLS, Injection, Secrets)"]
    S2 --> S3["3. Adversarial verification<br/>(rule out false positives)"]
    S3 --> S4["4. Structured finding assessment<br/>(CVSS / risk rating)"]
    S4 --> S5["5. Coverage ledger check<br/>(review gaps)"]
    S5 --> S6["6. Minimally invasive patch report<br/>(Minimal Fix)"]
```

### Stage 1: Reconnaissance and architecture mapping
- **Trust boundaries:** identify the boundaries between the client (Next.js browser), edge/serverless handlers, backend APIs, external third parties (finance/stock APIs), and the Supabase DB.
- **Entry points:** identify public URL routes, API routes (`/api/...`), Server Actions, and webhook endpoints.
- **Authentication/authorization model:** examine session management, JWT validation, role-based access control (RBAC), and Row Level Security (RLS) policies.

### Stage 2: Hunting by attack surface (Coverage-Led Hunting)
Review the codebase split into the following five core categories.

1. **Authentication & authorization:**
   - Missing user session checks in API routes/Server Actions (whether `supabase.auth.getUser()` is verified).
   - IDOR (Insecure Direct Object Reference): whether another user's resource ID can be read/modified arbitrarily.
   - Supabase RLS (Row Level Security): whether RLS is enabled per table and whether the `auth.uid()` binding is missing.
2. **Injection & data integrity:**
   - SQL injection (raw queries bypassing the ORM, validation of RPC calls).
   - XSS (Cross-Site Scripting): `dangerouslySetInnerHTML`, rendering unvalidated Markdown.
   - SSRF (Server-Side Request Forgery): input validation on server endpoints that fetch external URLs.
3. **Secrets & sensitive data leakage:**
   - Whether private API keys or service role keys are exposed in environment variables prefixed with `NEXT_PUBLIC_`.
   - Whether response payloads returned to the client include sensitive user fields (hashes, tokens, internal metadata).
   - Whether PII (personally identifiable information) or financial credentials are written to log files or the console.
4. **Client-side security:**
   - Open redirect vulnerabilities.
   - CORS configuration and CSRF protection.
   - Dangerous `postMessage` usage or sensitive tokens stored in localStorage.
5. **Supply chain & dependencies:**
   - Whether outdated npm packages with known vulnerabilities (CVEs) are used.

### Stage 3: Adversarial verification
*The agent verifies on its own whether each candidate finding is merely a suspicion or a real risk.*

- **Attempt to disprove:** "Is there already a mitigation that makes this vulnerability unexploitable in practice (framework auto-escaping, middleware blocking, DB constraints, etc.)?"
- **Verdicts:**
  - `CONFIRMED`: you have shown, following a real code path, that external input reaches a dangerous sink (DB, rendering, outbound request) unvalidated.
  - `MITIGATED`: a defense is in place but a structural risk remains.
  - `FALSE_POSITIVE`: completely blocked by the framework or upstream middleware (discard).

### Stages 4 & 5: Assessment and coverage ledger (Ledger & Scoring)
- Severity rating: **Critical** / **High** / **Medium** / **Low** / **Informational**
- Record gaps: explicitly list areas not tested in this audit (e.g. third-party webhooks, offline batches) to avoid blind spots.

### Stage 6: Minimally invasive patch report (Minimal Fix)
- Rather than demanding a full refactor, propose **the smallest code change that precisely closes the vulnerability (Smallest Effective Diff)**.

---

## 2. Key security audit checklist (Next.js & Supabase specific)

| Area | What to check | Vulnerable pattern (X) | Safe pattern (O) |
|---|---|---|---|
| **Supabase RLS** | DB table security | RLS disabled (`alter table ... disable row level security;`) | `ENABLE ROW LEVEL SECURITY;` + an `auth.uid() = user_id` policy |
| **API key exposure** | Environment variable management | `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` | Client gets only the `ANON_KEY`; keep the `SERVICE_ROLE_KEY` in the server environment only |
| **Session validation** | Server Actions / Route Handlers | Running DB queries trusting only `supabase.auth.getSession()` | Re-verify on the server with `supabase.auth.getUser()` |
| **External data** | XSS defense | `dangerouslySetInnerHTML={{ __html: userContent }}` | Apply `DOMPurify.sanitize()` or use a safe Markdown parser |
| **Finance/stock APIs** | SSRF defense | Server directly calls `fetch(req.body.url)` with a user-supplied URL | Validate against an allowed-domain allowlist (`allowedHosts`) |

---

## 3. Report output format

When the audit is complete, always deliver the results in the standard format below:

```markdown
# [Security Audit Report] {module / target}

## 1. Audit overview and scope
- Paths reviewed: `...`
- Review date: YYYY-MM-DD
- Trust boundaries identified: ...

## 2. Summary of findings (Confirmed Findings)
| ID | Severity | Vulnerability | Target file:line | Verification status |
|---|---|---|---|---|
| SEC-01 | HIGH | Risk of Supabase RLS bypass | `src/app/api/...` | Confirmed |

## 3. Detailed analysis and reproduction path (Vulnerability Details)
### [SEC-01] {vulnerability title}
- **Location:** `[path](file:///...)`
- **Threat scenario:** if a malicious user sends request A, data B is leaked.
- **Adversarial verification result:** confirmed that validation is missing in the upstream middleware.

## 4. Recommended patch (Minimal Fix)
\`\`\`diff
- // vulnerable code
+ // fixed code
\`\`\`

## 5. Coverage blind spots (Audit Ledger)
- External integration points not reviewed and recommended follow-up actions
```
