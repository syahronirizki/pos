# Site prompt pack

Eight prompts that take a site from idea to PRD, design, build, security check and patching. Prompts 1 to 7 work for any new site. Prompt 8 is already filled in for this POS project.

Each prompt writes its result to a file, and the next prompt reads that file. That means you can start every prompt in a fresh Claude Code session without losing decisions.

## Setup, once

Run `git init` first if the project has no repository. The code review plugin works on pull requests, and part of the security plugin runs on commits.

In Claude Code:

```text
/plugin install frontend-design@claude-plugins-official
/plugin install feature-dev@claude-plugins-official
/plugin install security-guidance@claude-plugins-official
/plugin install playwright@claude-plugins-official
/plugin install code-review@claude-plugins-official
/plugin marketplace add anthropics/knowledge-work-plugins
/plugin install design@knowledge-work-plugins
/reload-plugins
```

Use one plugin per job. Two design skills loaded together give conflicting advice and the result drifts back to average.

| Plugin | Job | How it starts |
|---|---|---|
| frontend-design | Visual direction and UI code | Loads by itself on UI work, or name it in the prompt |
| design | Critique, accessibility, interface copy | Name the skill in the prompt |
| feature-dev | Explore, plan, build, review one feature | `/feature-dev` |
| security-guidance | Warns on edits, reviews diffs and commits | Automatic. Needs Python 3.8+ |
| playwright | Opens the real site, clicks, takes screenshots | Name it in the prompt |
| code-review | Reviews a pull request | `/code-review` on a PR branch |

## Which prompt, when

| # | Prompt | Writes | Run it |
|---|---|---|---|
| 1 | PRD | `docs/PRD.md` | Once per site |
| 2 | Design direction | `docs/DESIGN.md` | Once per site |
| 3 | Foundation | `CLAUDE.md`, tokens, CI | Once per site |
| 4 | Build one slice | Code and tests | Once per feature |
| 5 | UX and design gate | `docs/reviews/` | Before each release |
| 6 | Security gate | `docs/reviews/` | Before each release |
| 7 | Patch | Small diff | Every fix or update |
| 8 | POS rescue PRD | `docs/PRD.md` | Now, for this project, in place of prompt 1 |

Replace everything in `[brackets]` before you paste.

---

## 1. PRD

```text
Act as the product lead for a new site. Write no code in this session.

Site: [one sentence: what it is]
Main user: [who, on what device, in what situation]
The one thing they must be able to do: [action]
Business goal: [what changes if this works]
Known constraints: [stack, hosting, deadline, language, budget]
Sites I like, and what I like about each: [url: reason]
Sites I do not want to look like: [url: reason]

Step 1. Interview me. Ask at most 8 questions, all in one message, most
important first. Only ask what would change the scope, the data model or the
design. For each, give the answer you would assume if I skip it.

Step 2. After I answer, write docs/PRD.md with these sections:
- Problem, and who has it
- Users and the top 3 tasks of each
- Scope: must have, later, and explicitly not doing
- User flows for the must-haves, including the empty, loading, error,
  offline and no-permission states
- Content: the real text and data each screen needs. No lorem ipsum. Mark
  anything I still have to supply as NEEDED FROM OWNER.
- Data: entities, who may read and write each one, what is personal data
- Security requirements: login, roles, sensitive actions, abuse cases
- Quality targets, each with a number: Core Web Vitals, WCAG 2.2 AA,
  browsers, smallest screen width
- Maintenance: who patches it, how often, how to roll back
- Slices: the build order as thin end-to-end slices, each one shippable
- Open questions

Every requirement gets an ID (R1, R2...) and an acceptance test that someone
could run and mark pass or fail. Replace words like "fast", "modern",
"intuitive" and "secure" with something measurable, or delete them.

Finish by listing the 3 riskiest assumptions in the PRD. Then stop.
```

## 2. Design direction

```text
Use the frontend-design skill. Read docs/PRD.md first. Build no pages yet.

Step 1. Propose 3 directions that differ in layout and typography, not just
colour. Take each from something real in this subject's world: its tools,
paper forms, signage, materials or vocabulary. For each give:
- the idea in one sentence, and why it fits THIS audience
- typefaces and their roles
- 4 to 6 named colours with hex values
- an ASCII wireframe of the most important screen
- the one memorable element, and what stays quiet around it

Step 2. Test your own work. For each direction, ask whether you would have
proposed the same thing for a different site. If yes, change it and say what
you changed. Then recommend one, and wait for me to choose.

Step 3. After I choose, write docs/DESIGN.md: tokens (colour, type scale,
spacing, radius, elevation, motion), layout rules, component rules with all
their states, voice and copy rules, and a "never do" list for this site.
Check that every text and background pair meets WCAG 2.2 AA and record the
ratios.

Do not use any of these unless you can justify it from the PRD:
- purple or blue gradients, glow, glass blur, decorative blobs
- the default component-library theme with only the primary colour changed
- everything in identical rounded cards with the same grey shadow
- a big number, small label and coloured icon tile, repeated in a row
- a small all-caps label above every heading, or 01 / 02 / 03 markers on
  things that are not a sequence
- one word of a headline in a different colour or in italics
- fade-and-slide-up on every section, lift on hover on every card
- emoji as icons, invented testimonials, logos or statistics
- headlines that would fit any company, such as "Elevate your workflow"
```

