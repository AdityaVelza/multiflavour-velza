# Stage columns and partner flow: design for schema v12

Status: design only. Decided by Abhay (team lead) on 28 Nov 2026. Needs Kailash's review before building. Nothing is built yet.

Audience: Abhay, Kailash (backend, DevOps), Aditya (frontend, testing) and Velza management.

---

## 1. Summary

- Each code keeps one row with columns for every stage: Plant QC, Customs, Super Stockist (SS), Distributor (DB), Retailer (RT). Each stage has a partner id, an "in" time, an "out" time and a visit counter.
- The latest visit overwrites the stage columns. Every visit is also written to `code_history`, so nothing is lost.
- Status lines such as "At SS – Mumbai, since 12:30 PM" are worked out from the columns. They are not stored.
- DB and RT get one simple scan screen. The number of scans of a code at a partner decides what it means: first scan = received, second scan = dispatched.
- One SS can cover several states. DB territories are exclusive. GSTIN is not collected. PIN code is required. Partner IDs are generated automatically.
- Each partner sees only the partners assigned to it. This is enforced in the service layer first, and in Postgres row-level security later.
- A new `shipments` table tracks "50 sent, 48 scanned" cases. A short shipment raises a dispute and reminders.
- A new `scan_alerts` table records wrong scans. Wrong scans never change the code row.
- Sections 10 and 11 contain business rules that need Velza management approval.

---

## 2. Decisions made

| Topic | Decision |
|---|---|
| Stage data on `codes` | Columns per stage: partner id, in time, out time, visit counter. Latest visit overwrites. |
| History | Every visit goes to `code_history`. Monthly partitions. Online until stock expiry + 1 year, then archive to S3. |
| Last stage | Retailer is the last stage. It has no out time. |
| Status lines | Derived from the columns. Not stored. |
| Times | Shown in IST, 12-hour format. |
| Who scans what | QC scans every pack. Customs and SS scan cases and trays. |
| Damage | Damaged at any stage means QUARANTINED. Only HQ releases or destroys. DESTROYED is final. |
| Wrong scans | Error on screen plus a row in `scan_alerts`. Nothing is written on the code row. |
| Opening a lot | SS scans the case and taps Open. Packs copy the case's stage columns in the same transaction. |
| DB/RT screen | One scan screen. SS keeps its current tabbed screens. |
| Scan meaning | Count per partner: 0 = not received, 1 = received, 2 = dispatched. |
| Double scan | "Scanned twice – check first" with an Undo button for 1 minute. |
| Sealed pack scan | The lot auto-opens when the dispatch is confirmed, not on scan. |
| Offline | Scans queue on the device and sync later. Each keeps its own scan time. |
| SS coverage | One SS may cover several states. The one-SS-per-state rule is removed. |
| DB territory | Exclusive. One area belongs to one DB. |
| GSTIN | Not collected. |
| PIN code | Required at signup. |
| Supplied by | Filled automatically from state and PIN. |
| Partner IDs | Automatic, for example SS-MH-001, DB-MH-014, RT-MH-00231. Login stays phone. |
| Approval | RT active at signup. SS and DB need Velza approval. |
| Visibility | Each partner sees only its assigned partners. HQ sees all. |
| Access control | Layer 1: service-layer filter with role tests, now. Layer 2: Postgres row-level security, later. |
| Shortage | New `shipments` table. Not reported short in time counts as received by the DB. |
| Non-cooperating DB | Playbook in section 11, with a `compliance_mode` per DB. |

---

## 3. Stage columns on codes

### 3.1 Columns to add

All columns are added to `codes`. v11 already has `status`, `location_id`, `in_transit_to` and `dispatched_at`. These stay. The new columns add the stage view on top.

