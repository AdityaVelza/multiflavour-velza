# New partner flow: what is built, and what backend, database and DevOps need to do

**For:** Kailash (backend, DevOps), with Abhay (database). From Aditya, 1 Dec 2026.
**Branch:** `main` (PR #1 merged `multi-flavor-aditya`).

Read this first after pulling `main`. It explains the new flow, what already works, how to run it, and the
work still needed before it can go to production. The full design is in
[STAGE_COLUMNS_PARTNER_FLOW_DESIGN.md](STAGE_COLUMNS_PARTNER_FLOW_DESIGN.md), and section numbers below
(§) point into it.

> **Short version:** the new screens are built and tested, but only against in-browser **mock data**.
> The 15 API endpoints behind them and the database changes they need do not exist yet. With the mock off,
> these screens show "Not Found". Building them is the work for Kailash and Abhay.

---

## 1. The new flow in one page

### 1.1 The chain

```
Velza Admin ── enters batch (batch no + flavour + dates) on "Batch code pools"
     │
Plant (Operator / QC) ── picks the batch on a new print order, prints stickers, QC scans every pack
     │
Customs / Warehouse ── scans cases and trays
     │
Super Stockist (SS) ── scans cases and trays, can open a case to send packs on their own
     │                  (keeps its current tabbed screens)
Distributor (DB) ── one scan screen: 1st scan = received, 2nd scan = dispatched   ──┐
     │                                                                              │ SS can also send
Retailer (RT) ── same scan screen: 1st scan = received (last stage)  ◄──────────────┘ straight to RT
     │
Consumer / field staff ── public check page
```

HQ watches everything: dashboard, alerts, quarantine, shipments, unaccounted stock and territories.

### 1.2 Key rules (decided by Abhay, 28 Nov 2026)

| Topic | Rule |
|---|---|
| Stage data | Each code keeps one row with columns per stage (partner id, in time, out time, visit count). The latest visit overwrites them; every visit is also written to `code_history`. (§3) |
| Status lines | "At SS – Mumbai, since 12:30 PM" is **worked out** from the stage columns, never stored. IST, 12-hour clock. (§4) |
| Scan meaning (DB, RT) | Count of scans at this partner: 0 = incoming, 1st = received, 2nd = dispatched. A retailer's 2nd scan is ignored ("Already in your stock"). (§7.1, §7.5) |
| Double scan | Same code twice quickly shows "Scanned twice – check first" with an Undo button for 1 minute. (§7.3) |
| Pack from a sealed lot | Allowed on the DB/RT screen. The lot auto-opens when the dispatch is confirmed, not at scan time. (§7.4) |
| Wrong scans | Error on screen plus a row in `scan_alerts`. **Nothing** changes on the code row. (§5.3) |
| Damage | Damaged at any stage means QUARANTINED. Only HQ releases it or writes it off. Write-off (DESTROYED) is final. (§5.2) |
| Shipments | Every dispatch is a shipment ("50 sent, 48 received"). The receiver closes it by scanning the rest or marking it short with a reason. If nobody reports in time, the missing codes count as received. (§9) |
| Unaccounted stock | Per DB: sent to DB − delivered to its retailers − still in DB stock. Works even if the DB never scans. (§10.1) |
| Coverage | One SS can cover several states. A DB's area belongs to that DB only. (§8.1) |
| Sign-up | No GSTIN. PIN required. "Supplied by" filled automatically from state + PIN. RT is active at once; SS and DB wait for Velza approval. (§8.3, §8.4) |
| Partner IDs | Generated automatically, e.g. SS-MH-001, DB-MH-014, RT-MH-00231. Login stays phone. (§8.2) |
| Visibility | Each partner sees only its own partners and stock; HQ sees all. Enforced in the service layer now, Postgres row-level security later. (§8.5) |
| Offline | Scans queue on the device and sync later, keeping their own scan time and a unique scan id. (§7.6) |

---

## 2. What is built on `main` today

### 2.1 Working with real data

| Feature | Notes |
|---|---|
| Batch code pools (Velza Admin) | Admin enters batch no, flavour, manufacture and expiry dates. A batch no can be used once per flavour. Stored in `batch_plans` (**schema v12**). |
| Print order picks a batch (Plant operator) | The operator chooses an Admin-entered batch on a new print order. |
| Stage status lines in IST | Shown in trace and HQ views. |
| Sign-up changes | Required PIN, partner ID, "Supplied by" box (the lookup behind it is mocked, see 2.2). |
| Everything that existed before | Dashboard, batches & recall, containers, scan audit, receive/dispatch for SS, etc. |

### 2.2 Built, but only works with mock data

These screens call endpoints that **do not exist yet**. They work only when the app runs with
`NEXT_PUBLIC_SCAN_MOCK=1`, which sends the calls to in-browser mocks:
`src/lib/api/hqMock.ts` and `src/lib/api/scanMock.ts`. Mock data is fixed sample data. Nothing is saved.

| Screen | Who uses it |
|---|---|
| `/scan`: single scan screen, "Sending to" picker, Undo, Arriving shipments, Mark as short | Distributor, Retailer |
| `/hq/quarantine` | HQ |
| `/hq/scan-alerts` | HQ |
| `/hq/shipments` (open shipments + short reports) | HQ |
| `/hq/unaccounted` | HQ |
| `/hq/territories` | HQ |
| `/signup` "Supplied by" lookup | New partners |

### 2.3 What is missing in the database

Note the numbering: the design doc calls its draft "schema v12", but **v12 in the code is already taken**
by `batch_plans`. The draft below therefore needs to ship as **v13**. Checked in `src/lib/store/sql/`, none
of these exist yet:

| Missing | Needed for |
|---|---|
| `shipments` table, `code_history.shipment_id` | Shipments screens, "Mark as short", Arriving shipments |
| `scan_alerts` table | Scan alerts screen, wrong-scan logging |
| `ss_states`, `db_territories` tables | Territories screen, "Supplied by" on sign-up |
| `partners.partner_code`, `partners.compliance_mode` | Partner IDs, Unaccounted stock |
| Stage columns on `codes` (`ss_id`, `db_in_at`, `rt_id`, `q_stage`, `hq_decision`, …) | Scan state machine, HQ quarantine decisions |

The SQL draft is in the design doc, §13.

---

## 3. How to run and test it locally

```powershell
git pull origin main
npm install

# normal run (new screens show "Not Found" until the endpoints exist)
npm run dev

# run with mock data so the new screens work
$env:NEXT_PUBLIC_SCAN_MOCK="1"; npm run dev
```

**Sample data with every role.** `npm run seed` creates only the two staff sign-ins (AD0001, HQ0001).
For the full sample network, use the e2e test database. Back up your own file first:

```powershell
Copy-Item data/db.json data/db.backup-before-sample.json
Copy-Item data/e2e-db.json data/db.json
```

(`data/e2e-db.json` is rebuilt by `npx playwright test`. The sample network is defined in
`tests/fixtures/sampleNetwork.ts`.)

Every sample sign-in uses the password `Sample2026pass`.

| Role | Login IDs |
|---|---|
| Velza Admin | AD0001 |
| Velza HQ | HQ0001 |
| Velza Field | VF0001 |
| Plant Operator / QC | MF0001-OP, MF0001-QC |
| Super Stockist | SS0001, SS0002 |
| Distributor | DB0001, DB0002, DB0003 |
| Retailer | RT0001 – RT0005 |
| Warehouse | VW0001 |

**After pulling store or schema changes, restart the dev server.** The store object is kept on
`globalThis` (`src/lib/store/index.ts`), so hot reload keeps the old one and you get errors like
`Cannot read properties of undefined (reading 'list')`.

**Automated tests:** `npx playwright test` (runs with the mock on and its own database). It passed 37 of 37
on `multi-flavor-aditya` before the merge.

---

## 4. Decisions to settle first

Some of the work can't start until these are answered (design doc §15 has the full list):

| # | Question | Blocks |
|---|---|---|
| 1 | Unit for Distributor territories: PIN, district or city? | `db_territories`, supplier lookup |
| 2 | Who sets territories: HQ only, or SS proposes and HQ approves? | Territories endpoints |
| 3 | Time limit for reporting a short shipment: 24 or 48 hours? | Shipments, scheduled job |
| 4 | Partner ID format: new `partner_code` beside the old ids, or migrate the ids? | Migration, sign-up |
| 5 | Which quarantine reason column stays: v11 `quarantine_reason` or new `q_reason`? | Migration, quarantine endpoints |
| 6 | Block a DB's next receipt until the open shipment is closed, or only remind? | Scan state machine |
| 7 | Can a DB open lots, or only the SS? Can leftover packs be re-sealed? | Opening a lot |

---

## 5. Database (Abhay, reviewed by Kailash)

- [ ] Turn the draft in design doc §13 into a tested **v13 migration** from v12.
- [ ] Add the stage columns to `codes` (hash-partitioned into 16; columns on the parent cover all of them).
      Extend `codes_pack_state_all_or_nothing` so a pack in a sealed lot has none of them set.
- [ ] Backfill the stage columns from `code_history` and check the counts against the current v11 statuses.
- [ ] Create `shipments`, `scan_alerts`, `ss_states`, `db_territories`.
- [ ] Add `partners.partner_code` and `partners.compliance_mode`; drop `partners_one_ss_per_state`.
- [ ] Add `code_history.shipment_id` (partitioned by month). Test on a copy first.
- [ ] Add the same tables and fields to the JSON store (`src/lib/store/jsonStore.ts`) so local dev and the
      e2e tests keep working.
- [ ] Check query plans for the `ss_id`, `db_id`, `rt_id`, shipments and alerts indexes at the 2-crore scale,
      and confirm the ~1.2 GB size estimate for the stage columns (§3.4) on a test copy.
- [ ] History retention: keep `code_history` until stock expiry + 1 year, then archive the partition to S3.

---

## 6. Backend (Kailash): build the 15 endpoints

Build to the TypeScript request and response types in the client files. Line numbers are in
[BACKEND_ENDPOINTS_NEEDED.md](BACKEND_ENDPOINTS_NEEDED.md). The mocks show the expected behaviour.

### 6.1 Scan screen: `src/lib/api/scan.ts` (mock: `scanMock.ts`)

| Method | Path | Body / query | Response | Logic |
|---|---|---|---|---|
| POST | `/api/scan` | `ScanRequest` | `ScanResponse` | Scan state machine from `in_at` / `out_at`: 1st scan receives, 2nd dispatches to the chosen partner. Wrong scan writes `scan_alerts`, never the code row. Pack from a sealed lot auto-opens the lot on dispatch. Idempotent by scan id. |
| POST | `/api/scan/undo` | `{ clientScanId }` | `{ ok, message }` | Undo within 1 minute. |
| GET | `/api/shipments?open=1` | none | `OpenShipment[]` or `{ shipments }` | Shipments still arriving for this partner, with received / expected counts. |
| POST | `/api/shipments/{id}/short` | `ShortRequest` | `{ ok, message? }` | Close as short with a reason; raise a dispute to SS and HQ. |

`GET /api/dispatch` already exists and is reused for the "Sending to" picker.

### 6.2 HQ screens: `src/lib/api/hq.ts` (mock: `hqMock.ts`)

Lists are wrapped as `{ items: [...] }`. All HQ only.

| Method | Path | Response | Logic |
|---|---|---|---|
| GET | `/api/hq/quarantine` | `{ items: QuarantineItem[] }` | Quarantined lots and packs, with reason and since when. |
| POST | `/api/hq/quarantine/{code}/release` | any 2xx | Back to previous status and location; `hq_decision = RELEASED`, `hq_by`, `hq_at`. |
| POST | `/api/hq/quarantine/{code}/write-off` | any 2xx | `hq_decision = DESTROYED`. Final; keep an audit trail. |
| GET | `/api/hq/scan-alerts?reason=` | `{ items: ScanAlert[] }` | Optional filter by `ScanAlertReason`. |
| GET | `/api/hq/shipments?open=1` | `{ items: HqShipment[] }` | All open shipments. |
| GET | `/api/hq/short-reports` | `{ items: ShortReport[] }` | Shipments marked short. |
| GET | `/api/hq/unaccounted` | `{ items: UnaccountedRow[] }` | Per DB: sent − delivered to its retailers − in stock. |
| GET | `/api/hq/territories` | `Territories` | SS states and DB areas. |
| PUT | `/api/hq/territories/ss/{id}` | any 2xx | Body `{ states: string[] }`. One state belongs to one SS. |
| PUT | `/api/hq/territories/db/{id}` | any 2xx | Body `{ areas: string[] }`. An area belongs to one DB only. |

### 6.3 Sign-up: `src/lib/api/partners.ts`

| Method | Path | Query | Response | Logic |
|---|---|---|---|---|
| GET | `/api/partners/supplier` | `state`, `pincode`, `type` (`DB` or `RETAILER`) | `{ supplier: Supplier \| null }` | Pick the supplier from `ss_states` / `db_territories`. |

### 6.4 For every endpoint

- [ ] Check the signed-in user's role and partner on every route. Add tests that try to read another
      partner's data (§8.5).
- [ ] Write the `codes` row and the `code_history` row in one transaction (§3.2).
- [ ] Unit tests in `tests/unit/`, and switch the e2e tests to run with the mock **off** once the endpoints exist.
- [ ] Generate partner codes (SS-MH-001 style) at sign-up and approval.

### 6.5 Quick win before the migration

Two HQ screens can probably go live on existing data:

- **Quarantine:** v11 already has `quarantine_reason`, damage reports and `/api/damaged`.
- **Unaccounted stock:** can be calculated from existing movements and scans.

---

## 7. DevOps (Kailash)

- [ ] **Migration rollout on AWS:** database snapshot first, then staging, then production, with a written
      rollback plan.
- [ ] **Daily scheduled job on ECS:** remind DBs of open shipments, escalate to SS and HQ, auto-close
      shipments past the time limit (`AUTO_CLOSED`), refresh unaccounted-stock numbers.
- [ ] **Monitoring:** open shipments past the limit, `scan_alerts` volume, backfill counts that don't match,
      job failures.
- [ ] **Archive to S3:** bucket, lifecycle rules, and a tested restore.
- [ ] **Safety check:** `NEXT_PUBLIC_SCAN_MOCK` must never be set in production. Ideally `deploy.yml` fails
      the build if it is.
- [ ] **CI:** update `ci.yml` to run the e2e tests against PostgreSQL with the mock off.

---

## 8. Suggested order

1. Settle the decisions in section 4.
2. v13 migration on staging, with the backfill.
3. Scan state machine + shipments (`/api/scan`, `/api/scan/undo`, `/api/shipments`).
4. HQ screens (quarantine and unaccounted can start earlier, see 6.5).
5. Territories + sign-up supplier lookup.
6. Scheduled job and monitoring.
7. Production rollout, with mock mode confirmed off.

## 9. Related documents

| File | What it has |
|---|---|
| [STAGE_COLUMNS_PARTNER_FLOW_DESIGN.md](STAGE_COLUMNS_PARTNER_FLOW_DESIGN.md) | Full design, SQL draft (§13), task tables (§14), open questions (§15) |
| [BACKEND_ENDPOINTS_NEEDED.md](BACKEND_ENDPOINTS_NEEDED.md) | Endpoint list with type line numbers |
| [DATABASE_GO_LIVE.md](DATABASE_GO_LIVE.md), [DEPLOYMENT.md](DEPLOYMENT.md) | Existing database and deploy process |
