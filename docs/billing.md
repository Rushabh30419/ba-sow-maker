# Billing

**There is no payment provider connected, and no fake one either.** Inventing a
checkout flow would be worse than not having one: it would look like a paid
product that cannot take money.

What billing genuinely means in this application today is the part that is load
bearing without a merchant account — **a monthly ceiling on provider spend,
enforced before the money is spent** rather than reported after.

Every AI call costs real money at a real provider. Before this, nothing stopped
one workspace burning an organization's entire budget in an afternoon; usage was
recorded faithfully and read later.

## Plans

`PLANS` in `src/lib/billing.ts`.

| Plan | Monthly ceiling |
| --- | --- |
| `free` | $5 |
| `pro` | $100 |
| `enterprise` | none |

An organization may set `monthlyCostLimitUsd` to override its plan's default.
**Null means "use the plan default", not "unlimited"** — unlimited is a property
of the enterprise plan, so nobody removes their own ceiling by clearing a field.
A plan key that no longer exists in the catalogue falls back to `free` for the
same reason.

A limit of **0** refuses everything, which is how you pause an organization.

## Enforcement

`assertWithinBudget(orgId)` is called at the three places that actually spend
money:

- `createJob` — before a full run is created
- `runSingleStep` — before one deliverable is generated
- `sendMessage` — before a chat turn calls the provider

Not in `requireProjectAccess`, which also guards reads. Refusal is a **402** with
the limit named, so the message is actionable.

The check is *"already at or over"*, not *"would this call exceed"*: the cost of
a call is unknown until the provider answers. A single call can therefore carry
the total past the ceiling; the next one is refused.

### Spend cache

The guard runs before every expensive call, so the month-to-date sum is cached
for 60 seconds. The cost of that is bounded — an organization can overshoot by
at most one minute of spend. Marked with a `ponytail:` comment naming the
upgrade path (a Redis counter) if that ever needs to be tighter.

Raising a limit **clears the cache immediately**, because the reason somebody
raises a limit is that they are blocked right now.

`getBillingSummary` deliberately does **not** read that cache. It sums the same
`groupBy` its per-workspace breakdown uses. Reading the cached value showed a
total of `$0.00` above a breakdown listing real spend — two numbers on one screen
disagreeing about the same month, caught in live testing.

## Capabilities

| Operation | Capability | Roles |
| --- | --- | --- |
| View billing | `org.billing.read` | OWNER, ADMIN, BILLING |
| Change plan / limit / email | `org.billing.manage` | OWNER, BILLING |

An organization MANAGER runs the organization day to day and has neither.

## API

```
GET   /api/organizations/:orgId/billing
PATCH /api/organizations/:orgId/billing   {plan?, monthlyCostLimitUsd?, billingEmail?}
```

`GET` returns the full plan catalogue alongside the current state, so the page
does not restate it.

`PATCH` only writes the fields present. `monthlyCostLimitUsd: null` is meaningful
and clears the override; an absent field is left alone.

## Audit

`org.billing_changed` — `{ fields, plan }`.

Field **names** and the resulting plan, never the values. A billing email is
personal data and a spending limit is commercially sensitive; neither belongs in
a log with a wider read audience than billing itself. Same rule as
`project.updated`.

## Page

`/organizations/:orgId/billing` — spend against the ceiling with a progress bar
that turns amber past 80% and rose when blocked, plan selection, a custom limit,
a billing email, and per-workspace spend. It states plainly that no payment
provider is connected and that changing a plan charges nothing.

## Not built

- **Payment processing, invoices, receipts, dunning, proration.** All of it
  needs a merchant account and a provider account this deployment does not have.
- **Per-seat pricing.** Membership counts exist, but nothing charges on them.
- **Hard stop mid-run.** A full run that crosses the ceiling between steps
  continues to the end of the current step; the next run is refused.
