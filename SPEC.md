# LendLoop: specification

Source: the Fluence International "Full-Stack Developer" take-home (full posting in `FLUENCE_JOB.md`).
Sections 1–8 are taken only from the posting. Section 9 lists decisions we made where the posting is silent; each one is marked as ours.

## 1. Product

- **Name:** LendLoop, a fictional company.
- **What it is:** a neighbourhood tool-lending board with automated workflows.
- **What users do:**
  - Neighbours list tools they are willing to lend.
  - Neighbours request to borrow from each other.
  - Users receive automated notifications and reminders, handled by n8n.
- **Tagline:** a short tagline, e.g. "Borrow what you need. Lend what you don't."

## 2. Required stack

| Layer | Required |
|---|---|
| Web framework | Next.js, App Router |
| Auth | Clerk |
| Data and backend logic | Convex |
| Workflow automation | n8n, self-hosted via Docker or n8n Cloud |
| Language | TypeScript |

## 3. Public page (signed out)

- **Shows:**
  - The LendLoop name and the short tagline.
  - A read-only list of available tools, pulled from Convex.
  - A "Sign in to lend or borrow" button wired to Clerk.
- **The list shows only name and category.** No owner details.

## 4. Authenticated experience

Only signed-in users can do the following.

### 4.1 Actions

| Action | Details |
|---|---|
| List a tool | name; category (power tools, garden, kitchen, camping, etc.); condition; short description |
| Request to borrow | a tool, for a date range |
| Approve or decline | requests on their own tools |
| Mark returned | mark a loan as returned |

### 4.2 Views

- All tools with their availability status, filterable by category.
- "My listings"
- "My requests"
- "Incoming requests"
- A nice, minimal layout.

## 5. Roles and rules

- **Two roles:** `admin` and `user`.
- **What `admin` can do:**
  - Remove any listing.
  - View all loans.
  - Mark a lender as "Trusted Lender".
- **What `user` can do:**
  - Create, edit and delete only their own listings.
  - Act only on requests involving their own tools or their own borrowing.
- **Enforcement:** implement role-based access control "with best practices", enforced in Convex functions, not only in the UI.

## 6. Automation with n8n

At least two workflows.

### 6.1 Request notification

- **Trigger:** when a borrow request is created or changes status, Convex calls an n8n Webhook.
- **Action:** the workflow notifies the relevant user. Email, Slack, Discord, or a logged mock notification is fine.
- **Data:** the workflow uses only the fields it needs.

### 6.2 Overdue reminders

- **Schedule:** a workflow runs daily.
- **Steps:**
  1. Fetch overdue loans from a Convex HTTP endpoint.
  2. Send a reminder to each borrower.
  3. Write the reminder status back to Convex.

### 6.3 Integration security and reliability

These apply in both directions.

- **Signing:** sign webhook payloads (e.g. HMAC with a shared secret) and verify signatures on the receiving side.
- **Secrets:** keep secrets in environment variables and n8n credentials. Never put them in code or in exported workflow JSON.
- **Idempotency:** make write-backs idempotent, so retries don't create duplicate records or reminders.
- **Failures:** handle failures with retries and an error workflow (or equivalent), so failed runs are visible and never fail silently.

### 6.4 Bonus

- Show recent automation activity on each loan in the app, e.g. "Reminder sent 2 days ago".

## 7. Deliverables

- A GitHub repository with the app source code.
- The exported n8n workflow JSON files, in the repository.
- **A README covering:**
  - local setup, including n8n (e.g. a docker-compose file)
  - environment variables
  - architecture
  - security and data-minimisation decisions
- A short note on what we would change to run this in production.

## 8. How it is evaluated

- Code structure and clarity.
- Security-minded thinking.
- UX and practicality.
- Integration design, reliability and error handling (n8n).
- Documentation and reasoning.

### 8.1 Role context from the posting

These are not requirements of the take-home. They are what the reviewers care about, so the build should show them.

- **Access and privacy:**
  - Secure authentication, authorisation and role-based access.
  - Privacy and auditability in data models.
  - Data minimisation.
- **Security practice:** OWASP, encryption in transit and at rest, and secrets management.
- **Production quality:** logging and observability.
- **Documentation:** clear documentation of architecture, decisions and interfaces.

### 8.2 Next step after submission

- A technical and product interview: a walkthrough of the solution, its architecture, the security mindset, and collaboration style.
- The application email needs:
  - the GitHub repo
  - a portfolio
  - optionally 1–2 other projects
  - a short note on a security or privacy measure implemented (or that would be implemented) in a healthcare or similar setting
  - the word "pineapple"

## 9. Our decisions (not from the posting)

| Topic | Decision | Why |
|---|---|---|
| Hosting | The web app on Vercel. | The user asked for it; the posting doesn't say. |
| n8n hosting | Self-hosted in Docker on the Mac mini. In production it is reached over a Tailscale Funnel HTTPS URL. Local development uses docker-compose. | The posting allows self-hosted. |
| Notification channel | A Discord webhook, plus a notification log stored in Convex. | The log is the "logged mock" and also powers the bonus activity feed. |
| Theme | Yellow-led, one colour system across the app. | The user's choice. |
| Package manager | bun | — |
| UI kit | shadcn/ui | — |
| Design rules | Vercel's Web Interface Guidelines, styled like a consumer app. | — |
| Role storage | The role lives in Convex (`users.role`) and is checked server-side in every Convex function. | So access never depends on the UI. |
| First admin | Bootstrapped by an environment variable listing admin emails. | No UI path to self-promote. |
| Images | The logo and icons are SVG. Higgsfield or treg images are optional and depend on credits. | — |
