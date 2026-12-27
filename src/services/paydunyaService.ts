export type PayDunyaMode = 'test' | 'live';

export interface PayDunyaCheckoutRequest {
  rideId: string;
  amountFcfa: number;
  description: string;
  customerName: string;
  customerPhone?: string;
  returnUrl: string;
  cancelUrl: string;
  callbackUrl?: string;
}

export type PayDunyaCheckoutResult =
  | {
      status: 'ready';
      invoiceToken: string;
      checkoutUrl: string;
      mode: PayDunyaMode;
    }
  | {
      status: 'not_configured';
      message: string;
    }
  | {
      status: 'error';
      message: string;
    };

export interface PayDunyaVerifyResult {
  status: 'paid' | 'pending' | 'failed' | 'not_configured' | 'error';
  transactionRef?: string;
  message?: string;
}

/**
 * Public URL of the deployed PayDunya Edge Function (never put secret keys in the frontend).
 * All PayDunya credentials (MASTER_KEY, PRIVATE_KEY, TOKEN) must live strictly server-side.
 */
function getPayDunyaEdgeUrl(): string {
  const raw = import.meta.env.VITE_PAYDUNYA_EDGE_FUNCTION_URL as string | undefined;
  return raw?.trim() ?? '';
}

export function isPayDunyaConfigured(): boolean {
  return Boolean(getPayDunyaEdgeUrl());
}

/**
 * Ensures any redirect/checkout URL returned by the payment gateway uses HTTPS.
 */
export function isSafeHttpsUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Prepares a PayDunya checkout session via the server-side Edge Function (`create-payment`).
 * When VITE_PAYDUNYA_EDGE_FUNCTION_URL is not configured, falls back cleanly
 * to the pending Orange Money status (`en_attente`).
 */
export async function createPayDunyaCheckoutSession(
  payload: PayDunyaCheckoutRequest,
  authBearerToken?: string
): Promise<PayDunyaCheckoutResult> {
  const edgeUrl = getPayDunyaEdgeUrl();
  if (!edgeUrl) {
    return {
      status: 'not_configured',
      message:
        'PayDunya (create-payment) n’est pas encore connecté. Configure VITE_PAYDUNYA_EDGE_FUNCTION_URL et les secrets serveur.',
    };
  }

  try {
    const response = await fetch(`${edgeUrl.replace(/\/$/, '')}/create-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authBearerToken ? { Authorization: `Bearer ${authBearerToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      return {
        status: 'error',
        message: 'Impossible de créer la session PayDunya.',
      };
    }

    const data = (await response.json()) as {
      invoiceToken?: string;
      checkoutUrl?: string;
      mode?: PayDunyaMode;
    };

    if (!data.invoiceToken || !data.checkoutUrl || !isSafeHttpsUrl(data.checkoutUrl)) {
      return {
        status: 'error',
        message: 'Réponse PayDunya incomplète ou URL non sécurisée.',
      };
    }

    return {
      status: 'ready',
      invoiceToken: data.invoiceToken,
      checkoutUrl: data.checkoutUrl,
      mode: data.mode === 'live' ? 'live' : 'test',
    };
  } catch {
    return {
      status: 'error',
      message: 'Erreur réseau lors de la connexion à PayDunya.',
    };
  }
}

/**
 * Checks an existing PayDunya invoice token via the server-side Edge Function.
 */
export async function verifyPayDunyaInvoice(
  invoiceToken: string,
  authBearerToken?: string
): Promise<PayDunyaVerifyResult> {
  const edgeUrl = getPayDunyaEdgeUrl();
  if (!edgeUrl) {
    return {
      status: 'not_configured',
      message: 'Edge Function PayDunya non configurée.',
    };
  }

  try {
    const response = await fetch(
      `${edgeUrl.replace(/\/$/, '')}/verify-invoice?token=${encodeURIComponent(invoiceToken)}`,
      {
        method: 'GET',
        headers: {
          ...(authBearerToken ? { Authorization: `Bearer ${authBearerToken}` } : {}),
        },
      }
    );

    if (!response.ok) {
      return { status: 'error', message: 'Vérification PayDunya impossible.' };
    }

    const data = (await response.json()) as {
      status?: string;
      transactionRef?: string;
    };

    if (data.status === 'completed' || data.status === 'paid') {
      return { status: 'paid', transactionRef: data.transactionRef };
    }
    if (data.status === 'cancelled' || data.status === 'failed') {
      return { status: 'failed' };
    }
    return { status: 'pending' };
  } catch {
    return { status: 'error', message: 'Erreur réseau.' };
  }
}
