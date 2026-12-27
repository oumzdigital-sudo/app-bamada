import { doc, onSnapshot } from 'firebase/firestore';
import {
  AlertOctagon,
  ArrowLeft,
  Car,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getConfigByMode } from '../config';
import {
  DEFAULT_DRIVER_AVATAR,
  formatMoney,
  getPaymentOption,
  getVehicleOption,
} from '../data/locations';
import { db } from '../firebase';
import type { PublicTrack } from '../types';
import { logButtonAction } from '../utils/alerts';
import { LiveMap } from './LiveMap';

interface PublicTrackViewProps {
  shareToken: string;
  onExitPreview?: () => void;
}

export function PublicTrackView({
  shareToken,
  onExitPreview,
}: PublicTrackViewProps) {
  const [track, setTrack] = useState<PublicTrack | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    const ref = doc(db, 'tracks', shareToken);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setTrack(null);
          setNotFound(true);
        } else {
          setTrack(snap.data() as PublicTrack);
          setNotFound(false);
        }
        setLoading(false);
      },
      () => {
        setNotFound(true);
        setLoading(false);
      }
    );
    return unsub;
  }, [shareToken]);

  const cfg = getConfigByMode(track?.mode ?? 'espana');
  const { t } = cfg;

  if (loading) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-neutral-950 px-6 text-white">
        <Loader2 className="h-10 w-10 animate-spin text-[#00A651]" />
        <p className="mt-4 text-lg font-bold">{t.trackLoading}</p>
      </div>
    );
  }

  if (notFound || !track) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-neutral-950 px-6 text-center text-white">
        <AlertOctagon className="h-12 w-12 text-red-500" />
        <p className="mt-4 text-xl font-extrabold">{t.trackNotFound}</p>
        {onExitPreview && (
          <button
            type="button"
            onClick={() => {
              logButtonAction('Volver desde seguimiento no encontrado');
              onExitPreview();
            }}
            className="mt-6 h-12 rounded-2xl bg-white px-6 text-base font-extrabold text-neutral-950"
          >
            {t.backBtn}
          </button>
        )}
      </div>
    );
  }

  const isEnded =
    track.status === 'completed' ||
    track.status === 'cancelled' ||
    !track.shareEnabled;

  const statusText = isEnded
    ? t.trackStatusFinished
    : track.status === 'in_progress'
      ? t.trackStatusInRide
      : t.trackStatusOnWay;

  const vehicleOpt = getVehicleOption(track.vehicleType, track.mode);
  const paymentOpt = getPaymentOption(track.paymentMethod, track.mode);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-neutral-100">
      {/* Top Status Banner */}
      <div className="pt-safe z-10 flex items-center justify-between gap-2 bg-neutral-950 px-4 pb-3 text-white shadow-lg">
        <div className="flex items-center gap-2.5">
          {onExitPreview && (
            <button
              type="button"
              onClick={() => {
                logButtonAction('Volver desde seguimiento en vivo');
                onExitPreview();
              }}
              aria-label={t.backBtn}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <div>
            <p className="text-xs font-bold text-neutral-400">Bamada Live</p>
            <p
              className={`text-xl font-extrabold tracking-wide ${
                isEnded
                  ? 'text-red-400'
                  : track.status === 'in_progress'
                    ? 'text-[#00A651]'
                    : 'text-[#FCD116]'
              }`}
            >
              {statusText}
            </p>
          </div>
        </div>

        <a
          href={`tel:${t.emergencyNumber}`}
          onClick={() => logButtonAction(`Llamar SOS seguimiento (${t.emergencyNumber})`)}
          className="flex h-11 items-center gap-1.5 rounded-xl bg-red-600 px-3.5 text-sm font-extrabold text-white active:scale-95"
        >
          <Phone className="h-4 w-4" />
          <span>SOS</span>
        </a>
      </div>

      {/* Live Map OR Privacy Ended Banner */}
      {isEnded ? (
        <div className="flex flex-1 flex-col items-center justify-center bg-neutral-900 px-6 text-center text-white">
          <ShieldCheck className="h-16 w-16 text-[#00A651]" />
          <h2 className="mt-4 text-2xl font-extrabold">{t.trackStatusFinished}</h2>
          <p className="mt-2 text-base font-medium text-neutral-300">
            {t.trackEndedBanner}
          </p>
        </div>
      ) : (
        <div className="relative min-h-[260px] flex-1">
          <LiveMap
            appMode={track.mode}
            modeCenter={cfg.mapCenter}
            userGps={{
              lat: track.driverLat || track.pickupLat,
              lng: track.driverLng || track.pickupLng,
              accuracy: 20,
            }}
            gpsLive={false}
            pickup={{
              lat: track.pickupLat,
              lng: track.pickupLng,
              label: track.pickupLabel,
              city: track.mode === 'espana' ? 'las_palmas' : 'bamako',
            }}
            dropoff={{
              lat: track.dropoffLat,
              lng: track.dropoffLng,
              label: track.dropoffLabel,
              city: track.mode === 'espana' ? 'las_palmas' : 'bamako',
            }}
            driverPoint={
              track.driverLat !== 0 || track.driverLng !== 0
                ? { lat: track.driverLat, lng: track.driverLng }
                : null
            }
            routeFrom={{ lat: track.pickupLat, lng: track.pickupLng }}
            routeTo={{ lat: track.dropoffLat, lng: track.dropoffLng }}
            bottomPaddingPx={40}
            mapPickInstruction=""
            recenterLabel={t.recenterLabel}
          />
          <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-xl bg-neutral-950/85 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
            {t.trackLiveMapLabel}
          </div>
        </div>
      )}

      {/* Safety Details Card */}
      <div className="pb-safe z-10 max-h-[54%] overflow-y-auto rounded-t-[28px] bg-white px-5 pb-6 pt-4 shadow-[0_-10px_30px_rgba(0,0,0,0.16)]">
        <div className="flex items-center gap-3.5">
          <img
            src={track.driverPhoto || DEFAULT_DRIVER_AVATAR}
            alt={track.driverName || 'Driver'}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
            }}
            className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-[#00A651]"
          />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-xl font-extrabold text-neutral-950">
              {track.driverName || t.driverOnWay}
            </h3>
            <div className="flex items-center gap-1.5 text-sm font-bold text-neutral-700">
              <Star className="h-4 w-4 fill-[#FCD116] text-[#FCD116]" />
              <span>{(track.driverRating || 4.9).toFixed(1)}</span>
              <span>·</span>
              <span>{vehicleOpt.label}</span>
              {track.driverColor && (
                <>
                  <span>·</span>
                  <span>{track.driverColor}</span>
                </>
              )}
            </div>
            {track.driverPlate && (
              <span className="mt-1 inline-block rounded-lg bg-neutral-950 px-2.5 py-0.5 font-mono text-sm font-extrabold text-[#FCD116]">
                {track.driverPlate}
              </span>
            )}
          </div>
          <img
            src={track.driverVehiclePhoto || vehicleOpt.image}
            alt={vehicleOpt.label}
            className="h-14 w-16 shrink-0 rounded-xl bg-neutral-100 object-cover p-1"
          />
        </div>

        <div className="mt-4 space-y-2 rounded-2xl bg-neutral-100 p-3.5 text-sm">
          <div className="flex items-center gap-2 font-bold text-neutral-950">
            <MapPin className="h-4 w-4 shrink-0 text-neutral-700" />
            <span className="truncate">
              {track.pickupLabel} → {track.dropoffLabel}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-neutral-200 pt-2">
            <span className="flex items-center gap-1.5 font-semibold text-neutral-600">
              <Car className="h-4 w-4" />
              <span>{paymentOpt.label}</span>
            </span>
            <span className="text-lg font-extrabold tabular-nums text-[#00A651]">
              {formatMoney(track.priceFcfa, track.currency)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
