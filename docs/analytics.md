# Analytics

`src/lib/analytics.ts`. Where a workspace's provider spend actually goes.

The dashboard already showed two totals. A total tells you that you spent money,
not which project or which model spent it, so this adds the breakdowns:

| Cut | Grouped by |
| --- | --- |
| Daily | `date_trunc('day', created_at)` |
| Model | `provider` + `model` together |
| Call type | `kind` (`step`, `chat`, `full_flow`, `embedding`, `search`) |
| Project | `project_id`, resolved to names |

Model is keyed as `provider/model`, because a model name is only unique within a
provider — `openai/gpt-4o-mini` and `openrouter/openai/gpt-4o-mini` are different
line items with different prices.

Everything is aggregated in the database. Pulling usage rows into the process to
add them up is the same defect already fixed on the dashboard and the project
list.

## Capability

`usage.read`, resolved against the workspace with `authorizeTenant`. OWNER,
ADMIN and MANAGER have it; a CONTRIBUTOR does not. Cost is a commercial fact
about the workspace, not a fact about the work.

Requesting a workspace you are not a member of is a 403 from `authorizeTenant`,
before any aggregate runs.

## Range

`from` and `to` are optional. The default window is the last 30 days and the
maximum is **400**.

Both are validated rather than coerced: an unparseable date is a 400, not a
silent `Invalid Date` that widens the query to everything. These values come
from a query string, and an uncapped range is an invitation to aggregate the
whole table.

## Deleted projects

Usage that outlived its project is labelled `Deleted project`, and usage with no
project at all (embeddings, web search) is labelled `No project`. Neither is
dropped: the spend happened, and hiding it would make the breakdown disagree
with the total.

## CSV

```
GET /api/analytics/usage?format=csv&from=...&to=...
```

Every field goes through `csvField`, which fixes two separate problems the
previous hand-rolled export had.

**Column shifting.** Values were interpolated straight into the line. A model
name is user input — `project.model` is a free text field — so a model called
`gpt-4o,evil` moved every column after it by one.

**Formula injection.** A field beginning `=`, `+`, `-` or `@` is executed as a
formula when the file is opened in Excel or Sheets. `csvField` prefixes those
with an apostrophe, which is the standard defence and has to happen for the
download to be safe to open. Verified live: a usage row whose model was
`=cmd|'/c calc'!A1,injected` exports as `"'=cmd|'/c calc'!A1,injected"` — one
field, inert.

## API

| Method | Path | Who |
| --- | --- | --- |
| `GET` | `/api/analytics/usage?tenantId=&from=&to=&format=` | Anyone with `usage.read` in that workspace |
| `GET` | `/api/admin/usage?tenantId=&kind=&from=&to=&format=&page=&perPage=` | Platform admins only |

The admin route is platform-wide and now shares the same range validation and
CSV writer. It previously took an unbounded 10 000 row dump with no date filter.

## Page

`/analytics` — totals, a daily cost bar chart, and the three breakdown tables
with a cost bar behind each row. A 403 renders as an explanation of which roles
can see cost, not as an error.

Costs are shown to four decimal places below a cent, because provider calls are
routinely fractions of a cent and rounding to two shows every row as `$0.00`.
