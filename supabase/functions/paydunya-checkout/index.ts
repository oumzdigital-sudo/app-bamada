/**
 * Edge Function template for future PayDunya integration (Deno runtime).
 *
 * Keep ALL secret credentials strictly in server-side environment variables:
 *   - PAYDUNYA_MASTER_KEY
 *   - PAYDUNYA_PRIVATE_KEY
 *   - PAYDUNYA_TOKEN
 *   - PAYDUNYA_MODE ("test" | "live")
 *   - ALLOWED_ORIGIN (your production app origin)
 *
 * Never expose any of these keys in frontend `VITE_*` variables.
 * Verify the caller's Firebase/Auth Bearer token before creating or confirming invoices.
 */

interface CreateInvoiceBody {
  rideId: string;
  amountFcfa: number;
  description: string;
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

Deno.serve(async (req: Request): Promise<Response> => {
  const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN') ?? '*';
  const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  };

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const masterKey = Deno.env.get('PAYDUNYA_MASTER_KEY');
  const privateKey = Deno.env.get('PAYDUNYA_PRIVATE_KEY');
  const token = Deno.env.get('PAYDUNYA_TOKEN');
  const mode = Deno.env.get('PAYDUNYA_MODE') === 'live' ? 'live' : 'test';

  if (!masterKey || !privateKey || !token) {
    return new Response(
      JSON.stringify({
        error: 'PAYDUNYA_NOT_CONFIGURED',
        message: 'Configure PAYDUNYA_MASTER_KEY, PAYDUNYA_PRIVATE_KEY, and PAYDUNYA_TOKEN server-side.',
      }),
      { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const paydunyaHeaders = {
    'Content-Type': 'application/json',
    'PAYDUNYA-MASTER-KEY': masterKey,
    'PAYDUNYA-PRIVATE-KEY': privateKey,
    'PAYDUNYA-TOKEN': token,
  };

  const url = new URL(req.url);

  if (req.method === 'POST' && url.pathname.endsWith('/create-invoice')) {
    const body = (await req.json()) as Partial<CreateInvoiceBody>;
    const amount = Number(body.amountFcfa);
    if (!body.rideId || !Number.isFinite(amount) || amount < 50 || amount > 500000) {
      return new Response(JSON.stringify({ error: 'INVALID_REQUEST' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const upstream = await fetch(`${PAYDUNYA_BASE(mode)}/checkout-invoice/create`, {
      method: 'POST',
      headers: paydunyaHeaders,
      body: JSON.stringify({
        invoice: {
          total_amount: Math.round(amount),
          description: (body.description ?? `Course Bamada #${body.rideId}`).slice(0, 140),
        },
        store: {
          name: 'Bamada',
        },
        actions: {
          return_url: body.returnUrl,
          cancel_url: body.cancelUrl,
          ...(body.callbackUrl ? { callback_url: body.callbackUrl } : {}),
        },
        custom_data: {
          ride_id: body.rideId,
        },
      }),
    });

    const data = (await upstream.json()) as {
      response_code?: string;
      token?: string;
      response_text?: string;
    };

    if (!upstream.ok || data.response_code !== '00' || !data.token || !data.response_text) {
      return new Response(JSON.stringify({ error: 'PAYDUNYA_CREATE_FAILED' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        invoiceToken: data.token,
        checkoutUrl: data.response_text,
        mode,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  if (req.method === 'GET' && url.pathname.endsWith('/verify-invoice')) {
    const invoiceToken = url.searchParams.get('token')?.trim();
    if (!invoiceToken || !/^[a-zA-Z0-9_-]{4,128}$/.test(invoiceToken)) {
      return new Response(JSON.stringify({ error: 'INVALID_TOKEN' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const upstream = await fetch(
      `${PAYDUNYA_BASE(mode)}/checkout-invoice/confirm/${encodeURIComponent(invoiceToken)}`,
      { method: 'GET', headers: paydunyaHeaders }
    );

    const data = (await upstream.json()) as {
      status?: string;
      receipt_url?: string;
      custom_data?: { ride_id?: string };
    };

    if (!upstream.ok) {
      return new Response(JSON.stringify({ error: 'PAYDUNYA_VERIFY_FAILED' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        status: data.status ?? 'pending',
        transactionRef: invoiceToken,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  return new Response(JSON.stringify({ error: 'NOT_FOUND' }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