| Stage | Columns | Notes |
|---|---|---|
| Plant QC | `qc_at`, `qc_by`, `qc_result` | `qc_result` is PASS or FAIL. `qc_by` is the user. QC has no partner id column because the plant is the manufacturer already on the row. |
| Customs | `cu_in_at`, `cu_out_at`, `cu_visits` | The customs partner is the `WAREHOUSE` partner. |
| Super Stockist | `ss_id`, `ss_in_at`, `ss_out_at`, `ss_visits` | |
| Distributor | `db_id`, `db_in_at`, `db_out_at`, `db_visits` | Empty when the code goes direct from SS to RT. |
| Retailer | `rt_id`, `rt_in_at`, `rt_visits` | No out time. Last stage. |
| Quarantine | `q_at`, `q_stage`, `q_reason`, `hq_decision`, `hq_at`, `hq_by` | `q_stage` is the stage where damage was found. `hq_decision` is RELEASED or DESTROYED. |

### 3.2 How a visit is written

- A first scan at a stage sets the partner id (if empty), sets `in_at` and sets the visit counter to 1.
- A dispatch sets `out_at`.
- A later visit to the same stage (for example a return) increases the counter, writes the new `in_at` and clears `out_at`. The old values go to `code_history`.
- Every visit also inserts a row in `code_history` with the event, partner, user and server time.
- The `codes` row and the history row are written in one transaction.

### 3.3 History retention

| Item | Rule |
|---|---|
| Table | `code_history`, partitioned by month on `event_time` (v11 already does this). |
| Online | Until stock expiry + 1 year. |
| After that | Archive the partition to S3, then drop it from the database. |
| Why it matters | Because columns are overwritten, the only record of earlier visits is history. History must not be lost. |

### 3.4 Storage estimate

About 60 bytes per code for the stage columns. For 2 crore codes this is about 1.2 GB. This is small next to the indexes and `code_history`.

Note: the estimate assumes empty columns cost almost nothing and that partner ids are short. v11 partner ids are text, and text ids cost more than integers. Kailash to confirm the real size on a test copy before sign-off.

### 3.5 Packs and sealed lots

v11 Option C stays: packs inside a sealed case or tray have no state of their own and follow the lot. The stage columns on a PACK row stay empty until the lot is opened (section 6). The v11 check `codes_pack_state_all_or_nothing` must be extended to cover the new columns.

---

## 4. Status lines are derived, not stored

The screen works out the status line from the stage columns each time. Nothing extra is saved, so the line can never disagree with the data.

### 4.1 Rules

| Line shown | Rule |
|---|---|
| At <stage> – <name>, since <time> | This stage's `in_at` is set and `out_at` is empty. |
| Sent – in transit to <next> | This stage's `out_at` is set and the next stage's `in_at` is empty. |
| Delivered to <next>, <date time> | The next stage's `in_at` is set. |
| Receiving from <prev> | This stage's partner id was set at dispatch, but `in_at` is empty. |
| <next> – direct | SS sent straight to RT. The DB stage shows "– direct". |

Times are shown in IST, 12-hour (for example 3:10 PM).

### 4.2 Worked example

SS receives a case on day 1 at 12:30 PM. SS dispatches it to DB-A at 3:10 PM. DB-A receives it on day 2 at 11:00 AM.

| Moment | Customs shows | SS shows | DB-A shows |
|---|---|---|---|
| Day 1, 12:15 PM (before SS receives) | Sent – in transit to SS | Receiving from Customs | Nothing |
| Day 1, 12:30 PM (SS scans in) | Delivered to SS, day 1 12:30 PM | At SS – Mumbai, since 12:30 PM | Nothing |
| Day 1, 3:10 PM (SS dispatches to DB-A) | Delivered to SS, day 1 12:30 PM | Sent – in transit to DB-A | Receiving from SS |
| Day 2, 10:00 AM (still on the road) | Delivered to SS, day 1 12:30 PM | Sent – in transit to DB-A | Receiving from SS |
| Day 2, 11:00 AM (DB-A scans in) | Delivered to SS, day 1 12:30 PM | Delivered to DB-A, day 2 11:00 AM | At DB-A – DB-A, since 11:00 AM |

