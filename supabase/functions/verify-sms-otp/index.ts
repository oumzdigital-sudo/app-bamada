/**
 * Supabase Edge Function: verify-sms-otp (Deno runtime)
 *
 * Verifies a 6-digit SMS OTP code previously sent via `send-sms-otp`.
 * Enforces:
 *   - Strict Mali (+223) phone normalization & 6-digit numeric format
 *   - 5-minute expiration window
 *   - Maximum 5 verification attempts (conditional increment blocks race conditions)
 *   - Constant-time SHA-256 hash comparison
 *   - Single-use consumption (conditional status update prevents replay)
 *
 * Required Supabase Edge Function Secrets:
 *   - SUPABASE_URL               -> Provided automatically by Supabase runtime
 *   - SUPABASE_SERVICE_ROLE_KEY  -> Provided automatically by Supabase runtime
 *
 * Optional Secrets:
 *   - OTP_PEPPER                 -> MUST match the value configured for `send-sms-otp`
 *   - ALLOWED_ORIGIN             -> Production frontend origin for strict CORS
 *
 * TODO (Optional Auth Binding):
 *   To convert a verified Mali phone number into a signed backend session or link it
 *   to Firebase Auth, mint a short-lived HMAC token (using a dedicated server secret
 *   such as `OTP_VERIFY_TOKEN_SECRET`) or a Firebase Custom Token server-side here.
 *   Never issue session tokens from the browser based only on client state.
 */

const MAX_ATTEMPTS = 5;
const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface JwkKey extends JsonWebKey {
  kid?: string;
}

let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null;

type OtpPurpose = 'verify_phone' | 'signup' | 'recovery';

interface VerifyOtpBody {
  phone?: unknown;
  code?: unknown;
  purpose?: unknown;
}

interface SmsOtpRow {
  id: string;
  phone_e164: string;
  code_hash: string;
  salt: string;
  purpose: OtpPurpose;
  status: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
}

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

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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

