import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizePhone(rawPhone: unknown): { valid: boolean; e164?: string; error?: string } {
  const cleaned = String(rawPhone || "").trim().replace(/[\s\-()]/g, "");
  if (!cleaned) return { valid: false, error: "Phone number is required." };
  if (/^\+[1-9][0-9]{7,14}$/.test(cleaned)) {
    return { valid: true, e164: cleaned };
  }
  const digits = cleaned.replace(/\D/g, "");
  if (/^[6-9][0-9]{9}$/.test(digits)) {
    return { valid: true, e164: `+91${digits}` };
  }
  if (/^91[6-9][0-9]{9}$/.test(digits)) {
    return { valid: true, e164: `+${digits}` };
  }
  return { valid: false, error: "Enter a valid 10-digit Indian or E.164 phone number." };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server Supabase credentials not configured." }, 500);
  }

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
  const caller = userData?.user;
  if (userErr || !caller) {
    return jsonResponse({ error: "Invalid or expired session." }, 401);
  }

  // Verify admin privileges via check_is_admin() RPC or patients.is_admin / metadata
  let isAdmin =
    caller.app_metadata?.role === "admin" || caller.user_metadata?.role === "admin";

  if (!isAdmin && anonKey) {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: rpcAdmin } = await userClient.rpc("check_is_admin");
    if (rpcAdmin === true) isAdmin = true;
  }

  if (!isAdmin) {
    const { data: patientRow } = await adminClient
      .from("patients")
      .select("is_admin")
      .eq("user_id", caller.id)
      .maybeSingle();
    if (patientRow?.is_admin === true) isAdmin = true;
  }

  if (!isAdmin) {
    return jsonResponse({ error: "Admin privileges required." }, 403);
  }

  const body = await req.json().catch(() => ({}));
  const trimmedName = String(body.fullName || "").trim();
  const trimmedEmail = String(body.email || "").trim().toLowerCase();
  const trimmedCity = String(body.activeCity || "Bengaluru").trim() || "Bengaluru";

  if (trimmedName.length < 2) {
    return jsonResponse({ error: "Full name must be at least 2 characters." }, 400);
  }
  if (!trimmedEmail || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/i.test(trimmedEmail)) {
    return jsonResponse({ error: "Valid email address is required." }, 400);
  }

  const phoneCheck = normalizePhone(body.phone);
  if (!phoneCheck.valid || !phoneCheck.e164) {
    return jsonResponse({ error: phoneCheck.error || "Valid phone number is required." }, 400);
  }
  const normalizedPhone = phoneCheck.e164;
  const phoneDigits = normalizedPhone.replace(/^\+/, "");

  let finalCode = String(body.employeeCode || "").trim().toUpperCase();
  if (!finalCode) {
    finalCode = `PH-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  }
  if (!/^PH-[A-Z0-9]{3,10}$/.test(finalCode)) {
    return jsonResponse(
      { error: "Employee code must match PH-XXX format (3-10 alphanumeric characters)." },
      400
    );
  }

  try {
    // 1. O(1) duplicate check on phlebotomists table first
    const { data: existingPhleb } = await adminClient
      .from("phlebotomists")
      .select("id, employee_code")
      .or(`phone.eq.${normalizedPhone},email.eq.${trimmedEmail}`)
      .limit(1)
      .maybeSingle();

    if (existingPhleb) {
      return jsonResponse(
        { error: `This user is already registered as a phlebotomist (${existingPhleb.employee_code}).` },
        409
      );
    }

    // 2. Try creating auth user directly (O(1) for new users)
    let targetUserId: string | null = null;
    const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
      phone: normalizedPhone,
      email: trimmedEmail,
      phone_confirm: true,
      email_confirm: true,
      user_metadata: {
        full_name: trimmedName,
        role: "phlebotomist",
      },
    });

    if (createdAuth?.user?.id) {
      targetUserId = createdAuth.user.id;
    } else {
      // 3. Fallback if user already exists in auth.users: check indexed patients table first
      const { data: patientMatch } = await adminClient
        .from("patients")
        .select("user_id")
        .not("user_id", "is", null)
        .or(`phone_e164.eq.${normalizedPhone},phone.eq.${normalizedPhone},email.eq.${trimmedEmail}`)
        .limit(1)
        .maybeSingle();

      if (patientMatch?.user_id) {
        targetUserId = patientMatch.user_id;
      } else {
        // 4. Paginated scan fallback across all auth.users pages
        for (let page = 1; page <= 100; page += 1) {
          const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
            page,
            perPage: 1000,
          });
          if (listErr) {
            return jsonResponse({ error: listErr.message }, 500);
          }
          const users = listData?.users || [];
          const match = users.find((u) => {
            const uPhone = (u.phone || "").replace(/^\+/, "");
            const uEmail = (u.email || "").toLowerCase();
            return (uPhone && uPhone === phoneDigits) || (uEmail && uEmail === trimmedEmail);
          });
          if (match?.id) {
            targetUserId = match.id;
            break;
          }
          if (users.length < 1000) break;
        }
      }

      if (!targetUserId) {
        return jsonResponse(
          { error: createAuthErr?.message || "Could not create or locate phlebotomist auth account." },
          400
        );
      }
    }

    const { data: existingProfile } = await adminClient
      .from("phlebotomists")
      .select("id, employee_code")
      .eq("user_id", targetUserId)
      .maybeSingle();

    if (existingProfile) {
      return jsonResponse(
        { error: `This user is already registered as a phlebotomist (${existingProfile.employee_code}).` },
        409
      );
    }

    const { data: inserted, error: insertErr } = await adminClient
      .from("phlebotomists")
      .insert([
        {
          user_id: targetUserId,
          employee_code: finalCode,
          full_name: trimmedName,
          phone: normalizedPhone,
          email: trimmedEmail,
          vehicle_type: body.vehicleType || "TWO_WHEELER",
          vehicle_number: body.vehicleNumber ? String(body.vehicleNumber).trim().toUpperCase() : null,
          is_active: true,
          availability_status: "OFF_DUTY",
          max_active_jobs: Math.min(20, Math.max(1, Number(body.maxActiveJobs) || 5)),
          active_city: trimmedCity,
          notes: body.notes ? String(body.notes).trim() : null,
        },
      ])
      .select("*")
      .single();

    if (insertErr) {
      return jsonResponse({ error: insertErr.message }, 400);
    }

    return jsonResponse({ success: true, phlebotomist: inserted }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error creating phlebotomist.";
    return jsonResponse({ error: message }, 500);
  }
});
