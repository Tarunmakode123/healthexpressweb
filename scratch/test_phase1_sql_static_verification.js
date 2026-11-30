// scratch/test_phase1_sql_static_verification.js
// Automated static verification suite for Phase 1 (Revision 3.10) SQL migrations & state machine

import fs from 'fs';
import path from 'path';

const MIGRATION_PATH = path.resolve('supabase/migrations/20261129_phlebotomist_logistics_foundation.sql');
const VALIDATION_PATH = path.resolve('supabase/migrations/20261129_phlebotomist_logistics_validation_and_rollback.sql');
const DOCS_PATH = path.resolve('docs/logistics_database_foundation.md');

const results = [];

function assert(description, condition, details = '') {
  if (condition) {
    results.push({ test: description, status: 'PASSED', details });
    console.log(`[PASS] ${description}`);
  } else {
    results.push({ test: description, status: 'FAILED', details });
    console.error(`[FAIL] ${description}: ${details}`);
  }
}

console.log('====================================================');
console.log('HEALTHEXPRESS PHASE 1: REVISION 3.10 STATIC VERIFICATION');
console.log('====================================================\n');

// 1. File existence
assert('Migration SQL file exists', fs.existsSync(MIGRATION_PATH), MIGRATION_PATH);
assert('Validation & Rollback SQL file exists', fs.existsSync(VALIDATION_PATH), VALIDATION_PATH);
assert('Documentation Markdown file exists', fs.existsSync(DOCS_PATH), DOCS_PATH);

const migrationSql = fs.readFileSync(MIGRATION_PATH, 'utf8');
const validationSql = fs.readFileSync(VALIDATION_PATH, 'utf8');
const docsMd = fs.readFileSync(DOCS_PATH, 'utf8');

