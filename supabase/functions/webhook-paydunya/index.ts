/**
 * Supabase Edge Function: webhook-paydunya (Deno runtime)
 *
 * Receives PayDunya IPN callbacks, verifies the SHA-512 hash of PAYDUNYA_MASTER_KEY
 * using constant-time comparison, double-checks the invoice status directly against
 * PayDunya's confirm endpoint, and marks the payment (`payé` / `échoué`) and ride
 * (`paid`) ONLY when PayDunya confirms completion.
 *
 * Required secrets:
 *   - PAYDUNYA_MASTER_KEY
 *   - PAYDUNYA_PRIVATE_KEY
 *   - PAYDUNYA_TOKEN
 *
 * Optional environment variables:
 *   - PAYDUNYA_MODE ("test" | "live", default: "test")
 *   - SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY (for updating payments & rides)
 */

const PAYDUNYA_BASE = (mode: string) =>
  mode === 'live'
    ? 'https://app.paydunya.com/api/v1'
    : 'https://app.paydunya.com/sandbox-api/v1';

async function sha512Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-512', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (na.length !== nb.length || na.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < na.length; i++) {
    diff |= na.charCodeAt(i) ^ nb.charCodeAt(i);
  }
  return diff === 0;
}

interface ParsedWebhook {
  hash: string;
  invoiceToken: string;
  rideId: string;
  status: string;
}

async function parsePayDunyaPayload(req: Request): Promise<ParsedWebhook | null> {
  const contentType = req.headers.get('content-type') ?? '';
  try {
    if (contentType.includes('application/json')) {
      const json = (await req.json()) as {
        data?: {
          hash?: string;
          status?: string;
          invoice?: { token?: string };
          custom_data?: { ride_id?: string };
        };
      };
      return {
        hash: String(json.data?.hash ?? ''),
        invoiceToken: String(json.data?.invoice?.token ?? ''),
        rideId: String(json.data?.custom_data?.ride_id ?? ''),
        status: String(json.data?.status ?? ''),
      };
    }

    const form = await req.formData();
    return {
      hash: String(form.get('data[hash]') ?? ''),
      invoiceToken: String(form.get('data[invoice][token]') ?? ''),
      rideId: String(form.get('data[custom_data][ride_id]') ?? ''),
      status: String(form.get('data[status]') ?? ''),
    };
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const masterKey = Deno.env.get('PAYDUNYA_MASTER_KEY');
  const privateKey = Deno.env.get('PAYDUNYA_PRIVATE_KEY');
  const token = Deno.env.get('PAYDUNYA_TOKEN');
  const mode = Deno.env.get('PAYDUNYA_MODE') === 'live' ? 'live' : 'test';

  if (!masterKey || !privateKey || !token) {
    return new Response(JSON.stringify({ error: 'PAYDUNYA_NOT_CONFIGURED' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const parsed = await parsePayDunyaPayload(req);
  if (!parsed || !parsed.hash || !parsed.invoiceToken) {
    return new Response(JSON.stringify({ error: 'INVALID_PAYLOAD' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(parsed.invoiceToken)) {
    return new Response(JSON.stringify({ error: 'INVALID_TOKEN' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 1. Verify PayDunya SHA-512 signature (constant-time)
  const expectedHash = await sha512Hex(masterKey);
  if (!timingSafeEqualHex(parsed.hash, expectedHash)) {
    return new Response(JSON.stringify({ error: 'INVALID_SIGNATURE' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // 2. Server-to-server confirmation against PayDunya API (never trust IPN body alone)
  const confirmRes = await fetch(
    `${PAYDUNYA_BASE(mode)}/checkout-invoice/confirm/${encodeURIComponent(parsed.invoiceToken)}`,
    {
      method: 'GET',
      headers: {
        'PAYDUNYA-MASTER-KEY': masterKey,
        'PAYDUNYA-PRIVATE-KEY': privateKey,
        'PAYDUNYA-TOKEN': token,
      },
    }
  );

  if (!confirmRes.ok) {
    return new Response(JSON.stringify({ error: 'CONFIRM_FAILED' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const confirmData = (await confirmRes.json()) as {
    status?: string;
    custom_data?: { ride_id?: string };
  };

  const confirmedStatus = String(confirmData.status ?? '').toLowerCase();
  const rideId = String(confirmData.custom_data?.ride_id ?? parsed.rideId ?? '').trim();
  const nextPaymentEstado: 'payé' | 'échoué' | 'en_attente' =
    confirmedStatus === 'completed' || confirmedStatus === 'paid'
      ? 'payé'
      : confirmedStatus === 'cancelled' || confirmedStatus === 'failed'
        ? 'échoué'
        : 'en_attente';

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();

  if (supabaseUrl && serviceKey) {
    const base = supabaseUrl.replace(/\/$/, '');
    const dbHeaders = {
      'Content-Type': 'application/json',
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    };

    // Update payment record by external reference
    await fetch(
      `${base}/rest/v1/payments?referencia_externa=eq.${encodeURIComponent(parsed.invoiceToken)}`,
      {
        method: 'PATCH',
        headers: dbHeaders,
        body: JSON.stringify({
          estado: nextPaymentEstado,
          updated_at: new Date().toISOString(),
        }),
      }
    );

    // Mark ride as paid ONLY when PayDunya confirms completion
    if (nextPaymentEstado === 'payé' && /^[a-zA-Z0-9_-]{1,128}$/.test(rideId)) {
      await fetch(`${base}/rest/v1/rides?id=eq.${encodeURIComponent(rideId)}`, {
        method: 'PATCH',
        headers: dbHeaders,
        body: JSON.stringify({
          pago_estado: 'paid',
          payment_ref: parsed.invoiceToken,
          updated_at: new Date().toISOString(),
        }),
      });
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      rideId,
      invoiceToken: parsed.invoiceToken,
      estado: nextPaymentEstado,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
