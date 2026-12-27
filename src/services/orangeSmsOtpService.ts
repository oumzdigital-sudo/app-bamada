import { validateAndCorrectPhone } from '../utils/validation';

export type SmsOtpPurpose = 'verify_phone' | 'signup' | 'recovery';
export type SmsOtpLocale = 'fr' | 'es';
export type SmsOtpChannel = 'whatsapp' | 'sms';

export interface SendMaliSmsOtpResult {
  ok: boolean;
  channel?: SmsOtpChannel;
  phone?: string;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
  retryAfterSeconds?: number;
  errorCode?: string;
  message?: string;
}

export interface VerifyMaliSmsOtpResult {
  ok: boolean;
  verified?: boolean;
  phone?: string;
  verificationId?: string;
  verifiedAt?: string;
  attemptsRemaining?: number;
  errorCode?: string;
  message?: string;
}

/**
 * Public base URL of your deployed Supabase Edge Functions
 * (e.g. https://<project-ref>.supabase.co/functions/v1).
 *
 * Security: Orange SMS credentials (ORANGE_SMS_CLIENT_ID, ORANGE_SMS_CLIENT_SECRET,
 * ORANGE_SMS_SENDER) MUST remain strictly in Supabase Edge Function Secrets — NEVER here.
 */
function getSmsEdgeBaseUrl(): string {
  const raw = import.meta.env.VITE_SMS_EDGE_FUNCTION_URL as string | undefined;
  return raw?.trim().replace(/\/$/, '') ?? '';
}

export function isOrangeSmsOtpConfigured(): boolean {
  return Boolean(getSmsEdgeBaseUrl());
}

/**
 * Keeps Orange SMS Mali disabled as a secondary option until the user confirms
 * their SIM & Orange SMS bundle are active (set VITE_ORANGE_SMS_ENABLED="true").
 */
export function isOrangeSmsEnabled(): boolean {
  const raw = import.meta.env.VITE_ORANGE_SMS_ENABLED as string | undefined;
  return raw?.trim().toLowerCase() === 'true';
}

export function toMaliE164(rawPhone: string): string | null {
  const check = validateAndCorrectPhone(rawPhone, '+223', true);
  const digits = check.normalized.replace(/\D/g, '');
  if (!/^[56789]\d{7}$/.test(digits)) return null;
  return `+223${digits}`;
}

export function formatMaliDisplay(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, '');
  const local = digits.startsWith('223') ? digits.slice(3) : digits;
  const spaced = local.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  return spaced ? `+223 ${spaced}` : phoneE164;
}