## 3. Foundation built for patching

```text
Read docs/PRD.md and docs/DESIGN.md. Set up the project skeleton only. No
features beyond a single health-check page.

Before installing anything, look up the current supported version of each
framework and main library in its official documentation. List the version and
its end-of-support date. Do not rely on memory for versions. Pick supported
versions only, and tell me if a choice goes out of support within 12 months.

Set up:
1. Structure by feature: src/features/<name>/ holds that feature's UI, server
   code, validation and tests. Features do not import each other's internals.
   Shared code goes in src/shared only when 2 features really use it.
2. Design tokens from DESIGN.md in one file. Lint or a test fails on raw hex
   colours outside that file.
3. One server-side helper that every mutation must go through: check login,
   check permission, validate input with a schema, run, write an audit log.
4. Environment variables validated at startup, plus a complete .env.example.
   Secrets, cookie files and dumps in .gitignore. Database migrations and the
   lockfile are committed, never ignored.
5. Security headers including a Content Security Policy.
6. Scripts for lint, type-check, unit test, end-to-end test and build, and CI
   that runs all of them on every pull request.
7. Automatic dependency update pull requests: patch versions grouped weekly,
   major versions one at a time.
8. docs/RUNBOOK.md: how to deploy, roll back, restore the database, rotate a
   secret and apply an urgent security patch.

Write CLAUDE.md, under 80 lines, with the commands, the structure rules, a
pointer to PRD.md and DESIGN.md, and these working rules:
- Smallest change that solves the problem. No drive-by refactors.
- A new dependency needs a stated reason and my approval.
- Never weaken or delete a test to make it pass.
- Commit messages, PRs and MRs never contain a Co-authored-by line.

Run every script and show me the real output. Report anything that failed.
```

## 4. Build one slice

```text
/feature-dev Build slice [number and name] from docs/PRD.md, requirements
[R1, R2, ...].

Follow CLAUDE.md and docs/DESIGN.md. If the design does not cover something,
ask, do not invent a new pattern.

Rules for this slice:
- Before coding, show me the plan: files to add or change, data changes, and
  what could break. Wait for my OK.
- Write the acceptance tests from the PRD first, and see them fail.
- The server never trusts the browser. Look up prices, totals, roles, owner
  and tenant IDs on the server.
- Build every state: empty, loading, error, no permission, long text, slow
  network, double click on submit.
- Real data only. If the data source does not exist yet, show the empty state.
  Never leave mock numbers on a screen.
- Use frontend-design for the UI and follow DESIGN.md over its suggestions.

Before you say it is done, use Playwright to walk the flow at 360, 768 and
1440 px wide, by keyboard only once, and look at the screenshots. Then give me
a table: requirement ID, pass or fail, evidence.
```

## 5. UX and design gate

```text
Review the running site at [http://localhost:3000]. Change no code yet.

1. Use Playwright to do these tasks as a first-time user: [task 1], [task 2],
   [task 3]. Record the number of steps, each hesitation or dead end, and take
   screenshots at 360, 768 and 1440 px.
2. Use the design plugin's design-critique skill on those screenshots, judged
   against docs/DESIGN.md.
3. Use its accessibility-review skill for WCAG 2.2 AA: keyboard order, visible
   focus, labels, contrast, touch targets, reduced motion, zoom to 200%.
4. Use its ux-copy skill on buttons, errors and empty states. An error must say
   what happened and what to do next. No internal error codes on screen.
5. Slop check: for each screen, name anything that would look the same on an
   unrelated product. Suggest what to remove before what to add.

Write docs/reviews/ux-[date].md. For every finding: screenshot, who it hurts,
severity (blocks the task, slows it, cosmetic), and the smallest fix. At most
15 findings, worst first. If something is fine, say so, do not pad the list.

Then ask which ones I want fixed.
```

## 6. Security gate

```text
Do a security review of this repository, which I own. Read only: change no
code and never print secret values.

First map the attack surface: every route, server action, API endpoint, upload,
webhook and background job, with the login and permission each one requires.

Then check, and trace each one through the code instead of guessing:
- Access control on every entry point, in the server code itself. Middleware
  alone does not count.
- Cross-tenant and cross-user access: change the ID, do you get other data?
- Anything the browser sends that sets a price, total, role, permission,
  status or owner
- Login: rate limit, lockout that is really enforced, session lifetime,
  revocation when a role changes or a user is disabled
- Input validation, injection, XSS, SSRF, unsafe redirects, file uploads
- Races and duplicates: double submit, parallel stock or balance updates
- Secrets in code, git history, logs, client bundles and stray files
- Security headers, cookies, CORS, image and proxy allowlists
- Dependencies: run the package manager's audit and check framework versions
  against their official advisories and support policy

Write docs/reviews/security-[date].md. For every finding: file and line, how it
is exploited step by step, impact, severity, smallest fix, and the test that
proves the fix. Mark each one CONFIRMED (you traced it) or SUSPECTED. List what
you did not check.

Then propose the fix order. Wait for my OK and fix one finding per commit, with
its test first.
```

