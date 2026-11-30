import { createClient } from '@supabase/supabase-js';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const supabaseUrl = required('SUPABASE_URL');
const serviceRoleKey = required('SUPABASE_SERVICE_ROLE_KEY');
const reviewerEmail = required('RAZORPAY_REVIEWER_EMAIL');
const reviewerLoginPassword = required('RAZORPAY_REVIEWER_PASSWORD');
const reviewerAuthPassword = required('RAZORPAY_REVIEWER_AUTH_PASSWORD');
const reviewerPhone = required('RAZORPAY_REVIEWER_PHONE');

if (reviewerEmail !== reviewerEmail.trim() || reviewerEmail !== reviewerEmail.toLowerCase()) {
  throw new Error('RAZORPAY_REVIEWER_EMAIL must be a lowercase email with no surrounding whitespace.');
}
if (reviewerEmail === 'admin@healthexpress.in') {
  throw new Error('The reviewer account must not use the administrator email.');
}
if (reviewerAuthPassword === reviewerLoginPassword) {
  throw new Error('The Supabase Auth password must be different from the reviewer login password.');
}
if (!/^\+[1-9]\d{7,14}$/.test(reviewerPhone)) {
  throw new Error('RAZORPAY_REVIEWER_PHONE must be an E.164 formatted number.');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const privilegedRoles = new Set([
  'admin',
  'operations',
  'dispatcher',
  'ops_manager',
  'phlebotomist',
  'lab_staff',
  'lab_technician',
  'pathologist',
  'laboratory'
]);

function hasPrivilegedRole(appMetadata = {}) {
  return appMetadata.is_admin === true ||
    privilegedRoles.has(String(appMetadata.role || '').toLowerCase()) ||
    privilegedRoles.has(String(appMetadata.staff_role || '').toLowerCase());
}

async function findUserByEmail(email) {
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error('Could not inspect Supabase Auth users.');
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
}

async function requireNoStaffProfile(table, userId) {
  const { data, error } = await supabase
    .from(table)
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(`Could not verify the reviewer ${table} access boundary.`);
  if (data) throw new Error('An existing staff account cannot be converted into a reviewer account.');
}

async function main() {
  let user = await findUserByEmail(reviewerEmail);

  const { data: phoneProfile, error: phoneError } = await supabase
    .from('patients')
    .select('id, user_id')
    .eq('phone_e164', reviewerPhone)
    .maybeSingle();
  if (phoneError) throw new Error('Could not verify the reviewer test phone profile.');
  if (phoneProfile && phoneProfile.user_id !== user?.id) {
    throw new Error('RAZORPAY_REVIEWER_PHONE is already associated with another account.');
  }

  if (user && hasPrivilegedRole(user.app_metadata)) {
    throw new Error('An existing privileged account cannot be converted into a reviewer account.');
  }

  if (user) {
    const { data: patient, error } = await supabase
      .from('patients')
      .select('id, is_admin, phone_e164')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw new Error('Could not verify the reviewer customer profile.');
    if (patient?.is_admin) throw new Error('An administrator account cannot be converted into a reviewer account.');

    await requireNoStaffProfile('phlebotomists', user.id);
    await requireNoStaffProfile('lab_staff', user.id);
    if (patient && patient.phone_e164 !== reviewerPhone) {
      throw new Error('The existing customer profile does not match RAZORPAY_REVIEWER_PHONE.');
    }

    const { data, error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
      password: reviewerAuthPassword,
      email_confirm: true,
      app_metadata: {
        ...user.app_metadata,
        is_reviewer: true,
        role: 'authenticated',
        staff_role: null
      },
      user_metadata: {
        ...user.user_metadata,
        full_name: 'Razorpay Compliance Reviewer'
      }
    });
    if (updateError) throw new Error('Could not configure the reviewer Supabase Auth user.');
    user = data.user;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email: reviewerEmail,
      password: reviewerAuthPassword,
      email_confirm: true,
      app_metadata: {
        is_reviewer: true,
        role: 'authenticated',
        staff_role: null
      },
      user_metadata: { full_name: 'Razorpay Compliance Reviewer' }
    });
    if (error) throw new Error('Could not create the reviewer Supabase Auth user.');
    user = data.user;
  }

  const { data: patient, error: patientError } = await supabase
    .from('patients')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (patientError) throw new Error('Could not verify the reviewer customer profile.');

  if (!patient) {
    const { error } = await supabase.from('patients').insert({
      user_id: user.id,
      full_name: 'Razorpay Compliance Reviewer',
      email: reviewerEmail,
      phone_e164: reviewerPhone,
      city: 'Bengaluru',
      is_verified: false,
      is_admin: false
    });
    if (error) throw new Error('Could not create the reviewer test patient profile.');
  }

  console.info('Reviewer customer account and test patient profile are ready.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
