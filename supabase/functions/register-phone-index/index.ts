/**
 * Supabase Edge Function: register-phone-index (Deno runtime)
 *
 * Syncs an authenticated Firebase user's Mali (+223) phone number into the private
 * `public.registered_phones` table so `send-whatsapp-otp`, `send-sms-otp`, and
 * `verify-sms-otp` can verify that a phone number is registered without exposing
 * user PII to unauthenticated callers.
 *
 * Auth:
 *   Verifies the Firebase ID token cryptographically using Google's public JWKS
 *   (no Firebase Admin SDK or service account key required — works on Spark plan).
 *
 * Required Supabase Edge Function Secrets:
 *   - FIREBASE_PROJECT_ID        -> Your Firebase project ID (e.g. "impressive-way-bjlsj")
 *   - SUPABASE_URL               -> Provided automatically by Supabase runtime
 *   - SUPABASE_SERVICE_ROLE_KEY  -> Provided automatically by Supabase runtime
 *
 * Optional Secrets:
 *   - OTP_PEPPER                 -> MUST match the value used by send/verify OTP functions
 *   - ALLOWED_ORIGIN             -> Production frontend origin for strict CORS
 */

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface JwkKey extends JsonWebKey {
  kid?: string;
}

let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null;

function getCorsHeaders(req: Request): Record<string, string> {
  const configured = Deno.env.get('ALLOWED_ORIGIN')?.trim();
  const origin = req.headers.get('origin') ?? '';
  const allowOrigin = configured
    ? origin === configured
      ? origin
      : configured
    : origin || 'null';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeMaliPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00223')) digits = digits.slice(5);
  else if (digits.startsWith('223') && digits.length === 11) digits = digits.slice(3);
  else if (digits.startsWith('0') && digits.length === 9) digits = digits.slice(1);

  if (!/^[56789]\d{7}$/.test(digits)) return null;
  return `+223${digits}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getFirebaseJwks(): Promise<JwkKey[]> {
  if (cachedJwks && cachedJwks.expiresAt > Date.now()) {
    return cachedJwks.keys;
  }
  const res = await fetch(FIREBASE_JWKS_URL);
  if (!res.ok) throw new Error('JWKS_FETCH_FAILED');
  const data = (await res.json()) as { keys?: JwkKey[] };
  if (!Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error('JWKS_INVALID');
  }
  cachedJwks = {
    keys: data.keys,
    expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour cache
  };
  return data.keys;
}

async function verifyFirebaseIdToken(
  token: string,
  expectedProjectId: string,
): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: { alg?: string; kid?: string };
  let payload: { aud?: string; iss?: string; sub?: string; exp?: number; iat?: number };
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[1])));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 60 ||
    payload.aud !== expectedProjectId ||
    payload.iss !== `https://securetoken.google.com/${expectedProjectId}` ||
    typeof payload.sub !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub)
  ) {
    return null;
  }

  const keys = await getFirebaseJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signatureBytes = base64UrlToBytes(parts[2]);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes,
    signedBytes,
  );
  return valid ? payload.sub : null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
  }

  const projectId = Deno.env.get('FIREBASE_PROJECT_ID')?.trim() ?? '';
  const pepper = Deno.env.get('OTP_PEPPER')?.trim() ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/$/, '') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';

  if (!projectId || !supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'SERVER_NOT_CONFIGURED' }, 503, corsHeaders);
  }

  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401, corsHeaders);
  }

  const idToken = authHeader.slice(7).trim();
  const uid = await verifyFirebaseIdToken(idToken, projectId).catch(() => null);
  if (!uid) {
    return jsonResponse({ error: 'UNAUTHORIZED' }, 401, corsHeaders);
  }

  let body: { phone?: unknown };
  try {
    body = (await req.json()) as { phone?: unknown };
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400, corsHeaders);
  }

  const phoneE164 = normalizeMaliPhone(body.phone);
  if (!phoneE164) {
    return jsonResponse({ error: 'INVALID_PHONE' }, 400, corsHeaders);
  }

  const phoneHash = await sha256Hex(`reg:${pepper}:${phoneE164}`);

  try {
    // Reject hijacking another user's already-registered phone number
    const existingRes = await fetch(
      `${supabaseUrl}/rest/v1/registered_phones?select=firebase_uid&phone_hash=eq.${encodeURIComponent(phoneHash)}&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      },
    );
    if (!existingRes.ok) throw new Error('DB_READ_ERROR');
    const existingRows = (await existingRes.json()) as Array<{ firebase_uid?: string }>;
    const existingOwner = existingRows[0]?.firebase_uid;

    if (existingOwner && existingOwner !== uid) {
      return jsonResponse({ error: 'PHONE_ALREADY_REGISTERED' }, 409, corsHeaders);
    }

    const nowIso = new Date().toISOString();
    if (existingOwner === uid) {
      await fetch(
        `${supabaseUrl}/rest/v1/registered_phones?phone_hash=eq.${encodeURIComponent(phoneHash)}`,
        {
          method: 'PATCH',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ updated_at: nowIso }),
        },
      );
      return jsonResponse({ registered: true, phone: phoneE164 }, 200, corsHeaders);
    }

    // Remove previous phone owned by this user if they updated their phone number
    await fetch(
      `${supabaseUrl}/rest/v1/registered_phones?firebase_uid=eq.${encodeURIComponent(uid)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      },
    ).catch(() => undefined);

    const insertRes = await fetch(`${supabaseUrl}/rest/v1/registered_phones`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        phone_hash: phoneHash,
        phone_e164: phoneE164,
        firebase_uid: uid,
        created_at: nowIso,
        updated_at: nowIso,
      }),
    });

    if (!insertRes.ok) {
      throw new Error('DB_INSERT_ERROR');
    }

    return jsonResponse({ registered: true, phone: phoneE164 }, 200, corsHeaders);
  } catch {
    return jsonResponse({ error: 'SERVER_ERROR' }, 500, corsHeaders);
  }
});
