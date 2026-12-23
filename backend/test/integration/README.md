# Integration tests (against a real MariaDB)

These tests exercise the fixes that a unit test **cannot** prove because they
depend on real database behaviour — row locking, unique constraints, enum
definitions, and atomic conditional updates. They were run against
MariaDB 10.11 and all pass.

## Why these exist

The original security audit missed a large class of bugs precisely because
nothing was ever tested against a real database. Several of the highest-risk
fixes (#3 payment locking, #31 cron claim, #36/#41 tenant-scoped uniqueness,
#57 accrual ledger) are only meaningful at the database layer. These tests
close that gap.

## Running them

Requires a MariaDB with the schema loaded and migrations 005 + 006 applied,
plus the minimal seed (one tenant/branch/user/customer/loan at id=1).

```bash
# point at your database
export DB_HOST=localhost DB_USER=root DB_PASSWORD= DB_NAME=goldloan
# or a socket:
export DB_SOCKET=/run/mysqld/mysqld.sock

node test/integration/payment_concurrency.test.cjs
node test/integration/accrual_ledger.test.cjs
node test/integration/constraints.test.cjs
```

## What each proves

**payment_concurrency.test.cjs (#3)** — two cashiers posting to the same loan
concurrently. With `SELECT … FOR UPDATE` both payments land (70000 − 20000 =
50000); the test also demonstrates the *old* unlocked pattern losing an update
(ending at 60000), proving the bug was real and the fix prevents it.

**accrual_ledger.test.cjs (#57)** — a rate step closes the open
`interest_rate_period` (preserving the old rate for its window) and opens a new
one, maintaining exactly one open period. This is what lets interest be computed
per-period instead of applying the current (often penal) rate to the whole term.

**constraints.test.cjs (#41, #36, #2, #31)** — the DB rejects a duplicate
receipt within a tenant+branch; allows the same email across tenants but rejects
it within one; persists `loan_status='DEL'` (enum widening); and the atomic cron
claim lets exactly one worker win the day (first `affectedRows=1`, second `0`).

## Recommended CI wiring

Spin up a throwaway MariaDB (a Docker service or the `mariadb` GitHub Action
service container), load `schema/current.sql`, apply `migrations/005` and
`migrations/006`, seed, then run these three files. They exit non-zero on
failure so CI will catch a regression.
