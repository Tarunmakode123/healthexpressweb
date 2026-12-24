import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getFcmAccessToken(serviceAccount: {
  client_email: string;
  private_key: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  const signingInput = `${header}.${claimSet}`;
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(serviceAccount.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || "Failed to obtain FCM access token.");
  }
  return tokenJson.access_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const rawServiceAccount = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (!rawServiceAccount) {
    return new Response(
      JSON.stringify({ success: true, skipped: true, reason: "FIREBASE_SERVICE_ACCOUNT_JSON not configured." }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  let serviceAccount: { project_id: string; client_email: string; private_key: string };
  try {
    serviceAccount = JSON.parse(rawServiceAccount);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid FIREBASE_SERVICE_ACCOUNT_JSON." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET") || "";
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Require either a valid server webhook secret OR an authenticated Admin JWT
  const providedSecret = req.headers.get("x-webhook-secret") || "";
  const hasValidWebhookSecret = Boolean(webhookSecret) && providedSecret === webhookSecret;

  if (!hasValidWebhookSecret) {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return new Response(JSON.stringify({ error: "Authentication required." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const caller = userData?.user;
    if (userErr || !caller) {
      return new Response(JSON.stringify({ error: "Invalid or expired session." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let isAdmin = caller.app_metadata?.role === "admin";
    if (!isAdmin && anonKey) {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: rpcAdmin } = await userClient.rpc("check_is_admin");
      if (rpcAdmin === true) isAdmin = true;
    }
    if (!isAdmin) {
      const { data: patientRow } = await supabase
        .from("patients")
        .select("is_admin")
        .eq("user_id", caller.id)
        .maybeSingle();
      if (patientRow?.is_admin === true) isAdmin = true;
    }
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Admin privileges required." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON payload." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Support both Supabase DB Webhook payloads (body.record) and direct calls
  const record = (body.record as Record<string, unknown>) || body;
  const userId = record.user_id ? String(record.user_id) : null;
  const isBroadcast = Boolean(record.is_broadcast) || !userId;
  const dryRun = Boolean(body.dry_run);
  const title = String(record.title || "Health Express Update");
  const messageBody = String(record.message || record.body || "Tap to view details.");
  const linkTab = String(record.link_tab || "notifications");

  let tokenQuery = supabase
    .from("device_push_tokens")
    .select("id, token, platform")
    .eq("is_active", true);

  if (!isBroadcast && userId) {
    tokenQuery = tokenQuery.eq("user_id", userId);
  } else {
    tokenQuery = tokenQuery.limit(500);
  }

  const { data: tokens, error: tokenErr } = await tokenQuery;
  if (tokenErr) {
    console.error("Failed to query device_push_tokens:", tokenErr.message);
    return new Response(JSON.stringify({ error: tokenErr.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  console.log("Push dispatch:", {
    isBroadcast,
    userId,
    dryRun,
    tokenCount: tokens?.length || 0,
  });

  if (!tokens || tokens.length === 0) {
    return new Response(
      JSON.stringify({ success: true, sent: 0, tokenCount: 0, reason: "No active device push tokens." }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const accessToken = await getFcmAccessToken(serviceAccount);
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;

  let sentCount = 0;
  const invalidTokenIds: string[] = [];
  const fcmErrors: Array<{ tokenId: string; platform: string; status: number; errorCode: string; message: string }> = [];

  for (const row of tokens) {
    const res = await fetch(fcmUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        validate_only: dryRun,
        message: {
          token: row.token,
          notification: {
            title,
            body: messageBody,
          },
          data: {
            link_tab: linkTab,
            url: `/dashboard?tab=${encodeURIComponent(linkTab)}`,
          },
          android: {
            priority: "HIGH",
            notification: {
              sound: "default",
            },
          },
          webpush: {
            notification: {
              title,
              body: messageBody,
              icon: "https://healthexpress.care/logo.png",
              badge: "https://healthexpress.care/logo.png",
            },
            fcm_options: {
              link: `https://healthexpress.care/dashboard?tab=${encodeURIComponent(linkTab)}`,
            },
          },
        },
      }),
    });

    if (res.ok) {
      sentCount += 1;
      console.log("FCM push delivered:", row.platform, row.id, dryRun ? "(dry_run)" : "");
    } else {
      const errBody = await res.json().catch(() => ({}));
      const errCode = errBody?.error?.details?.[0]?.errorCode || errBody?.error?.status || "";
      const errMsg = errBody?.error?.message || "Unknown FCM error";
      console.error("FCM send failed for token", row.id, res.status, errCode, JSON.stringify(errBody));
      fcmErrors.push({
        tokenId: row.id,
        platform: row.platform,
        status: res.status,
        errorCode: errCode,
        message: errMsg,
      });
      if (errCode === "UNREGISTERED" || errCode === "NOT_FOUND") {
        invalidTokenIds.push(row.id);
      }
    }
  }

  if (invalidTokenIds.length > 0 && !dryRun) {
    await supabase
      .from("device_push_tokens")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .in("id", invalidTokenIds);
  }

  return new Response(
    JSON.stringify({
      success: fcmErrors.length === 0 || sentCount > 0,
      dryRun,
      tokenCount: tokens.length,
      sent: sentCount,
      deactivated: invalidTokenIds.length,
      errors: fcmErrors.slice(0, 10),
    }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
