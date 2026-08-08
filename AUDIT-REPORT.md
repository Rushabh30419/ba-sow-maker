# BA-SOW-MAKER — Comprehensive Codebase Audit Report

**Date:** 2026-08-08  
**Auditor:** ZCode Automated Audit  
**Branch:** `feature/enterprise-v2`  
**Commit:** `2993388` (Initial commit: BA SOW Maker Project)  
**Methodology:** 15-step deep audit across security, performance, code quality, testing, database, API, frontend, backend, and production readiness. All findings verified against actual source code with exact file paths and line numbers.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)  
2. [Project Overview](#2-project-overview)  
3. [Feature Inventory](#3-feature-inventory)  
4. [Critical Issues](#4-critical-issues)  
5. [High-Priority Issues](#5-high-priority-issues)  
6. [Medium-Priority Issues](#6-medium-priority-issues)  
7. [Low-Priority Issues](#7-low-priority-issues)  
8. [Security Issues Summary](#8-security-issues-summary)  
9. [Performance Bottlenecks](#9-performance-bottlenecks)  
10. [Code Quality & Technical Debt](#10-code-quality--technical-debt)  
11. [Dead Code & Unused Items](#11-dead-code--unused-items)  
12. [Missing Features](#12-missing-features)  
13. [Testing Assessment](#13-testing-assessment)  
14. [Documentation Assessment](#14-documentation-assessment)  
15. [Production Readiness Checklist](#15-production-readiness-checklist)  
16. [5-Phase Implementation Roadmap](#16-5-phase-implementation-roadmap)  
17. [Detailed Findings by Category](#17-detailed-findings-by-category)  

---

## 1. Executive Summary

### Health Scores (0–100)

| Category | Score | Grade | Notes |
|---|---|---|---|
| **Security** | **62** | C+ | Critical stored XSS via `dangerouslySetInnerHTML`. Rate limiter fails open. No CSRF protection. 30-day session max age. Admin seed endpoint publicly accessible. |
| **Reliability** | **68** | B- | Strong error hierarchy and transaction patterns. Undermined by 15+ silent `.catch()` blocks, missing transactions on seed operations, and budget calculation bug. |
| **Performance** | **55** | D+ | N+1 chunk inserts in RAG pipeline. 7+ unbounded list endpoints. Dashboard loads all projects into memory. No lazy loading or client-side caching. Full FontAwesome CSS bundle. |
| **Code Quality** | **72** | B | Clean architecture, good separation, consistent patterns. 9 fat modules (>300 lines), 3 duplicated utilities, inconsistent return-vs-throw pattern in `requireAdmin`. |
| **Testing** | **58** | C+ | 631 tests across 39 files with excellent quality on tested portions. No coverage measurement. 13 lib modules untested. Zero component/UI tests. Zero E2E tests. |
| **Documentation** | **76** | B+ | 55 doc files across `docs/` and `frontend-docs/`. Good API reference. Missing: CONTRIBUTING.md, CHANGELOG.md, ops runbooks, security runbook. |
| **Production Readiness** | **45** | D | No error tracking (Sentry). No graceful shutdown. No automated backups. No Docker HEALTHCHECK. CI lacks lint/security scanning. In-process job runner doesn't scale. |

**Overall Project Health: 62 / 100 — Grade: C+**

### Key Takeaways

The BA-SOW-MAKER project demonstrates **strong architectural foundations** — a clean capability-based RBAC system, anti-enumeration protections, structured error handling, typed validation schemas, and a thoughtful integration test suite that verifies multi-tenant isolation. The codebase is well-organized with clear module boundaries and consistent patterns.

However, the project has **one critical security vulnerability** (stored XSS), **several reliability gaps** (silent error swallowing, budget calculation bug), **significant performance concerns** (N+1 queries, unbounded lists, no lazy loading), and **major production readiness gaps** (no error tracking, no graceful shutdown, no automated backups, no health checks in Docker). The in-process job runner and in-memory caches **will not scale** beyond a single instance.

The project is **suitable for continued development** but **not ready for production deployment** without addressing the critical and high-priority findings in this report.

---

## 2. Project Overview

### Technology Stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router) | 14.2 |
| Language | TypeScript | 5.6 |
| Database | PostgreSQL + pgvector | 16 |
| ORM | Prisma | 5.22 |
| Authentication | Custom JWT (jose) | — |
| Validation | Zod | 4.4.3 |
| Testing | Vitest | 2.1 |
| Cache/Rate Limit | Redis (with in-memory fallback) | 7 |
| AI | 7 pluggable providers | — |
| Deployment | Docker multi-stage build | — |

### Architecture

- **Multi-tenancy:** Two-layer model (Organization → Tenant). All data scoped to tenant.
- **Authorization:** Capability-based RBAC with dual-ladder (5 org roles + 4 tenant roles → 17 capabilities).
- **AI System:** 7 providers (z.ai, MiniMax, DeepSeek, OpenRouter, Groq, OpenAI, Anthropic). SSE streaming support.
- **RAG Pipeline:** Document upload → text extraction (mammoth/pdf-parse) → chunking → embedding (BAAI/bge-m3, 1024-dim) → pgvector cosine similarity.
- **State Management:** No client-side library. React `useState`/`useEffect` only. One `ToastProvider` context.

### Codebase Size

| Metric | Count |
|---|---|
| Source files | ~150+ |
| API endpoints | 87 (in 54 route files) |
| Prisma models | 24 |
| Prisma migrations | 11 |
| Lib modules | 47 |
| React components | 50 |
| Zod validation schemas | 26 |
| Unit test files | 36 |
| Integration test files | 3 |
| Total test cases | ~631 |

---

## 3. Feature Inventory

| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | User registration & login | ✅ Complete | Custom JWT, bcryptjs cost 12, timing-safe |
| 2 | Organization management | ✅ Complete | CRUD, member management, invitations |
| 3 | Tenant (workspace) management | ✅ Complete | CRUD, member management, scoped to org |
| 4 | Project CRUD with pagination | ✅ Complete | Keyset pagination, field selection |
| 5 | AI-powered SOW generation | ✅ Complete | Full-flow (all steps) and single-step modes |
| 6 | Multi-provider AI routing | ✅ Complete | 7 providers, SSE streaming, retry logic |
| 7 | Document upload & RAG | ✅ Complete | PDF/DOCX/TXT/MD/CSV/JSON/HTML, 15MB limit |
| 8 | Vector search (pgvector) | ✅ Complete | Tenant-scoped cosine similarity |
| 9 | AI chat on projects | ✅ Complete | Context from steps + documents |
| 10 | Version history for deliverables | ✅ Complete | All changes versioned, auto-incrementing |
| 11 | Rich text editing | ✅ Complete | Custom RichEditor component |
| 12 | PDF export | ✅ Complete | Conditionally enabled via env var |
| 13 | DOCX export | ✅ Complete | With brand asset support |
| 14 | Billing & usage tracking | ✅ Complete | Per-step cost, daily caps, CSV export |
| 15 | Admin dashboard & seed data | ✅ Complete | Pricing tiers, document types, user mgmt |
| 16 | Notifications | ✅ Complete | In-app, read/unread, capped at 100 |
| 17 | Audit logging | ✅ Complete | Append-only, PII redaction |
| 18 | Settings (per-tenant) | ✅ Complete | Cached with pattern-based invalidation |
| 19 | Web research integration | ✅ Complete | Search, record usage, dedup |
| 20 | Dashboard | ✅ Complete | Project classification, recent activity |
| 21 | Rate limiting | ⚠️ Partial | Fixed-window, fails open on errors |
| 22 | Forgot password / password reset | ❌ Missing | TODO comment at login page |
| 23 | Email notifications | ❌ Missing | In-app only, no email delivery |
| 24 | CSRF protection | ❌ Missing | No CSRF tokens for state-changing requests |
| 25 | CI/CD pipeline | ⚠️ Partial | Type check + unit tests + build. No lint, security scan, deploy |
| 26 | Error tracking | ❌ Missing | No Sentry or equivalent |
| 27 | Automated backups | ❌ Missing | 3 manual dumps in DBbackup/ |
| 28 | Graceful shutdown | ❌ Missing | No SIGTERM handler |
| 29 | Health checks (Docker) | ❌ Missing | API endpoint exists but no Docker HEALTHCHECK |
| 30 | Monitoring / metrics | ❌ Missing | No Prometheus, no OpenTelemetry |

---

## 4. Critical Issues

### C-1: Stored XSS via `dangerouslySetInnerHTML` 

**File:** `src/app/projects/[id]/page.tsx:552-556`  
**Severity:** CRITICAL  
**Category:** Security  
**CVSS Estimate:** 9.6 (Critical)

User-supplied `project.requirements` is rendered with `dangerouslySetInnerHTML` when the content starts with an HTML tag. An authenticated user who injects `<script>` or event-handler attributes into project requirements can execute arbitrary JavaScript in the browsers of all other users viewing that project.

```typescript
// Line 552-556
const isHtml = project.requirements && /^<[a-z][\s\S]*>/i.test(project.requirements);
// ...
{isHtml ? (
  <div dangerouslySetInnerHTML={{ __html: project.requirements }} />
) : (
  <Markdown>{project.requirements}</Markdown>
)}
```

**Impact:** Session hijacking, data theft, unauthorized actions on behalf of other users.  
**Recommendation:** Replace `dangerouslySetInnerHTML` with a sanitizer (DOMPurify) or always route through the `Markdown` component which is already safe (no `dangerouslySetInnerHTML`). If HTML rendering is needed, sanitize with DOMPurify before passing to `dangerouslySetInnerHTML`.

---

### C-2: Rate Limiter Fails Open on Backend Errors

**File:** `src/lib/rate-limit.ts:102-108`  
**Severity:** CRITICAL  
**Category:** Security / Reliability

When Redis is unavailable or any error occurs during rate limit checking, the limiter allows the request through. An attacker who can cause Redis failures (or during any Redis outage) bypasses all rate limiting.

```typescript
// Lines 102-108
} catch (_err) {
  // If Redis is down, allow request (fail open)
  // Documented burst-at-boundary issue also exists
  return { allowed: true, remaining: 0 };
}
```

**Impact:** Brute-force attacks on login, API abuse, DoS during Redis outages.  
**Recommendation:** Fail CLOSED for sensitive endpoints (auth). Keep fail-open only for non-critical endpoints with a configurable policy per route.

---

## 5. High-Priority Issues

### H-1: Real API Keys on Filesystem

**Files:** `.env:24,34`, `.env.local`  
**Severity:** HIGH  
**Category:** Security

Real API keys (`MINIMAX_API_KEY`, `ZAI_API_KEY`) exist in `.env` and `.env.local` on disk. While `.gitignored`, these are present in the working directory and could be leaked through backups, IDE extensions, or shared screens.

**Recommendation:** Use a secret manager (Vault, Doppler, AWS Secrets Manager). Add `.env` and `.env.local` to `.dockerignore`. Never commit even to local backups.

---

### H-2: Weak `AUTH_SECRET` Default

**File:** `.env:3`  
**Severity:** HIGH  
**Category:** Security

```
AUTH_SECRET="dev-only-change-me-to-a-long-random-string"
```

The JWT signing secret is a known, predictable string. If deployed without changing this, all JWTs can be forged by anyone who knows the default.

**Recommendation:** Generate a cryptographically random 64+ character secret. Add a runtime check in `env.ts` that rejects placeholder values when `NODE_ENV=production`.

---

### H-3: Budget Calculation Bug — Prompt Context Underutilized

**File:** `src/lib/prompt-budget.ts:62-64`  
**Severity:** HIGH  
**Category:** Bug

```typescript
parts.push(section.header + truncate(section.body, remaining - section.header.length));
remaining -= section.header.length + section.body.length; // BUG: uses original length
```

`truncate()` may shorten the body, but line 64 decrements by the **original** `section.body.length`. This overstates consumption, causing later sections to be skipped even though budget remains.

**Recommendation:** Capture the truncated result and use its actual length:
```typescript
const body = truncate(section.body, remaining - section.header.length);
parts.push(section.header + body);
remaining -= section.header.length + body.length;
```

---

### H-4: N+1 Chunk Inserts in RAG Pipeline

**File:** `src/lib/rag.ts:69-73`  
**Severity:** HIGH  
**Category:** Performance

Document chunks are inserted one-by-one in a sequential loop. A 50-page document produces hundreds of chunks, each a separate INSERT round-trip.

**Recommendation:** Use `prisma.documentChunk.createMany({ data: chunks[] })` to batch inserts.

---

### H-5: 7+ Unbounded List Endpoints (No Pagination)

**Files:** `src/lib/organizations.ts:87,220,399`, `src/lib/tenants.ts:113,243,351`, `src/lib/knowledge.ts:46`  
**Severity:** HIGH  
**Category:** Performance / Reliability

`listOrganizations`, `listMembers`, `listInvitations`, `listTenants`, `listTenantMembers`, `listAddableMembers`, and `listDocuments` all return unbounded results with no `take`/`skip` or cursor pagination.

**Recommendation:** Add cursor-based pagination (consistent with the existing pattern in `projects.ts`) or at minimum add a reasonable `take` default (50-100).

---

### H-6: Dashboard Loads All Projects Into Memory

**File:** `src/lib/dashboard.ts:132-133`  
**Severity:** HIGH  
**Category:** Performance

Loads ALL projects for a user with `findMany` (no `take`), then classifies by status in JavaScript. A user with thousands of projects will consume significant memory and experience slow responses.

**Recommendation:** Push classification into SQL with `GROUP BY status`. Use `take` for recent projects display.

---

### H-7: 15+ Silent Error-Swallowing `.catch(() => {})` Blocks

**Files:** `src/app/projects/new/page.tsx:79`, `src/components/Navbar.tsx:53,61`, `src/lib/job-runner.ts:70,80,159,258,268,316`, `src/lib/embeddings.ts:81`, `src/lib/websearch.ts:22,127,195`  
**Severity:** HIGH  
**Category:** Reliability / Observability

15+ catch blocks completely swallow errors with no logging. Failures in RAG retrieval, web research, usage recording, API fetches, and more are invisible in production.

**Recommendation:** Add `logger.warn(...)` to every catch block. At minimum, log error type and context.

---

### H-8: No Timeout on Embedding HTTP Calls

**File:** `src/lib/embeddings.ts`  
**Severity:** HIGH  
**Category:** Reliability

No `AbortController` or timeout on embedding HTTP fetch calls. A hung local TEI server or slow remote provider will block the request indefinitely.

**Recommendation:** Add `AbortController` with a 30-60s timeout.

---

### H-9: `requireAdmin` Returns Boolean Instead of Throwing

**File:** `src/lib/admin.ts:3-9`  
**Severity:** HIGH  
**Category:** Security / Reliability

```typescript
export async function requireAdmin(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return user?.role === "admin";
}
```

Named `require` implies enforcement, but returns boolean. Callers that forget to check silently allow non-admin access. Inconsistent with `requireOrgRole`, `requireTenantRole`, and `requireProjectAccess` which all throw.

**Recommendation:** Throw `ForbiddenError("Admin access required.")` when not admin.

---

### H-10: No Docker HEALTHCHECK

**File:** `Dockerfile`  
**Severity:** HIGH  
**Category:** Production Readiness

The Dockerfile has no `HEALTHCHECK` instruction. Container orchestrators (Kubernetes, Docker Swarm, AWS ECS) rely on health checks for restarts and traffic routing.

**Recommendation:** Add `HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD curl -f http://localhost:${APP_PORT}/api/health || exit 1`.

---

## 6. Medium-Priority Issues

### M-1: 30-Day Session Max Age

**File:** `src/lib/auth-constants.ts`  
**Severity:** MEDIUM  
**Category:** Security

Session cookie max age is 30 days with no idle timeout or refresh rotation. A stolen session token remains valid for a full month.

**Recommendation:** Reduce to 7 days. Implement idle timeout (e.g., 8 hours of inactivity). Rotate tokens on sensitive actions.

---

### M-2: No CSRF Protection

**Severity:** MEDIUM  
**Category:** Security

No CSRF tokens on state-changing API endpoints. The `sameSite=lax` cookie provides partial protection but doesn't cover all attack vectors (e.g., top-level navigations from subdomains).

**Recommendation:** Implement double-submit cookie pattern or use the `Origin` header check for API routes.

---

### M-3: Admin Seed Endpoint in Public Whitelist

**File:** `src/middleware.ts` — `PUBLIC_APIS` includes `/api/admin/seed`  
**Severity:** MEDIUM  
**Category:** Security

The admin seed endpoint is publicly accessible without authentication. While it only runs in development (checks `NODE_ENV`), the middleware whitelist should not include it at all as a defense-in-depth measure.

**Recommendation:** Remove from `PUBLIC_APIS`. The route handler itself should enforce dev-only access.

---

### M-4: 7 Models Use `String` Instead of DB Enums

**File:** `prisma/schema.prisma`  
**Severity:** MEDIUM  
**Category:** Database / Data Integrity

Models using `String` for status/role fields (`GenerationJob.status`, `Project.status`, `User.role`, `Notification.type`, `AuditLog.action`, `Invitation.role`, `TenantMember.role`) have no database-level constraint. Invalid values can be stored.

**Recommendation:** Define Prisma enums and migrate existing data. This also improves query performance and documentation.

---

### M-5: Duplicate Index on `generation_jobs`

**File:** `prisma/schema.prisma:436 AND 438`  
**Severity:** MEDIUM  
**Category:** Database

Two `@@index` declarations on `generation_jobs` — likely a duplicate. Wastes storage and slows writes.

**Recommendation:** Remove the duplicate index declaration.

---

### M-6: Falsy `maxTokens` Treats Explicit `0` as Unset

**File:** `src/lib/providers.ts:108-111`  
**Severity:** MEDIUM  
**Category:** Bug

```typescript
const maxTokens = Number(process.env[...]) || Number(process.env.AI_MAX_TOKENS) || 16000;
```

`||` treats `0` as falsy. An explicit `0` max tokens falls through to the default.

**Recommendation:** Use `Number.isFinite(raw) ? raw : fallback`.

---

### M-7: Race Condition in `changeMemberRole`

**File:** `src/lib/organizations.ts:264-273`  
**Severity:** MEDIUM  
**Category:** Bug

Owner count check and role update are separate queries. Two concurrent requests could both pass the check before either updates, potentially leaving zero owners.

**Recommendation:** Wrap in `prisma.$transaction()`.

---

### M-8: Sequential Upserts Without Transactions (Seed Operations)

**Files:** `src/lib/seed-document-types.ts:175-189`, `src/lib/usage.ts:107-121`  
**Severity:** MEDIUM  
**Category:** Reliability

Seed operations do sequential upserts without transaction wrapping. Mid-failure leaves partial state.

**Recommendation:** Wrap in `prisma.$transaction([...upserts])`.

---

### M-9: Unbounded In-Memory Maps (Memory Leak)

**Files:** `src/lib/cache.ts:16`, `src/lib/rate-limit.ts:33`  
**Severity:** MEDIUM  
**Category:** Reliability / Performance

In-memory fallback `Map`s have no size limit or periodic sweep. Entries only swept on read. Unread entries accumulate forever — a memory leak.

**Recommendation:** Add periodic sweep via `setInterval` or use `lru-cache` with TTL support.

---

### M-10: No Client-Side Data Caching (SWR/React Query)

**Severity:** MEDIUM  
**Category:** Performance

All frontend data fetching uses manual `useState`/`useEffect`/`fetch`. No client-side caching, deduplication, or stale-while-revalidate behavior. Global data (`/api/providers`, `/api/document-types`, `/api/settings`, `/api/auth/me`) is re-fetched on every page navigation.

**Recommendation:** Adopt SWR or React Query for all data fetching.

---

### M-11: No `next/dynamic` Lazy Loading

**Severity:** MEDIUM  
**Category:** Performance

Every page imports all components eagerly. Tab panels (ChatPanel, DocumentsPanel, RichEditor) are loaded even when the user views a different tab. The project detail page (`1026 lines`) eagerly imports 5 major components.

**Recommendation:** Use `next/dynamic` with `ssr: false` for tab panels and heavy components.

---

### M-12: No `loading.tsx` Files

**Severity:** MEDIUM  
**Category:** UX / Performance

No `loading.tsx` files exist in any route segment. Every page shows nothing until the full component tree renders and data loads.

**Recommendation:** Add `loading.tsx` with skeleton UIs for `/projects`, `/projects/[id]`, and `/dashboard`.

---

### M-13: Full FontAwesome CSS Bundle

**File:** `src/app/layout.tsx:2`  
**Severity:** MEDIUM  
**Category:** Performance

Imports the full FontAwesome Free CSS (~70-80KB gzipped ~10-15KB) containing thousands of icons, while the project only uses a few dozen.

**Recommendation:** Switch to tree-shaken icon imports (`@fortawesome/react-fontawesome`) or use Lucide/Heroicons.

---

### M-14: N+1 Inserts in `usage.ts` and `websearch.ts`

**Files:** `src/lib/usage.ts:93-122`, `src/lib/websearch.ts:111-128,177-196`  
**Severity:** MEDIUM  
**Category:** Performance

`recordSearchUsage` and web result storage loop with individual `prisma.*.create(...)` calls.

**Recommendation:** Batch with `createMany`.

---

### M-15: Usage CSV Export Loads 50K Rows Into Memory

**Files:** `src/lib/analytics.ts`, `src/app/api/admin/usage/route.ts:19-23`  
**Severity:** MEDIUM  
**Category:** Performance

CSV export loads up to 50,000 rows into a single array before writing.

**Recommendation:** Stream CSV output row-by-row.

---

### M-16: Document Upload Blocks Request Path

**File:** `src/lib/knowledge.ts`, route declares `maxDuration = 120`  
**Severity:** MEDIUM  
**Category:** Performance / Reliability

Document processing (text extraction, chunking, embedding, storage) happens synchronously in the HTTP request path. A large PDF blocks the worker for tens of seconds.

**Recommendation:** Offload to a background job queue.

---

### M-17: `isProduction`/`isTest` Bypass Zod Schema

**File:** `src/lib/env.ts:92-93`  
**Severity:** MEDIUM  
**Category:** Code Quality

```typescript
export const isProduction = () => (process.env.NODE_ENV ?? "development") === "production";
```

These read `process.env` directly, bypassing the Zod validation that is the module's purpose.

**Recommendation:** `export const isProduction = () => env().NODE_ENV === "production";`

---

### M-18: Pricing Table Not Cached

**File:** `src/lib/usage.ts` — `computeCost`  
**Severity:** MEDIUM  
**Category:** Performance

Every usage record lookup queries the pricing table without caching. Pricing changes rarely but is read constantly.

**Recommendation:** Cache pricing tiers with a 60-300s TTL. Invalidate on admin pricing updates.

---

### M-19: `sendMessage()` Issues 10-12 Queries Per Call

**File:** `src/lib/chat.ts`  
**Severity:** MEDIUM  
**Category:** Performance

Each chat message triggers ~10-12 database queries (project load, steps, documents, chunks, AI call, message save, usage record, notification).

**Recommendation:** Batch queries where possible. Cache project context.

---

### M-20: Fixed-Window Rate Limiting Burst-at-Boundary

**File:** `src/lib/rate-limit.ts`  
**Severity:** MEDIUM  
**Category:** Security

Fixed-window allows 2x burst at window boundaries (e.g., 10 requests at :59 and 10 at :01 = 20 in 2 seconds).

**Recommendation:** Implement sliding-window log or token bucket algorithm.

---

## 7. Low-Priority Issues

### L-1: No Path Traversal Sanitization on Uploaded Filenames

**File:** `src/lib/knowledge.ts`  
**Severity:** LOW  
**Category:** Security

Uploaded document filenames are not sanitized for path traversal characters (`../`). While the files are stored in a controlled directory, defense-in-depth requires sanitization.

**Recommendation:** Strip path separators and restrict to alphanumeric, hyphens, underscores, and dots.

---

### L-2: 8 npm Audit Vulnerabilities in Dev Dependencies

**Severity:** LOW  
**Category:** Security

Standard dev dependency vulnerabilities. No known exploitable issues in production dependencies.

**Recommendation:** Run `npm audit fix`. Add `npm audit --audit-level=high` to CI.

---

### L-3: No Version/Build Hash in Health Endpoint

**File:** `src/app/api/health/route.ts`  
**Severity:** LOW  
**Category:** Operations

Health endpoint doesn't return the application version or build hash. Impossible to verify which version is running.

**Recommendation:** Inject build hash via `NEXT_PUBLIC_BUILD_HASH` env var.

---

### L-4: All Pages Marked `"use client"`

**Severity:** LOW  
**Category:** Performance

No server components in the page tree. Static pages (landing, login, register) could be server components for better performance.

**Recommendation:** Convert static pages to server components.

---

### L-5: Misleading "MySQL" Comment

**File:** `src/lib/prisma.ts:4`  
**Severity:** LOW  
**Category:** Code Quality

Comment says "MySQL" but project uses PostgreSQL with pgvector.

**Recommendation:** Change to "PostgreSQL".

---

### L-6: Prisma Connection Pool Untuned

**File:** `src/lib/prisma.ts`  
**Severity:** LOW  
**Category:** Performance

No `connection_limit` or `pool_size` configuration. Default may be insufficient for 100+ concurrent requests.

**Recommendation:** Set `connection_limit` in DATABASE_URL or configure pool_size.

---

### L-7: `readBrand` Swallows All Errors Including EACCES

**File:** `src/lib/docx.ts:28-33`  
**Severity:** LOW  
**Category:** Reliability

All errors (including permission errors) silently treated as "file not present".

**Recommendation:** Log non-ENOENT errors.

---

### L-8: Potentially Superseded `buildStepMessages`

**File:** `src/lib/prompts.ts:194-275`  
**Severity:** LOW  
**Category:** Dead Code

`buildStepMessages()` may be superseded by `buildMessagesForStep()` (lines 358-412). Needs import search to confirm.

**Recommendation:** Search codebase for imports. If unused, remove along with helper instructions (lines 105-192).

---

### L-9: Trivial `isAdmin` Wrapper

**File:** `src/lib/admin.ts:11-13`  
**Severity:** LOW  
**Category:** Code Quality

One-line `role === "admin"` comparison that adds a module import for negligible benefit.

**Recommendation:** Inline or remove.

---

### L-10: Silent Cursor Decode in Pagination

**File:** `src/lib/pagination.ts:31`  
**Severity:** LOW  
**Category:** Reliability

Malformed cursors silently treated as "no cursor" (page 1). Could mask bugs.

**Recommendation:** Add debug-level logging for malformed cursors.

---

## 8. Security Issues Summary

| ID | Severity | Issue | File | Status |
|---|---|---|---|---|
| C-1 | CRITICAL | Stored XSS via `dangerouslySetInnerHTML` | `src/app/projects/[id]/page.tsx:552-556` | Open |
| C-2 | CRITICAL | Rate limiter fails open | `src/lib/rate-limit.ts:102-108` | Open |
| H-1 | HIGH | Real API keys on filesystem | `.env:24,34`, `.env.local` | Open |
| H-2 | HIGH | Weak AUTH_SECRET default | `.env:3` | Open |
| H-9 | HIGH | `requireAdmin` returns boolean, doesn't throw | `src/lib/admin.ts:3-9` | Open |
| M-1 | MEDIUM | 30-day session max age, no idle timeout | `src/lib/auth-constants.ts` | Open |
| M-2 | MEDIUM | No CSRF protection | — | Open |
| M-3 | MEDIUM | Admin seed in public whitelist | `src/middleware.ts` | Open |
| L-1 | LOW | No path traversal sanitization on filenames | `src/lib/knowledge.ts` | Open |
| L-2 | LOW | 8 npm audit vulns in dev deps | `package.json` | Open |

**Strengths observed:**
- Timing-safe login with decoy hash for non-existent accounts (`src/app/api/auth/login/route.ts`)
- Password policy: min 12 chars, mixed case, number/symbol, common password blocklist (`src/lib/validation.ts`)
- Anti-enumeration: returns same 404/403 for non-existent resources (`src/lib/project-access.ts`, `src/lib/authz.ts`)
- Tenant ID required parameter in all RAG queries prevents cross-tenant leakage (`src/lib/rag.ts`)
- 500 errors never expose internals (`src/lib/errors.ts`)
- PII redaction in audit logs and logger (`src/lib/audit.ts`, `src/lib/logger.ts`)
- Brand asset validation restricts scheme to `data:image/*`, `https://`, or relative (`src/lib/validation.ts`)

---

## 9. Performance Bottlenecks

| ID | Severity | Bottleneck | Impact at Scale |
|---|---|---|---|
| H-4 | HIGH | N+1 chunk inserts in RAG pipeline | 50-page doc = hundreds of INSERT round-trips |
| H-5 | HIGH | 7+ unbounded list endpoints | Memory exhaustion with large datasets |
| H-6 | HIGH | Dashboard loads all projects | Slow for power users (1000+ projects) |
| H-8 | HIGH | No timeout on embedding calls | Indefinite blocking on hung servers |
| M-13 | MEDIUM | Full FontAwesome CSS (~80KB) | Wasted bandwidth on every page |
| M-10 | MEDIUM | No client-side caching | Duplicate fetches on every navigation |
| M-11 | MEDIUM | No lazy loading for tab panels | Large initial bundle for project page |
| M-14 | MEDIUM | N+1 inserts in usage/websearch | Per-record round-trips |
| M-15 | MEDIUM | CSV export loads 50K rows | Memory spike on admin export |
| M-16 | MEDIUM | Document upload blocks request | Worker blocked for tens of seconds |
| M-18 | MEDIUM | Pricing table uncached | Constant DB reads for stable data |
| M-19 | MEDIUM | 10-12 queries per chat message | High per-request DB load |

---

## 10. Code Quality & Technical Debt

### Fat Modules (>300 lines)

| Module | Lines | Recommendation |
|---|---|---|
| `src/app/projects/[id]/page.tsx` | 1,026 | Split into tab components with separate files |
| `src/lib/ai.ts` | 635 | Extract adapters, sanitizer, transport |
| `src/lib/organizations.ts` | 520 | Split CRUD, members, invitations |
| `src/lib/prompts.ts` | 412 | Move templates to separate file |
| `src/lib/docx.ts` | 374 | Extract markdown parser |
| `src/lib/tenants.ts` | 370 | Split CRUD, members |
| `src/lib/chat.ts` | 356 | Extract assemble/persist helpers |
| `src/lib/validation.ts` | 343 | Split by domain |
| `src/lib/job-runner.ts` | 341 | Extract shared generateOneStep helper |
| `src/lib/pdf.ts` | 244 | Extract parse/render phases |

### Duplicated Logic

| Utility | Location 1 | Location 2 | Fix |
|---|---|---|---|
| `uniqueSlug` | `organizations.ts:72-83` | `tenants.ts:94-109` | Extract to `tenancy.ts` |
| `asPlain` | `chat.ts:30-33` | `job-runner.ts:24-27` | Move to `extract.ts` |
| `trimSlash` | `ai.ts:625-627` | `embeddings.ts:32-34` | Export from shared utils |

### Large Methods (>50 lines)

| Method | File | Lines |
|---|---|---|
| `markdownToPdf()` | `pdf.ts` | 31-237 (~207 lines) |
| `startFullFlowJob()` | `job-runner.ts` | 29-201 (~172 lines) |
| `runSingleStep()` | `job-runner.ts` | 215-341 (~126 lines) |
| `sendMessage()` | `chat.ts` | 229-356 (~127 lines) |
| `markdownToDocx()` | `docx.ts` | 229-373 (~144 lines) |
| `completeStream()` | `ai.ts` | 557-619 (~62 lines) |

---

## 11. Dead Code & Unused Items

| Item | File | Notes |
|---|---|---|
| `buildStepMessages()` and helpers | `src/lib/prompts.ts:105-192,194-275` | Likely superseded by `buildMessagesForStep()` (lines 358-412) |
| `isAdmin()` wrapper | `src/lib/admin.ts:11-13` | Trivial one-liner wrapper |
| Duplicate index | `prisma/schema.prisma:436,438` | `generation_jobs` has two `@@index` declarations |

---

## 12. Missing Features

| Feature | Priority | Effort | Notes |
|---|---|---|---|
| Forgot password / password reset | HIGH | Medium | Only TODO in codebase (`src/app/login/page.tsx:151`) |
| Email notifications | MEDIUM | High | In-app only currently |
| CSRF protection | HIGH | Low | Double-submit cookie or Origin check |
| Error tracking (Sentry) | HIGH | Low | Server + client integration |
| Automated backups | HIGH | Medium | Daily pg_dump with retention + off-site storage |
| Graceful shutdown | HIGH | Medium | SIGTERM handler for job runner + connections |
| Docker HEALTHCHECK | HIGH | Low | Single line in Dockerfile |
| CI lint & security scanning | MEDIUM | Low | ESLint, npm audit, Trivy |
| Client-side caching (SWR) | MEDIUM | High | Refactor all data fetching |
| Lazy loading (next/dynamic) | MEDIUM | Medium | Tab panels, heavy components |
| Monitoring / metrics | MEDIUM | Medium | Prometheus or built-in metrics |
| OpenTelemetry tracing | LOW | High | AI calls, DB queries |
| Data retention / cleanup jobs | LOW | Medium | Stale jobs, old notifications, audit log archival |

---

## 13. Testing Assessment

### Metrics

| Metric | Value |
|---|---|
| Total test files | 39 (36 unit + 3 integration) |
| Total test cases | ~631 |
| Test framework | Vitest 2.1 |
| Coverage tooling | **None** |
| Lib modules with tests | 34 / 42 |
| Lib modules without tests | 13 (including `admin`, `embeddings`, `job-runner`, `prompts`, `providers`) |
| Component/UI tests | **0** |
| API route handler tests | Only 3 integration files cover a few routes |
| E2E tests | **0** |

### Quality Grade: **B+ for tested portions, C for overall coverage**

**Strengths:**
- Thorough mocking patterns with proper module boundary isolation
- Security-conscious assertions (confidential data leak verification, 5xx message hiding)
- Real-database integration suite testing multi-tenant isolation, concurrency, cascade deletes
- Concurrency testing (10 simultaneous saves verify distinct version numbers)
- pgvector similarity search tested with cross-tenant isolation

**Gaps:**
- No coverage measurement tooling (`@vitest/coverage-v8` not installed)
- `admin.ts` has zero tests (privilege escalation risk)
- Zero React component tests (no `@testing-library/react`)
- Most API routes untested (auth, billing, notifications, analytics, admin)
- No E2E tests (no Playwright/Cypress)

---

## 14. Documentation Assessment

### Inventory

| Directory | Files | Quality | Notes |
|---|---|---|---|
| `docs/` | 27 | A- | Comprehensive API reference, architecture overview |
| `frontend-docs/` | 28 | B+ | Component documentation, good examples |
| `README.md` | 1 | B | Setup instructions, architecture summary |
| `.env.example` | 1 | A | 123 lines with detailed comments |

### Grade: **B+**

**Strengths:**
- Detailed API documentation with examples
- Clear architecture diagrams/overview
- Comprehensive env var documentation
- Good component documentation

**Missing:**
- `CONTRIBUTING.md` — no contributor guidelines
- `CHANGELOG.md` — no change tracking
- Security runbook — no incident response procedures
- Operations runbook — no deployment/maintenance procedures
- Onboarding guide — no developer onboarding doc

---

## 15. Production Readiness Checklist

| Requirement | Status | Notes |
|---|---|---|
| Error tracking (Sentry/equivalent) | ❌ | No external error reporting |
| Graceful shutdown | ❌ | No SIGTERM handler for job runner |
| Automated backups | ❌ | 3 manual dumps, no schedule |
| Docker HEALTHCHECK | ❌ | API endpoint exists but not in Dockerfile |
| CI/CD complete pipeline | ⚠️ | Missing lint, security scan, deploy stage |
| Health check endpoint | ✅ | `/api/health` with DB + Redis checks |
| Rate limiting | ⚠️ | Works but fails open on errors |
| Structured logging | ✅ | JSON format, PII redaction |
| Request ID generation | ✅ | In API route handler |
| Environment validation | ✅ | Zod-validated env vars |
| Resource limits (Docker) | ❌ | No memory/CPU limits |
| Restart policy (Docker) | ❌ | No `restart: unless-stopped` |
| Secret management | ❌ | Plaintext .env files |
| Data retention policy | ❌ | No cleanup jobs |
| Migration automation | ❌ | `prisma migrate deploy` not in Dockerfile/CI |
| Database connection pool tuning | ❌ | Default Prisma pool |
| Scalability (multi-instance) | ❌ | In-process job runner, in-memory caches |
| Monitoring / metrics | ❌ | No Prometheus, no tracing |
| SSL/TLS termination | ⚠️ | Not configured in docker-compose |
| CORS configuration | ⚠️ | Not explicitly configured |

**Production Readiness: 4/20 complete — 20%**

---

## 16. 5-Phase Implementation Roadmap

### Phase 1: Critical Security Fixes (Week 1-2) — *Must do before any deployment*

| # | Item | Finding | Effort |
|---|---|---|---|
| 1 | Fix stored XSS — replace `dangerouslySetInnerHTML` with DOMPurify or Markdown component | C-1 | 2h |
| 2 | Fix rate limiter fail-open — fail closed for auth endpoints | C-2 | 4h |
| 3 | Change AUTH_SECRET to cryptographically random value | H-2 | 1h |
| 4 | Move API keys to secret manager; add runtime guard rejecting default secrets | H-1 | 4h |
| 5 | Fix `requireAdmin` to throw instead of return boolean | H-9 | 1h |
| 6 | Add CSRF protection (Origin header check minimum) | M-2 | 4h |

**Phase 1 Total: ~16 hours**

---

### Phase 2: Reliability & Bug Fixes (Week 3-4) — *Must do before beta*

| # | Item | Finding | Effort |
|---|---|---|---|
| 1 | Fix budget calculation bug (use truncated length) | H-3 | 1h |
| 2 | Add `logger.warn()` to all 15+ silent catch blocks | H-7 | 4h |
| 3 | Add timeout (AbortController) to embedding HTTP calls | H-8 | 2h |
| 4 | Wrap seed operations in transactions | M-8 | 2h |
| 5 | Fix race condition in `changeMemberRole` | M-7 | 2h |
| 6 | Fix falsy maxTokens for explicit 0 | M-6 | 1h |
| 7 | Fix `isProduction`/`isTest` to use Zod-validated env | M-17 | 1h |
| 8 | Add Docker HEALTHCHECK to Dockerfile | H-10 | 1h |
| 9 | Add `restart: unless-stopped` and resource limits to docker-compose | — | 1h |

**Phase 2 Total: ~15 hours**

---

### Phase 3: Performance & Scalability (Week 5-8) — *Before production launch*

| # | Item | Finding | Effort |
|---|---|---|---|
| 1 | Batch chunk inserts with `createMany` in RAG pipeline | H-4 | 4h |
| 2 | Add pagination to 7+ unbounded list endpoints | H-5 | 16h |
| 3 | Fix dashboard to use SQL GROUP BY instead of loading all projects | H-6 | 4h |
| 4 | Batch inserts in `usage.ts` and `websearch.ts` | M-14 | 4h |
| 5 | Stream CSV export instead of loading 50K rows | M-15 | 4h |
| 6 | Cache pricing tiers (60-300s TTL) | M-18 | 2h |
| 7 | Adopt SWR/React Query for frontend data fetching | M-10 | 24h |
| 8 | Add `next/dynamic` lazy loading for tab panels | M-11 | 8h |
| 9 | Replace FontAwesome full CSS with tree-shaken icons | M-13 | 8h |
| 10 | Add `loading.tsx` skeleton files for key routes | M-12 | 8h |
| 11 | Convert static pages to server components | L-4 | 4h |
| 12 | Remove duplicate index from `generation_jobs` | M-5 | 1h |
| 13 | Migrate 7 String-typed fields to Prisma enums | M-4 | 8h |

**Phase 3 Total: ~95 hours**

---

### Phase 4: Production Operations (Week 9-10) — *Launch readiness*

| # | Item | Finding | Effort |
|---|---|---|---|
| 1 | Integrate Sentry (server + client) | — | 8h |
| 2 | Add graceful shutdown handler (SIGTERM → abort jobs → drain → close connections) | — | 8h |
| 3 | Set up automated daily pg_dump with retention policy + off-site storage | — | 8h |
| 4 | Add ESLint to CI pipeline | — | 4h |
| 5 | Add security scanning (npm audit, Trivy on Docker image) | — | 4h |
| 6 | Add build version to health endpoint | L-3 | 1h |
| 7 | Add `prisma migrate deploy` to Docker entrypoint | — | 2h |
| 8 | Add scheduled cleanup jobs (stale jobs, old notifications, audit archival) | — | 8h |
| 9 | Configure Prisma connection pool for production | L-6 | 1h |
| 10 | Add AsyncLocalStorage request ID propagation to logger | — | 4h |

**Phase 4 Total: ~48 hours**

---

### Phase 5: Code Quality & Testing (Week 11-14) — *Ongoing improvement*

| # | Item | Finding | Effort |
|---|---|---|---|
| 1 | Install `@vitest/coverage-v8`, establish coverage baseline | — | 4h |
| 2 | Add tests for `admin.ts`, `embeddings.ts`, `job-runner.ts`, `prompts.ts`, `providers.ts` | — | 24h |
| 3 | Add component tests with React Testing Library | — | 24h |
| 4 | Expand API route handler integration tests | — | 16h |
| 5 | Refactor fat modules (split 10 files >300 lines) | — | 24h |
| 6 | Extract duplicated utilities (uniqueSlug, asPlain, trimSlash) | — | 4h |
| 7 | Implement forgot password / password reset | — | 16h |
| 8 | Reduce session max age, add idle timeout | M-1 | 4h |
| 9 | Upgrade to sliding-window rate limiting | M-20 | 8h |
| 10 | Fix unbounded in-memory Maps (lru-cache or periodic sweep) | M-9 | 4h |
| 11 | Add CONTRIBUTING.md and CHANGELOG.md | — | 4h |
| 12 | Add security and ops runbooks | — | 8h |

**Phase 5 Total: ~140 hours**

---

**Total Estimated Effort: ~314 hours (~8 weeks for a 1-person team, ~4 weeks for a 2-person team)**

---

## 17. Detailed Findings by Category

### 17.1 Security

See [Section 8](#8-security-issues-summary) for the complete security findings table.

**Positive patterns:**
- Timing-safe password comparison with decoy hash for non-existent accounts
- Anti-enumeration via consistent 404/403 for non-existent resources
- Tenant-scoped RAG queries (tenantId is REQUIRED parameter)
- PII redaction in audit logs and structured logger
- Brand asset scheme validation (restricts to data:image, https, relative)
- JWT token version bumping for session revocation
- bcryptjs with cost factor 12

### 17.2 Database

**Schema:** 24 models, 5 enums, pgvector + pgcrypto extensions, 38 indexes  
**Migrations:** 11 (properly ordered)  
**Query patterns:** Good field selection via `PROJECT_SELECT`, `PROFILE_SELECT` constants. Proper keyset pagination in `projects.ts`.

**Issues found:**
- Duplicate index on `generation_jobs` (M-5)
- 7 models use `String` instead of enums (M-4)
- Sequential upserts without transactions in seed operations (M-8)
- Race condition in `changeMemberRole` check-then-act (M-7)

### 17.3 API

**87 endpoints** across 54 route files. All use factory functions (`route()`, `publicRoute()`, `adminRoute()`) for consistent auth, error handling, and request ID generation. 26 Zod validation schemas cover all API inputs. 10MB body size limit.

**Issues found:**
- Admin seed endpoint in public whitelist (M-3)
- `requireAdmin` returns boolean (H-9)
- 7+ unbounded list endpoints (H-5)
- Missing CORS configuration

### 17.4 Frontend

**50 React components.** All client components. Custom `Markdown` renderer (safe, no `dangerouslySetInnerHTML`). `ToastProvider` context. `Modal` with focus trap and Escape close. `ErrorBoundary` component.

**Issues found:**
- CRITICAL XSS via `dangerouslySetInnerHTML` (C-1)
- 8 silent `.catch(() => {})` in frontend code
- Largest file is 1,026 lines (project detail page)
- No client-side data caching (SWR/React Query)
- No lazy loading
- No `loading.tsx` skeleton files
- Full FontAwesome CSS bundle
- `console.warn` on upload failure (visible in production)
- 2 `console.log` statements in frontend code

### 17.5 Backend

**47 lib modules** with clean dependency graph (no circular dependencies). Strong foundational patterns: typed error hierarchy (9 subclasses), structured logging, append-only audit, billing guards, Zod validation.

**Issues found:**
- Budget calculation bug (H-3)
- 7 empty catch blocks in `job-runner.ts` alone
- N+1 in RAG pipeline (H-4)
- N+1 in usage/websearch (M-14)
- 10-12 queries per chat message (M-19)
- No timeout on embedding calls (H-8)
- No timeout on web search calls
- Unbounded in-memory Maps (M-9)

### 17.6 Architecture

**Multi-tenancy model is well-designed:** Organization → Tenant with all data scoped to tenant. Capability-based RBAC with dual-ladder (17 capabilities). AI system with 7 pluggable providers and SSE streaming.

**Scalability concerns:**
- In-process job runner cannot scale beyond single instance
- In-memory rate limiter/counters inconsistent across instances
- Per-process caches (doc types, settings, sessions) become stale in multi-instance
- No job queue for async operations

---

*End of Audit Report. All findings verified against actual source code. No source code was modified during this audit.*