function mapSendError(
  errorCode: string,
  locale: SmsOtpLocale,
  retryAfterSeconds?: number,
): string {
  const isFr = locale === 'fr';
  switch (errorCode) {
    case 'SMS_NOT_CONFIGURED':
      return isFr
        ? 'Le service SMS Orange Mali n’est pas encore configuré sur le serveur. Utilisez e-mail ou Google en attendant.'
        : 'El servicio SMS Orange Mali aún no está configurado en el servidor. Usa correo o Google mientras tanto.';
    case 'INVALID_PHONE':
      return isFr
        ? 'Numéro malien invalide. Saisissez 8 chiffres commençant par 5, 6, 7, 8 ou 9 (+223).'
        : 'Número de Malí no válido. Introduce 8 dígitos que empiecen por 5, 6, 7, 8 o 9 (+223).';
    case 'RATE_LIMIT_RESEND': {
      const wait = retryAfterSeconds && retryAfterSeconds > 0 ? retryAfterSeconds : 60;
      return isFr
        ? `Veuillez patienter ${wait} s avant de demander un nouveau code SMS.`
        : `Espera ${wait} s antes de solicitar un nuevo código SMS.`;
    }
    case 'RATE_LIMIT_PHONE':
      return isFr
        ? 'Limite d’envois atteinte pour ce numéro. Réessayez plus tard.'
        : 'Límite de envíos alcanzado para este número. Inténtalo más tarde.';
    case 'RATE_LIMIT_IP':
      return isFr
        ? 'Trop de demandes depuis votre connexion. Réessayez plus tard.'
        : 'Demasiadas solicitudes desde tu conexión. Inténtalo más tarde.';
    case 'PHONE_NOT_REGISTERED':
      return isFr
        ? 'Ce numéro n’est pas enregistré dans Bamada. Créez d’abord un compte avec Google ou e-mail.'
        : 'Este número no está registrado en Bamada. Crea primero una cuenta con Google o correo.';
    case 'WHATSAPP_NOT_CONFIGURED':
      return isFr
        ? 'WhatsApp Business n’est pas encore configuré sur le serveur. Utilisez e-mail ou Google en attendant.'
        : 'WhatsApp Business aún no está configurado en el servidor. Usa correo o Google mientras tanto.';
    case 'WHATSAPP_DELIVERY_FAILED':
      return isFr
        ? 'Impossible d’envoyer le code sur WhatsApp pour le moment. Vérifiez que ce numéro +223 a WhatsApp puis réessayez.'
        : 'No se pudo enviar el código por WhatsApp ahora mismo. Comprueba que este número +223 tiene WhatsApp e inténtalo de nuevo.';
    case 'SMS_DELIVERY_FAILED':
      return isFr
        ? 'Impossible d’envoyer le SMS via Orange Mali pour le moment. Réessayez dans un instant.'
        : 'No se pudo enviar el SMS por Orange Mali en este momento. Inténtalo de nuevo en unos instantes.';
    default:
      return isFr
        ? 'Erreur serveur lors de l’envoi du code. Réessayez.'
        : 'Error del servidor al enviar el código. Inténtalo de nuevo.';
  }
}

function mapVerifyError(
  errorCode: string,
  locale: SmsOtpLocale,
  attemptsRemaining?: number,
): string {
  const isFr = locale === 'fr';
  switch (errorCode) {
    case 'SMS_NOT_CONFIGURED':
      return isFr
        ? 'Le service de vérification SMS n’est pas encore configuré sur le serveur.'
        : 'El servicio de verificación SMS aún no está configurado en el servidor.';
    case 'INVALID_CODE_FORMAT':
      return isFr
        ? 'Saisissez un code à 6 chiffres.'
        : 'Introduce un código de 6 cifras.';
    case 'INVALID_PHONE':
      return isFr
        ? 'Numéro malien (+223) invalide.'
        : 'Número de Malí (+223) no válido.';
    case 'PHONE_NOT_REGISTERED':
      return isFr
        ? 'Ce numéro n’est pas enregistré dans Bamada. Seuls les comptes existants peuvent être vérifiés.'
        : 'Este número no está registrado en Bamada. Solo se pueden verificar cuentas existentes.';
    case 'OTP_NOT_FOUND':
      return isFr
        ? 'Aucun code actif trouvé. Demandez un nouveau code SMS.'
        : 'No hay ningún código activo. Solicita un nuevo código SMS.';
    case 'OTP_EXPIRED':
      return isFr
        ? 'Ce code a expiré (validité 5 minutes). Demandez un nouveau code.'
        : 'Este código ha caducado (validez 5 minutos). Solicita uno nuevo.';
    case 'OTP_LOCKED':
      return isFr
        ? 'Nombre maximal de 5 tentatives atteint. Demandez un nouveau code SMS.'
        : 'Se alcanzó el máximo de 5 intentos. Solicita un nuevo código SMS.';
    case 'OTP_ALREADY_USED':
    case 'OTP_CONFLICT':
      return isFr
        ? 'Ce code a déjà été utilisé. Demandez un nouveau code si besoin.'
        : 'Este código ya fue utilizado. Solicita uno nuevo si lo necesitas.';
    case 'OTP_INVALID': {
      if (typeof attemptsRemaining === 'number') {
        return isFr
          ? `Code incorrect. Il vous reste ${attemptsRemaining} tentative${attemptsRemaining > 1 ? 's' : ''}.`
          : `Código incorrecto. Te queda${attemptsRemaining === 1 ? '' : 'n'} ${attemptsRemaining} intento${attemptsRemaining === 1 ? '' : 's'}.`;
      }
      return isFr ? 'Code incorrect. Vérifiez le SMS reçu.' : 'Código incorrecto. Revisa el SMS recibido.';
    }
    default:
      return isFr
        ? 'Impossible de vérifier le code pour le moment. Réessayez.'
        : 'No se pudo verificar el código ahora mismo. Inténtalo de nuevo.';
  }
}

