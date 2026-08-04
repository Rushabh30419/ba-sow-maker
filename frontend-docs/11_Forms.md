# Forms Reference - BA SOW Maker

Complete specification for all 15 forms in the BA SOW Maker frontend application.

---

## Table of Contents

1. [Login Form](#1-login-form)
2. [Registration Form](#2-registration-form)
3. [New Project Form](#3-new-project-form)
4. [Profile Form](#4-profile-form)
5. [Password Change Form](#5-password-change-form)
6. [Global Settings Form](#6-global-settings-form)
7. [Workspace Branding Form](#7-workspace-branding-form)
8. [Admin Pricing Form](#8-admin-pricing-form)
9. [Admin Settings Form](#9-admin-settings-form)
10. [Admin Search Configuration Form](#10-admin-search-configuration-form)
11. [Organization Create Form](#11-organization-create-form)
12. [Billing Configuration Form](#12-billing-configuration-form)
13. [Chat Input Form](#13-chat-input-form)
14. [Brief Edit Form](#14-brief-edit-form)
15. [Project Inline Edit Form](#15-project-inline-edit-form)

---

## 1. Login Form

**Location:** `app/(auth)/login/page.tsx`  
**Component:** `<LoginForm />` (inline in page component)  
**Route:** `/login`

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| email | `email` | "Enter your email address" | HTML5 `type="email"`, `required`, `autoComplete="email"` | Yes |
| password | `password` | "Enter your password" | HTML5 `type="password"`, `required`, `autoComplete="current-password"` | Yes |

### Submit Handler

```
POST /api/auth/login
Content-Type: application/json

Body:
{
  "email": string,
  "password": string
}
```

### Success Behavior

- **Response:** `{ user: { id, email, name, role }, token: string }`
- **Action:** Server sets `httpOnly` session cookie via `Set-Cookie` header
- **Redirect:** Client-side `router.push('/projects')` or `router.refresh()` to dashboard
- **State Update:** Auth context updated with user object; last login timestamp recorded server-side

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Invalid credentials | API (401) | Red text below form / flash alert banner | "Invalid email or password" (generic, no enumeration) |
| Account suspended | API (403) | Flash alert banner | "Your account has been suspended. Contact administrator." |
| Rate limited | API (429) | Flash alert banner | "Too many login attempts. Please try again later." |
| Network error | fetch catch | Flash alert banner | "Network error. Please check your connection." |

### Loading State

- Submit button text changes from "Sign In" to "Signing in..."
- Button disabled attribute set to `true`
- Optional: Spinner icon (`fa-spinner fa-spin`) appended to button text
- No overlay; form remains interactive for cancellation

### Accessibility

- `<label htmlFor="email">` and `<label htmlFor="password">` with visible labels
- `aria-describedby` on inputs pointing to error message containers
- `aria-invalid="true"` when validation errors present
- `role="alert"` on error message container for screen reader announcement
- `autoComplete` attributes for password manager integration
- Focus management: On submit, focus remains on first invalid field or submit button

### Security Considerations

- **Timing-safe comparison:** Server uses `crypto.timingSafeEqual` (or equivalent) for password verification alongside a decoy bcrypt hash to prevent timing attacks
- **No CSRF tokens needed:** Relies on SameSite cookie attribute (default `Lax`)
- **Rate limiting:** 10 requests per minute per IP/email combination enforced server-side
- **Generic error messages:** Does not reveal whether email exists or password is wrong
- **Password field:** Never logged; transmitted over HTTPS only

---

## 2. Registration Form

**Location:** `app/(auth)/register/page.tsx`  
**Component:** `<RegisterForm />` (inline in page component)  
**Route:** `/register`

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| name | `text` | "Your full name" | `required`, `minLength=2`, `maxLength=100`, `autoComplete="name"` | Yes |
| email | `email` | "Enter your email address" | `type="email"`, `required`, `autoComplete="email"` | Yes |
| password | `password` | "Create a password" | `type="password"`, `required`, `minLength=12`, `autoComplete="new-password"` | Yes |
| confirmPassword | `password` | "Confirm your password" | `type="password"`, `required`, must match password field, `autoComplete="new-password"` | Yes |

### Additional Client-Side Validation

- Password strength indicator (optional visual feedback):
  - Length >= 12 characters
  - Contains at least one uppercase letter
  - Contains at least one lowercase letter
  - Contains at least one number
  - Contains at least one special character
- Real-time match validation between `password` and `confirmPassword` fields

### Submit Handler

```
POST /api/auth/register
Content-Type: application/json

Body:
{
  "name": string,
  "email": string,
  "password": string
}
```

Note: `confirmPassword` is validated client-side only; not sent to server.

### Success Behavior

- **Response:** `{ user: { id, email, name, role }, token: string }`
- **Action:** Server creates User record, personal Organization, initial Tenant, sets session cookie
- **Redirect:** `router.push('/projects')` to dashboard
- **Side Effects:** First registered user (matching `ADMIN_EMAIL` env var) automatically granted `admin` role

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Email already exists | API (409) | Red text below email field | "An account with this email already exists" |
| Password too weak | API (400/validation) | Red text below password field | "Password does not meet requirements" |
| Invalid input format | Zod validation (400) | Field-level red text | Per-field validation messages |
| Rate limited | API (429) | Flash alert banner | "Too many registration attempts. Please try again later." |
| Network error | fetch catch | Flash alert banner | "Network error. Please check your connection." |

### Loading State

- Submit button: "Create Account" -> "Creating account..."
- Button disabled during submission
- Spinner icon on button
- Fields remain readable but not editable (or editable, depending on implementation)

### Accessibility

- All fields have associated `<label>` elements
- Password fields use `aria-describedby` for strength requirements list
- Error summary at top of form with `role="alert"` and links to invalid fields via `href="#field-id"`
- `aria-live="polite"` region for real-time password strength feedback
- Tab order follows visual layout: name -> email -> password -> confirm -> submit

### Security Considerations

- **Rate limiting:** 5 registrations per minute per IP
- **Password hashing:** bcryptjs with appropriate cost factor (server-side)
- **No plaintext logging:** Password never appears in logs or error responses
- **Email normalization:** Server lowercases and trims email before lookup/storage
- **First-user admin:** Only applies if email matches `ADMIN_EMAIL`; otherwise standard `user` role

---

## 3. New Project Form

**Location:** `app/projects/new/page.tsx`  
**Component:** `<NewProjectForm />`  
**Route:** `/projects/new`

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| name | `text` | "Project name" | `required`, `maxLength=200` | Yes |
| clientName | `text` | "Client name" | `maxLength=200` | No |
| requirements | RichEditor (MD) | "Describe project requirements..." | None (free-text markdown) | No |
| files | `file[]` (multiple) | "Upload documents" | Max size per file: 10MB (server-enforced); Accepted types: .pdf, .docx, .txt, .md | No |
| provider | `select` | "Select AI provider" | Must be valid provider enum value | Yes (default from tenant settings) |
| model | `select` | "Select AI model" | Must be valid model for selected provider | Yes (default from tenant settings) |

### RichEditor Component Details

- Based on a lightweight Markdown editor (likely TipTap, Plate, or custom textarea with preview)
- Supports: bold, italic, headings, lists, code blocks, links
- Outputs raw Markdown text string
- No client-side Markdown validation beyond non-empty check (if required)

### File Upload Handling

- Multiple file selection via `<input type="file" multiple>`
- Client-side preview: filename, size, type displayed in upload list
- File validation (client-side):
  - MIME type whitelist: `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `text/markdown`
  - Individual file size warning at 5MB (soft), hard reject at 10MB (server)
- Upload progress: Not implemented (synchronous form submission)

### Submit Handler

This is a **multi-step submission**:

**Step 1 - Create Project:**
```
POST /api/projects
Content-Type: application/json

Body:
{
  "name": string,
  "clientName?: string,
  "requirements?: string,
  "provider": string,
  "model": string,
  "tenantId": string (from auth context)
}
```

**Step 2 - Upload Documents (if files selected):**
```
POST /api/projects/[id]/documents
Content-Type: multipart/form-data

Body (FormData):
- files: File[]
- projectId: string (from Step 1 response)
```

Documents are uploaded sequentially or as a batch after project creation.

### Success Behavior

- **Step 1 Response:** `{ id: projectId, ...projectFields }`
- **Step 2 Response:** `{ documents: [{ id, filename, mimeType, status }] }`
- **Redirect:** `router.push('/projects/[id]')` to newly created project detail page
- **Flash Message:** "Project created successfully" (green banner)
- **State Update:** Projects list cache invalidated/refetched

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Name required | HTML5 validation | Browser tooltip | "Please enter a project name" |
| Invalid provider/model | API (400) | Flash alert banner | "Invalid AI provider or model selection" |
| File too large | API (413) | Per-file error in upload list | "File 'X' exceeds maximum size limit" |
| Unsupported file type | API (400) | Per-file error in upload list | "Unsupported file type for 'X'" |
| Quota exceeded | API (402/payment_required) | Flash alert banner | "Document storage quota exceeded" |
| Network error | fetch catch | Flash alert banner | "Failed to create project. Please retry." |

### Loading State

- Submit button: "Create Project" -> "Creating..."
- Full-button spinner with disabled state
- During document upload: Progress bar or indeterminate spinner per file
- Form fields disabled during submission to prevent double-submit
- Optional: Overlay/backdrop to prevent interaction

### Accessibility

- `aria-label` on file input (custom styled trigger element)
- Screen reader announces number of files selected: "N files selected"
- Provider/Model dropdowns have `aria-describedby` for help text
- Error messages associated via `aria-labelledby`
- Focus trap within modal if form is in a modal dialog
- Skip-to-content link available if page has navigation chrome

### Security Considerations

- **File upload security:**
  - Server validates MIME type (magic bytes, not just extension)
  - File size limit enforced by Next.js `maxBodyBytes` config (default 10MB)
  - Files stored with generated UUID names (not original filenames)
  - No direct file execution path (stored outside public directory)
- **XSS in requirements:** Content rendered via Markdown sanitizer; no `dangerouslySetInnerHTML` without sanitization
- **Tenant isolation:** `tenantId` extracted from auth context, not from form body (prevents cross-tenant project creation)

---

## 4. Profile Form

**Location:** `components/profile/ProfileCard.tsx`  
**Component:** `<ProfileCard />`  
**Route:** Embedded in settings or profile page

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| displayName | `text` | "Display name" | `required`, `minLength=1`, `maxLength=100` | Yes |
| email | `email` | (user's email) | `readOnly`, `disabled` | N/A (display only) |

### Submit Handler

```
PATCH /api/users/me
Content-Type: application/json

Body:
{
  "name": string
}
```

Email is display-only and cannot be changed through this form.

### Success Behavior

- **Response:** `{ user: { id, email, name, updatedAt } }`
- **Flash Message:** "Profile updated successfully" (green)
- **State Update:** Auth context user.name updated; header/display name refreshes
- **No redirect:** In-place update (inline edit feel)

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Name required | HTML5 validation | Browser tooltip | "Please enter a display name" |
| Name too long | API (400) | Red text below field | "Name must be under 100 characters" |
| Unauthorized | API (401) | Redirect to /login | Session expired; please sign in again |
| Network error | fetch catch | Red text below form | "Failed to update profile" |

### Loading State

- Save button: "Save" -> "Saving..."
- Button disabled + spinner
- No full-page loading indicator

### Accessibility

- Email field has `ariareadonly="true"` and `disabled` attribute
- Save button has clear `aria-label="Save profile changes"`
- Success/error announcements via `aria-live="polite"` region

### Security Considerations

- **Own resource only:** API route verifies JWT `sub` matches requested user ID (implicit via /users/me)
- **No email change here:** Email modification requires separate verified flow (not implemented)
- **Input sanitization:** Name trimmed and length-limited server-side

---

## 5. Password Change Form

**Location:** `components/profile/ProfileCard.tsx` (tab or expandable section)  
**Component:** `<PasswordChangeForm />` (within ProfileCard)

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| currentPassword | `password` | "Current password" | `required`, `autoComplete="current-password"` | Yes |
| newPassword | `password` | "New password" | `required`, `minLength=12`, `autoComplete="new-password"` | Yes |
| confirmNewPassword | `password` | "Confirm new password" | `required`, must match newPassword, `autoComplete="new-password"` | Yes |

### Client-Side Validation

- New password minimum 12 characters (enforced by HTML5 `minLength`)
- Confirm password must exactly match new password (JavaScript comparison)
- New password must differ from current password (client-side check, also server-side)
- Optional: Password strength meter with visual indicator

### Submit Handler

```
PUT /api/auth/password
Content-Type: application/json

Body:
{
  "currentPassword": string,
  "newPassword": string
}
```

`confirmNewPassword` validated client-side only.

### Success Behavior

- **Response:** `{ success: true, message: "Password updated" }`
- **Side Effects (Server):**
  - Password re-hashed with bcryptjs
  - Token version incremented (invalidates all other sessions)
  - Old session cookie refreshed with new claims
- **Flash Message:** "Password updated successfully. You have been signed out of all other sessions." (green)
- **Form Reset:** All password fields cleared
- **State Update:** If token version changed, may require re-authentication on other tabs

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Current password incorrect | API (401/400) | Red text below currentPassword | "Current password is incorrect" |
| New password too short | API (400) | Red text below newPassword | "Password must be at least 12 characters" |
| Passwords do not match | Client-side JS | Red text below confirmNewPassword | "Passwords do not match" |
| Same as old password | API (400) | Red text below newPassword | "New password must be different from current password" |
| Rate limited | API (429) | Flash alert banner | "Too many password change attempts" |

### Loading State

- Button: "Update Password" -> "Updating..."
- Disabled + spinner
- Fields not disabled (user can still edit/cancel)

### Accessibility

- All password fields have visible labels
- Toggle visibility button (eye icon) with `aria-label="Toggle password visibility"`
- Error container: `role="alert"`
- Success message: `aria-live="assertive"` for immediate announcement

### Security Considerations

- **Token version increment:** Critical security feature - all other sessions invalidated
- **Current password verification:** Must succeed before allowing change (prevents unauthorized changes if user steps away)
- **Rate limiting:** Prevents brute-force password change attacks
- **No password logging:** Never logged or included in error responses
- **Password strength:** 12+ chars enforced; consider additional complexity rules

---

## 6. Global Settings Form

**Location:** `app/settings/page.tsx`  
**Component:** `<SettingsForm />`  
**Route:** `/settings` (admin-only)

### Field Inventory

| Field | Type | Default | Validation Rules | Required |
|-------|------|---------|------------------|----------|
| appName | `text` | "BA SOW Maker" | `maxLength=100` | No |
| logoUrl | `url` | "/logo.svg" | Valid URL format | No |
| watermarkUrl | `url` | "" | Valid URL format | No |
| primaryColor | `color` | "#2563eb" | Valid hex color | No |
| secondaryColor | `color` | "#64748b" | Valid hex color | No |
| accentColor | `color` | "#f59e0b" | Valid hex color | No |
| ai_instructions | `textarea` | "" | `maxLength=5000` | No |
| sow_format | `textarea` | "" | `maxLength=10000` | No |

### Color Picker Implementation

- Native `<input type="color">` or custom color picker component
- Preview swatch showing selected color
- Hex value displayed in adjacent text input for precise entry

### Submit Handler

```
PUT /api/settings
Content-Type: application/json

Body:
{
  "appName?: string,
  "logoUrl?: string,
  "watermarkUrl?: string,
  "primaryColor?: string,
  "secondaryColor?: string,
  "accentColor?: string,
  "ai_instructions?: string,
  "sow_format?: string
}
```

Partial update supported - only changed fields sent.

### Success Behavior

- **Response:** `{ settings: { ...allSettings } }`
- **Flash Message:** "Settings saved successfully" (green)
- **State Update:** Settings applied immediately (color theme updates, logo refresh)
- **No redirect:** In-place save

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Invalid color format | API (400) | Red text below field | "Invalid color format. Use hex (#RRGGBB)" |
| URL invalid | API (400) | Red text below field | "Invalid URL format" |
| Text too long | API (400) | Red text below field | "Text exceeds maximum length" |
| Not admin | API (403) | Redirect or flash | "You do not have permission to modify settings" |

### Loading State

- Save button: "Save Settings" -> "Saving..."
- Disabled + spinner
- Per-field saving indicator optional (for auto-save implementations)

### Accessibility

- Color pickers have `aria-label` describing which color they control
- Textareas have character count displays with `aria-live` updates
- Grouping: `<fieldset>` and `<legend>` for related setting groups (Branding, AI, Format)
- Success/error in `role="status"` region

### Security Considerations

- **Admin-only:** `requireAdmin()` guard on API route
- **HTML in ai_instructions/sow_format:** Stored as plain text; rendered through Markdown sanitizer (no raw HTML execution)
- **Logo/watermark URLs:** Validated as URLs; should be same-origin or allowed CDN to prevent injection
- **No secret leakage:** Settings endpoint never returns env vars or secrets

---

## 7. Workspace Branding Form

**Location:** `components/workspaces/WorkspaceBranding.tsx`  
**Component:** `<WorkspaceBranding />`  
**Route:** Embedded in workspace settings page

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| appName | `text` | "Workspace name" | `maxLength=100` | No |
| logo | `file` | "Upload logo" | Image only; max 1.5MB (1,572,864 bytes); types: png, svg, jpg, jpeg | No |
| primaryColor | `color` | "#" | Valid hex color | No |
| secondaryColor | `color` | "#" | Valid hex color | No |
| accentColor | `color` | "#" | Valid hex color | No |

### Logo Upload Specifics

- **Size Limit:** 1,528,640 bytes (~1.5 MB) - strictly enforced
- **Accepted Types:** `image/png`, `image/svg+xml`, `image/jpeg`, `image/jpg`
- **Preview:** Client-side image preview using `URL.createObjectURL()` after selection
- **Dimensions:** Recommended 200x200px (not enforced, but UI shows warning if extreme aspect ratio)
- **Storage:** Uploaded to server; stored in workspace-specific storage path or base64 in settings JSON

### Submit Handler

```
PUT /api/workspaces/[id]/settings
Content-Type: multipart/form-data (if logo) or application/json (if no logo)

Body (JSON):
{
  "appName?: string,
  "primaryColor?: string,
  "secondaryColor?: string,
  "accentColor?: string
}

Body (FormData with logo):
- logo: File (the image file)
- settings: JSON.stringify({ appName, primaryColor, secondaryColor, accentColor })
```

### Success Behavior

- **Response:** `{ workspace: { id, settings: { appName, logoUrl, ...colors } } }`
- **Flash Message:** "Workspace branding updated" (green)
- **Logo Preview:** Updated immediately from response `logoUrl`
- **State Update:** Workspace context/branding cache invalidated

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Logo too large (>1.5MB) | Client-side JS | Red text below file input | "Logo must be under 1.5MB" |
| Logo wrong type | Client-side JS / API (400) | Red text below file input | "Logo must be PNG, SVG, or JPG" |
| Not workspace admin | API (403) | Flash alert banner | "Only workspace admins can update branding" |
| Workspace not found | API (404) | Flash alert banner | "Workspace not found" |

### Loading State

- Upload progress bar for logo file (if using XMLHttpRequest with progress)
- Or: Spinner on save button with "Uploading..." text
- Button disabled during request

### Accessibility

- File input has `accept="image/png,image/svg+xml,image/jpeg,image/jpg"` attribute
- `aria-label="Upload workspace logo"` on custom file trigger
- Image preview has `alt="Logo preview"` if rendered as `<img>`
- Color inputs described by "Primary brand color" etc.
- Error announcements in live region

### Security Considerations

- **File validation:** Double-validated (client + server); server checks magic bytes
- **Logo storage:** Stored with UUID filename; served through controlled endpoint (not direct file access)
- **Image processing:** If server resizes/compresses, uses trusted library (sharp/jimp)
- **SVG risk:** SVG files sanitized or converted to PNG to prevent XSS via SVG scripting
- **Authorization:** Tenant membership checked; only `owner` or `admin` TenantRole can update

---

## 8. Admin Pricing Form

**Location:** `app/admin/pricing/page.tsx`  
**Component:** `<PricingForm />`  
**Route:** `/admin/pricing` (admin-only)

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| provider | `select` | "Select provider" | Must be valid provider key (openai, anthropic, deepseek, groq, minimax, openrouter, glm) | Yes |
| model | `text` | "e.g., gpt-4o" | `required`, `maxLength=100`, alphanumeric+dots/hyphens | Yes |
| pricePer1MInput | `number` | "0.00" | `required`, `min=0`, `step=0.0001`, max 6 decimal places | Yes |
| pricePer1MOutput | `number` | "0.00" | `required`, `min=0`, `step=0.0001`, max 6 decimal places | Yes |

### Dynamic Behavior

- When provider changes, model field may show autocomplete or default suggestions
- Existing provider+model combinations show warning: "This will overwrite existing pricing"

### Submit Handler

```
POST /api/admin/pricing
Content-Type: application/json

Body:
{
  "provider": string,
  "model": string,
  "pricePer1MInput": number,
  "pricePer1MOutput": number
}
```

Creates new or updates existing pricing entry (upsert semantics).

### Success Behavior

- **Response:** `{ pricing: { id, provider, model, pricePer1MInput, pricePer1MOutput } }`
- **Flash Message:** "Pricing saved" (green)
- **Table Update:** Pricing table row added/updated without full page reload (optimistic UI or refetch)

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Missing fields | HTML5 / Zod (400) | Per-field red text | "All fields are required" |
| Negative price | API (400) | Red text below field | "Price cannot be negative" |
| Invalid provider | API (400) | Red text below field | "Unknown AI provider" |
| Not admin | API (403) | Redirect to / | "Access denied" |
| Duplicate entry | API (409 or 200) | Info message | "Pricing updated (was already configured)" |

### Loading State

- Button: "Add Pricing" -> "Adding..."
- Disabled + spinner
- Table may show skeleton loading state for pricing list

### Accessibility

- Pricing table has `role="grid"` or semantic `<table>` with proper `<th>` scope
- Form has `aria-labelledby="pricing-form-heading"`
- Number inputs have `aria-describedby` for unit label ("per 1 million tokens")
- Error summaries link to invalid fields

### Security Considerations

- **Admin-only:** `requireAdmin()` enforcement
- **Price bounds:** Server validates prices are within reasonable range (prevent $99999/token entries)
- **No SQL injection:** Prisma parameterized query for upsert
- **Audit trail:** Pricing changes should be logged (implementation dependent)

---

## 9. Admin Settings Form

**Location:** `app/admin/settings/page.tsx`  
**Component:** `<AdminSettingsForm />`  
**Route:** `/admin/settings` (admin-only)

### Field Inventory

This form manages global `Setting` key-value pairs. Fields are dynamically rendered based on known setting keys:

| Key | Type | Default | Validation | Description |
|-----|------|---------|------------|-------------|
| app_name | `text` | "BA SOW Maker" | maxLength=100 | Application display name |
| default_provider | `select` | "openai" | Valid provider | Default AI provider |
| default_model | `text` | "gpt-4o" | maxLength=100 | Default AI model |
| max_tokens_per_request | `number` | 16000 | min=1000, max=128000 | Max output tokens |
| allow_registration | `checkbox` | true | boolean | Enable self-registration |
| require_email_verification | `checkbox` | false | boolean | Require email verification |
| session_timeout_minutes | `number` | 1440 (24h) | min=5, max=525600 | Session duration |
| storage_quota_mb | `number` | 1024 | min=100, max=102400 | Per-tenant storage limit |
| enable_web_search | `checkbox` | true | boolean | Enable web search feature |
| maintenance_mode | `checkbox` | false | boolean | Take site offline |

### Layout

- Grouped into sections using `<fieldset>`: General, AI Defaults, Security, Storage, Features
- Each field has label, input, and description text
- Checkboxes render as toggle switches (custom CSS)

### Submit Handler

```
PATCH /api/admin/settings
Content-Type: application/json

Body:
{
  "settings": [
    { "key": "app_name", "value": "BA SOW Maker" },
    { "key": "default_provider", "value": "openai" },
    ... // all changed key-value pairs
  ]
}
```

Sends only modified settings (diff-based submission).

### Success Behavior

- **Response:** `{ settings: { key: value, ... }, updated: string[] }`
- **Flash Message:** "Settings updated" (green)
- **Immediate effect:** Some settings take effect immediately (maintenance_mode, allow_registration); others require cache refresh

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Unknown setting key | API (400) | Console warning (silently ignored) | N/A (key skipped) |
| Invalid value type | API (400) | Red text below field | "Invalid value for this setting" |
| Out of range | API (400) | Red text below field | "Value out of allowed range" |
| Not admin | API (403) | Redirect | "Access denied" |

### Loading State

- Save button: "Save Settings" -> "Saving..."
- Disabled + spinner
- Individual field spinners if saving incrementally

### Accessibility

- Fieldsets with `<legend>` for each group
- Toggles have `role="switch"`, `aria-checked`, `aria-label`
- Settings table (if tabular view) uses proper `<thead>`, `<tbody>`, scope attributes
- Saved confirmation announced to screen readers

### Security Considerations

- **Admin-only:** Strict access control
- **Whitelist keys:** Server only allows updates to predefined setting keys (rejects arbitrary key injection)
- **Type coercion:** Server validates value matches expected type for each key
- **Sensitive settings:** Some keys (like those containing URLs or external references) sanitized
- **No secret exposure:** Settings endpoint filters out any keys that contain sensitive values

---

## 10. Admin Search Configuration Form

**Location:** `app/admin/search/page.tsx`  
**Component:** `<SearchConfigForm />`  
**Route:** `/admin/search` (admin-only)

### Field Inventory

| Field | Type | Options | Validation Rules | Required |
|-------|------|---------|------------------|----------|
| webSearchProvider | `select` | tavily, brave | Must be one of the two options | Yes |
| dailyLimit | `number` | N/A | `required`, `min=0`, `max=1000`, integer | Yes |

### Submit Handler

```
PATCH /api/admin/settings
Content-Type: application/json

Body:
{
  "settings": [
    { "key": "web_search_provider", "value": "tavily" },
    { "key": "web_search_daily_limit", "value": "50" }
  ]
}
```

Uses same admin settings endpoint as Form #9.

### Success Behavior

- **Response:** Standard admin settings response
- **Flash Message:** "Search configuration updated" (green)
- **Effect:** Changes apply to next web search request (no restart needed)

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Invalid provider | API (400) | Red text below select | "Must be tavily or brave" |
| Invalid limit | API (400) | Red text below number | "Limit must be 0-1000" |
| Missing API key | API (400) | Warning banner | "API key for selected provider not configured" |

### Loading State

- Standard save button loading state

### Accessibility

- Select has `aria-label="Web search provider"`
- Number input has `aria-describedby` explaining what the limit controls
- Warning about missing API key uses `role="alert"`

### Security Considerations

- **Admin-only enforcement**
- **Provider validation:** Only whitelisted provider strings accepted
- **API key check:** Server warns if `TAVILY_API_KEY` or `BRAVE_API_KEY` not set (does not expose key value)

---

## 11. Organization Create Form

**Location:** `app/organizations/page.tsx`  
**Component:** `<OrgCreateForm />` (modal or inline section)  
**Route:** `/organizations`

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| name | `text` | "Organization name" | `required`, `minLength=2`, `maxLength=100` | No |

### Slug Generation

- Organization slug auto-generated from name: lowercase, hyphenated, unique
- Client-side preview: "URL: ba-sow-maker.com/orgs/{generated-slug}"
- Conflict checking: Debounced API call to check slug availability as user types

### Submit Handler

```
POST /api/organizations
Content-Type: application/json

Body:
{
  "name": string,
  "slug?: string  // auto-generated if not provided
}
```

### Success Behavior

- **Response:** `{ organization: { id, name, slug, ownerId, ... } }`
- **Redirect:** `router.push('/organizations')` or `router.push('/orgs/[slug]')`
- **Flash Message:** "Organization created" (green)
- **Side Effects:** Creator automatically added as owner member

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Name required | HTML5 validation | Browser tooltip | "Please enter an organization name" |
| Slug conflict | API (409) | Red text below name | "An organization with similar name already exists" |
| Org limit reached | API (403) | Flash alert banner | "Maximum organizations reached for your plan" |
| Unauthorized | API (401) | Redirect to /login | Please sign in |

### Loading State

- Button: "Create Organization" -> "Creating..."
- Disabled + spinner
- Slug availability check shows inline spinner during debounce

### Accessibility

- Slug preview has `aria-live="polite"` for dynamic updates
- Availability indicator (checkmark/X icon) has `aria-label` describing status
- Form in modal: `role="dialog"`, `aria-modal="true"`, focus trap

### Security Considerations

- **Authenticated only:** JWT required
- **Slug uniqueness:** Enforced via database unique index
- **Slug sanitization:** Server strips special characters, prevents slug manipulation
- **Ownership:** Current user set as ownerId; not configurable via form (prevents takeover)

---

## 12. Billing Configuration Form

**Location:** `app/organizations/[orgId]/billing/page.tsx`  
**Component:** `<BillingForm />`  
**Route:** `/organizations/[orgId]/billing`

### Field Inventory

| Field | Type | Options/Default | Validation Rules | Required |
|-------|------|------------------|------------------|----------|
| plan | `select` | free, pro, enterprise | Valid plan identifier | Yes |
| monthlyLimit | `number` | 0 (unlimited) | `required`, `min=0`, `max=999999`, integer | Yes |
| billingEmail | `email` | "" | Valid email format if provided | No |

### Plan Details Displayed

- Each plan option shows:
  - Plan name
  - Price (if applicable)
  - Feature list (storage, projects, AI calls, members)
  - Current usage vs. limits

### Submit Handler

```
PATCH /api/orgs/[id]/billing
Content-Type: application/json

Body:
{
  "plan": string,
  "monthlyLimit": number,
  "billingEmail?: string
}
```

### Success Behavior

- **Response:** `{ billing: { plan, monthlyLimit, billingEmail, updatedAt } }`
- **Flash Message:** "Billing settings updated" (green)
- **UI Update:** Plan badge, limit displays, usage bars refresh

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Invalid plan | API (400) | Red text below select | "Invalid plan selected" |
| Negative limit | API (400) | Red text below number | "Limit cannot be negative" |
| Not org admin/owner | API (403) | Flash alert banner | "Only org owners can manage billing" |
| Downgrade blocked | API (409) | Flash alert banner | "Cannot downgrade; current usage exceeds plan limits" |

### Loading State

- Save button: "Update Billing" -> "Updating..."
- Disabled + spinner

### Accessibility

- Plan cards (if visual selector) have `role="radio-group"` with `aria-checked`
- Usage meters use `aria-valuenow`, `aria-valuemin`, `aria-valuemax`
- Billing email has `type="email"` with proper autocomplete

### Security Considerations

- **Org-scoped:** User must be org owner or admin (membership role check)
- **Plan validation:** Server rejects invalid/nonexistent plans
- **Limit enforcement:** Cannot set limit below current month's usage
- **No payment data:** This form does not handle credit card numbers or payment processing (that would require PCI compliance considerations)

---

## 13. Chat Input Form

**Location:** `components/chat/ChatPanel.tsx`  
**Component:** `<ChatInput />`  
**Route:** Embedded in project detail page sidebar/panel

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| message | `textarea` | "Ask about your SOW..." | `required`, non-empty after trim, `maxLength=10000` | Yes |
| attachment | `file` | "Attach file" | Optional; max 5MB; types: pdf, docx, txt, images | No |

### Special Behaviors

- **Auto-resize:** Textarea grows with content (up to max height), then scrolls
- **Keyboard shortcuts:**
  - `Enter` sends message (unless Shift+Enter for newline)
  - `Escape` cancels/drafts message
- **Character count:** Shows "N / 10,000" as user approaches limit
- **File attachment:** Shows thumbnail/name/remove button for attached file
- **Streaming response:** While AI generates, input disabled with stop button appearing

### Submit Handler

```
POST /api/projects/[id]/contexts/[contextId]/messages
Content-Type: multipart/form-data (if file) or application/json (text only)

Body (JSON):
{
  "content": string,
  "role": "user"
}

Body (FormData):
- content: string
- file: File (optional)
- role: "user"
```

### Success Behavior (Non-Streaming)

- **Response:** `{ message: { id, content, role, createdAt }, citations: [...] }`
- **UI Update:** Message appears in chat history bubble (right-aligned for user)
- **AI Response:** Automatically triggers AI generation; streaming response appears in new bubble (left-aligned)
- **Scroll:** Chat panel auto-scrolls to bottom

### Success Behavior (Streaming - SSE)

- **Response:** `text/event-stream`
- **Events:** `message_chunk` (delta text), `message_done` (complete message), `citations` (references), `error` (failure)
- **UI Update:** Tokens appear progressively in AI response bubble
- **Completion:** Citation footnotes appear; input re-enabled; send button returns

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Empty message | Client JS | Shake animation on input | (No message sent) |
| Message too long | Client JS / API (400) | Character count turns red | "Message exceeds 10,000 character limit" |
| File too large | Client JS | Red badge on attachment | "Attachment too large (max 5MB)" |
| Context not found | API (404) | Flash in chat panel | "Chat session expired. Please refresh." |
| AI generation failed | SSE `error` event | Red text in AI bubble | "Sorry, I encountered an error. Please try again." |
| Rate limited | API (429) | Banner in chat panel | "Slow down! Too many messages." |
| Network disconnect | fetch/SSE error | Retry button in AI bubble | "Connection lost. Reconnect?" |

### Loading States

- **Sending:** Send button -> spinner; input disabled
- **AI Generating:** Stop button replaces send; typing indicator dots ("...") shown
- **Attachment uploading:** Progress bar on attachment thumbnail

### Accessibility

- Textarea has `aria-label="Chat message input"`
- Character count: `aria-live="polite"` region updated on each keystroke
- Send button: `aria-label="Send message"`
- Messages use `role="log"` with `aria-live="polite"` for chat history
- Each message bubble has appropriate aria attributes
- Keyboard users: Enter sends, Shift+Enter newline clearly documented or hinted

### Security Considerations

- **Message sanitization:** User content stored and rendered through Markdown sanitizer
- **File scanning:** Uploaded attachments scanned for malware (if implemented); at minimum, MIME-type validated
- **Context isolation:** Users can only post to contexts within projects they have access to
- **No prompt injection prevention in UI:** Server-side prompt engineering handles this; client sends raw text
- **Rate limiting:** Per-user message rate limit prevents spam/flooding
- **SSE authentication:** Stream endpoint validates JWT; connection dropped if invalid

---

## 14. Brief Edit Form

**Location:** `components/projects/ProjectDetail.tsx` (embedded)  
**Component:** `<RichEditor />` configured for brief/requirements editing  
**Route:** `/projects/[id]`

### Field Inventory

| Field | Type | Placeholder | Validation Rules | Required |
|-------|------|-------------|------------------|----------|
| requirements | RichEditor (Markdown) | "Describe the project requirements, scope, deliverables..." | None (free-form) | No |

### Editor Features

- **Toolbar:** Bold, Italic, H1-H3, Lists (ordered/unordered), Code block, Link, Table, Divider
- **Mode toggle:** Write (editor) / Preview (rendered Markdown) tabs
- **Auto-save:** Debounced (500-1000ms) auto-save to API
- **Word/character count:** Status bar showing count
- **Fullscreen mode:** Option to expand editor to full viewport

### Submit Handler (Manual Save)

```
PATCH /api/projects/[id]
Content-Type: application/json

Body:
{
  "requirements": string  // Markdown content
}
```

### Auto-Save Handler

Same endpoint, triggered automatically on change after debounce period.

### Success Behavior

- **Response:** `{ project: { id, requirements, updatedAt } }`
- **Indicator:** Green checkmark or "Saved" text appears briefly (2s) in status bar
- **No redirect:** Seamless inline edit
- **Conflict handling:** If server version differs (edited elsewhere), show merge/conflict resolution UI

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Auto-save failed | API error | Red "Save failed" in status bar | Brief auto-save failed. Changes may be lost. |
| Manual save failed | API error | Flash alert banner | "Failed to save brief" |
| Conflict | API (409) | Modal dialog | "Brief was edited elsewhere. Overwrite or merge?" |
| Not authorized | API (403) | Flash alert banner | "You can edit this project" |
| Network offline | fetch catch | Warning icon in status bar | "Offline. Changes saved locally." (if local backup implemented) |

### Loading State

- Auto-save: Subtle spinner in status bar during request
- Manual save: Save button shows spinner
- No full-page blocking

### Accessibility

- Editor area: `role="textbox"`, `aria-multiline="true"`, `aria-label="Project requirements"`
- Toolbar buttons have `aria-label` for each formatting action
- Preview mode: `role="document"`, `aria-label="Requirements preview"`
- Status bar: `aria-live="polite"` for save status, word count
- Keyboard shortcuts documented in help panel (Cmd+B for bold, etc.)

### Security Considerations

- **XSS prevention:** Markdown rendered through sanitizer; no raw HTML passthrough
- **Authorization:** Project write access checked (tenant membership + project-level permissions)
- **Content length:** Server enforces maximum (e.g., 50KB) to prevent storage abuse
- **No eval():** Markdown parser does not execute script tags or event handlers

---

## 15. Project Inline Edit Form

**Location:** `components/projects/ProjectDetail.tsx` (header section)  
**Component:** `<InlineEdit />` (used twice: for name and client)  
**Route:** `/projects/[id]`

### Field Inventory

| Field | Type | Trigger | Validation Rules | Required |
|-------|------|---------|------------------|----------|
| name | `text` | Click on project name (renders inline input) | `required`, `maxLength=200` | Yes |
| clientName | `text` | Click on client name (renders inline input) | `maxLength=200` | No |

### Interaction Pattern

1. **Display mode:** Shows formatted text (project name as h1, client name as subtitle)
2. **Edit mode:** Click → text replaced with `<input>` pre-filled with current value
3. **Save:** Enter or blur → saves to API
4. **Cancel:** Escape → reverts to display mode without saving

### Submit Handler

```
PATCH /api/projects/[id]
Content-Type: application/json

Body (name edit):
{
  "name": string
}

Body (clientName edit):
{
  "clientName": string
}
```

Each field saved independently (granular PATCH).

### Success Behavior

- **Response:** `{ project: { id, name, clientName, updatedAt } }`
- **Visual:** Input replaces with updated text; subtle highlight animation
- **No flash message:** Too frequent/minor for banner; inline confirmation sufficient

### Error Behavior

| Error Type | Source | Display Method | User Message |
|------------|--------|----------------|--------------|
| Name required | Client JS | Input shakes; red border | "Project name is required" |
| Save failed | API error | Brief red toast/tooltip | "Failed to update" |
| Conflict (concurrent edit) | API (409) | Tooltip showing server value | "Updated by another user. Reload?" |

### Loading State

- During save request: Spinner icon inside or beside input (16x16)
- Input not disabled (user can continue typing; debounced save)

### Accessibility

- Editable text has `aria-label="Project name, click to edit"` in display mode
- Input in edit mode: `aria-label="Editing project name"`
- Save/cancel states announced via `aria-live="polite"`
- Focus management: Click → focus input; Escape → focus returns to display element
- Screen reader hint: "Press Enter to save, Escape to cancel"

### Security Considerations

- **Same authorization as Form #14:** Project write access required
- **Input trimming:** Server trims whitespace; prevents whitespace-only names
- **No batch operation:** Each field saved separately reduces blast radius of bugs
- **Optimistic UI:** Could show update before confirmation (with rollback on error)

---

## Cross-Cutting Form Patterns

### Common UI Components

All forms share these foundational components:

| Component | Purpose | Location |
|-----------|---------|----------|
| `<Button>` | Primary/secondary/ghost variants with loading state | `components/ui/Button.tsx` |
| `<Input>` | Text, email, password, number with error states | `components/ui/Input.tsx` |
| `<Select>` | Dropdown select with search/filter | `components/ui/Select.tsx` |
| `<Textarea>` | Multi-line input with auto-resize | `components/ui/Textarea.tsx` |
| `<ErrorBoundary>` | Catches render errors in form | `components/ErrorBoundary.tsx` |
| `<FlashAlert>` | Temporary notification banners | `components/ui/FlashAlert.tsx` |
| `<Spinner>` | Loading indicator | `components/ui/Spinner.tsx` |

### Common Validation Pattern

```typescript
// Pseudocode for typical form validation flow
const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  
  // 1. Clear previous errors
  setErrors({});
  
  // 2. Client-side validation (HTML5 + custom)
  const validationErrors = validate(formData);
  if (validationErrors.length > 0) {
    setErrors(mapFieldErrors(validationErrors));
    return; // Don't call API
  }
  
  // 3. Set loading state
  setLoading(true);
  
  try {
    // 4. API call
    const response = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
      credentials: 'same-origin', // Sends cookies
    });
    
    // 5. Handle response
    if (!response.ok) {
      const error = await response.json();
      setErrors(error.details || { general: error.error });
      return;
    }
    
    const data = await response.json();
    onSuccess(data);
    
  } catch (networkError) {
    setErrors({ general: 'Network error. Please check your connection.' });
  } finally {
    setLoading(false);
  }
};
```

### Common Security Checklist (Applied to Every Form)

- [ ] All mutations use `fetch` with `credentials: 'same-origin'` (cookie auth)
- [ ] Form actions only accept POST/PATCH/PUT (no GET mutations)
- [ ] File uploads validated by both client (UX) and server (security)
- [ ] Error messages don't leak internal details (stack traces, SQL, file paths)
- [ ] Success responses don't include sensitive fields (passwordHash, tokens)
- [ ] Redirects after mutation use relative paths (prevent open redirect)
- [ ] CSRF protection inherent in SameSite cookie configuration
- [ ] Rate limiting enforced server-side per form/action
- [ ] Admin forms verify admin role server-side (never trust client claim)

---

## Form Submission Flow Diagram

```mermaid
flowchart TD
    A[User Fills Form] --> B{Client-Side Validation}
    B -->|Pass| C[Set Loading State]
    B -->|Fail| D[Show Field Errors]
    D --> A
    
    C --> E[Serialize Form Data]
    E --> F[Fetch API Endpoint]
    F --> G{HTTP Response}
    
    G -->|2xx Success| H[Parse Response JSON]
    G -->|4xx Client Error| I[Parse Error JSON]
    G -->|5xx Server Error| J[Show Generic Error]
    G -->|Network Failure| K[Show Network Error]
    
    H --> L{Action Type}
    L -->|Redirect| M[Router Push]
    L -->|In-place| N[Update Local State]
    L -->|Flash| O[Show Success Banner]
    
    I --> P{Error Type}
    P -->|Validation| Q[Show Field-Level Errors]
    P -->|Auth| R[Redirect to Login]
    P -->|Forbidden| S[Show Access Denied]
    P -->|Not Found| T[Show Resource Missing]
    P -->|Rate Limit| U[Show Slow Down Message]
    
    V[Clear Loading State] --> W[Ready for Next Input]
    M --> V
    N --> V
    O --> V
    Q --> V
    S --> V
    T --> V
    U --> V
    J --> V
    K --> V
```

---

*Document version: 1.0  
Last updated: 2026-08-04  
Part of BA SOW Maker Frontend Documentation Series*
