/**
 * Supabase Edge Function: send-sms-otp (Deno runtime)
 *
 * Sends a 6-digit SMS OTP code to a Mali (+223) phone number via the official
 * Orange SMS Mali API (OAuth2 client_credentials + outbound SMS endpoint).
 *
 * Required Supabase Edge Function Secrets (NEVER expose these in frontend VITE_* vars):
 *   - ORANGE_SMS_CLIENT_ID       -> From Orange Developer app credentials
 *   - ORANGE_SMS_CLIENT_SECRET   -> From Orange Developer app credentials
 *   - ORANGE_SMS_SENDER          -> Registered Orange Mali sender address digits (e.g. "2230000" or "+2230000")
 *                                   TODO: Confirm exact approved senderAddress assigned by Orange Mali.
 *   - SUPABASE_URL               -> Provided automatically by Supabase runtime
 *   - SUPABASE_SERVICE_ROLE_KEY  -> Provided automatically by Supabase runtime (server-side only)
 *
 * Optional Secrets / Config:
 *   - ORANGE_SMS_SENDER_NAME     -> Optional alphanumeric senderName approved by Orange Mali (max 11 chars, e.g. "BAMADA")
 *                                   TODO: Confirm with Orange Mali whether custom senderName is activated on your bundle.
 *   - OTP_PEPPER                 -> Random server secret mixed into SHA-256 OTP & IP hashes (strongly recommended)
 *   - ALLOWED_ORIGIN             -> Production frontend origin for strict CORS (e.g. https://your-app.com)
 *
 * TODO (Orange Developer Mali checklist):
 *   1. Confirm your contract uses https://api.orange.com/oauth/v3/token and
 *      https://api.orange.com/smsmessaging/v1/outbound/{senderAddress}/requests.
 *   2. Confirm the approved senderAddress and senderName in your Orange Mali portal.
 *   3. If Orange Mali mandates a custom callback/delivery-report URL, add delivery-report handling.
 *   4. Never log the plaintext OTP code, Authorization headers, or client secret.
 */

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const MAX_PER_PHONE_PER_HOUR = 5;
const MAX_PER_PHONE_PER_DAY = 10;
const MAX_PER_IP_PER_HOUR = 10;
const MAX_PER_IP_PER_DAY = 30;
const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface JwkKey extends JsonWebKey {
  kid?: string;
}

let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null;

const ORANGE_TOKEN_URL = 'https://api.orange.com/oauth/v3/token';
const ORANGE_SMS_BASE = 'https://api.orange.com/smsmessaging/v1/outbound';

type OtpPurpose = 'verify_phone' | 'signup' | 'recovery';
type OtpLocale = 'fr' | 'es';

interface SendOtpBody {
  phone?: unknown;
  purpose?: unknown;
  locale?: unknown;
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

/**
 * Normalizes and strictly validates Mali (+223) mobile numbers.
 * Accepts "70 12 34 56", "+22370123456", "0022370123456", or "22370123456".
 */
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

function normalizeSenderAddress(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('tel:')) {
    const rest = trimmed.slice(4).replace(/[^\d+]/g, '');
    return rest ? `tel:${rest.startsWith('+') ? rest : `+${rest}`}` : null;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits || digits.length < 4 || digits.length > 15) return null;
  return `tel:+${digits}`;
}

function extractClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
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

/**
 * Generates a cryptographically unbiased 6-digit OTP code using rejection sampling.
 */
function generateSixDigitOtp(): string {
  const limit = 4_294_000_000; // Largest multiple of 1,000,000 below 2^32
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) {
      return String(buf[0] % 1_000_000).padStart(6, '0');
    }
  }
}

function buildSmsText(code: string, locale: OtpLocale, purpose: OtpPurpose): string {
  if (locale === 'es') {
    const label =
      purpose === 'recovery'
        ? 'recuperacion'
        : purpose === 'signup'
          ? 'registro'
          : 'verificacion';
    return `Bamada: Tu codigo de ${label} es ${code}. Caduca en 5 minutos. No lo compartas.`;
  }
  const label =
    purpose === 'recovery'
      ? 'reinitialisation'
      : purpose === 'signup'
        ? 'inscription'
        : 'verification';
  return `Bamada : Votre code de ${label} est ${code}. Valable 5 minutes. Ne le partagez pas.`;
}

function parseContentRangeCount(header: string | null): number {
  if (!header) return 0;
  const parts = header.split('/');
  const total = Number(parts[1]);
  return Number.isFinite(total) && total >= 0 ? total : 0;
}

async function supabaseCount(
  supabaseUrl: string,
  serviceKey: string,
  queryParams: string,
): Promise<number> {
  const res = await fetch(`${supabaseUrl}/rest/v1/sms_otps?${queryParams}`, {
    method: 'HEAD',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      Prefer: 'count=exact',
    },
  });
  if (!res.ok) {
    throw new Error('RATE_LIMIT_DB_ERROR');
  }
  return parseContentRangeCount(res.headers.get('content-range'));
}