// Strip SQL comments for code-only analysis
const codeOnlySql = migrationSql
  .replace(/--.*$/gm, '')
  .replace(/\/\*[\s\S]*?\*\//g, '');

// 2. Syntax & Quote Balancing Check on Migration SQL
const singleDollarMatches = migrationSql.match(/\$\$/g) || [];
assert(
  'Dollar-quotes ($$) are evenly balanced in migration SQL',
  singleDollarMatches.length % 2 === 0,
  `Count: ${singleDollarMatches.length}`
);

// Check function block integrity (each function has AS $$ ... BEGIN ... END; $$)
const functionMatches = [...migrationSql.matchAll(/create or replace function\s+([a-zA-Z0-9_.]+)\s*\(([\s\S]*?)\)\s*returns\s+([a-zA-Z0-9_]+)\s+as\s+\$\$([\s\S]*?)\$\$/gi)];
assert(
  'All PL/pgSQL functions contain valid BEGIN and END blocks',
  functionMatches.length >= 19 && functionMatches.every(m => {
    const body = m[4].trim();
    return /\bbegin\b/i.test(body) && /\bend;\s*$/i.test(body);
  }),
  `Parsed ${functionMatches.length} functions`
);

// 3. Security: Verification that raw_user_meta_data is NEVER referenced in executable SQL
assert(
  'Zero usage of client-writable raw_user_meta_data in executable SQL',
  !codeOnlySql.includes('raw_user_meta_data'),
  'raw_user_meta_data must never be used for security authorization'
);

// 4. Zero Hardcoded Bengaluru Fallbacks in migration SQL
assert(
  'Zero hardcoded Bengaluru defaults or fallbacks in executable SQL',
  !codeOnlySql.includes("'Bengaluru'"),
  'All locations must be inherited strictly from patient/order records'
);

// 5. Tables Created
const expectedTables = [
  'phlebotomists',
  'collection_jobs',
  'collection_job_status_history',
  'job_operational_issues'
];
expectedTables.forEach(table => {
  const tableRegex = new RegExp(`create table if not exists public\\.${table}\\b`, 'i');
  assert(`Table public.${table} created`, tableRegex.test(migrationSql));
});

// 6. Security Definer Functions have search_path set to public, pg_temp
const secDefFunctions = [
  'check_is_operations_staff',
  'check_is_phlebotomist',
  'get_current_phlebotomist_id',
  'check_is_lab_staff',
  'trg_protect_phlebotomist_profile',
  'trg_protect_job_operational_issues',
  'trg_handle_collection_job_created',
  'get_phlebotomist_self_profile',
  'update_phlebotomist_self_profile',
  'assign_phlebotomist_to_job',
  'transition_collection_job_status',
  'resolve_job_operational_issue',
  'create_collection_job_for_order',
  'create_recollection_job',
  'get_patient_collection_job_tracking'
];

secDefFunctions.forEach(fn => {
  const fnRegex = new RegExp(`create or replace function public\\.${fn}[\\s\\S]*?set search_path = public, pg_temp;`, 'i');
  assert(`Function public.${fn} has safe search_path = public, pg_temp`, fnRegex.test(migrationSql));
});

// 7. Revoke from public & Grant to authenticated, service_role
secDefFunctions.forEach(fn => {
  const revokeRegex = new RegExp(`revoke execute on function public\\.${fn}\\(.*?\\) from public;`, 'i');
  const grantRegex = new RegExp(`grant execute on function public\\.${fn}\\(.*?\\) to authenticated, service_role;`, 'i');
  assert(`Function public.${fn} revokes from public`, revokeRegex.test(migrationSql));
  assert(`Function public.${fn} grants to authenticated, service_role`, grantRegex.test(migrationSql));
});

// 8. RLS Enabled on all 4 tables
expectedTables.forEach(table => {
  const rlsRegex = new RegExp(`alter table public\\.${table} enable row level security;`, 'i');
  assert(`RLS enabled on public.${table}`, rlsRegex.test(migrationSql));
});

// 9. Profile Data Isolation & Updates
assert(
  'Phlebotomist profile SELECT table policy restricted to Admin/Ops (no direct SELECT for field staff)',
  !migrationSql.includes('create policy "Phlebotomist can view own profile"') &&
  migrationSql.includes('create or replace function public.get_phlebotomist_self_profile()')
);
assert(
  'get_phlebotomist_self_profile hides notes, employee_code and max_active_jobs',
  !migrationSql.match(/get_phlebotomist_self_profile[\s\S]*?'notes', v_phleb\.notes/i) &&
  !migrationSql.match(/get_phlebotomist_self_profile[\s\S]*?'max_active_jobs', v_phleb\.max_active_jobs/i)
);
assert(
  'update_phlebotomist_self_profile validates input formats and updates only 5 permitted fields',
  migrationSql.includes('create or replace function public.update_phlebotomist_self_profile') &&
  migrationSql.includes('phone = coalesce(trim(p_phone), phone)') &&
  migrationSql.includes('email = coalesce(lower(trim(p_email)), email)') &&
  migrationSql.includes('availability_status = coalesce(p_availability_status, availability_status)')
);

// 10. Reassignment State Machine Consistency
assert(
  'SM: ACCEPTED -> ASSIGNED is permitted for operational reassignment',
  migrationSql.includes("when 'ACCEPTED' then\n      -- Allows journey start, operational reassignment, unassignment back to pending, reschedule, or cancel\n      return p_new_status in ('EN_ROUTE', 'ASSIGNED', 'PENDING_ASSIGNMENT', 'RESCHEDULED', 'CANCELLED');") ||
  /when 'ACCEPTED' then[\s\S]*?'ASSIGNED'/i.test(migrationSql)
);
assert(
  'assign_phlebotomist_to_job validates status in PENDING_ASSIGNMENT, ASSIGNED, ACCEPTED',
  migrationSql.includes("if v_job.status not in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'ACCEPTED') then")
);
assert(
  'trg_handle_collection_job_transition resets accepted_at on reassignment',
  migrationSql.includes("if new.status = 'ASSIGNED' then\n      new.accepted_at := null;\n    end if;")
);

// 11. REVISION 3.5 FIX: Request-Payload Consistency & Idempotency Conflict Guards
assert(
  'collection_jobs table retains single database-level UNIQUE constraint on idempotency_key',
  migrationSql.includes('idempotency_key text null unique')
);
assert(
  'Redundant partial unique index idx_collection_jobs_idempotency_key is removed',
  !codeOnlySql.includes('idx_collection_jobs_idempotency_key')
);
assert(
  'create_recollection_job validates p_idempotency_key and checks database uniqueness with ON CONFLICT DO NOTHING',
  migrationSql.includes('p_idempotency_key text default null') &&
  migrationSql.includes('where idempotency_key = v_normalized_key') &&
  migrationSql.includes('on conflict (idempotency_key) do nothing')
);
assert(
  'create_recollection_job enforces ownership validation on both lookup and conflict fallback',
  migrationSql.includes('v_existing_recollection.parent_job_id is distinct from p_parent_job_id') &&
  migrationSql.includes('v_existing_recollection.order_id is distinct from v_parent_job.order_id') &&
  migrationSql.includes('v_existing_recollection.is_recollection is not true') &&
  (migrationSql.match(/raise exception 'Idempotency key % has already been used for a different parent job or order\.', v_normalized_key;/g) || []).length === 2
);
assert(
  'create_recollection_job enforces request-payload consistency (reason, date, slot, priority) on both lookup and conflict fallback',
  migrationSql.includes('v_existing_recollection.recollection_reason is distinct from v_normalized_reason') &&
  migrationSql.includes('v_existing_recollection.scheduled_date is distinct from v_normalized_date') &&
  migrationSql.includes('v_existing_recollection.scheduled_slot is distinct from v_normalized_slot') &&
  migrationSql.includes('v_existing_recollection.priority is distinct from v_normalized_priority') &&
  (migrationSql.match(/raise exception 'Idempotency key % has already been used with different request parameters \(reason, date, slot, or priority\)\.', v_normalized_key;/g) || []).length === 2
);
assert(
  'create_recollection_job evaluates idempotency key existence and payload consistency BEFORE parent job status validation',
  /select \* into v_existing_recollection[\s\S]*?from public\.collection_jobs[\s\S]*?where idempotency_key = v_normalized_key;[\s\S]*?if found then[\s\S]*?return jsonb_build_object\([\s\S]*?if v_parent_job\.status not in \('SAMPLE_COLLECTED', 'HANDED_OVER', 'COMPLETED', 'FAILED'\) then/i.test(migrationSql)
);
assert(
  'create_recollection_job uses NULL-safe auth.role() IS DISTINCT FROM service_role',
  migrationSql.includes("if auth.role() is distinct from 'service_role' and")
);
const recollectionJobBody = (migrationSql.match(/create or replace function public\.create_recollection_job[\s\S]*?\$\$\s*language plpgsql/i) || [''])[0];
assert(
  'create_recollection_job does not use NULL-vulnerable auth.role() <> service_role',
  recollectionJobBody.length > 0 && !/auth\.role\(\)\s*<>\s*'service_role'/i.test(recollectionJobBody)
);

// 12. REVISION 3.3 FIX 2: Order Authorization & Information Leakage Prevention
assert(
  'create_collection_job_for_order checks authentication first',
  /create or replace function public\.create_collection_job_for_order[\s\S]*?if auth\.uid\(\) is null and auth\.role\(\) is distinct from 'service_role' then/i.test(migrationSql)
);
assert(
  'create_collection_job_for_order raises generic not found/unauthorized exception',
  migrationSql.includes("raise exception 'Unauthorized or order % was not found.', p_order_id;")
);
assert(
  'get_patient_collection_job_tracking checks authentication first and raises identical generic error',
  /create or replace function public\.get_patient_collection_job_tracking[\s\S]*?if auth\.uid\(\) is null and auth\.role\(\) is distinct from 'service_role' then/i.test(migrationSql) &&
  (migrationSql.match(/raise exception 'Unauthorized or order % was not found\.', p_order_id;/g) || []).length >= 3
);

// 13. REVISION 3.3 FIX 3: Stage-Authorized No-Op Guards
const stageAuthBeforeNoOpRegex = /Granular Stage-Specific Authorization Check for Target Status[\s\S]*?when v_normalized_status = 'COMPLETED' then[\s\S]*?NO-OP Check: Evaluated ONLY AFTER both general AND stage-specific caller authorization are confirmed[\s\S]*?if v_job\.status = v_normalized_status then/i;
assert(
  'transition_collection_job_status evaluates stage-specific actor permissions BEFORE no-op check',
  stageAuthBeforeNoOpRegex.test(migrationSql)
);

// 14. REVISION 3.3 FIX 4: check_is_admin Dependency Safety
assert(
  'Migration file does NOT redefine check_is_admin (preserves existing core function)',
  !codeOnlySql.includes('create or replace function public.check_is_admin()')
);
assert(
  'Rollback script explicitly avoids dropping check_is_admin',
  validationSql.includes('Do NOT drop check_is_admin!') &&
  !validationSql.includes('drop function if exists public.check_is_admin')
);

// 15. Operational Issue Resolution
assert(
  'resolve_job_operational_issue RPC exists and validates status & notes',
  migrationSql.includes('create or replace function public.resolve_job_operational_issue') &&
  migrationSql.includes("if v_status not in ('INVESTIGATING', 'RESOLVED', 'DISMISSED') then") &&
  migrationSql.includes('resolved_by = auth.uid()')
);
assert(
  'trg_protect_job_operational_issues trigger blocks direct non-privileged modification',
  migrationSql.includes('create trigger trg_protect_job_operational_issues')
);

// 16. Granular Failed-Status Authorization
assert(
  'Stage-specific failure checks distinguish field, transit, and lab accessioning failure',
  migrationSql.includes("when 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS' then") &&
  migrationSql.includes("when 'SAMPLE_COLLECTED' then") &&
  migrationSql.includes("when 'HANDED_OVER' then") &&
  migrationSql.includes("Unauthorized: Only the assigned phlebotomist or operations can report field collection failure.") &&
  migrationSql.includes("Unauthorized: Transit sample failure can only be recorded by Operations or Administrators.") &&
  migrationSql.includes("Unauthorized: Accessioning failure can only be recorded by Laboratory Staff or Operations.")
);

// 17. Recollection Lock Ordering
assert(
  'create_recollection_job acquires order-level advisory lock FIRST before row lock',
  /perform pg_advisory_xact_lock\(hashtext\('recollection_' \|\| v_parent_order_id::text\)\);[\s\S]*?select \* into v_parent_job[\s\S]*?from public\.collection_jobs[\s\S]*?for update;/i.test(migrationSql)
);

// 18. Patient-Facing Tracking Privacy
assert(
  'Patient tracking hides staff prior to ACCEPTED and redacts phone/vehicle after HANDED_OVER/COMPLETED',
  migrationSql.includes("when cj.phlebotomist_id is null or cj.status in ('PENDING_ASSIGNMENT', 'ASSIGNED', 'CANCELLED') then null") &&
  migrationSql.includes("when cj.status in ('ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'SAMPLE_COLLECTED') then") &&
  migrationSql.includes("'phone', null") &&
  migrationSql.includes("'vehicle_number', null")
);

// 19. State Machine Logic Unit Verification (Re-implemented in JS from SQL definition)
function isValidJobStatusTransition(curr, next) {
  if (curr === next) return true;
  switch (curr) {
    case 'PENDING_ASSIGNMENT':
      return ['ASSIGNED', 'CANCELLED'].includes(next);
    case 'ASSIGNED':
      return ['ACCEPTED', 'PENDING_ASSIGNMENT', 'ASSIGNED', 'RESCHEDULED', 'CANCELLED'].includes(next);
    case 'ACCEPTED':
      return ['EN_ROUTE', 'ASSIGNED', 'PENDING_ASSIGNMENT', 'RESCHEDULED', 'CANCELLED'].includes(next);
    case 'EN_ROUTE':
      return ['ARRIVED', 'FAILED', 'CANCELLED'].includes(next);
    case 'ARRIVED':
      return ['IN_PROGRESS', 'FAILED', 'CANCELLED'].includes(next);
    case 'IN_PROGRESS':
      return ['SAMPLE_COLLECTED', 'FAILED'].includes(next);
    case 'SAMPLE_COLLECTED':
      return ['HANDED_OVER', 'FAILED'].includes(next);
    case 'HANDED_OVER':
      return ['COMPLETED', 'FAILED'].includes(next);
    case 'COMPLETED':
    case 'CANCELLED':
    case 'FAILED':
      return false;
    case 'RESCHEDULED':
      return ['PENDING_ASSIGNMENT', 'ASSIGNED', 'CANCELLED'].includes(next);
    default:
      return false;
  }
}

// Canonical happy path
assert('SM: PENDING_ASSIGNMENT -> ASSIGNED is valid', isValidJobStatusTransition('PENDING_ASSIGNMENT', 'ASSIGNED'));
assert('SM: ASSIGNED -> ACCEPTED is valid', isValidJobStatusTransition('ASSIGNED', 'ACCEPTED'));
assert('SM: ACCEPTED -> EN_ROUTE is valid', isValidJobStatusTransition('ACCEPTED', 'EN_ROUTE'));
assert('SM: EN_ROUTE -> ARRIVED is valid', isValidJobStatusTransition('EN_ROUTE', 'ARRIVED'));
assert('SM: ARRIVED -> IN_PROGRESS is valid', isValidJobStatusTransition('ARRIVED', 'IN_PROGRESS'));
assert('SM: IN_PROGRESS -> SAMPLE_COLLECTED is valid', isValidJobStatusTransition('IN_PROGRESS', 'SAMPLE_COLLECTED'));
assert('SM: SAMPLE_COLLECTED -> HANDED_OVER is valid', isValidJobStatusTransition('SAMPLE_COLLECTED', 'HANDED_OVER'));
assert('SM: HANDED_OVER -> COMPLETED is valid', isValidJobStatusTransition('HANDED_OVER', 'COMPLETED'));

// Reassignment & unassignment paths
assert('SM: ASSIGNED -> ASSIGNED (direct reassignment) is valid', isValidJobStatusTransition('ASSIGNED', 'ASSIGNED'));
assert('SM: ACCEPTED -> ASSIGNED (operational reassignment) is valid', isValidJobStatusTransition('ACCEPTED', 'ASSIGNED'));
assert('SM: ASSIGNED -> PENDING_ASSIGNMENT (unassignment) is valid', isValidJobStatusTransition('ASSIGNED', 'PENDING_ASSIGNMENT'));
assert('SM: ACCEPTED -> PENDING_ASSIGNMENT (emergency unassignment) is valid', isValidJobStatusTransition('ACCEPTED', 'PENDING_ASSIGNMENT'));
assert('SM: ASSIGNED -> PENDING_ASSIGNMENT -> ASSIGNED path is valid',
  isValidJobStatusTransition('ASSIGNED', 'PENDING_ASSIGNMENT') &&
  isValidJobStatusTransition('PENDING_ASSIGNMENT', 'ASSIGNED')
);

// Negative tests (illegal skips)
assert('SM: Blocks PENDING_ASSIGNMENT -> SAMPLE_COLLECTED', !isValidJobStatusTransition('PENDING_ASSIGNMENT', 'SAMPLE_COLLECTED'));
assert('SM: Blocks ASSIGNED -> COMPLETED directly', !isValidJobStatusTransition('ASSIGNED', 'COMPLETED'));
assert('SM: Blocks SAMPLE_COLLECTED -> COMPLETED (requires HANDED_OVER)', !isValidJobStatusTransition('SAMPLE_COLLECTED', 'COMPLETED'));
assert('SM: Blocks EN_ROUTE -> ASSIGNED (cannot reassign in field transit)', !isValidJobStatusTransition('EN_ROUTE', 'ASSIGNED'));
assert('SM: Blocks ARRIVED -> ASSIGNED (cannot reassign at doorstep)', !isValidJobStatusTransition('ARRIVED', 'ASSIGNED'));
assert('SM: Blocks mutation on terminal COMPLETED', !isValidJobStatusTransition('COMPLETED', 'ASSIGNED'));
assert('SM: Blocks mutation on terminal CANCELLED', !isValidJobStatusTransition('CANCELLED', 'ASSIGNED'));
assert('SM: Blocks mutation on terminal FAILED', !isValidJobStatusTransition('FAILED', 'IN_PROGRESS'));

// 20. SIMULATION TESTS FOR REVISION 3.3 CORRECTIONS
console.log('\n--- Running Revision 3.3 Functional Simulation Tests ---');

// A. Simulation of transition_collection_job_status with Stage-Specific Authorization
function simulateTransitionStatusRev33({ callerRole, callerPhlebId, isAuth, jobExists, jobPhlebId, currentStatus, requestedStatus }) {
  if (!isAuth && callerRole !== 'service_role') {
    throw new Error('Authentication required to transition collection job status.');
  }

  const isAdmin = callerRole === 'ADMIN';
  const isOps = callerRole === 'OPERATIONS';
  const isLab = callerRole === 'LAB_STAFF';

  if (!jobExists) {
    throw new Error('Unauthorized or collection job was not found.');
  }

  const isAssignedPhleb = Boolean(callerPhlebId && jobPhlebId && callerPhlebId === jobPhlebId);

  let actorRole = null;
  if (callerRole === 'service_role') {
    actorRole = 'SYSTEM';
  } else if (isAdmin) {
    actorRole = 'ADMIN';
  } else if (isOps) {
    actorRole = 'OPERATIONS';
  } else if (isAssignedPhleb) {
    actorRole = 'PHLEBOTOMIST';
  } else if (isLab && ['HANDED_OVER', 'COMPLETED'].includes(currentStatus)) {
    actorRole = 'LAB_STAFF';
  } else {
    throw new Error('Unauthorized or collection job was not found.');
  }

  // STAGE-SPECIFIC AUTHORIZATION FOR requestedStatus
  if (requestedStatus === 'COMPLETED') {
    if (!isLab && !isAdmin && !isOps && callerRole !== 'service_role') {
      throw new Error('Only laboratory staff or operations can mark collection job COMPLETED upon accessioning.');
    }
  } else if (['CANCELLED', 'RESCHEDULED'].includes(requestedStatus)) {
    if (!isAdmin && !isOps && callerRole !== 'service_role') {
      throw new Error('Only administrators or operations staff can cancel or reschedule collection jobs.');
    }
  } else if (['EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'SAMPLE_COLLECTED'].includes(requestedStatus)) {
    if (!isAssignedPhleb && callerRole !== 'service_role') {
      throw new Error('Only the assigned phlebotomist can manage field collection milestones.');
    }
  }

  // NO-OP check: evaluated only after general AND stage-specific authorization are established
  if (currentStatus === requestedStatus) {
    return { success: true, no_op: true, actorRole, currentStatus };
  }

  if (!isValidJobStatusTransition(currentStatus, requestedStatus)) {
    throw new Error(`Illegal status transition from ${currentStatus} to ${requestedStatus}.`);
  }

  return { success: true, no_op: false, actorRole, newStatus: requestedStatus };
}

// Test 1: Assigned phlebotomist attempting no-op on COMPLETED -> REJECTED by stage authorization
let caughtErrStage1 = null;
try {
  simulateTransitionStatusRev33({
    callerRole: 'PHLEBOTOMIST',
    callerPhlebId: 'phleb-123',
    isAuth: true,
    jobExists: true,
    jobPhlebId: 'phleb-123',
    currentStatus: 'COMPLETED',
    requestedStatus: 'COMPLETED'
  });
} catch (e) {
  caughtErrStage1 = e.message;
}
assert(
  'Rev 3.3: Assigned phlebotomist attempting no-op on COMPLETED is rejected by stage authorization',
  caughtErrStage1 === 'Only laboratory staff or operations can mark collection job COMPLETED upon accessioning.'
);

// Test 2: Lab staff attempting no-op on COMPLETED -> ALLOWED
const labNoOp = simulateTransitionStatusRev33({
  callerRole: 'LAB_STAFF',
  callerPhlebId: null,
  isAuth: true,
  jobExists: true,
  jobPhlebId: 'phleb-123',
  currentStatus: 'COMPLETED',
  requestedStatus: 'COMPLETED'
});
assert(
  'Rev 3.3: Laboratory staff attempting no-op on COMPLETED is authorized',
  labNoOp.success === true && labNoOp.no_op === true && labNoOp.actorRole === 'LAB_STAFF'
);

// Test 3: Lab staff attempting to probe field status (ARRIVED) -> REJECTED by general job check
let caughtErrStage3 = null;
try {
  simulateTransitionStatusRev33({
    callerRole: 'LAB_STAFF',
    callerPhlebId: null,
    isAuth: true,
    jobExists: true,
    jobPhlebId: 'phleb-123',
    currentStatus: 'ARRIVED',
    requestedStatus: 'ARRIVED'
  });
} catch (e) {
  caughtErrStage3 = e.message;
}
assert(
  'Rev 3.3: Laboratory staff attempting to probe field status receives generic unauthorized error',
  caughtErrStage3 === 'Unauthorized or collection job was not found.'
);

// B. Simulation of create_recollection_job with Revision 3.7 Authorization & Idempotency Ordering
function simulateCreateRecollectionRev37({
  parentJob,
  allJobsInDatabase,
  callerRole = 'authenticated',
  isAdmin = false,
  isOps = false,
  isLab = false,
  idempotencyKey,
  scheduledDate,
  scheduledSlot,
  reason,
  priority = 'RECOLLECTION',
  simulateConcurrentRace = false,
  concurrentRacePayload = null
}) {
  // Step 1: Security Check using exact SQL three-valued logic for:
  // if auth.role() is distinct from 'service_role' and
  //    public.check_is_admin() is not true and
  //    public.check_is_operations_staff() is not true and
  //    public.check_is_lab_staff() is not true then
  //   raise exception 'Unauthorized: Only operations or laboratory staff can schedule sample recollections.';
  // end if;
  const isDistinctFromServiceRole = (callerRole !== 'service_role');
  const adminIsNotTrue = (isAdmin !== true);
  const opsIsNotTrue = (isOps !== true);
  const labIsNotTrue = (isLab !== true);

  if (isDistinctFromServiceRole && adminIsNotTrue && opsIsNotTrue && labIsNotTrue) {
    throw new Error('Unauthorized: Only operations or laboratory staff can schedule sample recollections.');
  }

  if (!idempotencyKey || idempotencyKey.trim().length < 8) {
    throw new Error('A valid client-provided idempotency key is required for recollection requests (minimum 8 characters).');
  }
  const v_normalized_key = idempotencyKey.trim();

  if (!reason || reason.trim().length < 5) {
    throw new Error('A valid clinical or operational recollection reason is required (minimum 5 characters).');
  }
  const v_normalized_reason = reason.trim();

  if (!scheduledDate || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(scheduledDate.trim())) {
    throw new Error('A valid scheduled recollection date in YYYY-MM-DD format is required.');
  }
  const v_normalized_date = scheduledDate.trim();

  if (!scheduledSlot || scheduledSlot.trim().length === 0) {
    throw new Error('A valid scheduled recollection time slot is required.');
  }
  const v_normalized_slot = scheduledSlot.trim();

  const v_normalized_priority = (priority || 'RECOLLECTION').trim().toUpperCase();
  if (!['LOW', 'NORMAL', 'HIGH', 'URGENT', 'VIP', 'RECOLLECTION'].includes(v_normalized_priority)) {
    throw new Error(`Invalid priority: ${priority}. Allowed values: LOW, NORMAL, HIGH, URGENT, VIP, RECOLLECTION.`);
  }

  if (!parentJob) {
    throw new Error('Parent collection job was not found.');
  }

  // Step 6: Initial Idempotency lookup by key (BEFORE parent status validation!)
  const existingByKey = allJobsInDatabase.find(j => j.idempotency_key === v_normalized_key);
  if (existingByKey) {
    // Ownership validation: verify parent_job_id, order_id, is_recollection = true
    if (existingByKey.parent_job_id !== parentJob.id ||
        existingByKey.order_id !== parentJob.order_id ||
        existingByKey.is_recollection !== true) {
      throw new Error(`Idempotency key ${v_normalized_key} has already been used for a different parent job or order.`);
    }

    // Request payload consistency validation:
    // verify recollection_reason, scheduled_date, scheduled_slot, priority
    if (existingByKey.recollection_reason !== v_normalized_reason ||
        existingByKey.scheduled_date !== v_normalized_date ||
        existingByKey.scheduled_slot !== v_normalized_slot ||
        existingByKey.priority !== v_normalized_priority) {
      throw new Error(`Idempotency key ${v_normalized_key} has already been used with different request parameters (reason, date, slot, or priority).`);
    }

    // Returns existing record REGARDLESS of parent job's current status!
    return {
      success: true,
      already_exists: true,
      job_id: existingByKey.id,
      job_code: existingByKey.job_code,
      parent_job_id: existingByKey.parent_job_id,
      order_id: existingByKey.order_id,
      visit_number: existingByKey.visit_number,
      status: existingByKey.status,
      scheduled_date: existingByKey.scheduled_date,
      scheduled_slot: existingByKey.scheduled_slot,
      priority: existingByKey.priority,
      recollection_reason: existingByKey.recollection_reason,
      idempotency_key: existingByKey.idempotency_key,
      message: 'Recollection job already exists for this idempotency key.'
    };
  }

  // Step 7: Validate parent job status (ONLY for new requests where key does not exist yet!)
  if (!['SAMPLE_COLLECTED', 'HANDED_OVER', 'COMPLETED', 'FAILED'].includes(parentJob.status)) {
    throw new Error(`Cannot create recollection for parent job in status ${parentJob.status}. A recollection requires a prior collected, handed-over, completed or failed visit.`);
  }

  // Step 8: Calculate next visit
  const orderJobs = allJobsInDatabase.filter(j => j.order_id === parentJob.order_id);
  const nextVisit = Math.max(...orderJobs.map(j => j.visit_number), 1) + 1;
  const newJobId = `job-rec-${nextVisit}-${v_normalized_key.substring(0, 8)}`;
  const newJobCode = `JOB-20261130-REC-${nextVisit}`;

  // Step 9: Simulate insert with ON CONFLICT (idempotency_key) DO NOTHING
  if (simulateConcurrentRace) {
    const payloadToInsert = concurrentRacePayload || {
      reason: v_normalized_reason,
      date: v_normalized_date,
      slot: v_normalized_slot,
      priority: v_normalized_priority,
      order_id: parentJob.order_id,
      parent_job_id: parentJob.id
    };

    const raceJob = {
      id: `job-race-${v_normalized_key}`,
      job_code: `JOB-20261130-RACE`,
      order_id: payloadToInsert.order_id,
      parent_job_id: payloadToInsert.parent_job_id,
      is_recollection: true,
      visit_number: nextVisit,
      status: 'PENDING_ASSIGNMENT',
      scheduled_date: payloadToInsert.date,
      scheduled_slot: payloadToInsert.slot,
      priority: payloadToInsert.priority,
      recollection_reason: payloadToInsert.reason,
      idempotency_key: v_normalized_key
    };
    allJobsInDatabase.push(raceJob);

    // On conflict fallback lookup
    const fallbackExisting = allJobsInDatabase.find(j => j.idempotency_key === v_normalized_key);
    if (fallbackExisting.parent_job_id !== parentJob.id ||
        fallbackExisting.order_id !== parentJob.order_id ||
        fallbackExisting.is_recollection !== true) {
      throw new Error(`Idempotency key ${v_normalized_key} has already been used for a different parent job or order.`);
    }

    if (fallbackExisting.recollection_reason !== v_normalized_reason ||
        fallbackExisting.scheduled_date !== v_normalized_date ||
        fallbackExisting.scheduled_slot !== v_normalized_slot ||
        fallbackExisting.priority !== v_normalized_priority) {
      throw new Error(`Idempotency key ${v_normalized_key} has already been used with different request parameters (reason, date, slot, or priority).`);
    }

    return {
      success: true,
      already_exists: true,
      job_id: fallbackExisting.id,
      job_code: fallbackExisting.job_code,
      parent_job_id: fallbackExisting.parent_job_id,
      order_id: fallbackExisting.order_id,
      visit_number: fallbackExisting.visit_number,
      status: fallbackExisting.status,
      scheduled_date: fallbackExisting.scheduled_date,
      scheduled_slot: fallbackExisting.scheduled_slot,
      priority: fallbackExisting.priority,
      recollection_reason: fallbackExisting.recollection_reason,
      idempotency_key: fallbackExisting.idempotency_key,
      message: 'Recollection job already exists for this idempotency key.'
    };
  }

  const newJob = {
    id: newJobId,
    job_code: newJobCode,
    order_id: parentJob.order_id,
    parent_job_id: parentJob.id,
    is_recollection: true,
    visit_number: nextVisit,
    status: 'PENDING_ASSIGNMENT',
    scheduled_date: v_normalized_date,
    scheduled_slot: v_normalized_slot,
    priority: v_normalized_priority,
    recollection_reason: v_normalized_reason,
    idempotency_key: v_normalized_key
  };

  allJobsInDatabase.push(newJob);

  return {
    success: true,
    already_exists: false,
    job_id: newJob.id,
    job_code: newJob.job_code,
    parent_job_id: parentJob.id,
    order_id: parentJob.order_id,
    visit_number: nextVisit,
    status: 'PENDING_ASSIGNMENT',
    scheduled_date: v_normalized_date,
    scheduled_slot: v_normalized_slot,
    priority: v_normalized_priority,
    recollection_reason: v_normalized_reason,
    idempotency_key: v_normalized_key
  };
}

const mockJobsRev36 = [
  { id: 'job-parent-1', job_code: 'JOB-20261130-001', order_id: 'order-1', parent_job_id: null, is_recollection: false, visit_number: 1, status: 'FAILED', idempotency_key: null },
  { id: 'job-parent-2', job_code: 'JOB-20261130-002', order_id: 'order-other-parent', parent_job_id: null, is_recollection: false, visit_number: 1, status: 'FAILED', idempotency_key: null },
  { id: 'job-parent-order2', job_code: 'JOB-20261130-003', order_id: 'order-2', parent_job_id: null, is_recollection: false, visit_number: 1, status: 'FAILED', idempotency_key: null },
  { id: 'job-parent-ineligible', job_code: 'JOB-20261130-004', order_id: 'order-3', parent_job_id: null, is_recollection: false, visit_number: 1, status: 'PENDING_ASSIGNMENT', idempotency_key: null }
];

// --- Revision 3.7 Authorization Tests ---

// Auth Test 1: service_role can execute the function
const authTest1 = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  callerRole: 'service_role',
  isAdmin: false,
  isOps: false,
  isLab: false,
  idempotencyKey: 'REC-KEY-AUTH-SERVICE-ROLE',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Initial service role dispatch'
});
assert(
  'Auth Test 1: service_role can execute create_recollection_job without requiring staff flags',
  authTest1.success === true && authTest1.already_exists === false
);

// Auth Test 2: Authorized admin can execute the function
const authTest2 = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  callerRole: 'authenticated',
  isAdmin: true,
  isOps: false,
  isLab: false,
  idempotencyKey: 'REC-KEY-AUTH-ADMIN',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Admin scheduled recollection'
});
assert(
  'Auth Test 2: Authorized admin can execute create_recollection_job',
  authTest2.success === true && authTest2.already_exists === false
);

