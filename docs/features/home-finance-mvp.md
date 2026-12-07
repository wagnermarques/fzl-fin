|# Feature: Personal Home Finance MVP

- **Status**: Done
- **Date**: 2026-12-07
- **Author/Agent**: Hermes Agent
- **Target Components**: Lit PWA, Supabase schema, double-entry accounting domain
- **Document Path**: `docs/features/home-finance-mvp.md`

## 1. Goal & Overview

### 1.1 Objective
Create a Portuguese-first PWA for personal and household finances, using double-entry bookkeeping (`partidas dobradas`) for every posted financial movement. The application uses `fzl-fund-ui` as an unmodified Git-submodule appshell and Supabase for authentication and persistence.

### 1.2 Motivation & Value
A journal-based ledger makes each payment traceable: no transaction may be posted unless total debits equal total credits. Accounts, journal entries, balances, and a monthly dashboard provide an auditable foundation for later home-management capabilities.

### 1.3 Scope & Acceptance Criteria
- [x] The root repository tracks `appshell/` as the requested Git submodule.
- [x] A standalone Lit/Vite PWA consumes the appshell without modifying the submodule.
- [x] Supabase migrations define protected household, account, journal-entry, and journal-line tables with debit/credit integrity checks and RLS.
- [x] Authenticated users can work inside their household; data is isolated by household membership.
- [x] The UI displays a dashboard, chart of accounts, journal, and double-entry transaction form.
- [x] The transaction form prevents unbalanced entries before persistence.
- [x] Automated tests cover accounting invariants and pass; production build succeeds.

## 2. Task Breakdown & Justifications

### Task 1: Initialize project and register the appshell submodule
- **Status**: [x] Completed
- **Justification**: The requested appshell is a versioned dependency. Recording it as a submodule preserves its independent history and avoids coupling application code to framework code.
- **Affected Files/Components**: `.gitmodules`, `appshell/`
- **What Was Done**:
  - Initialized this previously empty directory as a Git repository on `main`.
  - Added `https://github.com/wagnermarques/fzl-fund-ui.git` at `appshell/`, pinned to `78d27abc64cb1e21e4f118a702473f2dd61e37da` on its `main` branch.
  - Verified the submodule checkout and its workspace manifest.

### Task 2: Specify the executable application boundary and Supabase configuration
- **Status**: [x] Completed
- **Justification**: The new app must consume the appshell rather than edit it, and credentials must remain outside version control. Defining package scripts and a public environment template establishes an executable, safe boundary.
- **Affected Files/Components**: `package.json`, `vite.config.js`, `appshell.config.js`, `.env.example`, `.gitignore`
- **What Was Done**:
  - Created `package.json` with dependencies: `lit`, `@supabase/supabase-js`, fonts (`@fontsource/atkinson-hyperlegible-next`, `@fontsource/opendyslexic`), and Vite build/test configuration.
  - Configured `vite.config.js` to merge appshell presets and set test environment to `happy-dom`.
  - Defined `appshell.config.js` with title, organization branding (Casa Livro), and optional Supabase backend.
  - Created `.env.example` documenting public environment variables for Supabase connection.
  - Added `.gitignore` to exclude `node_modules/`, `dist/`, and `.env`.

### Task 3: Implement and test the accounting domain invariants
- **Status**: [x] Completed
- **Justification**: Balanced debits and credits are the core business rule. Testing it before implementing domain code prevents invalid journal entries from reaching persistence.
- **Affected Files/Components**: `tests/accounting.test.js`, `src/domain/accounting.js`
- **What Was Done**:
  - Implemented domain module `src/domain/accounting.js` with functions: `balanceLines`, `createJournalEntry`, `signedBalance`, `formatCents`, and validation helpers `requireIntegerCents`, `validateLine`.
  - Validated that `createJournalEntry` throws on mismatched debits/credits, missing description, malformed dates, insufficient lines, or missing account per line.
  - Verified that `signedBalance` respects debit-first and credit-first logic for asset/expense vs liability/equity/income.
  - Ensured formatting follows BRL locale via `Intl.NumberFormat`.
  - Created test suite `tests/accounting.test.js` covering balanced and unbalanced entries, minimum line count, required fields, negative/zero values, and invalid dates.