Direct SS to RT example: the DB line reads "DB – direct" and the RT line follows the same rules as above.

---

## 5. Scanning rules

### 5.1 Who scans what

| Stage | Scans |
|---|---|
| Plant QC | Every pack. |
| Customs | Cases and trays (lots). |
| Super Stockist | Cases and trays (lots). |
| Distributor | Cases, trays or packs, on the single scan screen (section 7). |
| Retailer | Cases, trays or packs, on the single scan screen. |

### 5.2 Damage

- Damaged at any stage: the code becomes QUARANTINED. `q_at`, `q_stage` and `q_reason` are filled.
- Only HQ can act on it:
  - Release: the code goes back to its previous status and location. `hq_decision` = RELEASED.
  - Write off: `hq_decision` = DESTROYED. This is final.
- `hq_at` and `hq_by` record when and who decided.

### 5.3 Wrong scans

A wrong scan shows an error on screen and adds a row to `scan_alerts`. Nothing is written on the code row.

| Reason | Meaning |
|---|---|
| UNKNOWN_CODE | Code does not exist. Unknown or fake. |
| NOT_SENT_TO_THIS_PARTNER | The code was sent to someone else. |
| ALREADY_RECEIVED | This partner has already received it. |
| QUARANTINED_OR_RECALLED | The code is quarantined or its batch is recalled. |
| PACK_IN_SEALED_LOT | A pack inside a sealed lot was scanned at an SS screen. |

`scan_alerts` columns: code, partner_id, user_id, at, reason, expected_partner_id. See section 13.

---

## 6. Opening a lot

At the SS, a case or tray can be opened so its packs can go out separately.

### 6.1 Steps

1. SS scans the case.
2. SS taps Open.
3. The case status becomes OPENED.
4. In the same transaction, every pack of the case copies the case's stage columns.
5. From then on each pack moves alone.

### 6.2 Example

A case (4 packs) is at Mumbai SS.

| Pack | Action | Result |
|---|---|---|
| 1 | Sent direct to Sharma Stores | Pack 1 at Sharma Stores, DB stage "– direct" |
| 2 | Sent direct to Sharma Stores | Pack 2 at Sharma Stores, DB stage "– direct" |
| 3 | Sent to DB-A | Pack 3 in transit to DB-A |
| 4 | Stays | Pack 4 at Mumbai SS |

### 6.3 Open questions

- Can a DB open a lot through a tab, or only the SS?
- Can leftover packs be re-sealed into a lot?
- What does an empty opened case show? Options: "Opened – all packs moved on", or hide it.

These are also in section 15.

---

## 7. Single scan screen for DB and RT

SS keeps its current tabbed screens. DB and RT get one screen. The scanner opens directly.

### 7.1 Meaning of a scan

The meaning comes from how many times this partner has scanned the code.

| Count at this partner | Meaning |
|---|---|
| 0 | Not received yet. Shows as incoming. |
| 1st scan | Received. Sets `in_at`. |
| 2nd scan | Dispatched. Sets `out_at`. Shows as in transit. |
| After that | Shows "Delivered" when the next partner scans it. |

The count is not stored separately. It is read from `in_at` and `out_at`. No new storage is needed.

### 7.2 Sending to picker

- The main screen has a "Sending to" picker. It lists the partner's own retailers and DBs.
- Proposed: the choice stays selected until the user changes it. Open question in section 15.

### 7.3 Double scan

- The same code scanned twice quickly shows "Scanned twice – check first".
- An Undo button stays for 1 minute.

### 7.4 Pack from a sealed lot

- A pack scanned from a sealed lot is allowed on this screen.
- The lot auto-opens when the dispatch is confirmed, not at scan time.
- History records "auto-opened by <partner/user>".

### 7.5 Retailer rules

- A retailer's second scan is ignored. The screen shows "Already in your stock".
- Returns and damage go only through the existing Damaged/Returns area.
- My stock stays as it is.

### 7.6 Offline

