# HealthExpress Logistics & Tracking System — Phase 1: Database Foundation

**Document Version:** 3.10 (NULL-Safe Stage Authorization & Idempotent Job Creation Ordering)  
**Phase:** Phase 1 — Backend Database Foundation  
**Migration File:** [`supabase/migrations/20261129_phlebotomist_logistics_foundation.sql`](file:///c:/desktop/healthexpress-website/supabase/migrations/20261129_phlebotomist_logistics_foundation.sql)  
**Validation & Rollback:** [`supabase/migrations/20261129_phlebotomist_logistics_validation_and_rollback.sql`](file:///c:/desktop/healthexpress-website/supabase/migrations/20261129_phlebotomist_logistics_validation_and_rollback.sql)  
**Status:** Corrected & Fully Verified (Read-only generated migration; strictly NOT executed against live database).

---

## 1. Overview & Core Architectural Principles

Phase 1 establishes the relational database backbone for the **HealthExpress Patient Tracking & Phlebotomist Logistics Platform**. It connects our existing ordering and patient records to a field logistics workflow without modifying existing production tables or breaking historical order workflows.

### Architectural Principles:

1. **Phlebotomist Profile Data Isolation:**
   - Phlebotomist profiles contain internal administrative fields (`notes`, `max_active_jobs`, `employee_code`) that must never be visible to field workers or patients.
   - Direct table `SELECT` on `public.phlebotomists` is restricted strictly to Administrators and Operations staff.
   - Field workers access their own profile strictly via the secure RPC `get_phlebotomist_self_profile()`, which redacts internal administrative notes, employee codes, and capacity limits.
   - Self-service updates (phone, email, vehicle details, availability) are mediated via `update_phlebotomist_self_profile()` and guarded by the defensive trigger `trg_protect_phlebotomist_profile`.

2. **Reassignment State-Machine Consistency:**
   - Jobs can be dispatched or reassigned when in `PENDING_ASSIGNMENT`, `ASSIGNED`, or `ACCEPTED` status.
   - Reassigning an `ACCEPTED` job transitions it to `ASSIGNED`, records the previous phlebotomist in `reassigned_from_id`, increments `reassignment_count`, and resets `accepted_at := null` so the newly assigned staff member must formally accept the dispatch.
   - Jobs in active field progress (`EN_ROUTE`, `ARRIVED`, `IN_PROGRESS`) cannot be directly reassigned, preserving physical field safety.

3. **Stage-Authorized No-Op Transition Guards:**
   - In `transition_collection_job_status()`, caller identity, general job authorization, AND granular stage-specific permissions are verified **BEFORE** evaluating the no-op condition.
   - Non-existent jobs and unauthorized callers receive an identical generic rejection (`'Unauthorized or collection job % was not found.'`), eliminating UUID enumeration and unauthorized state probing.
   - Phlebotomists cannot probe lab accessioning statuses (`COMPLETED`) via no-op requests; laboratory staff cannot probe field stages (`EN_ROUTE`, `ARRIVED`).
   - Only verified authorized actors possessing legitimate stage authority can trigger the no-op early return (`no_op: true`). Exactly one trusted audit record is logged per actual state transition.

4. **Explicit Recollection Idempotency Ordering, Ownership & Payload Consistency:**
   - Every recollection request requires an explicit client-supplied `idempotency_key` ($\ge 8$ chars).
   - Stored in `collection_jobs.idempotency_key` with a single database-level `UNIQUE` constraint that directly powers `ON CONFLICT (idempotency_key) DO NOTHING`.
   - **Ordering Resilience**: Evaluates idempotency key existence and request payload consistency **BEFORE** parent job status validation. This guarantees that retries of an already-created recollection succeed even if the parent job transitioned to an otherwise ineligible status later.
   - Enforces strict request-payload consistency across all operational parameters: `parent_job_id`, `order_id`, `recollection_reason`, `scheduled_date`, `scheduled_slot`, and `priority` on both the initial lookup and concurrent conflict fallback paths.
   - Rejects collisions with explicit idempotency-key conflict exceptions:
     - Different parent job or order: `'Idempotency key % has already been used for a different parent job or order.'`
     - Same parent but altered reason, date, slot, or priority: `'Idempotency key % has already been used with different request parameters (reason, date, slot, or priority).'`
   - Repeated requests with the exact same key and matching request payload return the existing recollection visit, regardless of whether the parent or child status is active, `COMPLETED`, `FAILED`, or `CANCELLED` (`already_exists: true`).
   - A genuinely new recollection attempt requires a new idempotency key and verifies parent eligibility (`SAMPLE_COLLECTED`, `HANDED_OVER`, `COMPLETED`, `FAILED`), preventing accidental duplicate dispatches while preserving order serialization.

5. **Order Authorization & Information Leakage Prevention:**
   - `create_collection_job_for_order()` and `get_patient_collection_job_tracking()` authenticate the caller upfront.
   - Order ownership (`orders.user_id` or linked patient) or staff privileges (Admin/Operations) are verified before disclosing any order details.
   - Non-existent and unauthorized order UUIDs receive an identical generic rejection (`'Unauthorized or order % was not found.'`), eliminating order enumeration.

6. **Secure Operational Issue Resolution:**
   - Ordinary patients and phlebotomists have `SELECT` and `INSERT` privileges on `job_operational_issues` (direct `UPDATE` and `DELETE` are revoked).
   - Issue resolution is governed exclusively by the secure RPC `resolve_job_operational_issue()`, restricted to Operations Staff and Administrators.
   - The resolver's identity (`resolved_by`) is derived securely from `auth.uid()`, and `resolved_at` is timestamped server-side.
   - The defensive trigger `trg_protect_job_operational_issues` blocks direct client alteration of resolution fields.

7. **Granular Failed-Status Authorization:**
   - A job can only be marked `FAILED` by authorized roles at clinically appropriate lifecycle stages:
     - *Field Collection Failure* (`EN_ROUTE`, `ARRIVED`, `IN_PROGRESS`): Assigned Phlebotomist, Operations, Admin, System.
     - *Transit Failure* (`SAMPLE_COLLECTED`): Operations, Admin, System. (Phlebotomist cannot fail once collection is confirmed).
     - *Accessioning Rejection* (`HANDED_OVER`): Laboratory Staff, Operations, Admin, System. (Phlebotomists cannot fail; specimen is inside the lab).
     - *Pre-handover Stages*: Laboratory staff are strictly prevented from failing jobs before physical sample handover.

8. **Deadlock-Free Lock Ordering in Recollections:**
   - Under concurrent recollection requests, transactions acquire the order-level advisory lock (`pg_advisory_xact_lock(hashtext('recollection_' || order_id))`) **FIRST**, before locking any job rows with `FOR UPDATE`.
   - This strict lock acquisition hierarchy prevents lock-inversion deadlocks and guarantees deterministic, sequential `visit_number` calculation (`max(visit_number) + 1`).

9. **Patient Privacy & Phlebotomist Protection:**
   - In `get_patient_collection_job_tracking()`:
     - Prior to field movement (`PENDING_ASSIGNMENT`, `ASSIGNED`, `CANCELLED`), phlebotomist details are hidden (`null`).
     - During active field execution (`ACCEPTED`, `EN_ROUTE`, `ARRIVED`, `IN_PROGRESS`, `SAMPLE_COLLECTED`), the phlebotomist's `display_name`, official `phone`, and vehicle details are visible for patient coordination.
     - Once field collection concludes (`HANDED_OVER`, `COMPLETED`), direct staff contact details (phone, vehicle number) are automatically redacted to protect employee privacy.
     - Internal staff notes, employee codes, and capacity limits are never exposed to patients.

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    auth_users ||--o| phlebotomists : "linked staff user (RESTRICT)"
    auth_users ||--o{ patients : "linked patient user (SET NULL)"
    patients ||--o{ orders : "places (CASCADE)"
    orders ||--o{ collection_jobs : "scheduled for (RESTRICT)"
    patients ||--o{ collection_jobs : "target patient (RESTRICT)"
    phlebotomists ||--o{ collection_jobs : "assigned phlebotomist (SET NULL)"
    phlebotomists ||--o{ collection_jobs : "reassigned from (SET NULL)"
    auth_users ||--o{ collection_jobs : "assigned by / cancelled by (SET NULL)"
    collection_jobs ||--o{ collection_jobs : "parent recollection (RESTRICT)"
    collection_jobs ||--o{ collection_job_status_history : "tracks transitions (RESTRICT)"
    auth_users ||--o{ collection_job_status_history : "actor (SET NULL)"
    collection_jobs ||--o{ job_operational_issues : "records disruptions (RESTRICT)"
    auth_users ||--o{ job_operational_issues : "reported by (RESTRICT)"
    auth_users ||--o{ job_operational_issues : "resolved by (SET NULL)"

    phlebotomists {
        uuid id PK
        uuid user_id FK "RESTRICT, UNIQUE"
        text employee_code UK
        text full_name
        text phone
        text email
        text vehicle_type
        text vehicle_number
        boolean is_active
        text availability_status
        integer max_active_jobs
        text active_city
        text_array service_zones
        text notes "Admin/Ops restricted"
        timestamptz created_at
        timestamptz updated_at
    }

    collection_jobs {
        uuid id PK
        text job_code UK
        uuid order_id FK "RESTRICT"
        uuid patient_id FK "RESTRICT"
        uuid phlebotomist_id FK "SET NULL"
        text status
        text priority
        text city
        text scheduled_date
        text scheduled_slot
        integer visit_number
        boolean is_recollection
        uuid parent_job_id FK "RESTRICT"
        text recollection_reason
        uuid reassigned_from_id FK "SET NULL"
        integer reassignment_count
        timestamptz assigned_at
        uuid assigned_by FK "SET NULL"
        timestamptz accepted_at
        timestamptz en_route_at
        timestamptz arrived_at
        timestamptz collected_at
        timestamptz handed_over_at "Milestone 1"
        timestamptz completed_at "Milestone 2 (Lab Accessioning)"
        timestamptz cancelled_at
        text cancellation_reason
        uuid cancelled_by FK "SET NULL"
        text special_instructions
        timestamptz created_at
        timestamptz updated_at
    }

    collection_job_status_history {
        uuid id PK
        uuid job_id FK "RESTRICT"
        text previous_status
        text new_status
        uuid actor_id FK "SET NULL"
        text actor_role
        float latitude
        float longitude
        text remarks
        timestamptz created_at
    }

    job_operational_issues {
        uuid id PK
        uuid job_id FK "RESTRICT"
        text issue_type
        text description
        uuid reported_by FK "RESTRICT"
        text reported_role
        text resolution_status
        text resolution_notes
        uuid resolved_by FK "SET NULL"
        timestamptz resolved_at
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 3. Detailed Table Specifications

### 3.1 `public.phlebotomists`
Stores certified phlebotomist profiles linked 1:1 with an authenticated Supabase user account.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY, DEFAULT gen_random_uuid()` | Internal unique phlebotomist identifier |
| `user_id` | `uuid` | `NOT NULL, UNIQUE, REFERENCES auth.users(id) ON DELETE RESTRICT` | Associated Supabase authentication account |
| `employee_code` | `text` | `NOT NULL, UNIQUE, CHECK (~ '^PH-[A-Z0-9]{3,10}$')` | Human-readable staff identifier (e.g. `PH-BLR001`) |
| `full_name` | `text` | `NOT NULL, CHECK (length >= 2)` | Phlebotomist full legal/display name |
| `phone` | `text` | `NOT NULL, CHECK (~ '^\+?[0-9]{10,15}$')` | Official field contact phone number |
| `email` | `text` | `NOT NULL, CHECK (email format)` | Official staff email address |
| `vehicle_type` | `text` | `NOT NULL, DEFAULT 'TWO_WHEELER', CHECK (...)` | Transit mode: `TWO_WHEELER`, `FOUR_WHEELER`, `BICYCLE`, etc. |
| `vehicle_number` | `text` | `NULL` | Registration number of field vehicle |
| `is_active` | `boolean` | `NOT NULL, DEFAULT true` | Master administrative employment status flag |
| `availability_status` | `text` | `NOT NULL, DEFAULT 'AVAILABLE', CHECK (...)` | Shift state: `AVAILABLE`, `BUSY`, `ON_BREAK`, `OFF_DUTY`, `ON_LEAVE` |
| `max_active_jobs` | `integer` | `NOT NULL, DEFAULT 5, CHECK (1..20)` | Maximum concurrent active assignments permitted |
| `active_city` | `text` | `NOT NULL, CHECK (length >= 2)` | Primary operational city (e.g. `Bengaluru`, `Mumbai`, `Delhi`) |
| `service_zones` | `text[]` | `NOT NULL, DEFAULT '{}'` | Array of assigned operational zones/pin codes |
| `notes` | `text` | `NULL` | Internal administrative background notes (Admin/Ops only) |
| `created_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | Record creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | Last update timestamp (managed via trigger) |

### 3.2 `public.collection_jobs`
Tracks each scheduled home sample collection visit, supporting multi-visit orders and recollections.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY, DEFAULT gen_random_uuid()` | Unique collection job identifier |
| `job_code` | `text` | `NOT NULL, UNIQUE, CHECK (~ '^JOB-[0-9]{8}-[A-Z0-9-]+$')` | Canonical dispatch code (e.g. `JOB-20261129-A1B2C3`) |
| `order_id` | `uuid` | `NOT NULL, REFERENCES public.orders(id) ON DELETE RESTRICT` | Associated HealthExpress patient order |
| `patient_id` | `uuid` | `NOT NULL, REFERENCES public.patients(id) ON DELETE RESTRICT` | Associated patient medical profile |
| `phlebotomist_id` | `uuid` | `NULL, REFERENCES public.phlebotomists(id) ON DELETE SET NULL` | Assigned phlebotomist (null when unassigned) |
| `status` | `text` | `NOT NULL, DEFAULT 'PENDING_ASSIGNMENT', CHECK (...)` | Lifecycle state (12 explicit states) |
| `priority` | `text` | `NOT NULL, DEFAULT 'NORMAL', CHECK (...)` | Priority: `LOW`, `NORMAL`, `HIGH`, `URGENT`, `VIP`, `RECOLLECTION` |
| `city` | `text` | `NOT NULL, CHECK (length >= 2)` | Service city inherited from patient record |
| `scheduled_date` | `text` | `NOT NULL, CHECK (~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')` | Target visit date (`YYYY-MM-DD`) |
| `scheduled_slot` | `text` | `NOT NULL, CHECK (length >= 3)` | Collection time window (e.g. `07:00 AM - 08:00 AM`) |
| `visit_number` | `integer` | `NOT NULL, DEFAULT 1, CHECK (>= 1)` | Visit iteration for order (`1` for initial, `>1` for split/recollect) |
| `is_recollection` | `boolean` | `NOT NULL, DEFAULT false` | True if this job is a sample recollection |
| `parent_job_id` | `uuid` | `NULL, REFERENCES public.collection_jobs(id) ON DELETE RESTRICT` | Preceding failed/recollected parent job |
| `recollection_reason` | `text` | `NULL` | Clinical or operational justification for recollection |
| `idempotency_key` | `text` | `NULL, UNIQUE` | Client-supplied unique idempotency key for safely retrying recollection dispatches |
| `reassigned_from_id` | `uuid` | `NULL, REFERENCES public.phlebotomists(id) ON DELETE SET NULL` | Previously assigned phlebotomist if reassigned |
| `reassignment_count` | `integer` | `NOT NULL, DEFAULT 0, CHECK (>= 0)` | Counter of reassignments |
| `assigned_at` | `timestamptz` | `NULL` | Timestamp when phlebotomist was assigned |
| `assigned_by` | `uuid` | `NULL, REFERENCES auth.users(id) ON DELETE SET NULL` | Admin/Ops staff who dispatched the job |
| `accepted_at` | `timestamptz` | `NULL` | Timestamp when phlebotomist accepted the job |
| `en_route_at` | `timestamptz` | `NULL` | Timestamp when phlebotomist started transit |
| `arrived_at` | `timestamptz` | `NULL` | Timestamp when phlebotomist arrived at address |
| `collected_at` | `timestamptz` | `NULL` | Timestamp when sample collection completed |
| `handed_over_at` | `timestamptz` | `NULL` | Milestone timestamp when sample handed to lab/courier |
| `completed_at` | `timestamptz` | `NULL` | Terminal milestone when lab accessioning is confirmed |
| `cancelled_at` | `timestamptz` | `NULL` | Cancellation timestamp |
| `cancellation_reason`| `text` | `NULL` | Cancellation justification |
| `cancelled_by` | `uuid` | `NULL, REFERENCES auth.users(id) ON DELETE SET NULL` | User who cancelled the job |
| `special_instructions`| `text` | `NULL` | Patient delivery address, gate codes, landmarks |
| `created_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | Job creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | Last update timestamp |

**Table Constraints:**
- `uq_collection_job_order_visit`: `UNIQUE (order_id, visit_number)`
- `uq_collection_jobs_id_order_patient`: `UNIQUE (id, order_id, patient_id)`
- `fk_collection_jobs_parent_order_patient`: `FOREIGN KEY (parent_job_id, order_id, patient_id) REFERENCES collection_jobs(id, order_id, patient_id) ON DELETE RESTRICT ON UPDATE RESTRICT`
- `chk_recollection_integrity`: `CHECK ((is_recollection is false and parent_job_id is null) or (is_recollection is true and parent_job_id is not null and visit_number > 1))`

**Recollection Chain Architecture:**
HealthExpress formally supports sequential multi-visit recollection chains (e.g. Visit 1 -> Visit 2 -> Visit 3):
1. **Root Job (Visit 1):** `is_recollection = false`, `parent_job_id = null`.
2. **Child Recollections (Visit $N \ge 2$):** `is_recollection = true`, `parent_job_id` points to the causal parent visit that necessitated recollection (either the initial root visit or the immediate prior failed attempt).
3. **Lineage Validation & Cycle Prevention:** A recollection parent may be either the initial job (`visit_number = 1`) or an earlier recollection (`visit_number < child.visit_number`). The child's `visit_number` must be strictly greater than the parent's `visit_number`. Both jobs must belong to the exact same order and patient (enforced by composite FK and defensive trigger). Cycles are impossible because visit numbers form a strictly monotonic directed acyclic graph.
4. **Concurrency Safety:** The defensive trigger `trg_validate_collection_job_recollection_integrity` executes `FOR KEY SHARE` row locking on the parent, synchronizing with the table-level composite foreign key to block concurrent alteration of parent key tuples.

### 3.3 `public.collection_job_status_history`
Append-only, immutable audit ledger recording every state change with actor identity and milestone GPS.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY, DEFAULT gen_random_uuid()` | Unique audit record identifier |
| `job_id` | `uuid` | `NOT NULL, REFERENCES public.collection_jobs(id) ON DELETE RESTRICT` | Target collection job |
| `previous_status` | `text` | `NULL` | Prior status (`NULL` on initial creation) |
| `new_status` | `text` | `NOT NULL` | New lifecycle status |
| `actor_id` | `uuid` | `NULL, REFERENCES auth.users(id) ON DELETE SET NULL` | Authenticated user executing transition |
| `actor_role` | `text` | `NOT NULL, CHECK (...)` | Role: `ADMIN`, `OPERATIONS`, `PHLEBOTOMIST`, `PATIENT`, `LAB_STAFF`, `SYSTEM` |
| `latitude` | `double precision` | `NULL, CHECK (-90..90)` | Milestone latitude coordinate |
| `longitude` | `double precision` | `NULL, CHECK (-180..180)` | Milestone longitude coordinate |
| `remarks` | `text` | `NULL` | Transition remarks, rejection notes, or delays |
| `created_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | Immutable audit timestamp |

### 3.4 `public.job_operational_issues`
Clinical and logistical exception tracking for field delays, difficult draws, and specimen rejections.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY, DEFAULT gen_random_uuid()` | Unique issue identifier |
| `job_id` | `uuid` | `NOT NULL, REFERENCES public.collection_jobs(id) ON DELETE RESTRICT` | Associated collection job |
| `issue_type` | `text` | `NOT NULL, CHECK (...)` | Category: `PATIENT_UNAVAILABLE`, `INCORRECT_ADDRESS`, `DIFFICULT_VEIN`, `SAMPLE_HEMOLYZED`, etc. |
| `description` | `text` | `NOT NULL, CHECK (length >= 5)` | Detailed issue narrative |
| `reported_by` | `uuid` | `NOT NULL, REFERENCES auth.users(id) ON DELETE RESTRICT` | Authenticated user logging the issue |
| `reported_role` | `text` | `NOT NULL, CHECK (...)` | Role: `PHLEBOTOMIST`, `OPERATIONS`, `PATIENT`, `LAB_STAFF`, `ADMIN` |
| `resolution_status` | `text` | `NOT NULL, DEFAULT 'OPEN', CHECK (...)` | Status: `OPEN`, `INVESTIGATING`, `RESOLVED`, `DISMISSED` |
| `resolution_notes` | `text` | `NULL` | Action taken by operations/admin |
| `resolved_by` | `uuid` | `NULL, REFERENCES auth.users(id) ON DELETE SET NULL` | Staff member resolving the issue |
| `resolved_at` | `timestamptz` | `NULL` | Timestamp of issue resolution |
| `created_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | Issue reported timestamp |
| `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | Last update timestamp |

---

## 4. Foreign Key Inventory & Delete Rules

All 14 foreign keys across Phase 1 have been audited for referential integrity:

| # | Source Table | Source Column | Target Table | Target Column | Delete Rule | Rationale |
|---|---|---|---|---|---|---|
| 1 | `phlebotomists` | `user_id` | `auth.users` | `id` | `RESTRICT` | Staff profile cannot be deleted if auth user exists; prevents orphaned audit records |
| 2 | `collection_jobs` | `order_id` | `orders` | `id` | `RESTRICT` | Parent order cannot be deleted while scheduled collection jobs exist |
| 3 | `collection_jobs` | `patient_id` | `patients` | `id` | `RESTRICT` | Patient medical profile cannot be dropped while collection jobs reference it |
| 4 | `collection_jobs` | `phlebotomist_id` | `phlebotomists` | `id` | `SET NULL` | If phlebotomist is deactivated/removed, job unassigns rather than deleting |
| 5 | `collection_jobs` | `parent_job_id` | `collection_jobs` | `id` | `RESTRICT` | Initial collection job cannot be dropped if child recollections depend on it |
| 6 | `collection_jobs` | `reassigned_from_id` | `phlebotomists` | `id` | `SET NULL` | Reassignment audit trail gracefully detaches if former staff record is purged |
| 7 | `collection_jobs` | `assigned_by` | `auth.users` | `id` | `SET NULL` | Preserves job if the dispatch operator account is removed |
| 8 | `collection_jobs` | `cancelled_by` | `auth.users` | `id` | `SET NULL` | Preserves cancellation history if user account is removed |
| 9 | `collection_jobs` | `(parent_job_id, order_id, patient_id)` | `collection_jobs` | `(id, order_id, patient_id)` | `RESTRICT (ON DELETE & ON UPDATE)` | Enforces database engine-level parent-child composite integrity; locks parent key tuple against concurrent alteration or key change |
| 10 | `collection_job_status_history` | `job_id` | `collection_jobs` | `id` | `RESTRICT` | Audit ledger records cannot be cascaded away; preserves immutable history |
| 11 | `collection_job_status_history` | `actor_id` | `auth.users` | `id` | `SET NULL` | Historical transitions preserved even if actor user account is pruned |
| 12 | `job_operational_issues` | `job_id` | `collection_jobs` | `id` | `RESTRICT` | Issue records cannot be deleted while parent collection job exists |
| 13 | `job_operational_issues` | `reported_by` | `auth.users` | `id` | `RESTRICT` | Ensures accountability; reporter account cannot be deleted while open issues exist |
| 14 | `job_operational_issues` | `resolved_by` | `auth.users` | `id` | `SET NULL` | Preserves resolution history even if resolver account is deactivated |

---

## 5. Lifecycle State Machine & Actor-Role Permission Matrix

The state machine strictly enforces both the allowable state graph and actor permissions:

```
[ PENDING_ASSIGNMENT ] 
       │ (Admin, Ops, System)
       ▼
  [ ASSIGNED ] ◄────────┐ (Direct Reassignment: Admin, Ops)
       │                │
       ├─► [ PENDING_ASSIGNMENT ] (Rejection: Assigned Phleb, Ops)
       ├─► [ RESCHEDULED ] (Admin, Ops)
       ├─► [ CANCELLED ] (Admin, Ops, Patient)
       ▼ (Assigned Phleb)
  [ ACCEPTED ] ─────────┘ (Operational Reassignment: Admin, Ops)
       │
       ├─► [ PENDING_ASSIGNMENT ] (Unassignment: Assigned Phleb, Ops)
       ├─► [ RESCHEDULED ] (Admin, Ops)
       ├─► [ CANCELLED ] (Admin, Ops)
       ▼ (Assigned Phleb)
  [ EN_ROUTE ]
       │
       ├─► [ FAILED ] (Assigned Phleb, Ops, Admin)
       ├─► [ CANCELLED ] (Admin, Ops)
       ▼ (Assigned Phleb)
  [ ARRIVED ]
       │
       ├─► [ FAILED ] (Assigned Phleb, Ops, Admin)
       ├─► [ CANCELLED ] (Admin, Ops)
       ▼ (Assigned Phleb)
 [ IN_PROGRESS ]
       │
       ├─► [ FAILED ] (Assigned Phleb, Ops, Admin)
       ▼ (Assigned Phleb)
[ SAMPLE_COLLECTED ]
       │
       ├─► [ FAILED ] (Ops, Admin ONLY - Transit Failure)
       ▼ (Assigned Phleb, Ops)
 [ HANDED_OVER ] ──(Milestone: handed_over_at)
       │
       ├─► [ FAILED ] (Lab Staff, Ops, Admin ONLY - Accessioning Rejection)
       ▼ (Lab Staff, Ops, Admin ONLY)
  [ COMPLETED ] ──(Milestone: completed_at)
```

### State Transition Permission Matrix:

| Current Status | Target Status | Permitted Roles | Business Rules & Triggers |
|---|---|---|---|
| `PENDING_ASSIGNMENT` | `ASSIGNED` | `ADMIN`, `OPERATIONS`, `SYSTEM` | Dispatched via `assign_phlebotomist_to_job()`; checks phlebotomist capacity and city |
| `PENDING_ASSIGNMENT` | `CANCELLED` | `ADMIN`, `OPERATIONS`, `PATIENT`, `SYSTEM` | Sets `cancelled_at = now()`, records reason |
| `ASSIGNED` | `ACCEPTED` | `PHLEBOTOMIST` (Assigned only) | Phlebotomist accepts dispatch in mobile app; sets `accepted_at = now()` |
| `ASSIGNED` | `PENDING_ASSIGNMENT` | `PHLEBOTOMIST` (Assigned), `OPERATIONS` | Phlebotomist rejects dispatch (reason required) or operations unassigns |
| `ASSIGNED` | `ASSIGNED` | `ADMIN`, `OPERATIONS` | Direct reassignment; increments `reassignment_count`, sets `reassigned_from_id` |
| `ASSIGNED` | `RESCHEDULED` | `ADMIN`, `OPERATIONS` | Changes slot/date; moves back to assignment queue |
| `ASSIGNED` | `CANCELLED` | `ADMIN`, `OPERATIONS`, `PATIENT` | Order cancellation prior to field movement |
| `ACCEPTED` | `EN_ROUTE` | `PHLEBOTOMIST` (Assigned only) | Phlebotomist starts journey; sets `en_route_at = now()`, records departure GPS |
| `ACCEPTED` | `ASSIGNED` | `ADMIN`, `OPERATIONS` | Operational reassignment; resets `accepted_at := null`, increments `reassignment_count` |
| `ACCEPTED` | `PENDING_ASSIGNMENT` | `PHLEBOTOMIST` (Assigned), `OPERATIONS` | Phlebotomist reports emergency or operations unassigns |
| `ACCEPTED` | `RESCHEDULED` | `ADMIN`, `OPERATIONS` | Operational reschedule |
| `ACCEPTED` | `CANCELLED` | `ADMIN`, `OPERATIONS` | Patient/ops cancels prior to phlebotomist departure |
| `EN_ROUTE` | `ARRIVED` | `PHLEBOTOMIST` (Assigned only) | Phlebotomist arrives at doorstep; sets `arrived_at = now()`, records doorstep GPS |
| `EN_ROUTE` | `FAILED` | `PHLEBOTOMIST` (Assigned), `OPERATIONS`, `ADMIN` | Patient unreachable, address incorrect, vehicle breakdown. Lab staff blocked! |
| `EN_ROUTE` | `CANCELLED` | `ADMIN`, `OPERATIONS` | Emergency cancellation |
| `ARRIVED` | `IN_PROGRESS` | `PHLEBOTOMIST` (Assigned only) | Patient verified, venipuncture / swab collection initiated |
| `ARRIVED` | `FAILED` | `PHLEBOTOMIST` (Assigned), `OPERATIONS`, `ADMIN` | Patient refused draw, patient absent. Lab staff blocked! |
| `ARRIVED` | `CANCELLED` | `ADMIN`, `OPERATIONS` | On-site cancellation |
| `IN_PROGRESS` | `SAMPLE_COLLECTED` | `PHLEBOTOMIST` (Assigned only) | Blood drawn, tubes labeled and barcoded; sets `collected_at = now()` |
| `IN_PROGRESS` | `FAILED` | `PHLEBOTOMIST` (Assigned), `OPERATIONS`, `ADMIN` | Difficult vein, fainting episode, patient refused completion. Lab staff blocked! |
| `SAMPLE_COLLECTED` | `HANDED_OVER` | `PHLEBOTOMIST` (Assigned), `OPERATIONS` | Sample delivered to lab receiving / cold-chain courier; sets `handed_over_at = now()` |
| `SAMPLE_COLLECTED` | `FAILED` | `OPERATIONS`, `ADMIN` | Transit failure: Cold-chain temperature breach or broken vial in transit. Phleb/Lab blocked! |
| `HANDED_OVER` | `COMPLETED` | `LAB_STAFF`, `OPERATIONS`, `ADMIN` | **Terminal milestone:** Laboratory accessioning confirmed, specimen accepted; sets `completed_at = now()`. **Phlebotomists strictly forbidden!** |
| `HANDED_OVER` | `FAILED` | `LAB_STAFF`, `OPERATIONS`, `ADMIN` | Specimen rejected upon lab inspection (hemolysis, insufficient volume, clotted sample). Phlebotomists blocked! |

---

## 6. Row Level Security (RLS) Permission Matrix

| Role | `public.phlebotomists` | `public.collection_jobs` | `collection_job_status_history` | `job_operational_issues` |
|---|---|---|---|---|
| **Admin** | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` | Full `SELECT` | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| **Operations** | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` | Full `SELECT` | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| **Phlebotomist** | **NO DIRECT SELECT/UPDATE** (Curated access via `get_phlebotomist_self_profile` & `update_phlebotomist_self_profile`) | `SELECT` assigned jobs via `get_current_phlebotomist_id()`; Direct `UPDATE` revoked (Must call `transition_collection_job_status`) | `SELECT` history of assigned jobs via `get_current_phlebotomist_id()`; Direct write revoked | `SELECT` assigned jobs; `INSERT` issues for assigned jobs via `get_current_phlebotomist_id()` (Resolution via RPC only) |
| **Lab Staff** | No direct access | `SELECT` active collection jobs | `SELECT` history of accessible jobs | `SELECT` and `INSERT` specimen issues |
| **Patient** | **NO DIRECT ACCESS** (Curated access via `get_patient_collection_job_tracking`) | **NO DIRECT TABLE ACCESS** (Curated access via `get_patient_collection_job_tracking`) | **NO DIRECT ACCESS** (Curated access via `get_patient_collection_job_tracking`) | **NO DIRECT ACCESS** (Internal staff triage only) |
| **Service Role** | Full administrative bypass | Full administrative bypass | Full administrative bypass | Full administrative bypass |
| **Anon** | **REVOKED ALL** | **REVOKED ALL** | **REVOKED ALL** | **REVOKED ALL** |

---

## 7. Stored Procedures & Triggers Inventory

### Stored Procedures (RPCs):

1. **`get_phlebotomist_self_profile() -> jsonb`**
   - SECURITY DEFINER. Exposes the caller's operational profile (`full_name`, `phone`, `email`, `vehicle_type`, `vehicle_number`, `active_city`, `service_zones`, `availability_status`). Strictly hides internal `notes`, `max_active_jobs`, and `employee_code`.

2. **`update_phlebotomist_self_profile(text, text, text, text, text) -> jsonb`**
   - SECURITY DEFINER. Validates and updates permitted self-service fields (`phone`, `email`, `vehicle_type`, `vehicle_number`, `availability_status`).

3. **`check_is_operations_staff() -> boolean`**
   - SECURITY DEFINER. Validates whether the caller is Operations Staff using server-controlled `app_metadata` or administrator privileges. Rejects user-editable `raw_user_meta_data`.

4. **`check_is_lab_staff() -> boolean`**
   - SECURITY DEFINER. Validates whether caller is Laboratory Staff using server-controlled `app_metadata`. Decoupled from Admin/Operations.

5. **`check_is_phlebotomist() -> boolean`**
   - SECURITY DEFINER. Validates whether caller is an active phlebotomist in `public.phlebotomists`.

6. **`get_current_phlebotomist_id() -> uuid`**
   - SECURITY DEFINER, STABLE. Returns the `phlebotomists.id` linked to the authenticated user.

7. **`is_valid_job_status_transition(text, text) -> boolean`**
   - IMMUTABLE. Pure state machine validator enforcing allowed status transitions, including reassignment from `ACCEPTED`.

8. **`assign_phlebotomist_to_job(uuid, uuid, text) -> jsonb`**
   - SECURITY DEFINER. Concurrency-safe job assignment & reassignment. Acquires `pg_advisory_xact_lock` and phlebotomist row lock (`FOR UPDATE`), checks active status, availability, city match, and verifies active job count < `max_active_jobs`. Permits assignment from `PENDING_ASSIGNMENT`, `ASSIGNED`, or `ACCEPTED`. Sets `status = 'ASSIGNED'`, records single history record with reassignment context.

9. **`transition_collection_job_status(uuid, text, text, float, float) -> jsonb`**
   - SECURITY DEFINER. Enforces caller authentication, general job authorization, AND granular stage-specific actor permissions **BEFORE** evaluating no-op. Returns generic rejection (`'Unauthorized or collection job % was not found.'`) for unauthorized callers and non-existent jobs to eliminate UUID enumeration. Unauthorized roles (e.g. phlebotomist attempting `COMPLETED` or lab staff attempting field milestones) are blocked before no-op evaluation. If authorized and requested status equals current status, returns `no_op: true` without duplicate audit records. Validates state machine graph and role permissions per stage, updates job status, synchronizes milestone timestamps, and inserts a single trusted audit record.

10. **`resolve_job_operational_issue(uuid, text, text) -> jsonb`**
    - SECURITY DEFINER. Secure resolution RPC for Operations and Administrators. Validates status (`INVESTIGATING`, `RESOLVED`, `DISMISSED`) and notes, sets `resolved_by = auth.uid()` and `resolved_at = now()`.

11. **`create_collection_job_for_order(uuid, text) -> jsonb`**
    - SECURITY DEFINER. Idempotent initial job dispatch. Authenticates caller upfront, acquires order-level advisory lock, verifies caller order ownership or staff privileges (raising generic `'Unauthorized or order % was not found.'` on mismatch), verifies order state (`PENDING`/`CONFIRMED`, payment not failed/refunded), validates delivery address, scheduled date, slot, and city (zero fallbacks). Uses `ON CONFLICT (order_id, visit_number) DO UPDATE ... RETURNING` to return actual existing row on conflict.

12. **`create_recollection_job(uuid, text, text, text, text, text) -> jsonb`**
    - SECURITY DEFINER. Concurrency-safe recollection scheduling with explicit client-supplied `idempotency_key` ($\ge 8$ chars). Hardened with NULL-safe `auth.role() IS DISTINCT FROM 'service_role'` authorization (permitting `service_role`, `check_is_admin()`, `check_is_operations_staff()`, or `check_is_lab_staff()`, and strictly rejecting unauthenticated or NULL role contexts without verified identity). Resolves order ID and acquires order-level advisory lock **FIRST** to eliminate deadlocks. Locks parent job row. Checks whether `idempotency_key` already exists **BEFORE** evaluating parent job status: verifies ownership (`parent_job_id`, `order_id`, `is_recollection = true`) and strict request-payload consistency (`recollection_reason`, `scheduled_date`, `scheduled_slot`, `priority`). If matched, returns the existing recollection record immediately (`already_exists: true`), regardless of the parent job's current status. If the key does not exist, validates parent job status (`SAMPLE_COLLECTED`, `HANDED_OVER`, `COMPLETED`, `FAILED`), calculates `visit_number` deterministically (`max(visit_number) + 1`), and inserts the child recollection visit. Employs `ON CONFLICT (idempotency_key) DO NOTHING` with identical ownership and payload verification on concurrent conflict fallback.

13. **`get_patient_collection_job_tracking(uuid) -> jsonb`**
    - SECURITY DEFINER. Patient-facing safe tracking RPC. Authenticates caller upfront, verifies caller order ownership or staff privileges (raising generic `'Unauthorized or order % was not found.'` on mismatch), returns curated job status, timestamps, and limited phlebotomist details (`display_name`, `phone`, `vehicle_type`, `vehicle_number`) only while the job is active in field (`ACCEPTED` through `SAMPLE_COLLECTED`). Automatically redacts direct phone and vehicle details upon handover/completion.

### Triggers:

1. **`trg_phlebotomists_updated_at` / `trg_collection_jobs_updated_at` / `trg_job_operational_issues_updated_at`**
   - Automatically synchronizes `updated_at = now()`.

2. **`trg_protect_phlebotomist_profile`**
   - BEFORE UPDATE on `phlebotomists`. Guards against unauthorized privilege escalation. Non-admins cannot alter `id`, `user_id`, `employee_code`, `full_name`, `is_active`, `max_active_jobs`, `active_city`, `service_zones`, `notes`, or `created_at`.

3. **`trg_protect_job_operational_issues`**
   - BEFORE UPDATE on `job_operational_issues`. Guarantees ordinary users cannot alter resolution fields.

4. **`trg_prevent_status_history_tampering`**
   - BEFORE UPDATE OR DELETE on `collection_job_status_history`. Enforces absolute immutability on audit records.

5. **`trg_handle_collection_job_transition`**
   - BEFORE UPDATE on `collection_jobs`. Enforces state machine validation, synchronizes state milestone timestamps (`assigned_at`, `accepted_at`, `en_route_at`, `arrived_at`, `collected_at`, `handed_over_at`, `completed_at`, `cancelled_at`), tracks reassignments, and resets `accepted_at := null` upon reassignment.

6. **`trg_handle_collection_job_created`**
   - AFTER INSERT on `collection_jobs`. Automatically seeds the initial `PENDING_ASSIGNMENT` history record.

---

## 8. Validation & Rollback Procedures

### 8.0 Prerequisite Dependencies & check_is_admin() Verification
The Phase 1 migration relies on the existing `public.check_is_admin()` helper function:
- **Existence & Origin:** Established in prior migration `20261004_fix_check_is_admin_duplicate_protection.sql` and `schema.sql`.
- **Security & Search Path:** Configured as `SECURITY DEFINER set search_path = public`.
- **Role Derivation:** Verifies `public.patients.is_admin = true` linked to `auth.uid()` with verified primary admin email fallback (`admin@healthexpress.in`).
- **Permissions:** Revoked from `public`; granted to `authenticated, anon`.
- **Non-Modification Guarantee:** Phase 1 does NOT recreate, overwrite, or drop `check_is_admin()`. It is audited in pre-migration validation and preserved untouched during rollback.

### 8.1 Pre-Migration Validation
Execute Part 1 of the validation suite:
- Verify PostgreSQL version $\ge 14$.
- Confirm `pgcrypto` extension availability.
- Verify no schema collisions with proposed table names.
- Verify core prerequisite columns on `orders` and `patients`.
- Confirm presence of `check_is_admin()` helper.

### 8.2 Post-Migration Structural Validation
Execute Part 2 & Part 3 of the validation suite:
- Confirm all 4 tables exist in `public`.
- Verify all columns, data types, nullabilities, and defaults.
- Verify all 13 foreign keys and their `RESTRICT` / `SET NULL` delete actions.
- Audit RLS activation and verify policies on all 4 tables.
- Audit table grants (verify `anon` has no access, `authenticated` has no direct mutation on history, issues resolved only via RPC).
- Audit RPC permissions and search paths using exact full signatures (`pg_get_function_identity_arguments`).

### 8.3 Functional & Dry-Run Tests
Execute Part 4 of the validation suite:
- Execute `is_valid_job_status_transition` across all valid lifecycle paths, reassignment paths, and negative skip tests.
- Test field-level update protection by attempting to modify `notes` as a phlebotomist.
- Test concurrency serialization using advisory locks.

### 8.4 Rollback Procedure
If rollback is required, execute Part 5 of the validation suite:
- Drops Phase 1 RPCs, triggers, and tables in strict reverse dependency order.
- **Safety Guarantee:** Existing `orders`, `patients`, `payments`, `order_items`, and `wallet_*` tables are 100% preserved.

---

## 9. Remaining Assumptions & Unresolved Decisions

1. **Staff Role Storage Decision (for Phase 2):**
   - *Current Implementation:* In Phase 1, `check_is_admin()` uses existing `public.patients.is_admin = true`. Operations and Lab Staff roles are checked via server-controlled `auth.users.raw_app_meta_data` (custom claims set via the Supabase Admin API / service_role).
   - *Decision for Phase 2:* HealthExpress should decide whether to continue using Supabase `app_metadata` custom claims or establish a dedicated PostgreSQL role table (e.g. `public.staff_members` or `public.user_roles`). Using `app_metadata` keeps auth lookups fast in JWTs without joining database tables, while a dedicated table allows pure SQL-based staff administration.

2. **Historical Pre-Address Orders:**
   - Orders created prior to migration `20261128_fix_orders_address_slots_and_reports.sql` may have NULL delivery addresses or scheduled slots.
   - *Enforced Rule:* `create_collection_job_for_order()` will explicitly refuse to dispatch collection jobs for orders lacking physical addresses or time slots, prompting operational staff to update order delivery details first.