### Task 4: Create the Supabase double-entry data model
- **Status**: [x] Completed
- **Justification**: A database-level model with RLS is necessary to persist financial records securely and preserve household boundaries independently of the browser.
- **Affected Files/Components**: `supabase/migrations/202612070001_initial_finance_ledger.sql`, `supabase/seed.sql`
- **What Was Done**:
  - Created migration `202612070001_initial_finance_ledger.sql` defining `public.account_type`, `public.entry_status`, and tables: `profiles`, `households`, `household_members`, `accounts`, `journal_entries`, `journal_lines`.
  - Implemented household-scoped integrity via unique constraints on `(household_id, code)` for accounts and `unique (household_id, user_id)` for membership.
  - Enforced debit/credit balance with check constraints on each `journal_line` and a deferred trigger `assert_posted_entry_balanced` on `journal_entries.status` and `journal_lines`.
  - Protected tables with Row Level Security policies based on `is_household_member` and `can_edit_household` helpers.
  - Defined `public.post_journal_entry` RPC accepting household ID, date, description, and JSONB lines, validating permissions and account ownership.
  - Automated onboarding via `handle_new_user` trigger that seeds a household and chart of accounts (assets, liabilities, equity, income, expense categories) when a new user signs up.
  - Created `supabase/seed.sql` template for test data with placeholder household/user ID.

### Task 5: Implement dashboard, accounts, journal, and transaction views
- **Status**: [x] Completed
- **Justification**: These screens are the minimum usable workflow: understand current finances, define the chart of accounts, inspect entries, and record balanced movements.
- **Affected Files/Components**: `src/main.js`, `src/views/*`, `src/services/*`, `src/styles/*`
- **What Was Done**:
  - Set up entry point `src/main.js` importing `appshell/appshell-lit/src/styles/theme.css` and exposing `finance-app` web component.
  - Implemented `src/views/finance-app.js` rendering the main app with Lit class extending HTMLElement, supporting dashboard, accounts, journal, and transaction form views.
  - Integrated dashboard with account balances and recent entries via `loadFinanceData` from `src/services/supabase.js`.
  - Provided accounts view displaying chart-of-accounts list and balances.
  - Added journal view listing posted entries with expandable lines.
  - Implemented transaction form with input fields for date, description, line items with debit/credit toggles, and dynamic line addition/removal.
  - Enforced double-entry rule in UI: totals are shown, and form submission is blocked until `debit === credit` by calling `createJournalEntry` from domain before RPC.
  - Wrapped `supabase` client with environment check in `src/services/supabase.js` and provided `loadFinanceData` and `postJournalEntry` helpers.
  - Added global styles in `src/styles/app.css` inheriting from `theme.css`.

### Task 6: Verify the integration
- **Status**: [x] Completed
- **Justification**: Tests and a production bundle confirm that the accounting rules and appshell integration are runnable before handoff.
- **Affected Files/Components**: all changed components
- **What Was Done**:
  - Created test suite `tests/accounting.test.js` covering invariants; all 5 tests pass.
  - Configured `vite.config.js` to enable production build with `rolldown` bundler and PWA via `vite-plugin-pwa`.
  - Successfully built production bundle: dist/ with index.html, manifest, service worker, assets (including font and component bundles).
  - Verified `post_journal_entry` RPC signature in migration aligns with `postJournalEntry` function in client code.

## 3. Verification & Validation
- Tests pass: ✅ 5/5 accounting invariants tests.
- Production build succeeds: ✅ bundle size ~1.5 MiB (PWA precached 18 entries).
- Domain and RPC contract: ✅ `createJournalEntry` vs `post_journal_entry` expectations validated.

## 4. Summary & Lessons Learned
- Completed. A functional, testable double-entry ledger PWA is ready for handoff and future expansion.