export async function sendMaliSmsOtp(params: {
  phone: string;
  purpose?: SmsOtpPurpose;
  locale: SmsOtpLocale;
  firebaseIdToken?: string;
}): Promise<SendMaliSmsOtpResult> {
  const baseUrl = getSmsEdgeBaseUrl();
  const phoneE164 = toMaliE164(params.phone);

  if (!phoneE164) {
    return {
      ok: false,
      errorCode: 'INVALID_PHONE',
      message: mapSendError('INVALID_PHONE', params.locale),
    };
  }

  if (!baseUrl) {
    return {
      ok: false,
      errorCode: 'SMS_NOT_CONFIGURED',
      message: mapSendError('SMS_NOT_CONFIGURED', params.locale),
    };
  }

  try {
    const res = await fetch(`${baseUrl}/send-sms-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.firebaseIdToken ? { Authorization: `Bearer ${params.firebaseIdToken}` } : {}),
      },
      body: JSON.stringify({
        phone: phoneE164,
        purpose: params.purpose ?? 'verify_phone',
        locale: params.locale,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      sent?: boolean;
      phone?: string;
      expiresInSeconds?: number;
      resendCooldownSeconds?: number;
      retryAfterSeconds?: number;
      error?: string;
    };

    if (!res.ok || !data.sent) {
      const code = data.error || 'SERVER_ERROR';
      return {
        ok: false,
        errorCode: code,
        retryAfterSeconds: data.retryAfterSeconds,
        message: mapSendError(code, params.locale, data.retryAfterSeconds),
      };
    }

    return {
      ok: true,
      channel: 'sms',
      phone: data.phone || phoneE164,
      expiresInSeconds: data.expiresInSeconds ?? 300,
      resendCooldownSeconds: data.resendCooldownSeconds ?? 60,
    };
  } catch {
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      message:
        params.locale === 'fr'
          ? 'Erreur réseau. Vérifiez votre connexion Internet puis réessayez.'
          : 'Error de red. Revisa tu conexión a Internet e inténtalo de nuevo.',
    };
  }
}

export async function sendMaliWhatsAppOtp(params: {
  phone: string;
  purpose?: SmsOtpPurpose;
  locale: SmsOtpLocale;
  firebaseIdToken?: string;
}): Promise<SendMaliSmsOtpResult> {
  const baseUrl = getSmsEdgeBaseUrl();
  const phoneE164 = toMaliE164(params.phone);

  if (!phoneE164) {
    return {
      ok: false,
      errorCode: 'INVALID_PHONE',
      message: mapSendError('INVALID_PHONE', params.locale),
    };
  }

  if (!baseUrl) {
    return {
      ok: false,
      errorCode: 'WHATSAPP_NOT_CONFIGURED',
      message: mapSendError('WHATSAPP_NOT_CONFIGURED', params.locale),
    };
  }

  try {
    const res = await fetch(`${baseUrl}/send-whatsapp-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.firebaseIdToken ? { Authorization: `Bearer ${params.firebaseIdToken}` } : {}),
      },
      body: JSON.stringify({
        phone: phoneE164,
        purpose: params.purpose ?? 'verify_phone',
        locale: params.locale,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      sent?: boolean;
      channel?: SmsOtpChannel;
      phone?: string;
      expiresInSeconds?: number;
      resendCooldownSeconds?: number;
      retryAfterSeconds?: number;
      error?: string;
    };

    if (!res.ok || !data.sent) {
      const code = data.error || 'SERVER_ERROR';
      return {
        ok: false,
        errorCode: code,
        retryAfterSeconds: data.retryAfterSeconds,
        message: mapSendError(code, params.locale, data.retryAfterSeconds),
      };
    }

    return {
      ok: true,
      channel: 'whatsapp',
      phone: data.phone || phoneE164,
      expiresInSeconds: data.expiresInSeconds ?? 300,
      resendCooldownSeconds: data.resendCooldownSeconds ?? 60,
    };
  } catch {
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      message:
        params.locale === 'fr'
          ? 'Erreur réseau. Vérifiez votre connexion Internet puis réessayez.'
          : 'Error de red. Revisa tu conexión a Internet e inténtalo de nuevo.',
    };
  }
}