- Scans are queued on the device and synced when internet returns.
- Each scan keeps its own scan time (`device_at` in `code_history`, which v11 already has).
- Each scan has a unique scan id so a retry never counts twice.
- Open risk: two partners scan the same code offline. See cons in section 12.

---

## 8. Partner network and signup

### 8.1 SS and DB coverage

| Rule | Detail |
|---|---|
| One SS, many states | South 5 states = 1 SS. Maharashtra + Goa = 1 SS. North count not decided. |
| Remove one-per-state | Drop the v11 index `partners_one_ss_per_state` (it allows one SS per state). |
| New table | `ss_states (state PK, ss_id)`. One state belongs to one SS. One SS has many states. |
| DB territory | Exclusive. New table `db_territories (area PK, db_id)`. |
| Area unit | PIN, district or city. Not decided. |

### 8.2 Partner IDs

- IDs are generated automatically: SS-MH-001, DB-MH-014, RT-MH-00231.
- Login stays phone number.
- Note: the v11 check `partner_id_matches_type` only allows IDs like `SS0001` (two letters, 4+ digits). It must be replaced. Old IDs need a mapping to new IDs, or a separate `partner_code` column keeps the new format while `partner_id` stays (this draft uses `partner_code`; see section 13). Kailash to decide.

### 8.3 Signup fields

| Field | Used for |
|---|---|
| I am a | Partner type (SS, DB, RT). |
| Shop name | `name`. |
| Your name | `contact_person`. |
| Locality / address / city | `place`, `address`, `city`. |
| State | `state`. Decides supplier and territory. |
| Supplied by | Filled automatically from state and PIN. Shown, not typed. |
| PIN | `pincode`. Required. Decides the DB territory. |
| Phone | Login and contact. |
| Email (optional) | Contact. |
| Password | Login. |

No GSTIN field. GSTIN is not collected.

### 8.4 Approval

| Type | After signup |
|---|---|
| RT | Active at once. |
| SS | Pending until Velza approves (`approval = 'PENDING'`, which v11 already supports). |
| DB | Pending until Velza approves. |

### 8.5 Visibility

| Role | Sees |
|---|---|
| HQ | All partners and stock. |
| SS | Its states' DBs and its direct RTs. |
| DB | Its SS and the RTs in its territory. |
| RT | Its supplier only. |

Stock is filtered by `ss_id`, `db_id` or `rt_id` = the signed-in partner.

| Layer | When | How |
|---|---|---|
| 1 | Now | Service-layer filter on every query, plus role tests that try to read other partners' data. |
| 2 | Later | Postgres row-level security as a second guard. |

---

## 9. Shortage and leakage

Example: SS sends 50 packs to DB-A. DB-A scans 48. Two are missing.

### 9.1 Shipments

New table `shipments` (id, from_partner_id, to_partner_id, count_sent, sent_at, closed_at, status). Dispatch rows in `code_history` get a `shipment_id`.

- The DB screen shows "48 of 50 received – 2 missing".
- Count received = codes of that shipment with `in_at` set at the receiver.

### 9.2 Closing a shipment

| Way to close | Result |
|---|---|
| Scan the missing codes | Shipment closes as complete. |
| Mark short, with a reason | Shipment closes as short. A dispute goes to the SS and HQ. |
| Time limit passes with no report | The missing codes count as received by the DB. The DB owns them. |

The time limit is not decided (24 or 48 hours). See section 15.

### 9.3 Reminders

- First reminders go to the DB.
- Later reminders go to the SS and HQ.
- Optional: block the DB's next receipt until the shipment is closed. Not decided.
- A scheduled job sends reminders (section 13).

### 9.4 Later sightings

New alert type SEEN_AFTER_NOT_RECEIVED. It fires when a code was sent to DB-A, never received by DB-A, and then appears later at:

- a retailer scan,
- the public consumer check page, or
- a field audit scan.

The public check page for such a code shows "not supplied through the official chain".

---

