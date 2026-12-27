/**
 * Supabase Edge Function: create-payment (Deno runtime)
 *
 * Calls PayDunya checkout-invoice/create for Orange Money payments and stores
 * a pending row (`estado = 'en_attente'`) in the `payments` table.
 *
 * Required secrets (NEVER place these in frontend VITE_* variables):
 *   - PAYDUNYA_MASTER_KEY
 *   - PAYDUNYA_PRIVATE_KEY
 *   - PAYDUNYA_TOKEN
 *
 * Optional environment variables:
 *   - PAYDUNYA_MODE ("test" | "live", default: "test")
 *   - ALLOWED_ORIGIN (production frontend origin)
 *   - WEBHOOK_PAYDUNYA_URL (public URL of webhook-paydunya)
 *   - SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY (for inserting into public.payments)
 */

interface CreatePaymentBody {
  rideId: string;
  amountFcfa: number;
  method?: string;
  description?: string;
  customerName?: string;
  customerPhone?: string;
  returnUrl: string;
  cancelUrl: string;
  callbackUrl?: string;
}

const PAYDUNYA_BASE = (mode: string) =>
  mode === 'live'
    ? 'https://app.paydunya.com/api/v1'
    : 'https://app.paydunya.com/sandbox-api/v1';

function isSafeRedirectUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && parsed.hostname === 'localhost')
    );
  } catch {
    return false;
  }
}

function getCorsHeaders(req: Request): Record<string, string> {
  const configured = Deno.env.get('ALLOWED_ORIGIN')?.trim();
  const origin = req.headers.get('origin') ?? '';
  const allowOrigin = configured
    ? origin === configured
      ? configured
      : configured
    : origin || 'https://app.paydunya.com';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const masterKey = Deno.env.get('PAYDUNYA_MASTER_KEY');
  const privateKey = Deno.env.get('PAYDUNYA_PRIVATE_KEY');
  const token = Deno.env.get('PAYDUNYA_TOKEN');
  const mode = Deno.env.get('PAYDUNYA_MODE') === 'live' ? 'live' : 'test';
  const defaultWebhookUrl = Deno.env.get('WEBHOOK_PAYDUNYA_URL')?.trim();

  if (!masterKey || !privateKey || !token) {
    return new Response(
      JSON.stringify({
        error: 'PAYDUNYA_NOT_CONFIGURED',
        message:
          'Configure PAYDUNYA_MASTER_KEY, PAYDUNYA_PRIVATE_KEY, and PAYDUNYA_TOKEN as Supabase secrets.',
      }),
      { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: Partial<CreatePaymentBody>;
  try {
    body = (await req.json()) as Partial<CreatePaymentBody>;
  } catch {
    return new Response(JSON.stringify({ error: 'INVALID_JSON' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const rideId = typeof body.rideId === 'string' ? body.rideId.trim() : '';
  const amount = Number(body.amountFcfa);
  if (
    !rideId ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(rideId) ||
    !Number.isFinite(amount) ||
    amount < 50 ||
    amount > 500000 ||
    !isSafeRedirectUrl(body.returnUrl) ||
    !isSafeRedirectUrl(body.cancelUrl)
  ) {
    return new Response(JSON.stringify({ error: 'INVALID_REQUEST' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const callbackUrl = isSafeRedirectUrl(body.callbackUrl)
    ? body.callbackUrl
    : defaultWebhookUrl && isSafeRedirectUrl(defaultWebhookUrl)
      ? defaultWebhookUrl
      : undefined;

  const paydunyaRes = await fetch(`${PAYDUNYA_BASE(mode)}/checkout-invoice/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'PAYDUNYA-MASTER-KEY': masterKey,
      'PAYDUNYA-PRIVATE-KEY': privateKey,
      'PAYDUNYA-TOKEN': token,
    },
    body: JSON.stringify({
      invoice: {
        total_amount: Math.round(amount),
        description: String(body.description ?? `Course Bamada #${rideId}`).slice(0, 140),
        channels: ['orange-money-mali', 'orange-money-senegal', 'orange-money-ci'],
      },
      store: {
        name: 'Bamada',
      },
      actions: {
        return_url: body.returnUrl,
        cancel_url: body.cancelUrl,
        ...(callbackUrl ? { callback_url: callbackUrl } : {}),
      },
      custom_data: {
        ride_id: rideId,
        method: 'orange_money',
      },
    }),
  });

  let data: {
    response_code?: string;
    token?: string;
    response_text?: string;
  };
  try {
    data = (await paydunyaRes.json()) as typeof data;
  } catch {
    return new Response(JSON.stringify({ error: 'PAYDUNYA_INVALID_RESPONSE' }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (
    !paydunyaRes.ok ||
    data.response_code !== '00' ||
    !data.token ||
    !isSafeRedirectUrl(data.response_text)
  ) {
    return new Response(JSON.stringify({ error: 'PAYDUNYA_CREATE_FAILED' }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Record pending payment row in Supabase if configured (service role stays server-side)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (supabaseUrl && serviceKey) {
    await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        ride_id: rideId,
        monto: Math.round(amount),
        metodo: 'orange_money',
        estado: 'en_attente',
        referencia_externa: data.token,
        checkout_url: data.response_text,
      }),
    }).catch(() => undefined);
  }

  return new Response(
    JSON.stringify({
      invoiceToken: data.token,
      checkoutUrl: data.response_text,
      paymentRef: data.token,
      status: 'en_attente',
      mode,
    }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
