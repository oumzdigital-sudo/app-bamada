import type { AppModeConfig } from '../config';
import { formatMoney } from '../data/locations';
import type { CountryCode, Ride } from '../types';

export const SMS_PREF_STORAGE_KEY = 'bamada_sms_confirm_enabled';

export type SmsConfirmationKind = 'accepted' | 'arriving' | 'completed';

/**
 * Reads whether the passenger opted in to SMS ride confirmations.
 * Stored locally so it works immediately without altering Firestore security rules.
 */
export function getSmsConfirmationsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SMS_PREF_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSmsConfirmationsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SMS_PREF_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Sanitizes a phone number into E.164 digits suitable for `sms:` links.
 * Defaults Malian 8-digit numbers to +223.
 */
export function sanitizeSmsPhone(rawPhone: string, countryCode: CountryCode = '+223'): string {
  const cleaned = rawPhone.replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  if (countryCode === '+223' && digits.length === 8) {
    return `+223${digits}`;
  }
  if (digits.startsWith('00')) {
    return `+${digits.slice(2)}`;
  }
  return `${countryCode}${digits}`;
}

/**
 * Builds a standards-compliant `sms:` URI (safe across iOS and Android).
 * To send automated silent SMS server-side in production, wire a backend route
 * (e.g. Orange SMS API Mali or Twilio) that reads ride events and keeps all API keys server-side.
 */
export function buildSmsHref(phone: string, body: string, countryCode: CountryCode = '+223'): string {
  const target = sanitizeSmsPhone(phone, countryCode);
  const encodedBody = encodeURIComponent(body.slice(0, 480));
  if (!target) {
    return `sms:?body=${encodedBody}`;
  }
  return `sms:${target}?body=${encodedBody}`;
}

export function formatRideConfirmationSms(
  ride: Ride,
  kind: SmsConfirmationKind,
  config: AppModeConfig
): string {
  const isEs = config.mode === 'espana';
  const currency = ride.currency ?? config.currency;
  const fareText = formatMoney(ride.priceFcfa, currency);
  const ref = ride.paymentRef || `BKO-${ride.id.slice(0, 6).toUpperCase()}`;
  const driverLabel = [
    ride.driverName || (isEs ? 'Conductor' : 'Chauffeur'),
    ride.driverModel,
    ride.driverPlate ? `(${ride.driverPlate})` : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (kind === 'arriving') {
    return isEs
      ? `Bamada: Tu conductor ${driverLabel} ha llegado a ${ride.pickupLabel}. Destino: ${ride.dropoffLabel}. Tarifa: ${fareText}. Ref: ${ref}`
      : `Bamada : Votre chauffeur ${driverLabel} est arrivé à ${ride.pickupLabel}. Destination : ${ride.dropoffLabel}. Tarif : ${fareText}. Réf : ${ref}`;
  }

  if (kind === 'completed') {
    return isEs
      ? `Bamada - Confirmación de viaje finalizado. Ruta: ${ride.pickupLabel} → ${ride.dropoffLabel}. Conductor: ${driverLabel}. Total: ${fareText}. Ref: ${ref}`
      : `Bamada - Confirmation de course terminée. Trajet : ${ride.pickupLabel} → ${ride.dropoffLabel}. Chauffeur : ${driverLabel}. Total : ${fareText}. Réf : ${ref}`;
  }

  return isEs
    ? `Bamada: Viaje confirmado con ${driverLabel}. Recogida: ${ride.pickupLabel} → ${ride.dropoffLabel}. Tarifa: ${fareText}. Ref: ${ref}`
    : `Bamada : Course confirmée avec ${driverLabel}. Départ : ${ride.pickupLabel} → ${ride.dropoffLabel}. Tarif : ${fareText}. Réf : ${ref}`;
}