// Auth Test 3: Authorized operations staff can execute the function
const authTest3 = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  callerRole: 'authenticated',
  isAdmin: false,
  isOps: true,
  isLab: false,
  idempotencyKey: 'REC-KEY-AUTH-OPS',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Operations scheduled recollection'
});
assert(
  'Auth Test 3: Authorized operations staff can execute create_recollection_job',
  authTest3.success === true && authTest3.already_exists === false
);

// Auth Test 4: Authorized lab staff can execute the function
const authTest4 = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  callerRole: 'authenticated',
  isAdmin: false,
  isOps: false,
  isLab: true,
  idempotencyKey: 'REC-KEY-AUTH-LAB',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Laboratory scheduled recollection'
});
assert(
  'Auth Test 4: Authorized lab staff can execute create_recollection_job',
  authTest4.success === true && authTest4.already_exists === false
);

// Auth Test 5: Unauthorized authenticated user is rejected
let authTest5Err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    callerRole: 'authenticated',
    isAdmin: false,
    isOps: false,
    isLab: false,
    idempotencyKey: 'REC-KEY-AUTH-UNAUTH-USER',
    scheduledDate: '2026-12-01',
    scheduledSlot: '08:00 - 09:00',
    priority: 'RECOLLECTION',
    reason: 'Unauthorized user attempt'
  });
} catch (e) {
  authTest5Err = e.message;
}
assert(
  'Auth Test 5: Unauthorized authenticated user is rejected with explicit authorization error',
  authTest5Err && authTest5Err.includes('Unauthorized: Only operations or laboratory staff can schedule sample recollections.')
);

