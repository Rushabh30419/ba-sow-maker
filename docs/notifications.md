# Notifications

In-app only, and **pull rather than push**: the navbar badge polls once a
minute.

Everything announced here is something the user started and then walked away
from, so "it is there when they come back" is the whole requirement. A minute of
latency costs nothing and a socket would cost a connection per open tab.

## What is announced

| Type | When | Link |
| --- | --- | --- |
| `job.completed` | A full-flow run finished with at least one deliverable | the project |
| `job.failed` | A full-flow run produced nothing, with the reason | the project |
| `document.failed` | An uploaded document could not be extracted or indexed | the project |

**A cancellation is not announced.** The user is the one who cancelled it.

`document.failed` matters more than it looks: the upload itself returns `201`
even when processing fails, by design (see [knowledge.md](knowledge.md)), so
without this the only sign a document is not being retrieved is a status column
nobody is watching.

## notify() never throws

A notification is a side effect of an action, never the point of it. Failing a
completed generation run because its notification row could not be written would
be absurd, so `notify` logs and returns.

## Links are forced to stay in-app

`safeLink` rejects a scheme, a protocol-relative `//host` and any path not rooted
at `/`. Everything writing a notification today is server-side, but the value is
rendered as an `href` in the navbar, and "the destination is always this app" is
worth enforcing at the door rather than trusting every future caller.

Titles truncate at 200 characters and bodies at 1000, since both can carry a
provider's error text.

## API

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/notifications?unread=1&take=20` | Returns `{notifications, unreadCount}`; `take` is clamped to 1..100 |
| `POST` | `/api/notifications/read` | `{ids: [...]}` or `{}` for all |

`unreadCount` is always the total, not the count of the page returned, because
the badge shows the total.

Marking read is one `updateMany` scoped by `userId` **in the same statement**, so
an id belonging to somebody else matches nothing. There is no lookup to 404 on
and nothing is revealed either way. An empty `ids` array means "all", not
"none" — an empty selection is not a request to do nothing.

## The badge

`src/components/NotificationBell.tsx`. Polls `/api/notifications`, shows an
unread count capped at `9+`, and marks all read optimistically because the badge
is the whole point of the click. A failed poll is silent: the next tick tries
again.

## Not built

- **Email.** There is no mail transport in this application yet; the same gap
  keeps organization invitations to a copied link (see
  [organizations.md](organizations.md)). Notification rows are the natural
  source for a digest once one exists.
- **Invitation notifications.** An invitee usually has no account yet, so there
  is no `userId` to write the row against.