async function fetchOrangeAccessToken(
  clientId: string,
  clientSecret: string,
): Promise<string> {
  const credentials = btoa(`${clientId}:${clientSecret}`);
  const res = await fetch(ORANGE_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: 'grant_type=client_credentials',
  });

  if (!res.ok) {
    throw new Error('ORANGE_AUTH_FAILED');
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token || typeof data.access_token !== 'string') {
    throw new Error('ORANGE_TOKEN_MISSING');
  }
  return data.access_token;
}

async function sendOrangeSms(params: {
  accessToken: string;
  senderAddress: string;
  senderName?: string;
  recipientE164: string;
  message: string;
}): Promise<void> {
  const encodedSender = encodeURIComponent(params.senderAddress);
  const url = `${ORANGE_SMS_BASE}/${encodedSender}/requests`;

  const outboundRequest: Record<string, unknown> = {
    address: `tel:${params.recipientE164}`,
    senderAddress: params.senderAddress,
    outboundSMSTextMessage: {
      message: params.message,
    },
  };
  if (params.senderName) {
    outboundRequest.senderName = params.senderName.slice(0, 11);
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      outboundSMSMessageRequest: outboundRequest,
    }),
  });

  if (!res.ok) {
    throw new Error(`ORANGE_SMS_HTTP_${res.status}`);
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405, corsHeaders);
  }

  const clientId = Deno.env.get('ORANGE_SMS_CLIENT_ID')?.trim() ?? '';
  const clientSecret = Deno.env.get('ORANGE_SMS_CLIENT_SECRET')?.trim() ?? '';
  const rawSender = Deno.env.get('ORANGE_SMS_SENDER')?.trim() ?? '';
  const senderName = Deno.env.get('ORANGE_SMS_SENDER_NAME')?.trim() || undefined;
  const pepper = Deno.env.get('OTP_PEPPER')?.trim() ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/$/, '') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';

  const senderAddress = normalizeSenderAddress(rawSender);

  if (!clientId || !clientSecret || !senderAddress || !supabaseUrl || !serviceKey) {
    return jsonResponse(
      {
        error: 'SMS_NOT_CONFIGURED',
        message:
          'Configure ORANGE_SMS_CLIENT_ID, ORANGE_SMS_CLIENT_SECRET, ORANGE_SMS_SENDER, and Supabase server secrets.',
      },
      503,
      corsHeaders,
    );
  }

  let body: SendOtpBody;
  try {
    body = (await req.json()) as SendOtpBody;
  } catch {
    return jsonResponse({ error: 'INVALID_JSON' }, 400, corsHeaders);
  }

  const phoneE164 = normalizeMaliPhone(body.phone);
  if (!phoneE164) {
    return jsonResponse({ error: 'INVALID_PHONE' }, 400, corsHeaders);
  }

  const purpose: OtpPurpose =
    body.purpose === 'signup' || body.purpose === 'recovery'
      ? body.purpose
      : 'verify_phone';
  const locale: OtpLocale = body.locale === 'es' ? 'es' : 'fr';

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const hourAgoIso = new Date(nowMs - HOUR_MS).toISOString();
  const dayAgoIso = new Date(nowMs - DAY_MS).toISOString();
  const expiresAtIso = new Date(nowMs + OTP_TTL_MS).toISOString();
  const resendAtIso = new Date(nowMs + RESEND_COOLDOWN_MS).toISOString();

  const clientIp = extractClientIp(req);
  const ipHash = await sha256Hex(`ip:${pepper}:${clientIp}`);
  const registeredPhoneHash = await sha256Hex(`reg:${pepper}:${phoneE164}`);

  const firebaseProjectId = Deno.env.get('FIREBASE_PROJECT_ID')?.trim() ?? '';

  try {
    // 0. Eligibility check:
    //    - Existing user flows ('verify_phone' | 'recovery'): phone MUST exist in registered_phones.
    //    - New user finishing signup ('signup'): caller MUST present a valid Firebase ID token.
    if (purpose === 'signup') {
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

    // 1. Check 60-second resend cooldown for this phone number
    const cooldownRes = await fetch(
      `${supabaseUrl}/rest/v1/sms_otps?select=resend_available_at&phone_e164=eq.${encodeURIComponent(phoneE164)}&order=created_at.desc&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      },
    );
    if (!cooldownRes.ok) {
      throw new Error('COOLDOWN_DB_ERROR');
    }
    const latestRows = (await cooldownRes.json()) as Array<{ resend_available_at?: string }>;
    const lastResendMs = latestRows[0]?.resend_available_at
      ? Date.parse(latestRows[0].resend_available_at)
      : 0;
    if (lastResendMs > nowMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((lastResendMs - nowMs) / 1000));
      return jsonResponse(
        { error: 'RATE_LIMIT_RESEND', retryAfterSeconds },
        429,
        corsHeaders,
      );
    }

    // 2. Per-phone and per-IP rolling window rate limits
    const [phoneHourCount, phoneDayCount, ipHourCount, ipDayCount] = await Promise.all([
      supabaseCount(
        supabaseUrl,
        serviceKey,
        `select=id&phone_e164=eq.${encodeURIComponent(phoneE164)}&created_at=gte.${encodeURIComponent(hourAgoIso)}`,
      ),
      supabaseCount(
        supabaseUrl,
        serviceKey,
        `select=id&phone_e164=eq.${encodeURIComponent(phoneE164)}&created_at=gte.${encodeURIComponent(dayAgoIso)}`,
      ),
      supabaseCount(
        supabaseUrl,
        serviceKey,
        `select=id&requester_ip_hash=eq.${encodeURIComponent(ipHash)}&created_at=gte.${encodeURIComponent(hourAgoIso)}`,
      ),
      supabaseCount(
        supabaseUrl,
        serviceKey,
        `select=id&requester_ip_hash=eq.${encodeURIComponent(ipHash)}&created_at=gte.${encodeURIComponent(dayAgoIso)}`,
      ),
    ]);

    if (phoneHourCount >= MAX_PER_PHONE_PER_HOUR || phoneDayCount >= MAX_PER_PHONE_PER_DAY) {
      return jsonResponse(
        { error: 'RATE_LIMIT_PHONE', retryAfterSeconds: phoneHourCount >= MAX_PER_PHONE_PER_HOUR ? 3600 : 86400 },
        429,
        corsHeaders,
      );
    }

    if (ipHourCount >= MAX_PER_IP_PER_HOUR || ipDayCount >= MAX_PER_IP_PER_DAY) {
      return jsonResponse(
        { error: 'RATE_LIMIT_IP', retryAfterSeconds: ipHourCount >= MAX_PER_IP_PER_HOUR ? 3600 : 86400 },
        429,
        corsHeaders,
      );
    }

    // 3. Authenticate with Orange OAuth2 before mutating active OTP rows
    const accessToken = await fetchOrangeAccessToken(clientId, clientSecret);

    // 4. Supersede any previous pending OTPs for this phone number
    await fetch(
      `${supabaseUrl}/rest/v1/sms_otps?phone_e164=eq.${encodeURIComponent(phoneE164)}&status=eq.pending`,
      {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ status: 'superseded' }),
      },
    );

    // 5. Generate 6-digit OTP & store only salted SHA-256 hash
    const otpCode = generateSixDigitOtp();
    const salt = generateSaltHex();
    const codeHash = await sha256Hex(`otp:${pepper}:${salt}:${otpCode}`);

    const insertRes = await fetch(`${supabaseUrl}/rest/v1/sms_otps`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        phone_e164: phoneE164,
        code_hash: codeHash,
        salt,
        purpose,
        status: 'pending',
        attempts: 0,
        max_attempts: 5,
        requester_ip_hash: ipHash,
        expires_at: expiresAtIso,
        resend_available_at: resendAtIso,
        created_at: nowIso,
      }),
    });

    if (!insertRes.ok) {
      throw new Error('OTP_INSERT_FAILED');
    }

    const insertedRows = (await insertRes.json()) as Array<{ id?: string }>;
    const otpId = insertedRows[0]?.id;

    // 6. Send SMS via Orange SMS Mali API (expire DB row if delivery fails)
    try {
      await sendOrangeSms({
        accessToken,
        senderAddress,
        senderName,
        recipientE164: phoneE164,
        message: buildSmsText(otpCode, locale, purpose),
      });
    } catch (smsErr) {
      if (otpId) {
        await fetch(`${supabaseUrl}/rest/v1/sms_otps?id=eq.${encodeURIComponent(otpId)}`, {
          method: 'PATCH',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ status: 'expired' }),
        }).catch(() => undefined);
      }
      throw smsErr;
    }

    return jsonResponse(
      {
        sent: true,
        phone: phoneE164,
        purpose,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        resendCooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      },
      200,
      corsHeaders,
    );
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INTERNAL_ERROR';
    if (code === 'ORANGE_AUTH_FAILED' || code === 'ORANGE_TOKEN_MISSING' || code.startsWith('ORANGE_SMS_HTTP_')) {
      return jsonResponse({ error: 'SMS_DELIVERY_FAILED' }, 502, corsHeaders);
    }
    return jsonResponse({ error: 'SERVER_ERROR' }, 500, corsHeaders);
  }
});