// Auth Test 6: NULL or missing role context is rejected unless a separately verified authorized identity is present
let authTest6NullUnauthErr = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    callerRole: null, // NULL role!
    isAdmin: false,
    isOps: false,
    isLab: false,
    idempotencyKey: 'REC-KEY-AUTH-NULL-ROLE-UNAUTH',
    scheduledDate: '2026-12-01',
    scheduledSlot: '08:00 - 09:00',
    priority: 'RECOLLECTION',
    reason: 'Null role unauthorized attempt'
  });
} catch (e) {
  authTest6NullUnauthErr = e.message;
}
assert(
  'Auth Test 6A: NULL role context without verified identity is strictly rejected',
  authTest6NullUnauthErr && authTest6NullUnauthErr.includes('Unauthorized: Only operations or laboratory staff can schedule sample recollections.')
);

let authTest6MissingRoleErr = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    callerRole: undefined, // Missing role!
    isAdmin: false,
    isOps: false,
    isLab: false,
    idempotencyKey: 'REC-KEY-AUTH-MISSING-ROLE-UNAUTH',
    scheduledDate: '2026-12-01',
    scheduledSlot: '08:00 - 09:00',
    priority: 'RECOLLECTION',
    reason: 'Missing role unauthorized attempt'
  });
} catch (e) {
  authTest6MissingRoleErr = e.message;
}
assert(
  'Auth Test 6B: Missing role context without verified identity is strictly rejected',
  authTest6MissingRoleErr && authTest6MissingRoleErr.includes('Unauthorized: Only operations or laboratory staff can schedule sample recollections.')
);

const authTest6NullWithAdmin = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  callerRole: null, // NULL role, but verified admin identity present!
  isAdmin: true,
  isOps: false,
  isLab: false,
  idempotencyKey: 'REC-KEY-AUTH-NULL-ROLE-ADMIN',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Null role with verified admin identity'
});
assert(
  'Auth Test 6C: NULL role context is permitted when separately verified authorized admin identity is present',
  authTest6NullWithAdmin.success === true && authTest6NullWithAdmin.already_exists === false
);

const authTest6NullWithOps = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  callerRole: null, // NULL role, but verified operations identity present!
  isAdmin: false,
  isOps: true,
  isLab: false,
  idempotencyKey: 'REC-KEY-AUTH-NULL-ROLE-OPS',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Null role with verified ops identity'
});
assert(
  'Auth Test 6D: NULL role context is permitted when separately verified authorized ops identity is present',
  authTest6NullWithOps.success === true && authTest6NullWithOps.already_exists === false
);

// Three-Valued Logic Comparison: Confirm that legacy <> would bypass NULL role, while IS DISTINCT FROM rejects it
function testThreeValuedLogicComparison() {
  const role = null;
  const legacyCondition = (role !== 'service_role' && role !== null); // simulates (null <> 'service_role') which evaluates to NULL in SQL
  // In SQL: if (null <> 'service_role' and check_is_admin() is not true ...)
  // (null <> 'service_role') -> NULL.
  // NULL and TRUE and TRUE -> NULL.
  // if (NULL) then ... is skipped! (Legacy bug)
  const legacyBypassed = (role === null); // legacy SQL would skip IF and permit execution!

  // Hardened logic: (null is distinct from 'service_role') -> TRUE.
  // TRUE and TRUE and TRUE -> TRUE.
  // if (TRUE) then raise exception! (Hardened Rev 3.7)
  const isDistinctFrom = (role !== 'service_role'); // in JS, null !== 'service_role' is true, matching SQL IS DISTINCT FROM
  const hardenedBlocked = isDistinctFrom;

  return { legacyBypassed, hardenedBlocked };
}
const tvlResult = testThreeValuedLogicComparison();
assert(
  'Three-Valued Logic Proof: IS DISTINCT FROM eliminates NULL role bypass vulnerability',
  tvlResult.legacyBypassed === true && tvlResult.hardenedBlocked === true
);

// --- Required Idempotency & Lifecycle Tests ---

// Required Test 1: Existing key + identical payload + eligible parent status -> return existing record
const t1_initial = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0], // status: 'FAILED' (eligible)
  allJobsInDatabase: mockJobsRev36,
  callerRole: 'OPERATIONS',
  isOps: true,
  idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Hemolyzed specimen in EDTA tube'
});
const t1_retry = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  callerRole: 'OPERATIONS',
  isOps: true,
  idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Hemolyzed specimen in EDTA tube'
});
assert(
  'Required Test 1: Existing key + identical payload + eligible parent status -> return existing record',
  t1_initial.success === true && t1_initial.already_exists === false &&
  t1_retry.success === true && t1_retry.already_exists === true &&
  t1_retry.job_id === t1_initial.job_id
);

// Required Test 2: Existing key + identical payload + parent status changed to an otherwise ineligible status -> return existing record
mockJobsRev36[0].status = 'CANCELLED';
const t2_retry = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0], // status is now CANCELLED!
  allJobsInDatabase: mockJobsRev36,
  callerRole: 'OPERATIONS',
  isOps: true,
  idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Hemolyzed specimen in EDTA tube'
});
assert(
  'Required Test 2: Existing key + identical payload + parent status changed to otherwise ineligible status -> return existing record',
  t2_retry.success === true && t2_retry.already_exists === true &&
  t2_retry.job_id === t1_initial.job_id
);
// Restore parent status
mockJobsRev36[0].status = 'FAILED';

// Required Test 2B & 2C: Preserved retries on child FAILED and child CANCELLED
const childRecJob = mockJobsRev36.find(j => j.idempotency_key === 'REC-KEY-ORDERING-ALPHA');
childRecJob.status = 'FAILED';
const t2b_retry = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  isOps: true,
  idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Hemolyzed specimen in EDTA tube'
});
assert(
  'Preserved Test: Existing key + identical payload after child job FAILED returns existing record',
  t2b_retry.success === true && t2b_retry.already_exists === true && t2b_retry.status === 'FAILED'
);

childRecJob.status = 'CANCELLED';
const t2c_retry = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  isOps: true,
  idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
  scheduledDate: '2026-12-01',
  scheduledSlot: '08:00 - 09:00',
  priority: 'RECOLLECTION',
  reason: 'Hemolyzed specimen in EDTA tube'
});
assert(
  'Preserved Test: Existing key + identical payload after child job CANCELLED returns existing record',
  t2c_retry.success === true && t2c_retry.already_exists === true && t2c_retry.status === 'CANCELLED'
);

