import {
  BAMAKO_NEIGHBORHOODS,
  CANARY_ISLAND_CONFIGS,
  formatCurrency,
  getConfigByMode,
  getModeVehicleOption,
} from '../config';
import type {
  AppMode,
  CurrencyCode,
  Neighborhood,
  PaymentMethod,
  PaymentOption,
  VehicleOption,
  VehicleType,
} from '../types';

export const DEFAULT_DRIVER_AVATAR = '/src/assets/images/driver_avatar_1797038539480.jpg';

export const BAMAKO_CENTER = { lat: 12.6392, lng: -8.0029 };
export const LAS_PALMAS_CENTER = { lat: 28.1235, lng: -15.4363 };

const ALL_CANARY_NEIGHBORHOODS: Neighborhood[] = Object.values(
  CANARY_ISLAND_CONFIGS
).flatMap((island) => island.neighborhoods);

export const ALL_NEIGHBORHOODS: Neighborhood[] = [
  ...ALL_CANARY_NEIGHBORHOODS,
  ...BAMAKO_NEIGHBORHOODS,
];

export const ALL_PAYMENT_OPTIONS: PaymentOption[] = [
  {
    id: 'especes',
    label: 'Espèces / Efectivo',
    shortLabel: 'Espèces',
    accentBg: 'bg-neutral-900',
    accentText: 'text-white',
  },
  {
    id: 'orange_money',
    label: 'Orange Money',
    shortLabel: 'Orange',
    accentBg: 'bg-[#FF6600]',
    accentText: 'text-white',
    requiresPhone: true,
  },
  {
    id: 'moov_money',
    label: 'Moov Money',
    shortLabel: 'Moov',
    accentBg: 'bg-[#0066B3]',
    accentText: 'text-white',
    requiresPhone: true,
  },
  {
    id: 'wave',
    label: 'Wave',
    shortLabel: 'Wave',
    accentBg: 'bg-[#1DC4FF]',
    accentText: 'text-neutral-950',
  },
  {
    id: 'bizum',
    label: 'Bizum',
    shortLabel: 'Bizum',
    tag: 'ES',
    accentBg: 'bg-[#05C3DD]',
    accentText: 'text-neutral-950',
    requiresPhone: true,
  },
  {
    id: 'carte',
    label: 'Tarjeta / Carte',
    shortLabel: 'Tarjeta',
    accentBg: 'bg-[#1F2937]',
    accentText: 'text-[#FCD116]',
  },
  {
    id: 'paypal',
    label: 'PayPal (simulado)',
    shortLabel: 'PayPal',
    accentBg: 'bg-[#003087]',
    accentText: 'text-white',
  },
];

export function getVehicleOption(
  type: VehicleType,
  mode: AppMode = 'bamako'
): VehicleOption {
  return getModeVehicleOption(mode, type);
}

export function getPaymentOption(
  method: PaymentMethod,
  mode?: AppMode
): PaymentOption {
  if (mode) {
    const modeMatch = getConfigByMode(mode).payments.find((p) => p.id === method);
    if (modeMatch) return modeMatch;
  }
  return ALL_PAYMENT_OPTIONS.find((p) => p.id === method) ?? ALL_PAYMENT_OPTIONS[0];
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function findNearestNeighborhood(
  lat: number,
  lng: number,
  maxKm = 4,
  mode?: AppMode
): Neighborhood | null {
  const pool =
    mode === 'espana'
      ? ALL_CANARY_NEIGHBORHOODS
      : mode === 'bamako'
        ? BAMAKO_NEIGHBORHOODS
        : ALL_NEIGHBORHOODS;
  let best: Neighborhood | null = null;
  let bestDist = Infinity;
  for (const item of pool) {
    const d = haversineKm(lat, lng, item.lat, item.lng);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best && bestDist <= maxKm ? best : null;
}

export function calculateFareForMode(
  distanceKm: number,
  vehicleType: VehicleType,
  mode: AppMode
): { price: number; durationMin: number; roadKm: number; currency: CurrencyCode } {
  const cfg = getConfigByMode(mode);
  const vehicle = getModeVehicleOption(mode, vehicleType);
  const roadKm = Math.max(0.8, Math.round(distanceKm * 1.25 * 10) / 10);
  const rawPrice = vehicle.basePrice + roadKm * vehicle.perKmPrice;

  let price: number;
  if (cfg.currency === 'EUR') {
    const clamped = Math.min(500, Math.max(vehicle.basePrice, rawPrice));
    price = Math.round(clamped * 10) / 10;
  } else {
    const clamped = Math.min(500000, Math.max(vehicle.basePrice, rawPrice));
    price = Math.round(clamped / 50) * 50;
  }

  const durationMin = Math.max(
    2,
    Math.min(180, Math.round((roadKm / vehicle.avgSpeedKmh) * 60) + 2)
  );
  return { price, durationMin, roadKm, currency: cfg.currency };
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode = 'FCFA'
): string {
  return formatCurrency(amount, currency);
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.max(100, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatRideStatus(status: string, mode: AppMode = 'bamako'): string {
  const isEs = mode === 'espana';
  switch (status) {
    case 'searching':
      return isEs ? 'Buscando' : 'Recherche';
    case 'accepted':
      return isEs ? 'Conductor en camino' : 'Chauffeur en route';
    case 'arriving':
      return isEs ? 'Conductor llegó' : 'Chauffeur arrivé';
    case 'in_progress':
      return isEs ? 'Viaje en curso' : 'Course en cours';
    case 'completed':
      return isEs ? 'Completado' : 'Terminée';
    case 'cancelled':
      return isEs ? 'Cancelado' : 'Annulée';
    default:
      return status;
  }
}

export function isTodayTimestamp(ms: number): boolean {
  const d = new Date(ms);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}