## 7. Patch

```text
Patch: [bug, dependency update, or security advisory link]

1. Reproduce it first with a failing test. For a dependency, read the official
   changelog between our version and the target and list what affects us.
2. Find the cause, and explain it in 2 sentences before you edit.
3. Make the smallest change that fixes the cause. Touch no unrelated lines. If
   the right fix is bigger than about 100 lines, stop and show me the options.
4. Search for the same mistake elsewhere. List what you find, do not fix it here.
5. Run lint, type-check, all tests and build. Show the real results.
6. Check the affected screen with Playwright, before and after.

Commit on a branch with a message that says what broke, why, and how it was
fixed. No Co-authored-by line. Then run /code-review on the pull request.

Finish with: risk (low, medium, high), how to roll back, and whether it needs a
database migration.
```

---

## 8. POS rescue PRD, filled in for this project

This replaces prompt 1 here. The facts in it come from reading the code on 23 December 2026, so Claude Code should confirm them before acting. Continue with prompt 2 afterwards.

```text
Act as product lead and tech lead for the POS app in this repository. Read
README.md, GLOSSARY.md, docs/design.md, docs/adr/, package.json, prisma/ and
src/. Do not open or print .env or the cookies*.txt files. Write no feature
code in this session.

Product: point of sale for Indonesian shops with several branches.
Users: cashier on a touch terminal under time pressure; manager checking sales
and approving refunds; owner comparing branches; inventory staff.
The one thing that must work: a cashier completes a correct sale, quickly.
Market: IDR, PPN, QRIS, interface in Bahasa Indonesia first, Asia/Jakarta.

Step 1. Confirm or reject each of these. Quote file and line.

Security
a. src/lib/auth.ts:210-213: the JWT callback copies permissions and branch IDs
   from the client's session update, so a signed-in user may be able to grant
   themselves any permission.
b. src/actions/transactions.ts:81-84: unit price, discount and tax rate come
   from the browser and are not checked against the product in the database.
c. src/lib/auth.ts:80: lockedUntil is written but never checked at login, and
   PIN login has no failed-attempt limit.
d. package.json pins next 14.2.5, which is affected by CVE-2025-29927
   (middleware bypass, fixed in 14.2.25). The 14.x line is unsupported.
e. src/app/login/page.tsx:153 shows a working demo login to everyone.
f. cookies.txt and cookies2.txt sit in the project root and are not ignored. If
   they hold session cookies, plan deletion and rotation of NEXTAUTH_SECRET.
g. next.config.mjs:21 lets the image optimiser fetch from any https host, and
   no Content Security Policy is set.

Correctness
h. src/app/dashboard/inventory/page.tsx has escaped quotes (className=\"...\")
   and does not parse, so the build should fail.
i. src/app/dashboard/page.tsx shows mock numbers, although
   src/actions/dashboard.ts already has real queries.
j. A discount on the whole cart lowers the total in usePosCart.ts, but
   createTransaction only records it and does not subtract it.
k. Stock is checked outside the database transaction, so two sales can sell the
   last item. Stock movements save previousQty and newQty as 0.

Patching
l. prisma/migrations/ is in .gitignore, so schema history is lost.
m. README and docs/design.md promise Next.js 15, React 19, Tailwind 4 and pnpm.
   package.json has Next.js 14, React 18, Tailwind 3 and bun.
n. Vitest and Playwright are installed, but there are no test files or scripts.
o. src/middleware.ts redirects to /unauthorized and /select-branch, which do not
   exist.

Design
p. The dashboard uses gradient top bars, a cursor glow, a shine sweep, click
   ripples and count-up numbers. Theme is Inter with the stock blue. Decide what
   each effect tells the user. Remove it if the answer is nothing.

Step 2. Ask me at most 6 questions, in one message, each with the answer you
would assume. Include: is this for real shops or for learning and portfolio, and
is offline selling really needed in the first release?

Step 3. Write docs/PRD.md, with an ID and a pass/fail acceptance test for every
requirement. Include:
- Scope: must have, later, not doing. Cut README features that do not exist yet.
- Cashier flow with targets: taps for a 3-item cash sale, scan to cart time,
  and what happens on a failed payment, lost network or double tap on Pay.
- A money and stock contract: the server calculates every total, a sale is
  idempotent, stock never goes wrong under parallel sales, refunds keep history.
- Permission table: role by action, checked on the server.
- Slices, in this order:
    0. Git baseline, build passes, stray cookie files handled
    1. Confirmed security findings, one commit each, test first
    2. Money and stock contract, with tests for parallel sales
    3. Committed migrations, CI, docs that match the code
    4. Upgrade to a supported Next.js version, in its own branch. Check the
       official upgrade guide and next-auth compatibility first.
    5. Cashier screen redesign, from docs/DESIGN.md
    6. Dashboard with real data, then inventory

Finish with the 3 riskiest assumptions, then stop. No Co-authored-by line in any
commit, PR or MR.
```
