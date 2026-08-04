# UI

This module fixed defects rather than restyling. Four of them.

## 1. No visible keyboard focus

A focus ring existed on form inputs and nowhere else, so a keyboard user could
not see where they were on any button, link, tab, card or menu item. That is a
WCAG 2.4.7 failure across the whole application.

One rule in `globals.css` now covers every interactive element:

```css
:where(a, button, [role="button"], [role="option"], [role="menuitem"],
       input, select, textarea, summary, [tabindex]):focus-visible {
  outline: 2px solid var(--brand-primary, #7c3aed);
  outline-offset: 2px;
}
```

`:focus-visible` rather than `:focus`, so a mouse click does not leave a ring
behind. `:where()` keeps specificity at zero, so any component that wants its
own focus treatment still wins without `!important`.

A **skip link** is now the first thing in the body. It is off-screen until
focused and lands on `#main`, which is a `div` with `tabIndex={-1}` rather than
a `<main>`: every page already renders its own `<main>`, and two on one page is
invalid.

## 2. Every internal link reloaded the whole application

27 anchors across 16 files pointed at in-app routes with a plain `<a href>`.
Each click threw away the loaded application and downloaded it again — the
navbar, the sidebar, the "back to projects" links, the login/register
cross-links. They are `next/link` now.

Anchors that point at `/api/...` were deliberately **left alone**: those are
file downloads (`?format=docx`, `?format=csv`), not client routes, and routing
them through the client router would break the download.

## 3. Reduced motion was ignored

`prefers-reduced-motion: reduce` exists because motion makes some people
physically ill. Every animation here is decorative and none carries meaning, so
they collapse to nothing under that setting.

The one exception is `.anim-spin`: a spinner that does not move says nothing at
all, so it keeps turning, slowly.

## 4. Settings reported success it had not had

`save()` on the settings page ignored the response entirely. A rejected colour
or an oversized logo still flashed "Saved" while the edit was silently lost.
It now reads the status and shows the server's message.

The `alert()` for an oversized image is gone with it. A modal dialog blocks the
browser, cannot be styled, and drops a screen reader user out of the form's
flow; the message is inline with `role="alert"` instead.

`confirm()` on destructive actions is **kept**. It is native, accessible,
needs no dependency, and cannot be dismissed accidentally — a hand-rolled modal
would be more code and less reliable.

## Accessible names

Icon-only buttons carry an `aria-label` and their icon carries
`aria-hidden="true"`, so a screen reader announces the action once rather than
reading a decorative glyph. The account menu gained `aria-haspopup`,
`aria-expanded` and a label to match the workspace switcher, which already had
them.

## Still open

- **No automated accessibility test.** The checks here were manual greps and
  live inspection. An axe pass in CI would catch regressions; nothing does today.
- **Contrast is unverified.** The palette looks fine but no ratio has been
  measured, and workspace branding lets anyone set a colour that fails.
- **Dark mode is partial.** `ThemeProvider` and `.sidebar-dark` exist, but most
  surfaces are light-only.