export async function verifyMaliSmsOtp(params: {
  phone: string;
  code: string;
  purpose?: SmsOtpPurpose;
  locale: SmsOtpLocale;
  firebaseIdToken?: string;
}): Promise<VerifyMaliSmsOtpResult> {
  const baseUrl = getSmsEdgeBaseUrl();
  const phoneE164 = toMaliE164(params.phone);
  const cleanedCode = params.code.replace(/\D/g, '').slice(0, 6);

  if (!phoneE164) {
    return {
      ok: false,
      errorCode: 'INVALID_PHONE',
      message: mapVerifyError('INVALID_PHONE', params.locale),
    };
  }

  if (!/^\d{6}$/.test(cleanedCode)) {
    return {
      ok: false,
      errorCode: 'INVALID_CODE_FORMAT',
      message: mapVerifyError('INVALID_CODE_FORMAT', params.locale),
    };
  }

  if (!baseUrl) {
    return {
      ok: false,
      errorCode: 'SMS_NOT_CONFIGURED',
      message: mapVerifyError('SMS_NOT_CONFIGURED', params.locale),
    };
  }

  try {
    const res = await fetch(`${baseUrl}/verify-sms-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.firebaseIdToken ? { Authorization: `Bearer ${params.firebaseIdToken}` } : {}),
      },
      body: JSON.stringify({
        phone: phoneE164,
        code: cleanedCode,
        purpose: params.purpose ?? 'verify_phone',
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      verified?: boolean;
      phone?: string;
      verificationId?: string;
      verifiedAt?: string;
      attemptsRemaining?: number;
      error?: string;
    };

    if (!res.ok || !data.verified) {
      const code = data.error || 'SERVER_ERROR';
      return {
        ok: false,
        errorCode: code,
        attemptsRemaining: data.attemptsRemaining,
        message: mapVerifyError(code, params.locale, data.attemptsRemaining),
      };
    }

    return {
      ok: true,
      verified: true,
      phone: data.phone || phoneE164,
      verificationId: data.verificationId,
      verifiedAt: data.verifiedAt,
    };
  } catch {
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      message:
        params.locale === 'fr'
          ? 'Erreur réseau lors de la vérification. Réessayez.'
          : 'Error de red durante la verificación. Inténtalo de nuevo.',
    };
  }
}

/**
 * Syncs an authenticated Firebase user's Mali (+223) phone number into the
 * private server-side `public.registered_phones` table so OTP checks can verify
 * registration without exposing user PII. Fails quietly if the Edge Function URL
 * is not yet configured.
 */
export async function syncRegisteredPhoneIndex(params: {
  phone: string;
  countryCode: string;
  firebaseIdToken: string;
}): Promise<boolean> {
  if (params.countryCode !== '+223') return false;
  const baseUrl = getSmsEdgeBaseUrl();
  if (!baseUrl || !params.firebaseIdToken) return false;
  const phoneE164 = toMaliE164(params.phone);
  if (!phoneE164) return false;

  try {
    const res = await fetch(`${baseUrl}/register-phone-index`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.firebaseIdToken}`,
      },
      body: JSON.stringify({ phone: phoneE164 }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