## 10. Possible diversions and counter-measures

| Diversion | Counter-measure |
|---|---|
| Territory dumping: DB sells into DB-B's area | Cross-territory alert when a retailer scan shows a code from a different DB's territory. |
| Unscanned off-book sales to unconnected sub-DBs | Shipment shortfall, plus a later sighting alert when the code shows up elsewhere. |
| Fake damage claims | Photo with barcode, HQ decision, and a repeat-claim pattern report per partner. |
| Fake returns | A returned code must match a delivery to that retailer. Otherwise it is rejected. |
| Hoarding or dumping before a price change | Stock ageing report per DB and retailer. |
| DB refuses the system | Non-cooperating DB playbook (section 11). |

### 10.1 Unaccounted stock per DB

For each DB:

`unaccounted = sent to DB − delivered to its retailers − still in DB stock`

- Shown on the HQ dashboard daily.
- Works even if the DB never scans. It uses SS dispatch scans, retailer receipt scans, consumer scans and field-audit scans.
- A rising number is the signal to look closer.

Business items in sections 10 and 11 need Velza management approval before they are used with partners.

---

## 11. Non-cooperating DB playbook

Goal: get the DB to scan. If it will not, still see what happens to the stock.

### 11.1 Make it easy

- Single scan screen (section 7).
- Works offline.
- Hindi and Marathi.
- 15-minute training.
- Velza staff on site in the first week.

### 11.2 Assisted mode

- The SS or the driver scans at the DB's door.
- Retailer scans cover the rest.
- The DB loses the benefits listed in 11.4.

### 11.3 compliance_mode

New column `partners.compliance_mode` for DBs. Values: FULL or ASSISTED. HQ sets it. Reports and benefits use it.

### 11.4 Commercial levers

- Margin, schemes, claims and credit are paid only on retailer-scanned deliveries.
- Faster settlement for FULL mode DBs.
- Territory protection is the selling point: exclusivity is the benefit of scanning.

### 11.5 Contract

- Scanning is part of the DB's appointment terms.
- Exclusivity applies only while the DB is compliant.

### 11.6 Escalation

1. Reduce margin.
2. Remove exclusivity.
3. Replace the DB.

---

## 12. Pros and cons

### Pros

- One row per code. A trace is one read, not a scan of history.
- Dashboard queries are fast. Counts come from indexed columns.
- Small storage: about 1.2 GB for 2 crore codes.
- Simple screen for DB and RT. One scan, no tabs.
- Leaks become visible: shortages, sightings and unaccounted stock.
- Full history is kept in `code_history`, so nothing is lost.
- Status lines cannot go out of date, because they are derived.

### Cons

- Overwrite hides earlier visits in the main row. History is needed to see them.
- Migration effort from v11 to v12, including a backfill of stage columns.
- Double-scan risk. A two-scan model can be wrong if someone scans twice by mistake. Undo reduces it but does not remove it.
- Depends on scanners and phones working at every partner.
- Offline conflicts: two partners may scan the same code offline.
- Depends on retailer adoption. Unaccounted stock is only as good as retailer scans.
- Partners may push back on being tracked, especially DBs.
- Two parallel models (stage columns and v11 status/location) must stay consistent during rollout.

---

## 13. Schema v12 draft

This is a draft sketch. It follows v11 naming (`partners`, `codes`, `code_history`, `batches`; snake_case; text ids; `timestamptz`; `row_no` identity columns). It is not tested and must be reviewed by Kailash before it becomes a migration.

Facts from v11 this draft relies on:

- `codes` is hash-partitioned into 16 partitions. Adding columns on the parent covers all of them.
- `code_history` is partitioned by month on `event_time`. Its primary key is `(history_id, event_time)`.
- `partners.approval` already exists (PENDING, REJECTED).
- `partners.pincode` exists but is not required today.
- The index `partners_one_ss_per_state` exists today.