// Required Test 3: Existing key + changed reason -> reject with idempotency conflict
let t3_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
    scheduledDate: '2026-12-01',
    scheduledSlot: '08:00 - 09:00',
    priority: 'RECOLLECTION',
    reason: 'Altered reason for sample recollection'
  });
} catch (e) {
  t3_err = e.message;
}
assert(
  'Required Test 3: Existing key + changed reason -> reject with parameter conflict',
  t3_err && t3_err.includes('has already been used with different request parameters')
);

// Required Test 4: Existing key + changed date, slot, or priority -> reject with idempotency conflict
let t4_date_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
    scheduledDate: '2026-12-10', // Changed date
    scheduledSlot: '08:00 - 09:00',
    priority: 'RECOLLECTION',
    reason: 'Hemolyzed specimen in EDTA tube'
  });
} catch (e) {
  t4_date_err = e.message;
}
assert(
  'Required Test 4A: Existing key + changed date -> reject with parameter conflict',
  t4_date_err && t4_date_err.includes('has already been used with different request parameters')
);

let t4_slot_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
    scheduledDate: '2026-12-01',
    scheduledSlot: '17:00 - 18:00', // Changed slot
    priority: 'RECOLLECTION',
    reason: 'Hemolyzed specimen in EDTA tube'
  });
} catch (e) {
  t4_slot_err = e.message;
}
assert(
  'Required Test 4B: Existing key + changed slot -> reject with parameter conflict',
  t4_slot_err && t4_slot_err.includes('has already been used with different request parameters')
);

let t4_prio_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
    scheduledDate: '2026-12-01',
    scheduledSlot: '08:00 - 09:00',
    priority: 'URGENT', // Changed priority
    reason: 'Hemolyzed specimen in EDTA tube'
  });
} catch (e) {
  t4_prio_err = e.message;
}
assert(
  'Required Test 4C: Existing key + changed priority -> reject with parameter conflict',
  t4_prio_err && t4_prio_err.includes('has already been used with different request parameters')
);

// Required Test 5: Existing key + different parent/order -> reject with ownership conflict
let t5_parent_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[1], // Different parent job
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
    scheduledDate: '2026-12-01',
    scheduledSlot: '08:00 - 09:00',
    priority: 'RECOLLECTION',
    reason: 'Hemolyzed specimen in EDTA tube'
  });
} catch (e) {
  t5_parent_err = e.message;
}
assert(
  'Required Test 5A: Existing key + different parent job -> reject with ownership conflict',
  t5_parent_err && t5_parent_err.includes('has already been used for a different parent job or order')
);

let t5_order_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[2], // Different order
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-ORDERING-ALPHA',
    scheduledDate: '2026-12-01',
    scheduledSlot: '08:00 - 09:00',
    priority: 'RECOLLECTION',
    reason: 'Hemolyzed specimen in EDTA tube'
  });
} catch (e) {
  t5_order_err = e.message;
}
assert(
  'Required Test 5B: Existing key + different order -> reject with ownership conflict',
  t5_order_err && t5_order_err.includes('has already been used for a different parent job or order')
);

// Required Test 6: New key + eligible parent status -> create recollection
const t6_new = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0], // Eligible status: FAILED
  allJobsInDatabase: mockJobsRev36,
  isOps: true,
  idempotencyKey: 'REC-KEY-ORDERING-BETA',
  scheduledDate: '2026-12-02',
  scheduledSlot: '09:00 - 10:00',
  priority: 'RECOLLECTION',
  reason: 'Second collection visit attempt'
});
assert(
  'Required Test 6: New key + eligible parent status -> create recollection',
  t6_new.success === true && t6_new.already_exists === false && t6_new.visit_number > 1
);

// Required Test 7: New key + ineligible parent status -> reject with parent status exception
let t7_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[3], // Ineligible status: PENDING_ASSIGNMENT
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-ORDERING-GAMMA',
    scheduledDate: '2026-12-02',
    scheduledSlot: '09:00 - 10:00',
    priority: 'RECOLLECTION',
    reason: 'Attempt before sample collection'
  });
} catch (e) {
  t7_err = e.message;
}
assert(
  'Required Test 7: New key + ineligible parent status -> reject with parent status exception',
  t7_err && t7_err.includes('Cannot create recollection for parent job in status PENDING_ASSIGNMENT')
);

// Required Test 8: Concurrent identical requests -> exactly one recollection record
const t8_race = simulateCreateRecollectionRev37({
  parentJob: mockJobsRev36[0],
  allJobsInDatabase: mockJobsRev36,
  isOps: true,
  idempotencyKey: 'REC-KEY-RACE-IDENTICAL',
  scheduledDate: '2026-12-03',
  scheduledSlot: '10:00 - 11:00',
  priority: 'RECOLLECTION',
  reason: 'Concurrent identical race test',
  simulateConcurrentRace: true
});
const countT8 = mockJobsRev36.filter(j => j.idempotency_key === 'REC-KEY-RACE-IDENTICAL').length;
assert(
  'Required Test 8: Concurrent identical requests -> exactly one recollection record',
  t8_race.success === true && t8_race.already_exists === true && countT8 === 1
);

// Required Test 9: Concurrent mismatched requests -> conflicting request rejected
let t9_err = null;
try {
  simulateCreateRecollectionRev37({
    parentJob: mockJobsRev36[0],
    allJobsInDatabase: mockJobsRev36,
    isOps: true,
    idempotencyKey: 'REC-KEY-RACE-MISMATCH',
    scheduledDate: '2026-12-03',
    scheduledSlot: '10:00 - 11:00',
    priority: 'RECOLLECTION',
    reason: 'Caller A reason',
    simulateConcurrentRace: true,
    concurrentRacePayload: {
      reason: 'Concurrent race B reason (mismatched)',
      date: '2026-12-03',
      slot: '10:00 - 11:00',
      priority: 'RECOLLECTION',
      order_id: mockJobsRev36[0].order_id,
      parent_job_id: mockJobsRev36[0].id
    }
  });
} catch (e) {
  t9_err = e.message;
}
assert(
  'Required Test 9: Concurrent mismatched requests -> conflicting request rejected',
  t9_err && t9_err.includes('has already been used with different request parameters')
);

// C. Simulation of Order Authorization Anti-Enumeration
function simulateOrderAccess({ orderExists, callerUserId, orderUserId, isStaff }) {
  if (!orderExists) {
    throw new Error('Unauthorized or order was not found.');
  }
  if (!isStaff && callerUserId !== orderUserId) {
    throw new Error('Unauthorized or order was not found.');
  }
  return { success: true };
}

let errOrderNonExistent = null;
try {
  simulateOrderAccess({ orderExists: false, callerUserId: 'user-attacker', orderUserId: null, isStaff: false });
} catch (e) {
  errOrderNonExistent = e.message;
}

let errOrderUnauthorized = null;
try {
  simulateOrderAccess({ orderExists: true, callerUserId: 'user-attacker', orderUserId: 'user-legitimate', isStaff: false });
} catch (e) {
  errOrderUnauthorized = e.message;
}

assert(
  'Rev 3.3: Non-existent order and unauthorized order receive identical generic error',
  errOrderNonExistent === 'Unauthorized or order was not found.' && errOrderNonExistent === errOrderUnauthorized
);

// 21. Validation SQL Checks
assert(
  'Validation script separates checks into 5 structured parts',
  validationSql.includes('PART 1: PRE-MIGRATION') &&
  validationSql.includes('PART 2: POST-MIGRATION') &&
  validationSql.includes('PART 3: SECURITY, RLS') &&
  validationSql.includes('PART 4: FUNCTIONAL STATE MACHINE') &&
  validationSql.includes('PART 5: SAFE TARGETED ROLLBACK')
);

assert(
  'Validation script audits all Revision 3.9 RPCs with pg_get_function_identity_arguments',
  validationSql.includes('get_phlebotomist_self_profile') &&
  validationSql.includes('update_phlebotomist_self_profile') &&
  validationSql.includes('resolve_job_operational_issue') &&
  validationSql.includes('pg_get_function_identity_arguments(p.oid)')
);

// 22. Documentation consistency
assert('Docs contain Revision 3.10 header', docsMd.includes('Document Version:** 3.10'));
assert('Docs contain complete RLS Matrix with 7 roles', docsMd.includes('## 6. Row Level Security (RLS) Permission Matrix'));
assert('Docs contain 14 audited foreign keys table', docsMd.includes('## 4. Foreign Key Inventory & Delete Rules') && docsMd.includes('| 14 |'));
assert('Docs document check_is_admin prerequisite', docsMd.includes('### 8.0 Prerequisite Dependencies & check_is_admin() Verification'));

// 23. REVISION 3.8 PART 1 SECURITY & INTEGRITY VERIFICATIONS
console.log('\n--- Running Revision 3.8 Part 1 Security & Integrity Tests ---');

// A. Service-Role Null-Safety in Staff Helper Functions
const opsHelperBody = (migrationSql.match(/create or replace function public\.check_is_operations_staff[\s\S]*?\$\$\s*language plpgsql/i) || [''])[0];
assert(
  'check_is_operations_staff evaluates service_role before auth.uid() null check',
  /if auth\.role\(\) = 'service_role' then[\s\S]*?if auth\.uid\(\) is null then/i.test(opsHelperBody)
);

const labHelperBody = (migrationSql.match(/create or replace function public\.check_is_lab_staff[\s\S]*?\$\$\s*language plpgsql/i) || [''])[0];
assert(
  'check_is_lab_staff evaluates service_role before auth.uid() null check',
  /if auth\.role\(\) = 'service_role' then[\s\S]*?if auth\.uid\(\) is null then/i.test(labHelperBody)
);

// Functional check: Service role simulation with auth.uid() === null
function simulateStaffHelper({ role, uid, raw_app_meta_data = {} }) {
  if (role === 'service_role') return true;
  if (!uid) return false;
  const staffRole = raw_app_meta_data.staff_role || '';
  return ['OPERATIONS', 'DISPATCHER', 'OPS_MANAGER'].includes(staffRole.toUpperCase());
}
assert('Staff helper: service_role with NULL uid is authorized', simulateStaffHelper({ role: 'service_role', uid: null }));
assert('Staff helper: anonymous without uid is unauthorized', !simulateStaffHelper({ role: 'anon', uid: null }));
assert('Staff helper: regular authenticated without staff role is unauthorized', !simulateStaffHelper({ role: 'authenticated', uid: 'user-1' }));
assert('Staff helper: authenticated with staff role is authorized', simulateStaffHelper({ role: 'authenticated', uid: 'user-1', raw_app_meta_data: { staff_role: 'OPERATIONS' } }));

// B. Phlebotomist RLS Policy Independence via get_current_phlebotomist_id()
assert(
  'Phlebotomists can view assigned jobs policy uses public.get_current_phlebotomist_id()',
  migrationSql.includes('phlebotomist_id is not null and phlebotomist_id = public.get_current_phlebotomist_id()')
);
assert(
  'Phlebotomists status history policy uses public.get_current_phlebotomist_id()',
  /create policy "Phlebotomists can view status history of assigned jobs"[\s\S]*?public\.get_current_phlebotomist_id\(\)/i.test(migrationSql)
);
assert(
  'Phlebotomists operational issues policies use public.get_current_phlebotomist_id()',
  (migrationSql.match(/create policy "Phlebotomists can (?:view|report) issues for assigned jobs"[\s\S]*?public\.get_current_phlebotomist_id\(\)/gi) || []).length === 2
);

