# LendLoop: specification

Source: the Fluence International "Full-Stack Developer" take-home.
Sections 1–8 restate the brief. Section 9 lists the design decisions I made where the brief is silent.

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

## 9. Design decisions

These are my choices where the brief leaves room. The reasoning behind the larger ones is in `README.md` and `docs/BACKEND.md`.

| Topic | Decision | Why |
|---|---|---|
| Hosting | The web app runs on Vercel. | It is the natural home for a Next.js App Router app, and preview deployments make review easy. |
| n8n hosting | n8n is self-hosted with Docker (`n8n/docker-compose.yml`). In production it sits behind an HTTPS tunnel that exposes only the `/webhook` path; the editor stays private. | The brief allows self-hosting, and it keeps workflow credentials on infrastructure I control. |
| Notification channel | A Discord webhook, plus a notification log stored in Convex. | The log is the "logged mock notification" and also powers the activity shown on each loan. |
| Theme | One marigold yellow carries the brand, with a single colour system in light and dark. | Yellow is the colour of tools, and one brand colour keeps the UI calm. See `design/DESIGN.md`. |
| Package manager | bun | Fast installs and one tool for scripts and tests. |
| UI kit | shadcn/ui on Tailwind v4 | Accessible primitives that live in the repo and can be restyled. |
| Design rules | Vercel's Web Interface Guidelines, styled like a consumer app. | Neighbours, not operators, are the users. |
| Role storage | The role lives in Convex (`users.role`) and is checked server-side in every Convex function. | Access never depends on the UI or on claims in the token. |
| First admin | Bootstrapped from a Convex environment variable listing admin emails; only verified emails count. | There is no UI or API path to self-promote. |
| Images | The logo, icons and illustrations are SVG generated from scripts in `design/scripts/`. | They are small, theme-aware and reproducible. |