```sql
-- ===== v12 draft (design only, not built) =====

-- 1. Stage columns on codes
ALTER TABLE codes
  ADD COLUMN IF NOT EXISTS qc_at        timestamptz,
  ADD COLUMN IF NOT EXISTS qc_by        text,
  ADD COLUMN IF NOT EXISTS qc_result    text CHECK (qc_result IN ('PASS', 'FAIL')),
  ADD COLUMN IF NOT EXISTS cu_in_at     timestamptz,
  ADD COLUMN IF NOT EXISTS cu_out_at    timestamptz,
  ADD COLUMN IF NOT EXISTS cu_visits    smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ss_id        text,
  ADD COLUMN IF NOT EXISTS ss_in_at     timestamptz,
  ADD COLUMN IF NOT EXISTS ss_out_at    timestamptz,
  ADD COLUMN IF NOT EXISTS ss_visits    smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS db_id        text,
  ADD COLUMN IF NOT EXISTS db_in_at     timestamptz,
  ADD COLUMN IF NOT EXISTS db_out_at    timestamptz,
  ADD COLUMN IF NOT EXISTS db_visits    smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rt_id        text,
  ADD COLUMN IF NOT EXISTS rt_in_at     timestamptz,
  ADD COLUMN IF NOT EXISTS rt_visits    smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS q_at         timestamptz,
  ADD COLUMN IF NOT EXISTS q_stage      text CHECK (q_stage IN ('QC', 'CUSTOMS', 'SS', 'DB', 'RT')),
  ADD COLUMN IF NOT EXISTS q_reason     text,
  ADD COLUMN IF NOT EXISTS hq_decision  text CHECK (hq_decision IN ('RELEASED', 'DESTROYED')),
  ADD COLUMN IF NOT EXISTS hq_at        timestamptz,
  ADD COLUMN IF NOT EXISTS hq_by        text;
-- To do: extend codes_pack_state_all_or_nothing so a sealed pack has none of these set.
-- Existing quarantine_reason (v11) and q_reason overlap: decide which one stays.

-- 2. Indexes for "my stock" and partner filters
CREATE INDEX IF NOT EXISTS codes_ss_id ON codes (ss_id) WHERE ss_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS codes_db_id ON codes (db_id) WHERE db_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS codes_rt_id ON codes (rt_id) WHERE rt_id IS NOT NULL;

-- 3. One SS, many states
DROP INDEX IF EXISTS partners_one_ss_per_state;
CREATE TABLE IF NOT EXISTS ss_states (
  state    text PRIMARY KEY,
  ss_id    text NOT NULL REFERENCES partners (partner_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX IF NOT EXISTS ss_states_ss ON ss_states (ss_id);

-- 4. Exclusive DB territories (area unit not decided: PIN, district or city)
CREATE TABLE IF NOT EXISTS db_territories (
  area     text PRIMARY KEY,
  db_id    text NOT NULL REFERENCES partners (partner_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX IF NOT EXISTS db_territories_db ON db_territories (db_id);

-- 5. Partners
ALTER TABLE partners
  ADD COLUMN IF NOT EXISTS partner_code     text,   -- SS-MH-001, DB-MH-014, RT-MH-00231
  ADD COLUMN IF NOT EXISTS compliance_mode  text NOT NULL DEFAULT 'FULL'
    CHECK (compliance_mode IN ('FULL', 'ASSISTED'));
CREATE UNIQUE INDEX IF NOT EXISTS partners_partner_code_key ON partners (partner_code) WHERE partner_code IS NOT NULL;
-- PIN becomes required for new signups: enforce in the service layer first.
-- Add a CHECK on pincode only after old rows are cleaned up.
-- partner_id_matches_type (v11) stays while partner_code carries the new format.

-- 6. Shipments
CREATE TABLE IF NOT EXISTS shipments (
  id               text PRIMARY KEY,
  from_partner_id  text NOT NULL REFERENCES partners (partner_id) DEFERRABLE INITIALLY DEFERRED,
  to_partner_id    text NOT NULL REFERENCES partners (partner_id) DEFERRABLE INITIALLY DEFERRED,
  count_sent       integer NOT NULL CHECK (count_sent > 0),
  sent_at          timestamptz NOT NULL,
  closed_at        timestamptz,
  status           text NOT NULL CHECK (status IN ('OPEN', 'COMPLETE', 'SHORT', 'DISPUTED', 'AUTO_CLOSED')),
  short_reason     text,
  row_no           bigint GENERATED ALWAYS AS IDENTITY
);
CREATE INDEX IF NOT EXISTS shipments_open ON shipments (to_partner_id, sent_at) WHERE closed_at IS NULL;
ALTER TABLE code_history ADD COLUMN IF NOT EXISTS shipment_id text;
-- code_history is partitioned: add the column on the parent. Test on a copy first.

-- 7. Wrong-scan alerts
CREATE TABLE IF NOT EXISTS scan_alerts (
  alert_id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code                text,                -- text only: an unknown code has no codes row
  partner_id          text NOT NULL,
  user_id             text,
  at                  timestamptz NOT NULL DEFAULT now(),
  reason              text NOT NULL CHECK (reason IN (
                        'UNKNOWN_CODE', 'NOT_SENT_TO_THIS_PARTNER', 'ALREADY_RECEIVED',
                        'QUARANTINED_OR_RECALLED', 'PACK_IN_SEALED_LOT', 'SEEN_AFTER_NOT_RECEIVED')),
  expected_partner_id text
);
CREATE INDEX IF NOT EXISTS scan_alerts_time ON scan_alerts (at DESC);
CREATE INDEX IF NOT EXISTS scan_alerts_partner ON scan_alerts (partner_id, at DESC);

-- 8. Scheduled job (not SQL): daily on ECS
--    a) remind DBs of open shipments past the first threshold
--    b) escalate to SS and HQ past the second threshold
--    c) auto-close shipments past the time limit (status AUTO_CLOSED)
--    d) refresh the unaccounted-stock numbers for the HQ dashboard
```