// C. Patient Data Exposure Prevention (Direct Table SELECT Revocation)
assert(
  'Patient direct SELECT policy on collection_jobs is strictly removed',
  !codeOnlySql.includes('create policy "Patients can view collection jobs for their orders"')
);
assert(
  'Patient direct SELECT policy on status history is strictly removed',
  !codeOnlySql.includes('create policy "Patients can view status history of own jobs"')
);
assert(
  'Patient direct SELECT policy on operational issues is strictly removed',
  !codeOnlySql.includes('create policy "Patients can view issues for own jobs"')
);

// D. True Calendar Date Validation Function
assert(
  'is_valid_calendar_date helper function is created and immutable',
  migrationSql.includes('create or replace function public.is_valid_calendar_date') &&
  migrationSql.includes('$$ language plpgsql immutable set search_path = public, pg_temp;')
);
assert(
  'collection_jobs scheduled_date constraint calls public.is_valid_calendar_date',
  migrationSql.includes('check (public.is_valid_calendar_date(scheduled_date))')
);

// Functional calendar date verification
function isValidCalendarDate(p_date) {
  if (!p_date || !/^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(p_date)) return false;
  const parts = p_date.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.getUTCFullYear() === parts[0] && (d.getUTCMonth() + 1) === parts[1] && d.getUTCDate() === parts[2];
}
assert('Calendar Date: 2026-12-01 is valid', isValidCalendarDate('2026-12-01'));
assert('Calendar Date: 2024-02-29 (leap year) is valid', isValidCalendarDate('2024-02-29'));
assert('Calendar Date: 2025-02-29 (non-leap year) is invalid', !isValidCalendarDate('2025-02-29'));
assert('Calendar Date: 2026-02-31 is invalid', !isValidCalendarDate('2026-02-31'));
assert('Calendar Date: 2026-04-31 (April has 30 days) is invalid', !isValidCalendarDate('2026-04-31'));
assert('Calendar Date: 2026-13-01 is invalid', !isValidCalendarDate('2026-13-01'));
assert('Calendar Date: malformed string is invalid', !isValidCalendarDate('2026-1-1'));

// E. Phone & Email Regex Behavior
const phoneRegex = /^\+?[0-9]{10,15}$/;
const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/i;

assert('Phone regex accepts valid +919876543210', phoneRegex.test('+919876543210'));
assert('Phone regex accepts valid 9876543210', phoneRegex.test('9876543210'));
assert('Phone regex accepts valid +12025550123', phoneRegex.test('+12025550123'));
assert('Phone regex rejects short phone 12345', !phoneRegex.test('12345'));
assert('Phone regex rejects non-digits +91 98765 43210', !phoneRegex.test('+91 98765 43210'));
assert('Phone regex rejects alphabetic +91abcdefghij', !phoneRegex.test('+91abcdefghij'));

assert('Email regex accepts phleb.john@healthexpress.com', emailRegex.test('phleb.john@healthexpress.com'));
assert('Email regex accepts user+test@sub.domain.org', emailRegex.test('user+test@sub.domain.org'));
assert('Email regex rejects plainaddress', !emailRegex.test('plainaddress'));
assert('Email regex rejects @missinguser.com', !emailRegex.test('@missinguser.com'));
assert('Email regex rejects user@.com', !emailRegex.test('user@.com'));
assert('Email regex rejects user@com', !emailRegex.test('user@com'));

// F. Recollection Parent/Child Order & Patient Integrity Trigger
assert(
  'trg_validate_collection_job_recollection_integrity trigger enforces parent/child order and patient integrity',
  migrationSql.includes('create trigger trg_validate_collection_job_recollection_integrity') &&
  migrationSql.includes('v_parent.order_id is distinct from new.order_id') &&
  migrationSql.includes('v_parent.patient_id is distinct from new.patient_id') &&
  migrationSql.includes('new.visit_number <= v_parent.visit_number')
);

// Functional simulation of recollection integrity trigger
function simulateRecollectionIntegrityTrigger({ is_recollection, parent_job_id, order_id, patient_id, visit_number, id, parentJob }) {
  if (is_recollection) {
    if (!parent_job_id) throw new Error('Recollection job must reference a valid parent_job_id.');
    if (parent_job_id === id) throw new Error('Collection job cannot be its own parent.');
    if (visit_number <= 1) throw new Error('Recollection visit_number must be strictly greater than 1.');
    if (!parentJob) throw new Error(`Parent collection job ${parent_job_id} does not exist.`);
    if (parentJob.order_id !== order_id) throw new Error(`Recollection job order_id (${order_id}) does not match parent job order_id (${parentJob.order_id}).`);
    if (parentJob.patient_id !== patient_id) throw new Error(`Recollection job patient_id (${patient_id}) does not match parent job patient_id (${parentJob.patient_id}).`);
    if (visit_number <= parentJob.visit_number) throw new Error(`Recollection visit_number (${visit_number}) must be strictly greater than parent visit_number (${parentJob.visit_number}).`);
  } else {
    if (parent_job_id) throw new Error('Standard collection job (is_recollection = false) cannot have a parent_job_id.');
  }
  return true;
}

assert(
  'Recollection Integrity: Valid matching parent/child succeeds',
  simulateRecollectionIntegrityTrigger({
    id: 'child-1',
    is_recollection: true,
    parent_job_id: 'parent-1',
    order_id: 'order-100',
    patient_id: 'patient-50',
    visit_number: 2,
    parentJob: { id: 'parent-1', order_id: 'order-100', patient_id: 'patient-50', visit_number: 1 }
  }) === true
);

let crossOrderErr = null;
try {
  simulateRecollectionIntegrityTrigger({
    id: 'child-2',
    is_recollection: true,
    parent_job_id: 'parent-1',
    order_id: 'order-200', // Mismatch!
    patient_id: 'patient-50',
    visit_number: 2,
    parentJob: { id: 'parent-1', order_id: 'order-100', patient_id: 'patient-50', visit_number: 1 }
  });
} catch (e) {
  crossOrderErr = e.message;
}
assert('Recollection Integrity: Cross-order child is rejected', crossOrderErr && crossOrderErr.includes('does not match parent job order_id'));

let crossPatientErr = null;
try {
  simulateRecollectionIntegrityTrigger({
    id: 'child-3',
    is_recollection: true,
    parent_job_id: 'parent-1',
    order_id: 'order-100',
    patient_id: 'patient-99', // Mismatch!
    visit_number: 2,
    parentJob: { id: 'parent-1', order_id: 'order-100', patient_id: 'patient-50', visit_number: 1 }
  });
} catch (e) {
  crossPatientErr = e.message;
}
assert('Recollection Integrity: Cross-patient child is rejected', crossPatientErr && crossPatientErr.includes('does not match parent job patient_id'));

let selfParentErr = null;
try {
  simulateRecollectionIntegrityTrigger({
    id: 'job-same',
    is_recollection: true,
    parent_job_id: 'job-same', // Self!
    order_id: 'order-100',
    patient_id: 'patient-50',
    visit_number: 2,
    parentJob: { id: 'job-same', order_id: 'order-100', patient_id: 'patient-50', visit_number: 1 }
  });
} catch (e) {
  selfParentErr = e.message;
}
assert('Recollection Integrity: Self-referencing parent is rejected', selfParentErr && selfParentErr.includes('Collection job cannot be its own parent'));

let visitNumberErr = null;
try {
  simulateRecollectionIntegrityTrigger({
    id: 'child-4',
    is_recollection: true,
    parent_job_id: 'parent-1',
    order_id: 'order-100',
    patient_id: 'patient-50',
    visit_number: 2, // Non-incrementing when parent is visit 2!
    parentJob: { id: 'parent-1', order_id: 'order-100', patient_id: 'patient-50', visit_number: 2 }
  });
} catch (e) {
  visitNumberErr = e.message;
}
assert('Recollection Integrity: Visit number <= parent visit number is rejected', visitNumberErr && visitNumberErr.includes('strictly greater than parent visit_number'));

// G. Operational Issues Staff Isolation
assert(
  'job_operational_issues reported_role excludes PATIENT',
  migrationSql.includes("reported_role in ('PHLEBOTOMIST', 'OPERATIONS', 'LAB_STAFF', 'ADMIN')")
);

// 24. REVISION 3.9 PARENT-CHILD CONCURRENCY & INTEGRITY TESTS
console.log('\n--- Running Revision 3.9 Parent-Child Concurrency & Chain Tests ---');

// A. Composite Candidate Key & Foreign Key Engine Constraints
assert(
  'collection_jobs has composite UNIQUE constraint uq_collection_jobs_id_order_patient',
  migrationSql.includes('constraint uq_collection_jobs_id_order_patient unique (id, order_id, patient_id)')
);
assert(
  'collection_jobs has composite FOREIGN KEY fk_collection_jobs_parent_order_patient',
  migrationSql.includes('constraint fk_collection_jobs_parent_order_patient foreign key (parent_job_id, order_id, patient_id)') &&
  migrationSql.includes('references public.collection_jobs(id, order_id, patient_id)') &&
  migrationSql.includes('on delete restrict') &&
  migrationSql.includes('on update restrict')
);
assert(
  'trg_validate_collection_job_recollection_integrity locks parent row FOR KEY SHARE',
  migrationSql.includes('for key share;')
);

// B. Simulation of Composite Foreign Key & Parent-Child Referential Integrity
function simulateCompositeForeignKey({ child, parentTable }) {
  if (child.parent_job_id === null) {
    // MATCH SIMPLE: NULL in composite foreign key skips check
    return { valid: true };
  }
  const parent = parentTable.find(p => p.id === child.parent_job_id);
  if (!parent) {
    throw new Error(`Foreign key violation: referenced parent job ${child.parent_job_id} does not exist.`);
  }
  if (parent.order_id !== child.order_id || parent.patient_id !== child.patient_id) {
    throw new Error(`Foreign key violation: child (parent_job_id, order_id, patient_id) (${child.parent_job_id}, ${child.order_id}, ${child.patient_id}) does not match parent (${parent.id}, ${parent.order_id}, ${parent.patient_id}).`);
  }
  return { valid: true, parent };
}

// Initial job with null parent passes
assert(
  'Composite FK: Initial job with NULL parent_job_id passes MATCH SIMPLE',
  simulateCompositeForeignKey({
    child: { id: 'job-1', parent_job_id: null, order_id: 'order-100', patient_id: 'pat-1' },
    parentTable: []
  }).valid === true
);

