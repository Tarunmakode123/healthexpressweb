import { createClient } from '@supabase/supabase-js';
import {
  applyPaymentCors,
  createServiceRoleClient,
  getAuthenticatedUser,
  getServerEnv,
} from '../src/server/payment-utils.js';
import { validateAndNormalizeInternationalPhone } from '../src/utils/phone.js';

function getAnonAuthClient(authHeader) {
  const url = getServerEnv('SUPABASE_URL') || getServerEnv('VITE_SUPABASE_URL');
  const anonKey = getServerEnv('SUPABASE_ANON_KEY') || getServerEnv('VITE_SUPABASE_ANON_KEY');
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default async function handler(req, res) {
  applyPaymentCors(req, res);
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let supabase;
  try {
    supabase = createServiceRoleClient();
  } catch (err) {
    console.error('Admin phlebotomist client error:', err.message);
    return res.status(500).json({ error: 'Server configuration error.' });
  }

  const user = await getAuthenticatedUser(req, supabase);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  // Verify admin privileges using caller's JWT via check_is_admin() + patients fallback
  let isAdmin = false;
  const authHeader = req.headers.authorization || '';
  const userClient = getAnonAuthClient(authHeader);
  if (userClient) {
    const { data: rpcAdmin } = await userClient.rpc('check_is_admin');
    if (rpcAdmin === true) isAdmin = true;
  }
  if (!isAdmin) {
    const { data: patientRow } = await supabase
      .from('patients')
      .select('is_admin')
      .eq('user_id', user.id)
      .maybeSingle();
    if (patientRow?.is_admin === true) isAdmin = true;
  }
  if (!isAdmin) {
    return res.status(403).json({ error: 'Admin privileges required.' });
  }

  const {
    fullName,
    phone,
    email,
    employeeCode,
    activeCity = 'Bengaluru',
    vehicleType = 'TWO_WHEELER',
    vehicleNumber = null,
    maxActiveJobs = 5,
    notes = null,
  } = req.body || {};

  const trimmedName = String(fullName || '').trim();
  const trimmedEmail = String(email || '').trim().toLowerCase();
  const trimmedCity = String(activeCity || 'Bengaluru').trim();

  if (trimmedName.length < 2) {
    return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
  }
  if (!trimmedEmail || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/i.test(trimmedEmail)) {
    return res.status(400).json({ error: 'Valid email address is required.' });
  }

  const phoneCheck = validateAndNormalizeInternationalPhone(phone);
  if (!phoneCheck.valid || !phoneCheck.phone_e164) {
    return res.status(400).json({ error: phoneCheck.error || 'Valid phone number is required.' });
  }
  const normalizedPhone = phoneCheck.phone_e164;
  const phoneDigits = normalizedPhone.replace(/^\+/, '');

  let finalCode = String(employeeCode || '').trim().toUpperCase();
  if (!finalCode) {
    const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    finalCode = `PH-${suffix}`;
  }
  if (!/^PH-[A-Z0-9]{3,10}$/.test(finalCode)) {
    return res.status(400).json({
      error: 'Employee code must match PH-XXX format (3-10 alphanumeric characters after PH-).',
    });
  }

  try {
    // Locate existing auth user by phone or email, or create a new one
    let targetUserId = null;
    const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listErr) {
      return res.status(500).json({ error: listErr.message });
    }

    const existingAuthUser = (listData?.users || []).find((u) => {
      const uPhone = (u.phone || '').replace(/^\+/, '');
      const uEmail = (u.email || '').toLowerCase();
      return (uPhone && uPhone === phoneDigits) || (uEmail && uEmail === trimmedEmail);
    });

    if (existingAuthUser) {
      targetUserId = existingAuthUser.id;
    } else {
      const { data: createdAuth, error: createAuthErr } = await supabase.auth.admin.createUser({
        phone: normalizedPhone,
        email: trimmedEmail,
        phone_confirm: true,
        email_confirm: true,
        user_metadata: {
          full_name: trimmedName,
          role: 'phlebotomist',
        },
      });
      if (createAuthErr || !createdAuth?.user?.id) {
        return res.status(400).json({
          error: createAuthErr?.message || 'Could not create phlebotomist auth account.',
        });
      }
      targetUserId = createdAuth.user.id;
    }

    const { data: existingProfile } = await supabase
      .from('phlebotomists')
      .select('id, employee_code')
      .eq('user_id', targetUserId)
      .maybeSingle();

    if (existingProfile) {
      return res.status(409).json({
        error: `This user is already registered as a phlebotomist (${existingProfile.employee_code}).`,
      });
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('phlebotomists')
      .insert([
        {
          user_id: targetUserId,
          employee_code: finalCode,
          full_name: trimmedName,
          phone: normalizedPhone,
          email: trimmedEmail,
          vehicle_type: vehicleType || 'TWO_WHEELER',
          vehicle_number: vehicleNumber ? String(vehicleNumber).trim().toUpperCase() : null,
          is_active: true,
          availability_status: 'OFF_DUTY',
          max_active_jobs: Math.min(20, Math.max(1, Number(maxActiveJobs) || 5)),
          active_city: trimmedCity || 'Bengaluru',
          notes: notes ? String(notes).trim() : null,
        },
      ])
      .select('*')
      .single();

    if (insertErr) {
      return res.status(400).json({ error: insertErr.message });
    }

    return res.status(200).json({ success: true, phlebotomist: inserted });
  } catch (err) {
    console.error('admin-create-phlebotomist exception:', err);
    return res.status(500).json({ error: err.message || 'Unexpected error creating phlebotomist.' });
  }
}