### 13.1 Entity diagram

Draft. Columns shown are the key ones only.

```mermaid
erDiagram
    partners ||--o{ ss_states : "covers"
    partners ||--o{ db_territories : "owns"
    partners ||--o{ codes : "ss_id / db_id / rt_id"
    partners ||--o{ shipments : "from / to"
    partners ||--o{ scan_alerts : "scanned by"
    codes ||--o{ code_history : "has visits"
    shipments ||--o{ code_history : "shipment_id"
    codes ||--o{ scan_alerts : "about"

    partners {
        text partner_id PK
        text partner_code
        text partner_type
        text state
        text pincode
        text compliance_mode
        text approval
    }
    ss_states {
        text state PK
        text ss_id FK
    }
    db_territories {
        text area PK
        text db_id FK
    }
    codes {
        text code PK
        text status
        text ss_id
        text db_id
        text rt_id
        timestamptz ss_in_at
        timestamptz ss_out_at
        timestamptz db_in_at
        timestamptz db_out_at
        timestamptz rt_in_at
        text hq_decision
    }
    code_history {
        bigint history_id PK
        timestamptz event_time PK
        text code
        text event
        text shipment_id
    }
    shipments {
        text id PK
        text from_partner_id FK
        text to_partner_id FK
        int count_sent
        timestamptz sent_at
        timestamptz closed_at
        text status
    }
    scan_alerts {
        bigint alert_id PK
        text code
        text partner_id
        text reason
        text expected_partner_id
        timestamptz at
    }
```

---

## 14. In-app changes

### 14.1 Frontend (Aditya)