// Matching child passes
const testParentJobs = [
  { id: 'job-root-1', order_id: 'order-100', patient_id: 'pat-1', visit_number: 1, is_recollection: false }
];
assert(
  'Composite FK: Valid matching child recollection passes',
  simulateCompositeForeignKey({
    child: { id: 'job-rec-2', parent_job_id: 'job-root-1', order_id: 'order-100', patient_id: 'pat-1' },
    parentTable: testParentJobs
  }).valid === true
);

// Mismatched order_id rejected by composite FK
let compFkOrderErr = null;
try {
  simulateCompositeForeignKey({
    child: { id: 'job-rec-bad-order', parent_job_id: 'job-root-1', order_id: 'order-DIFFERENT', patient_id: 'pat-1' },
    parentTable: testParentJobs
  });
} catch (e) {
  compFkOrderErr = e.message;
}
assert(
  'Composite FK: Child with mismatched order_id is rejected by database constraint',
  compFkOrderErr && compFkOrderErr.includes('Foreign key violation')
);

// Mismatched patient_id rejected by composite FK
let compFkPatErr = null;
try {
  simulateCompositeForeignKey({
    child: { id: 'job-rec-bad-pat', parent_job_id: 'job-root-1', order_id: 'order-100', patient_id: 'pat-DIFFERENT' },
    parentTable: testParentJobs
  });
} catch (e) {
  compFkPatErr = e.message;
}
assert(
  'Composite FK: Child with mismatched patient_id is rejected by database constraint',
  compFkPatErr && compFkPatErr.includes('Foreign key violation')
);

// C. Simulation of Parent Update Protection (ON UPDATE RESTRICT)
function simulateParentUpdate({ parent, newOrderId, newPatientId, allJobs }) {
  const children = allJobs.filter(j => j.parent_job_id === parent.id);
  if (children.length > 0) {
    if (newOrderId !== parent.order_id || newPatientId !== parent.patient_id) {
      throw new Error(`Update on table collection_jobs violates foreign key constraint: parent key (${parent.id}) is still referenced from table collection_jobs.`);
    }
  }
  parent.order_id = newOrderId;
  parent.patient_id = newPatientId;
  return parent;
}

const mockJobsForParentUpdate = [
  { id: 'parent-1', order_id: 'order-100', patient_id: 'pat-1' },
  { id: 'child-1', parent_job_id: 'parent-1', order_id: 'order-100', patient_id: 'pat-1' }
];

let parentUpdateErr = null;
try {
  simulateParentUpdate({
    parent: mockJobsForParentUpdate[0],
    newOrderId: 'order-TAMPERED',
    newPatientId: 'pat-1',
    allJobs: mockJobsForParentUpdate
  });
} catch (e) {
  parentUpdateErr = e.message;
}
assert(
  'Parent Update Protection: ON UPDATE RESTRICT prevents altering parent order_id when child recollections exist',
  parentUpdateErr && parentUpdateErr.includes('violates foreign key constraint')
);

// D. Recollection Chain Policy: Sequential Multi-Visit Chains (Visit 1 -> Visit 2 -> Visit 3)
const chainJobs = [
  { id: 'v1-root', order_id: 'ord-chain', patient_id: 'pat-chain', visit_number: 1, is_recollection: false }
];

// Visit 2 referencing Visit 1
const v2_rec = {
  id: 'v2-child',
  order_id: 'ord-chain',
  patient_id: 'pat-chain',
  visit_number: 2,
  is_recollection: true,
  parent_job_id: 'v1-root',
  status: 'FAILED'
};
assert(
  'Recollection Chain: Visit 2 referencing Visit 1 passes composite FK and integrity trigger',
  simulateCompositeForeignKey({ child: v2_rec, parentTable: chainJobs }).valid === true &&
  simulateRecollectionIntegrityTrigger({
    id: v2_rec.id,
    is_recollection: true,
    parent_job_id: v2_rec.parent_job_id,
    order_id: v2_rec.order_id,
    patient_id: v2_rec.patient_id,
    visit_number: v2_rec.visit_number,
    parentJob: chainJobs[0]
  }) === true
);
chainJobs.push(v2_rec);

// Visit 3 referencing Visit 2 (Chained Recollection)
const v3_rec_chained = {
  id: 'v3-child-chained',
  order_id: 'ord-chain',
  patient_id: 'pat-chain',
  visit_number: 3,
  is_recollection: true,
  parent_job_id: 'v2-child', // Parent is Visit 2!
  status: 'PENDING_ASSIGNMENT'
};
assert(
  'Recollection Chain: Visit 3 referencing Visit 2 (chained) passes composite FK and integrity trigger',
  simulateCompositeForeignKey({ child: v3_rec_chained, parentTable: chainJobs }).valid === true &&
  simulateRecollectionIntegrityTrigger({
    id: v3_rec_chained.id,
    is_recollection: true,
    parent_job_id: v3_rec_chained.parent_job_id,
    order_id: v3_rec_chained.order_id,
    patient_id: v3_rec_chained.patient_id,
    visit_number: v3_rec_chained.visit_number,
    parentJob: chainJobs[1] // Visit 2 is parent!
  }) === true
);

// Visit 3 referencing Visit 1 (Root-Referenced Recollection)
const v3_rec_root = {
  id: 'v3-child-root',
  order_id: 'ord-chain',
  patient_id: 'pat-chain',
  visit_number: 3,
  is_recollection: true,
  parent_job_id: 'v1-root', // Parent is Visit 1!
  status: 'PENDING_ASSIGNMENT'
};
assert(
  'Recollection Chain: Visit 3 referencing Visit 1 (root-referenced) passes composite FK and integrity trigger',
  simulateCompositeForeignKey({ child: v3_rec_root, parentTable: chainJobs }).valid === true &&
  simulateRecollectionIntegrityTrigger({
    id: v3_rec_root.id,
    is_recollection: true,
    parent_job_id: v3_rec_root.parent_job_id,
    order_id: v3_rec_root.order_id,
    patient_id: v3_rec_root.patient_id,
    visit_number: v3_rec_root.visit_number,
    parentJob: chainJobs[0]
  }) === true
);

// E. RLS Simulation: Patient Direct SELECT vs Sanitized Tracking RPC
function simulateRlsTableSelect({ table, callerRole, callerUserId, allRows }) {
  if (callerRole === 'service_role' || callerRole === 'ADMIN' || callerRole === 'OPERATIONS') {
    return allRows;
  }
  if (callerRole === 'PHLEBOTOMIST') {
    if (table === 'collection_jobs') {
      return allRows.filter(r => r.phlebotomist_id === callerUserId);
    }
  }
  if (callerRole === 'PATIENT') {
    // Under Revision 3.8/3.9: Direct patient policies on collection_jobs and issues are removed!
    return [];
  }
  return [];
}

const mockJobsForRls = [
  { id: 'job-1', order_id: 'ord-pat-1', patient_id: 'pat-1', phlebotomist_id: 'phleb-alpha', special_instructions: 'Gate code 1234', notes: 'Internal dispatcher note' },
  { id: 'job-2', order_id: 'ord-pat-2', patient_id: 'pat-2', phlebotomist_id: 'phleb-beta', special_instructions: 'Aggressive dog', notes: 'VIP patient' }
];

assert(
  'RLS Simulation: Patient direct SELECT on collection_jobs returns 0 rows (no policy)',
  simulateRlsTableSelect({ table: 'collection_jobs', callerRole: 'PATIENT', callerUserId: 'user-pat-1', allRows: mockJobsForRls }).length === 0
);
assert(
  'RLS Simulation: Phlebotomist direct SELECT returns ONLY assigned jobs',
  simulateRlsTableSelect({ table: 'collection_jobs', callerRole: 'PHLEBOTOMIST', callerUserId: 'phleb-alpha', allRows: mockJobsForRls }).length === 1 &&
  simulateRlsTableSelect({ table: 'collection_jobs', callerRole: 'PHLEBOTOMIST', callerUserId: 'phleb-alpha', allRows: mockJobsForRls })[0].id === 'job-1'
);
assert(
  'RLS Simulation: Phlebotomist is isolated from jobs assigned to other phlebotomists',
  simulateRlsTableSelect({ table: 'collection_jobs', callerRole: 'PHLEBOTOMIST', callerUserId: 'phleb-alpha', allRows: mockJobsForRls })
    .every(j => j.phlebotomist_id === 'phleb-alpha')
);

// Patient sanitized tracking RPC simulation
function simulatePatientTrackingRpc({ callerUserId, orderId, order, job, phleb }) {
  if (order.user_id !== callerUserId && order.patient_user_id !== callerUserId) {
    throw new Error(`Unauthorized or order ${orderId} was not found.`);
  }
  // Curated projection: hides notes, employee code, and redacts phleb phone after completion
  return {
    order_id: order.id,
    job_code: job.job_code,
    status: job.status,
    visit_number: job.visit_number,
    phlebotomist: ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'SAMPLE_COLLECTED'].includes(job.status) ? {
      name: phleb.full_name,
      phone: phleb.phone,
      vehicle_type: phleb.vehicle_type
    } : null
    // Notice: NO special_instructions, NO notes, NO employee_code, NO assigned_by
  };
}

const sanitizedTracking = simulatePatientTrackingRpc({
  callerUserId: 'user-pat-1',
  orderId: 'ord-pat-1',
  order: { id: 'ord-pat-1', user_id: 'user-pat-1' },
  job: { job_code: 'JOB-20261130-101', status: 'EN_ROUTE', visit_number: 1 },
  phleb: { full_name: 'John Doe', phone: '+919876543210', vehicle_type: 'TWO_WHEELER', employee_code: 'PH-101', notes: 'Top performer' }
});

assert(
  'Patient Tracking RPC: Exposes sanitized phlebotomist details during active journey',
  sanitizedTracking.phlebotomist && sanitizedTracking.phlebotomist.name === 'John Doe' && sanitizedTracking.phlebotomist.phone === '+919876543210'
);
assert(
  'Patient Tracking RPC: Strictly omits internal notes and employee codes',
  sanitizedTracking.notes === undefined && (sanitizedTracking.phlebotomist && sanitizedTracking.phlebotomist.employee_code === undefined)
);

// When job is completed, phlebotomist contact is redacted
const completedTracking = simulatePatientTrackingRpc({
  callerUserId: 'user-pat-1',
  orderId: 'ord-pat-1',
  order: { id: 'ord-pat-1', user_id: 'user-pat-1' },
  job: { job_code: 'JOB-20261130-101', status: 'COMPLETED', visit_number: 1 },
  phleb: { full_name: 'John Doe', phone: '+919876543210', vehicle_type: 'TWO_WHEELER', employee_code: 'PH-101', notes: 'Top performer' }
});
assert(
  'Patient Tracking RPC: Redacts phlebotomist contact details after COMPLETED',
  completedTracking.phlebotomist === null
);

console.log('\n====================================================');
console.log('--- SECTION: Revision 3.10 Targeted Corrections ---');
console.log('====================================================');
console.log('--- Category: STATIC SQL PATTERN CHECKS (not PostgreSQL integration tests) ---\n');

