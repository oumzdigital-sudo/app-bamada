import {
  CalendarClock,
  Check,
  Clock,
  Download,
  Heart,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AppModeConfig } from '../config';
import {
  DEFAULT_DRIVER_AVATAR,
  formatDistance,
  formatMoney,
  formatRideStatus,
  getPaymentOption,
  haversineKm,
  isTodayTimestamp,
} from '../data/locations';
import type { FavoriteDriver, GpsPosition, Ride, UserMode, UserProfile } from '../types';
import { logButtonAction } from '../utils/alerts';
import { downloadRideReceipt } from '../utils/receiptDownload';

export type TripsSubTab = 'available' | 'history' | 'drivers' | 'favorites';

interface TripsViewProps {
  config: AppModeConfig;
  role: UserMode;
  rideHistory: Ride[];
  nearbyDrivers?: UserProfile[];
  userGps?: GpsPosition;
  favoriteDrivers?: FavoriteDriver[];
  initialSubTab?: TripsSubTab;
  onToggleFavoriteDriver?: (driver: FavoriteDriver, isCurrentlyFav: boolean) => Promise<void>;
  onMessageDriver?: (driver: FavoriteDriver) => void;
  onOpenRideReceipt?: (ride: Ride) => void;
  onGoHome: () => void;
}

function buildDriverFromRide(ride: Ride, tripsCount = 1): FavoriteDriver {
  return {
    driverId: ride.driverId,
    driverName: ride.driverName || 'Chauffeur',
    driverPhoto: ride.driverPhoto || '',
    driverPlate: ride.driverPlate || '',
    driverModel: ride.driverModel || '',
    driverColor: ride.driverColor || '',
    driverRating: Number.isFinite(ride.driverRating) ? ride.driverRating : 4.9,
    driverPhone: ride.driverPhone || '',
    lastRideId: ride.id,
    tripsCount,
  };
}