| Task | Details | Depends on |
|---|---|---|
| DB/RT single scan screen | Scanner opens directly. Count per partner decides meaning. | Backend scan state machine |
| Sending-to picker | List of own retailers and DBs. Stays selected until changed. | Visibility filters |
| Double-scan undo | "Scanned twice – check first" and a 1-minute Undo button. | Backend undo endpoint |
| Shipment progress | "48 of 50 received – 2 missing", close by scan or mark short with reason. | `shipments` API |
| Signup form changes | No GSTIN. PIN required. Auto supplied-by. Remove the one-per-state hint. | Backend state/PIN lookup, `ss_states`, `db_territories` |
| Stage status lines | Show derived lines in trace and HQ views. | Stage columns in API |
| Unaccounted stock and alert views | HQ dashboard per DB, `scan_alerts` list. | Backend reports |
| Offline queue UI | Queue count, sync state, retry, per-scan time. | Sync endpoint |

### 14.2 Backend (Kailash)

| Task | Details | Depends on |
|---|---|---|
| Scan state machine | Use `in_at` / `out_at` to decide received, dispatched, ignored. | v12 columns |
| Auto-open lot on confirm | Lot opens at dispatch confirm. Packs copy stage columns. History note. | State machine |
| `scan_alerts` | Write a row on every wrong scan. Never touch the code row. | v12 table |
| Shipments | Create at dispatch, count received, close, mark short, dispute, auto-close. | v12 table |
| Visibility filters and role tests | Filter by `ss_id` / `db_id` / `rt_id`. Tests that try cross-partner reads. | v12 indexes |
| `ss_states` / `db_territories` logic | Pick supplier from state/PIN. Check territory exclusivity. | v12 tables |
| Partner codes | Generate SS-MH-001 style codes. | `partner_code` column |
| HQ quarantine decisions | Release or destroy, with `hq_by` and `hq_at`. | Stage columns |
| Sync endpoint | Offline scans with idempotent scan ids. Keep device scan time. | State machine |

### 14.3 Database (Abhay)

| Task | Details | Depends on |
|---|---|---|
| v12 migration from v11 | Columns, tables, constraint changes, drop old index. | Kailash review |
| Backfill stage columns | Rebuild from `code_history`. Check counts against v11 status. | v12 columns |
| Indexes | `ss_id`, `db_id`, `rt_id`, shipments, alerts. Check query plans. | Backfill |
| History retention and archive | Keep until expiry + 1 year, then export the partition to S3 and drop. | DevOps S3 bucket |

### 14.4 DevOps (Kailash)

| Task | Details | Depends on |
|---|---|---|
| Migration rollout on AWS | Snapshot first. Run on staging, then production. Rollback plan. | v12 migration |
| Scheduled job on ECS | Shipment reminders, escalation, auto-close, unaccounted stock refresh. | Shipments, alerts |
| Archive to S3 | Bucket, lifecycle rules, restore test. | History retention rule |
| Monitoring | Alert on open shipments, `scan_alerts` volume, backfill drift, job failures. | Scheduled job |

---

## 15. Open questions

| # | Question | Notes |
|---|---|---|
| 1 | DB territory unit: PIN, district or city? | Needed for `db_territories`. |
| 2 | How many North SSs, and which states? | South and Maharashtra + Goa are decided. |
| 3 | What happens to an RT outside any DB territory? | Probably served direct by the SS. |
| 4 | Who sets territories? | HQ only, or SS proposes and HQ approves. |
| 5 | Time limit for reporting a short shipment: 24 or 48 hours? | Also the point where missing codes count as received. |
| 6 | Block the DB's next receipt until the shipment is closed, or only remind? | |
| 7 | Margins tied to scans? | Management decision. |
| 8 | Are sub-DBs onboarded? | They are the main off-book route today. |
| 9 | Can a DB open lots through a tab? | Section 6. |
| 10 | Can leftover packs be re-sealed? | Section 6. |
| 11 | What does an empty opened case show? | Section 6. |
| 12 | Does "Sending to" stay selected? | Proposed yes. |
| 13 | Partner ID format: new `partner_code` beside old ids, or migrate ids? | Section 8.2. Kailash to decide. |
| 14 | Which quarantine reason column stays: `quarantine_reason` (v11) or `q_reason`? | Section 13. |