async function verifyFirebaseIdToken(token: string, expectedProjectId: string): Promise<string | null> {
  if (!expectedProjectId) return null;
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
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    header.alg !== 'RS256' ||
    !header.kid ||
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
  if (!cachedJwks || cachedJwks.expiresAt <= Date.now()) {
    const res = await fetch(FIREBASE_JWKS_URL);
    if (!res.ok) return null;
    const data = (await res.json()) as { keys?: JwkKey[] };
    if (!Array.isArray(data.keys) || data.keys.length === 0) return null;
    cachedJwks = { keys: data.keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  }
  const jwk = cachedJwks.keys.find((k) => k.kid === header.kid);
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
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signatureBytes, signedBytes);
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

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/$/, '') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const pepper = Deno.env.get('OTP_PEPPER')?.trim() ?? '';

  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'SMS_NOT_CONFIGURED' }, 503, corsHeaders);
  }

  let body: VerifyOtpBody;
  try {
    body = (await req.json()) as VerifyOtpBody;
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400, corsHeaders);
  }

  const phoneE164 = normalizeMaliPhone(body.phone);
  if (!phoneE164) {
    return jsonResponse({ error: 'INVALID_PHONE' }, 400, corsHeaders);
  }

  const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : '';
  if (!/^\d{6}$/.test(code)) {
    return jsonResponse({ error: 'INVALID_CODE_FORMAT' }, 400, corsHeaders);
  }

  const purposeFilter =
    body.purpose === 'signup' || body.purpose === 'recovery' || body.purpose === 'verify_phone'
      ? `&purpose=eq.${encodeURIComponent(body.purpose)}`
      : '';

  const registeredPhoneHash = await sha256Hex(`reg:${pepper}:${phoneE164}`);

  const firebaseProjectId = Deno.env.get('FIREBASE_PROJECT_ID')?.trim() ?? '';

  try {
    // 0. Eligibility check:
    //    - Existing user flows: phone MUST exist in registered_phones.
    //    - New user finishing signup ('signup'): caller MUST present a valid Firebase ID token.
    if (body.purpose === 'signup') {
      const authHeader = req.headers.get('authorization') ?? '';
      if (!authHeader.startsWith('Bearer ') || !firebaseProjectId) {
        return jsonResponse({ error: 'UNAUTHORIZED' }, 401, corsHeaders);
      }
      const verifiedUid = await verifyFirebaseIdToken(authHeader.slice(7).trim(), firebaseProjectId).catch(
        () => null,
      );
      if (!verifiedUid) {
        return jsonResponse({ error: 'UNAUTHORIZED' }, 401, corsHeaders);
      }
    } else {
      const regCheckRes = await fetch(
        `${supabaseUrl}/rest/v1/registered_phones?select=phone_hash&phone_hash=eq.${encodeURIComponent(registeredPhoneHash)}&limit=1`,
        {
          method: 'GET',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        },
      );
      if (!regCheckRes.ok) {
        throw new Error('REGISTERED_CHECK_DB_ERROR');
      }
      const regRows = (await regCheckRes.json()) as Array<{ phone_hash?: string }>;
      if (regRows.length === 0) {
        return jsonResponse({ error: 'PHONE_NOT_REGISTERED' }, 404, corsHeaders);
      }
    }

    // 1. Fetch latest pending OTP for this phone number
    const findRes = await fetch(
      `${supabaseUrl}/rest/v1/sms_otps?select=id,phone_e164,code_hash,salt,purpose,status,attempts,max_attempts,expires_at&phone_e164=eq.${encodeURIComponent(phoneE164)}&status=eq.pending${purposeFilter}&order=created_at.desc&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      },
    );

    if (!findRes.ok) {
      throw new Error('OTP_LOOKUP_FAILED');
    }

    const rows = (await findRes.json()) as SmsOtpRow[];
    const row = rows[0];
    if (!row) {
      return jsonResponse({ error: 'OTP_NOT_FOUND' }, 404, corsHeaders);
    }

    const nowMs = Date.now();
    const expiresMs = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      await fetch(`${supabaseUrl}/rest/v1/sms_otps?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ status: 'expired' }),
      }).catch(() => undefined);
      return jsonResponse({ error: 'OTP_EXPIRED' }, 410, corsHeaders);
    }

    const maxAttempts = Math.min(row.max_attempts || MAX_ATTEMPTS, MAX_ATTEMPTS);
    if (row.attempts >= maxAttempts) {
      await fetch(`${supabaseUrl}/rest/v1/sms_otps?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ status: 'locked' }),
      }).catch(() => undefined);
      return jsonResponse({ error: 'OTP_LOCKED', attemptsRemaining: 0 }, 429, corsHeaders);
    }

    // 2. Optimistically increment attempt count BEFORE comparing hash
    //    so parallel requests cannot bypass the 5-attempt limit.
    const nextAttempts = row.attempts + 1;
    const attemptRes = await fetch(
      `${supabaseUrl}/rest/v1/sms_otps?id=eq.${encodeURIComponent(row.id)}&status=eq.pending&attempts=eq.${row.attempts}`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ attempts: nextAttempts }),
      },
    );

    if (!attemptRes.ok) {
      throw new Error('OTP_ATTEMPT_UPDATE_FAILED');
    }

    const updatedRows = (await attemptRes.json()) as Array<{ id?: string }>;
    if (updatedRows.length === 0) {
      return jsonResponse({ error: 'OTP_CONFLICT' }, 409, corsHeaders);
    }

    // 3. Verify salted SHA-256 hash using constant-time comparison
    const candidateHash = await sha256Hex(`otp:${pepper}:${row.salt}:${code}`);
    const matches = timingSafeEqualHex(candidateHash, row.code_hash);

    if (!matches) {
      if (nextAttempts >= maxAttempts) {
        await fetch(`${supabaseUrl}/rest/v1/sms_otps?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'PATCH',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ status: 'locked' }),
        }).catch(() => undefined);
        return jsonResponse({ error: 'OTP_LOCKED', attemptsRemaining: 0 }, 429, corsHeaders);
      }

      return jsonResponse(
        {
          error: 'OTP_INVALID',
          attemptsRemaining: Math.max(0, maxAttempts - nextAttempts),
        },
        400,
        corsHeaders,
      );
    }

    // 4. Consume OTP atomically (single-use)
    const verifiedAt = new Date().toISOString();
    const consumeRes = await fetch(
      `${supabaseUrl}/rest/v1/sms_otps?id=eq.${encodeURIComponent(row.id)}&status=eq.pending`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          status: 'verified',
          verified_at: verifiedAt,
        }),
      },
    );

    if (!consumeRes.ok) {
      throw new Error('OTP_CONSUME_FAILED');
    }

    const consumedRows = (await consumeRes.json()) as Array<{ id?: string }>;
    if (consumedRows.length === 0) {
      return jsonResponse({ error: 'OTP_ALREADY_USED' }, 409, corsHeaders);
    }

    return jsonResponse(
      {
        verified: true,
        phone: row.phone_e164,
        purpose: row.purpose,
        verificationId: row.id,
        verifiedAt,
      },
      200,
      corsHeaders,
    );
  } catch {
    return jsonResponse({ error: 'SERVER_ERROR' }, 500, corsHeaders);
  }
});