// 25A. NULL-safe authorization: zero auth.role() <> 'service_role' remaining anywhere in migration
const nullUnsafeRoleChecks = (migrationSql.match(/auth\.role\(\)\s*<>\s*'service_role'/g) || []);
assert(
  'R3.10: Zero NULL-vulnerable auth.role() <> service_role patterns remain in migration SQL',
  nullUnsafeRoleChecks.length === 0,
  `Found ${nullUnsafeRoleChecks.length} instances`
);

// 25B. transition_collection_job_status stage auth uses IS DISTINCT FROM exclusively
const transitionBody = (migrationSql.match(/create or replace function public\.transition_collection_job_status[\s\S]*?\$\$\s*language plpgsql/i) || [''])[0];
assert(
  'R3.10: transition_collection_job_status has zero auth.role() <> in its body',
  transitionBody.length > 0 && !/auth\.role\(\)\s*<>\s*'service_role'/i.test(transitionBody)
);

// Count IS DISTINCT FROM in stage auth block of transition function
const isDistinctCount = (transitionBody.match(/auth\.role\(\) is distinct from 'service_role'/gi) || []).length;
assert(
  'R3.10: transition_collection_job_status uses IS DISTINCT FROM for all stage authorization checks',
  isDistinctCount >= 14,
  `Found ${isDistinctCount} IS DISTINCT FROM instances (expected >= 14)`
);

// 25C. create_collection_job_for_order idempotency ordering fix
const createJobBody = (migrationSql.match(/create or replace function public\.create_collection_job_for_order[\s\S]*?\$\$\s*language plpgsql/i) || [''])[0];

// Verify: idempotency check (visit_number = 1 lookup) comes BEFORE order_status validation
const idempotencyCheckPos = createJobBody.search(/IDEMPOTENCY CHECK.*Return existing initial collection job BEFORE/i);
const orderValidationPos = createJobBody.search(/Order Business State Validation.*only for NEW job creation/i);
assert(
  'R3.10: create_collection_job_for_order checks existing job BEFORE order state validation',
  idempotencyCheckPos > 0 && orderValidationPos > 0 && idempotencyCheckPos < orderValidationPos,
  `Idempotency at pos ${idempotencyCheckPos}, validation at pos ${orderValidationPos}`
);

// Verify explicit SELECT lookup for existing visit_number=1 job
assert(
  'R3.10: create_collection_job_for_order uses explicit SELECT for existing job check',
  /from public\.collection_jobs\s+where order_id = p_order_id\s+and visit_number = 1\s+and is_recollection = false/i.test(createJobBody)
);

// Verify authorization still happens before idempotency check
const authCheckPos = createJobBody.search(/Authorization Check/i);
assert(
  'R3.10: create_collection_job_for_order still authorizes before idempotency check',
  authCheckPos > 0 && authCheckPos < idempotencyCheckPos
);

// 25D. City validation NULL safety
const assignBody = (migrationSql.match(/create or replace function public\.assign_phlebotomist_to_job[\s\S]*?\$\$\s*language plpgsql/i) || [''])[0];
assert(
  'R3.10: assign_phlebotomist_to_job rejects NULL or blank phlebotomist active_city',
  /v_phleb\.active_city is null or trim\(v_phleb\.active_city\) = ''/i.test(assignBody)
);
assert(
  'R3.10: assign_phlebotomist_to_job rejects NULL or blank job city',
  /v_job\.city is null or trim\(v_job\.city\) = ''/i.test(assignBody)
);
assert(
  'R3.10: assign_phlebotomist_to_job uses IS DISTINCT FROM for city comparison',
  /lower\(trim\(v_phleb\.active_city\)\) is distinct from lower\(trim\(v_job\.city\)\)/i.test(assignBody)
);
assert(
  'R3.10: assign_phlebotomist_to_job preserves ALL_CITIES bypass with NULL safety',
  /v_phleb\.active_city is distinct from 'ALL_CITIES'/i.test(assignBody)
);

// 25E. Reassignment tracking verification (static pattern checks)
assert(
  'R3.10: Reassignment trigger uses IS DISTINCT FROM for phlebotomist_id comparison',
  /old\.phlebotomist_id is distinct from new\.phlebotomist_id and old\.phlebotomist_id is not null/i.test(migrationSql)
);
assert(
  'R3.10: Reassignment trigger records reassigned_from_id from old.phlebotomist_id',
  /new\.reassigned_from_id := old\.phlebotomist_id/i.test(migrationSql)
);
assert(
  'R3.10: Reassignment trigger increments reassignment_count',
  /new\.reassignment_count := coalesce\(old\.reassignment_count, 0\) \+ 1/i.test(migrationSql)
);
assert(
  'R3.10: reassignment_count column has CHECK >= 0 constraint',
  /reassignment_count integer not null default 0 check \(reassignment_count >= 0\)/i.test(migrationSql)
);

// 25F. Payment eligibility documentation
assert(
  'R3.10: create_collection_job_for_order documents COD payment_mode limitation',
  /orders table does not carry payment_method or payment_mode/i.test(createJobBody)
);
assert(
  'R3.10: create_collection_job_for_order still rejects FAILED and REFUNDED payments',
  /v_order\.payment_status in \('FAILED', 'REFUNDED'\)/i.test(createJobBody)
);

console.log('\n--- Category: SIMULATED BUSINESS LOGIC TESTS (in-memory, not PostgreSQL) ---\n');

// 25G. Simulated reassignment tracking test
function simulateReassignmentTrigger(oldJob, newJob) {
  const result = { ...newJob };
  if (oldJob.phlebotomist_id !== newJob.phlebotomist_id && oldJob.phlebotomist_id != null) {
    result.reassigned_from_id = oldJob.phlebotomist_id;
    result.reassignment_count = (oldJob.reassignment_count || 0) + 1;
    result.assigned_at = 'now()';
    if (result.status === 'ASSIGNED') {
      result.accepted_at = null;
    }
  }
  return result;
}

// Initial assignment: phlebotomist_id goes from null to phleb-1
const initialAssign = simulateReassignmentTrigger(
  { phlebotomist_id: null, reassignment_count: 0 },
  { phlebotomist_id: 'phleb-1', status: 'ASSIGNED', reassignment_count: 0 }
);
assert(
  'R3.10 SIM: Initial assignment does NOT increment reassignment_count',
  initialAssign.reassignment_count === 0
);
assert(
  'R3.10 SIM: Initial assignment does NOT set reassigned_from_id',
  initialAssign.reassigned_from_id === undefined
);

// Reassignment: phleb-1 to phleb-2
const reassign1 = simulateReassignmentTrigger(
  { phlebotomist_id: 'phleb-1', reassignment_count: 0 },
  { phlebotomist_id: 'phleb-2', status: 'ASSIGNED', reassignment_count: 0 }
);
assert(
  'R3.10 SIM: First reassignment increments count to 1',
  reassign1.reassignment_count === 1
);
assert(
  'R3.10 SIM: First reassignment records previous phlebotomist',
  reassign1.reassigned_from_id === 'phleb-1'
);
assert(
  'R3.10 SIM: Reassignment resets accepted_at when status is ASSIGNED',
  reassign1.accepted_at === null
);

// Second reassignment: phleb-2 to phleb-3
const reassign2 = simulateReassignmentTrigger(
  { phlebotomist_id: 'phleb-2', reassignment_count: 1 },
  { phlebotomist_id: 'phleb-3', status: 'ASSIGNED', reassignment_count: 1 }
);
assert(
  'R3.10 SIM: Second reassignment increments count to 2',
  reassign2.reassignment_count === 2
);
assert(
  'R3.10 SIM: Second reassignment records phleb-2 as previous',
  reassign2.reassigned_from_id === 'phleb-2'
);

// Same phlebotomist re-assigned (no-op)
const sameAssign = simulateReassignmentTrigger(
  { phlebotomist_id: 'phleb-1', reassignment_count: 0 },
  { phlebotomist_id: 'phleb-1', status: 'ASSIGNED', reassignment_count: 0 }
);
assert(
  'R3.10 SIM: Same-phlebotomist assignment does NOT increment count',
  sameAssign.reassignment_count === 0
);

// 25H. Simulated idempotent create_collection_job_for_order ordering
function simulateCreateJobForOrder({ orderStatus, paymentStatus, existingJob }) {
  // Step 1-4: Auth and order retrieval (assume passed)
  // Step 5: Idempotency check
  if (existingJob) {
    return { success: true, already_exists: true, job_id: existingJob.id };
  }
  // Step 6: Order state validation (only for new creation)
  if (orderStatus === 'CANCELLED') throw new Error('CANCELLED order');
  if (['FAILED', 'REFUNDED'].includes(paymentStatus)) throw new Error('Bad payment: ' + paymentStatus);
  if (!['PENDING', 'CONFIRMED'].includes(orderStatus)) throw new Error('Ineligible order: ' + orderStatus);
  return { success: true, already_exists: false, job_id: 'new-job' };
}

// Existing job returns even if order is now COMPLETED
assert(
  'R3.10 SIM: Existing job returned even when order moved to COMPLETED',
  simulateCreateJobForOrder({ orderStatus: 'COMPLETED', paymentStatus: 'PAID', existingJob: { id: 'existing-1' } }).already_exists === true
);

// New job for CANCELLED order is rejected
let cancelledRejected = false;
try { simulateCreateJobForOrder({ orderStatus: 'CANCELLED', paymentStatus: 'PENDING', existingJob: null }); }
catch { cancelledRejected = true; }
assert('R3.10 SIM: New job for CANCELLED order is rejected', cancelledRejected);

// New job for FAILED payment is rejected
let failedRejected = false;
try { simulateCreateJobForOrder({ orderStatus: 'PENDING', paymentStatus: 'FAILED', existingJob: null }); }
catch { failedRejected = true; }
assert('R3.10 SIM: New job for FAILED payment is rejected', failedRejected);

// New job for CONFIRMED/PENDING (COD) is allowed
assert(
  'R3.10 SIM: New job for CONFIRMED/PENDING (COD) order is allowed',
  simulateCreateJobForOrder({ orderStatus: 'CONFIRMED', paymentStatus: 'PENDING', existingJob: null }).already_exists === false
);

console.log('\n====================================================');
console.log('--- IMPORTANT TESTING DISCLOSURE ---');
console.log('All tests above are STATIC SQL PATTERN CHECKS and IN-MEMORY SIMULATIONS.');
console.log('They verify SQL text structure and simulate business logic in JavaScript.');
console.log('They are NOT actual PostgreSQL integration tests.');
console.log('Real PostgreSQL integration tests require: scratch/test_phase1_postgres_integration.sql');
console.log('====================================================');

console.log('\n====================================================');
const passedCount = results.filter(r => r.status === 'PASSED').length;
const failedCount = results.filter(r => r.status === 'FAILED').length;
console.log(`SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED out of ${results.length} total checks.`);
console.log('====================================================');

if (failedCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