export function TripsView({
  config,
  role,
  rideHistory,
  nearbyDrivers = [],
  userGps,
  favoriteDrivers = [],
  initialSubTab,
  onToggleFavoriteDriver,
  onMessageDriver,
  onOpenRideReceipt,
  onGoHome,
}: TripsViewProps) {
  const { t, mode, currency } = config;
  const isDriver = role === 'driver';
  const isEs = mode === 'espana';
  const [subTab, setSubTab] = useState<TripsSubTab>(
    initialSubTab ?? (isDriver ? 'history' : 'available')
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadedIds, setDownloadedIds] = useState<Record<string, boolean>>({});
  const [busyFavId, setBusyFavId] = useState<string | null>(null);

  useEffect(() => {
    if (initialSubTab && !isDriver) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab, isDriver]);

  const favoriteIds = useMemo(
    () => new Set(favoriteDrivers.map((d) => d.driverId)),
    [favoriteDrivers]
  );

  const pastDrivers = useMemo(() => {
    if (isDriver) return [];
    const map = new Map<string, FavoriteDriver>();
    for (const r of rideHistory) {
      if (!r.driverId || !r.driverName) continue;
      const existing = map.get(r.driverId);
      if (existing) {
        existing.tripsCount += 1;
        if (!existing.driverPhoto && r.driverPhoto) existing.driverPhoto = r.driverPhoto;
        if (!existing.driverPhone && r.driverPhone) existing.driverPhone = r.driverPhone;
        if (!existing.driverPlate && r.driverPlate) existing.driverPlate = r.driverPlate;
        if (!existing.driverModel && r.driverModel) existing.driverModel = r.driverModel;
      } else {
        map.set(r.driverId, buildDriverFromRide(r, 1));
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aFav = favoriteIds.has(a.driverId) ? 1 : 0;
      const bFav = favoriteIds.has(b.driverId) ? 1 : 0;
      if (aFav !== bFav) return bFav - aFav;
      return b.tripsCount - a.tripsCount;
    });
  }, [rideHistory, isDriver, favoriteIds]);

  const sortedAvailableDrivers = useMemo(() => {
    if (isDriver) return [];
    const originLat = userGps?.lat ?? config.mapCenter.lat;
    const originLng = userGps?.lng ?? config.mapCenter.lng;
    return nearbyDrivers
      .filter((d) => d.isOnline)
      .map((d) => {
        const hasCoords =
          typeof d.lastLat === 'number' &&
          typeof d.lastLng === 'number' &&
          Math.abs(d.lastLat) > 0.001 &&
          Math.abs(d.lastLng) > 0.001;
        const distanceKm = hasCoords
          ? haversineKm(originLat, originLng, d.lastLat, d.lastLng)
          : null;
        const isFree = d.availabilityStatus !== 'ocupado';
        return { driver: d, distanceKm, isFree };
      })
      .sort((a, b) => {
        if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return (b.driver.rating || 4.9) - (a.driver.rating || 4.9);
      });
  }, [nearbyDrivers, isDriver, userGps?.lat, userGps?.lng, config.mapCenter.lat, config.mapCenter.lng]);

  const buildFavoriteFromProfile = (d: UserProfile): FavoriteDriver => ({
    driverId: d.uid,
    driverName: d.displayName || (isEs ? 'Conductor' : 'Chauffeur'),
    driverPhoto: d.photoUrl || '',
    driverPlate: d.vehiclePlate || '',
    driverModel: [d.vehicleBrand, d.vehicleModel].filter(Boolean).join(' ').trim(),
    driverColor: d.vehicleColor || '',
    driverRating: Number.isFinite(d.rating) ? d.rating : 4.9,
    driverPhone: '',
    lastRideId: '',
    tripsCount: d.completedRides || 0,
  });

  const stats = useMemo(() => {
    let completedCount = 0;
    let totalAmount = 0;
    let todayAmount = 0;
    for (const r of rideHistory) {
      if (r.status === 'completed') {
        completedCount += 1;
        if (r.paymentStatus === 'paid') {
          totalAmount += r.priceFcfa;
          const ms = r.createdAt?.toMillis() ?? 0;
          if (ms > 0 && isTodayTimestamp(ms)) {
            todayAmount += r.priceFcfa;
          }
        }
      }
    }
    return { completedCount, totalAmount, todayAmount };
  }, [rideHistory]);

  const handleDownloadDriverReceipt = async (ride: Ride) => {
    if (downloadingId) return;
    setDownloadingId(ride.id);
    try {
      await downloadRideReceipt(
        ride,
        config,
        ride.paymentRef || `BKO-${ride.id.slice(0, 6).toUpperCase()}`
      );
      setDownloadedIds((prev) => ({ ...prev, [ride.id]: true }));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleToggleFav = async (driver: FavoriteDriver) => {
    if (!onToggleFavoriteDriver || busyFavId === driver.driverId) return;
    const isFav = favoriteIds.has(driver.driverId);
    setBusyFavId(driver.driverId);
    try {
      await onToggleFavoriteDriver(driver, isFav);
    } finally {
      setBusyFavId(null);
    }
  };

  const renderDriverCard = (driver: FavoriteDriver) => {
    const isFav = favoriteIds.has(driver.driverId);
    const isBusy = busyFavId === driver.driverId;
    return (
      <div
        key={driver.driverId}
        className="rounded-2xl border border-neutral-200 bg-white p-4"
      >
        <div className="flex items-center gap-3">
          <img
            src={driver.driverPhoto || DEFAULT_DRIVER_AVATAR}
            alt={driver.driverName}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
            }}
            className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-neutral-100"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-base font-extrabold text-neutral-950">
                {driver.driverName}
              </p>
              {isFav && (
                <Heart className="h-4 w-4 shrink-0 fill-rose-500 text-rose-500" />
              )}
            </div>
            <p className="truncate text-xs font-semibold text-neutral-500">
              {[driver.driverModel, driver.driverColor, driver.driverPlate]
                .filter(Boolean)
                .join(' · ') || (isEs ? 'Conductor Bamada' : 'Chauffeur Bamada')}
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs font-bold text-neutral-600">
              <span className="inline-flex items-center gap-1 text-amber-600">
                <Star className="h-3.5 w-3.5 fill-[#FCD116] text-[#FCD116]" />
                {Number(driver.driverRating || 4.9).toFixed(1)}
              </span>
              <span>·</span>
              <span>
                {driver.tripsCount}{' '}
                {isEs
                  ? driver.tripsCount === 1
                    ? 'viaje'
                    : 'viajes'
                  : driver.tripsCount === 1
                    ? 'course'
                    : 'courses'}
              </span>
            </div>
          </div>

          {onToggleFavoriteDriver && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                logButtonAction(
                  isFav ? 'Quitar conductor de favoritos' : 'Añadir conductor a favoritos',
                  driver.driverId
                );
                void handleToggleFav(driver);
              }}
              aria-label={
                isFav
                  ? isEs
                    ? 'Quitar de favoritos'
                    : 'Retirer des favoris'
                  : isEs
                    ? 'Añadir a favoritos'
                    : 'Ajouter aux favoris'
              }
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 ${
                isFav
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-neutral-100 text-neutral-500'
              }`}
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Heart className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
              )}
            </button>
          )}
        </div>

        <div className="mt-3 flex gap-2">
          {onMessageDriver && (
            <button
              type="button"
              onClick={() => {
                logButtonAction('Escribir a conductor anterior', driver.driverId);
                onMessageDriver(driver);
              }}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#00A651] px-3 text-xs font-extrabold text-white active:scale-[0.98]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>
                {isEs ? 'Escribir para próximo viaje' : 'Écrire pour une course'}
              </span>
            </button>
          )}
          {driver.driverPhone && (
            <a
              href={`tel:${driver.driverPhone}`}
              onClick={() => logButtonAction('Llamar conductor anterior', driver.driverId)}
              aria-label={t.call}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00A651] active:scale-95"
            >
              <Phone className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full w-full flex-col bg-white">
      <header className="pt-safe shrink-0 border-b border-neutral-100 bg-white px-5 pb-3 pt-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold tracking-tight text-neutral-950">
            {t.menuMyTrips}
          </h1>
          <span className="rounded-lg bg-neutral-100 px-2.5 py-1 text-xs font-extrabold text-neutral-700">
            {config.cityLabel}
          </span>
        </div>

        {!isDriver && (
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto rounded-2xl bg-neutral-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('available')}
              className={`flex shrink-0 items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors ${
                subTab === 'available'
                  ? 'bg-white text-[#008A43] shadow-sm'
                  : 'text-neutral-500'
              }`}
            >
              <span className="inline-block h-2 w-2 rounded-full bg-[#00A651]" />
              <span>
                {isEs ? 'Disponibles' : 'Disponibles'} ({sortedAvailableDrivers.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors ${
                subTab === 'history'
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-500'
              }`}
            >
              {isEs ? 'Historial' : 'Historique'} ({rideHistory.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('drivers')}
              className={`shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors ${
                subTab === 'drivers'
                  ? 'bg-white text-neutral-950 shadow-sm'
                  : 'text-neutral-500'
              }`}
            >
              {isEs ? 'Anteriores' : 'Anciens'} ({pastDrivers.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('favorites')}
              className={`shrink-0 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors ${
                subTab === 'favorites'
                  ? 'bg-white text-rose-600 shadow-sm'
                  : 'text-neutral-500'
              }`}
            >
              {isEs ? 'Favoritos' : 'Favoris'} ({favoriteDrivers.length})
            </button>
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4">
        {!isDriver && subTab === 'available' ? (
          sortedAvailableDrivers.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-neutral-200 bg-neutral-50/60 px-6 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-neutral-400 shadow-sm ring-1 ring-neutral-200">
                <MapPin className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-extrabold text-neutral-800">
                {isEs
                  ? 'No hay conductores en línea en tu zona ahora mismo.'
                  : 'Aucun chauffeur en ligne dans votre zone pour le moment.'}
              </p>
              <p className="mt-1.5 text-xs font-medium text-neutral-500">
                {isEs
                  ? 'Los taxis y motos disponibles en Bamako aparecerán aquí en tiempo real para chatear y acordar una recogida.'
                  : 'Les taxis et moto-taxis disponibles à Bamako s’afficheront ici en temps réel pour discuter et fixer une prise en charge.'}
              </p>
              <button
                type="button"
                onClick={onGoHome}
                className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-6 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
              >
                <Home className="h-4 w-4" />
                <span>{t.navHome}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-semibold text-[#008A43]">
                {isEs
                  ? 'Elige un conductor disponible en tu zona para chatear y acordar una hora exacta de recogida.'
                  : 'Choisissez un chauffeur disponible à Bamako pour discuter et fixer une heure précise de prise en charge.'}
              </div>
              {sortedAvailableDrivers.map(({ driver: d, distanceKm, isFree }) => {
                const favObj = buildFavoriteFromProfile(d);
                const isFav = favoriteIds.has(d.uid);
                const isBusy = busyFavId === d.uid;
                const vehicleLabel =
                  d.vehicleType === 'moto'
                    ? 'Jakarta'
                    : d.vehicleType === 'confort'
                      ? 'Confort'
                      : 'Taxi';
                return (
                  <div
                    key={d.uid}
                    className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <div className="relative shrink-0">
                        <img
                          src={d.photoUrl || DEFAULT_DRIVER_AVATAR}
                          alt={d.displayName}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              DEFAULT_DRIVER_AVATAR;
                          }}
                          className="h-13 w-13 rounded-full object-cover ring-2 ring-emerald-100"
                        />
                        <span
                          className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white ${
                            isFree ? 'bg-[#00A651]' : 'bg-amber-500'
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-base font-extrabold text-neutral-950">
                            {d.displayName || (isEs ? 'Conductor' : 'Chauffeur')}
                          </p>
                          {d.driverVerified && (
                            <ShieldCheck className="h-4 w-4 shrink-0 text-[#00A651]" />
                          )}
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              isFree
                                ? 'bg-emerald-50 text-[#008A43]'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {isFree
                              ? isEs
                                ? 'Libre'
                                : 'Libre'
                              : isEs
                                ? 'Ocupado'
                                : 'Occupé'}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-semibold text-neutral-500">
                          {[vehicleLabel, d.vehicleModel, d.vehicleColor, d.vehiclePlate]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-bold text-neutral-600">
                          <span className="inline-flex items-center gap-1 text-amber-600">
                            <Star className="h-3.5 w-3.5 fill-[#FCD116] text-[#FCD116]" />
                            {Number(d.rating || 4.9).toFixed(1)}
                          </span>
                          {distanceKm !== null && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 text-[#008A43]">
                                <MapPin className="h-3.5 w-3.5" />
                                {formatDistance(distanceKm)}
                              </span>
                            </>
                          )}
                          {d.completedRides > 0 && (
                            <>
                              <span>·</span>
                              <span>
                                {d.completedRides} {isEs ? 'viajes' : 'courses'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {onToggleFavoriteDriver && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleFav(favObj)}
                          aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full active:scale-95 ${
                            isFav
                              ? 'bg-rose-50 text-rose-600'
                              : 'bg-neutral-100 text-neutral-500'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                          )}
                        </button>
                      )}
                    </div>

                    {onMessageDriver && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => {
                            logButtonAction('Chatear y planificar con conductor disponible', d.uid);
                            onMessageDriver(favObj);
                          }}
                          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#00A651] px-4 text-xs font-extrabold text-white shadow-sm active:scale-[0.98]"
                        >
                          <CalendarClock className="h-4 w-4 shrink-0" />
                          <span>
                            {isEs
                              ? 'Chatear y acordar recogida'
                              : 'Discuter & planifier une prise en charge'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : !isDriver && subTab === 'drivers' ? (
          pastDrivers.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-neutral-200 bg-neutral-50/60 px-6 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-neutral-400 shadow-sm ring-1 ring-neutral-200">
                <UserCheck className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-neutral-700">
                {isEs
                  ? 'Aquí verás a tus antiguos conductores después de tu primer viaje.'
                  : 'Retrouve ici tes anciens chauffeurs après ta première course.'}
              </p>
              <button
                type="button"
                onClick={onGoHome}
                className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-6 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
              >
                <Home className="h-4 w-4" />
                <span>{t.navHome}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">{pastDrivers.map(renderDriverCard)}</div>
          )
        ) : !isDriver && subTab === 'favorites' ? (
          favoriteDrivers.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-neutral-200 bg-neutral-50/60 px-6 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-rose-400 shadow-sm ring-1 ring-neutral-200">
                <Heart className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-neutral-700">
                {isEs
                  ? 'Aún no tienes conductores favoritos.'
                  : 'Aucun chauffeur favori pour le moment.'}
              </p>
              <p className="mt-1 text-xs font-medium text-neutral-500">
                {isEs
                  ? 'Pulsa el corazón en tus antiguos conductores para guardarlos y escribirles rápido.'
                  : 'Appuie sur le cœur d’un ancien chauffeur pour le garder en favori.'}
              </p>
              {pastDrivers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSubTab('drivers')}
                  className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-5 text-sm font-extrabold text-white active:scale-[0.98]"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>
                    {isEs ? 'Ver antiguos conductores' : 'Voir anciens chauffeurs'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">{favoriteDrivers.map(renderDriverCard)}</div>
          )
        ) : (
          <>
            {/* Quick Summary Strip */}
            {rideHistory.length > 0 && (
              <div className="mb-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-3.5">
                  <p className="text-xs font-bold text-neutral-500">
                    {t.menuMyTrips}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-neutral-950">
                    {stats.completedCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-neutral-200 bg-emerald-50/60 p-3.5">
                  <p className="text-xs font-bold text-[#008A43]">
                    {isDriver ? t.earnedTodayPaidLabel : t.receiptTotalLabel}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#00A651]">
                    {formatMoney(isDriver ? stats.todayAmount : stats.totalAmount, currency)}
                  </p>
                </div>
              </div>
            )}

            {rideHistory.length === 0 ? (
              <div className="mt-6 rounded-3xl border border-neutral-200 bg-neutral-50/60 px-6 py-10 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-neutral-400 shadow-sm ring-1 ring-neutral-200">
                  <Clock className="h-7 w-7" />
                </div>
                <p className="mt-4 text-base font-bold text-neutral-700">
                  {t.noHistoryHint}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Ir a Inicio desde Viajes vacío');
                    onGoHome();
                  }}
                  className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-6 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
                >
                  <Home className="h-4 w-4" />
                  <span>{t.navHome}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
                {rideHistory.slice(0, 40).map((r) => {
                  const hasDriver = !isDriver && Boolean(r.driverId && r.driverName);
                  const isFav = hasDriver && favoriteIds.has(r.driverId);
                  const driverObj = hasDriver ? buildDriverFromRide(r, 1) : null;
                  return (
                    <div key={r.id} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-base font-bold text-neutral-950">
                            {r.pickupLabel} → {r.dropoffLabel}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-neutral-500">
                            {formatRideStatus(r.status, mode)} ·{' '}
                            {getPaymentOption(r.paymentMethod, mode).shortLabel}
                            {r.distanceKm > 0 ? ` · ${formatDistance(r.distanceKm)}` : ''}
                          </p>
                          {hasDriver && (
                            <div className="mt-2 flex items-center gap-2">
                              <img
                                src={r.driverPhoto || DEFAULT_DRIVER_AVATAR}
                                alt={r.driverName}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src =
                                    DEFAULT_DRIVER_AVATAR;
                                }}
                                className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-neutral-200"
                              />
                              <p className="truncate text-xs font-bold text-neutral-700">
                                {r.driverName}
                                {r.driverPlate ? ` · ${r.driverPlate}` : ''}
                              </p>
                            </div>
                          )}
                          {isDriver && r.passengerName && (
                            <p className="mt-0.5 truncate text-xs font-semibold text-neutral-600">
                              {t.passengerLabel} {r.passengerName}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-base font-extrabold tabular-nums text-neutral-950">
                          {formatMoney(r.priceFcfa, r.currency ?? currency)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {r.status === 'completed' && (
                            <span
                              className={`rounded-lg px-2 py-1 text-xs font-extrabold ${
                                r.paymentStatus === 'paid'
                                  ? 'bg-emerald-50 text-[#008A43]'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {r.paymentStatus === 'paid'
                                ? t.paidStatusBadge
                                : t.pendingPaymentBadge}
                            </span>
                          )}
                          {r.reviewRating && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">
                              <Star className="h-3.5 w-3.5 fill-[#FCD116] text-[#FCD116]" />
                              {r.reviewRating}/5
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {driverObj && onToggleFavoriteDriver && (
                            <button
                              type="button"
                              disabled={busyFavId === driverObj.driverId}
                              onClick={() => void handleToggleFav(driverObj)}
                              aria-label={
                                isFav
                                  ? isEs
                                    ? 'Quitar de favoritos'
                                    : 'Retirer des favoris'
                                  : isEs
                                    ? 'Añadir a favoritos'
                                    : 'Ajouter aux favoris'
                              }
                              className={`flex h-8 w-8 items-center justify-center rounded-xl active:scale-95 ${
                                isFav
                                  ? 'bg-rose-50 text-rose-600'
                                  : 'bg-neutral-100 text-neutral-500'
                              }`}
                            >
                              <Heart
                                className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`}
                              />
                            </button>
                          )}
                          {driverObj && onMessageDriver && (
                            <button
                              type="button"
                              onClick={() => onMessageDriver(driverObj)}
                              className="inline-flex h-8 items-center gap-1 rounded-xl bg-neutral-100 px-2.5 text-xs font-extrabold text-neutral-900 active:scale-95"
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-[#00A651]" />
                              <span>{isEs ? 'Escribir' : 'Écrire'}</span>
                            </button>
                          )}
                          {r.status === 'completed' && !isDriver && onOpenRideReceipt && (
                            <button
                              type="button"
                              onClick={() => {
                                logButtonAction(`Abrir recibo desde Viajes: ${r.id}`);
                                onOpenRideReceipt(r);
                              }}
                              className="h-8 rounded-xl bg-emerald-50 px-3 text-xs font-extrabold text-[#008A43] active:scale-95"
                            >
                              {t.viewReceiptBtn}
                            </button>
                          )}
                          {r.status === 'completed' && isDriver && (
                            <button
                              type="button"
                              disabled={downloadingId === r.id}
                              onClick={() => {
                                logButtonAction(`Descargar recibo conductor: ${r.id}`);
                                void handleDownloadDriverReceipt(r);
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-neutral-100 px-3 text-xs font-extrabold text-neutral-900 active:scale-95"
                            >
                              {downloadingId === r.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : downloadedIds[r.id] ? (
                                <Check className="h-3.5 w-3.5 text-[#00A651]" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                              <span>{t.downloadReceiptBtn}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
