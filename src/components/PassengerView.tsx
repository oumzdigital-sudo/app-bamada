import {
  collection,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Bell,
  Bike,
  Briefcase,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Home,
  Loader2,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Phone,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CANARY_ISLANDS,
  getSafePaymentForMode,
  type AppModeConfig,
} from '../config';
import {
  DEFAULT_DRIVER_AVATAR,
  calculateFareForMode,
  findNearestNeighborhood,
  formatDistance,
  formatMoney,
  getPaymentOption,
  getVehicleOption,
  haversineKm,
} from '../data/locations';
import { db } from '../firebase';
import {
  isSafeHttpsUrl,
  type PayDunyaCheckoutResult,
} from '../services/paydunyaService';
import type {
  CanaryIsland,
  CurrencyCode,
  GpsPosition,
  GpsStatus,
  LatLngPoint,
  PaymentMethod,
  PaymentRecord,
  Ride,
  RideMessage,
  UserPrivateInfo,
  UserProfile,
  VehicleType,
} from '../types';
import {
  logButtonAction,
  playMessageDingSound,
  playPassengerMatchSound,
  unlockAudio,
  vibrateDevice,
} from '../utils/alerts';
import { showPwaNotification } from '../utils/notifications';
import {
  buildSmsHref,
  formatRideConfirmationSms,
} from '../services/smsService';
import { DestinationSheet } from './DestinationSheet';
import { LiveMap } from './LiveMap';
import { PaymentFlowModal } from './PaymentFlowModal';
import { RideChatModal } from './RideChatModal';

export type SavedPlaceSlot = 'home' | 'work' | 'favorite';
export type SavedPlacesMap = Partial<Record<SavedPlaceSlot, LatLngPoint>>;
export const SAVED_PLACES_STORAGE_KEY = 'bamakoride_saved_places';

export function readSavedPlaces(): SavedPlacesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SAVED_PLACES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: SavedPlacesMap = {};
    for (const slot of ['home', 'work', 'favorite'] as SavedPlaceSlot[]) {
      const candidate = parsed[slot] as Partial<LatLngPoint> | undefined;
      if (
        candidate &&
        typeof candidate.lat === 'number' &&
        typeof candidate.lng === 'number' &&
        typeof candidate.label === 'string' &&
        typeof candidate.city === 'string'
      ) {
        result[slot] = {
          lat: candidate.lat,
          lng: candidate.lng,
          label: candidate.label,
          city: candidate.city,
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function writeSavedPlaces(places: SavedPlacesMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_PLACES_STORAGE_KEY, JSON.stringify(places));
  } catch {
    // Ignore storage restriction
  }
}

interface PassengerViewProps {
  config: AppModeConfig;
  activeIsland: CanaryIsland;
  onChangeIsland: (island: CanaryIsland) => void;
  profile: UserProfile;
  privateInfo: UserPrivateInfo | null;
  gps: GpsPosition;
  gpsStatus: GpsStatus;
  onRefreshGps: () => void;
  activeRide: Ride | null;
  activePayment?: PaymentRecord | null;
  onStartOrangeMoneyPayment?: (ride: Ride) => Promise<PayDunyaCheckoutResult>;
  completedRideToPay: Ride | null;
  lastCompletedRide: Ride | null;
  nearbyDrivers: UserProfile[];
  onOpenSettings: (
    initialSection?: 'menu' | 'trips' | 'payments' | 'addresses'
  ) => void;
  onCreateRide: (payload: {
    pickup: LatLngPoint;
    dropoff: LatLngPoint;
    vehicleType: VehicleType;
    paymentMethod: PaymentMethod;
    distanceKm: number;
    durationMin: number;
    price: number;
    currency: CurrencyCode;
  }) => Promise<void>;
  onCancelRide: (rideId: string) => Promise<void>;
  onConfirmStartRide: (ride: Ride) => Promise<void>;
  onConfirmFinishRide: (ride: Ride) => Promise<void>;
  onConfirmPayment: (rideId: string, paymentRef: string) => Promise<void>;
  onSubmitReview: (rideId: string, rating: number, comment: string) => Promise<void>;
  onTriggerSos: (rideId: string) => Promise<void>;
  onEnableShare: (ride: Ride) => Promise<string>;
  onPreviewTrack: (shareToken: string) => void;
  onOpenReceipt: (ride: Ride) => void;
  onDismissReceipt: () => void;
}

export function PassengerView({
  config,
  activeIsland,
  onChangeIsland,
  profile,
  privateInfo,
  gps,
  gpsStatus,
  onRefreshGps,
  activeRide,
  activePayment = null,
  onStartOrangeMoneyPayment,
  completedRideToPay,
  lastCompletedRide,
  nearbyDrivers,
  onOpenSettings,
  onCreateRide,
  onCancelRide,
  onConfirmStartRide,
  onConfirmFinishRide,
  onConfirmPayment,
  onSubmitReview,
  onTriggerSos,
  onEnableShare,
  onPreviewTrack,
  onOpenReceipt,
  onDismissReceipt,
}: PassengerViewProps) {
  const { t, mode, vehicles, payments, mapCenter, fallbackPickup, currency } = config;

  const [customPickup, setCustomPickup] = useState<LatLngPoint | null>(null);
  const [dropoff, setDropoff] = useState<LatLngPoint | null>(null);
  const [vehicleType, setVehicleType] = useState<VehicleType>('moto');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() =>
    getSafePaymentForMode(mode, profile.defaultPayment)
  );
  const [savedPlaces, setSavedPlaces] = useState<SavedPlacesMap>(() => readSavedPlaces());
  const [sheetMode, setSheetMode] = useState<
    'pickup' | 'dropoff' | 'save_home' | 'save_work' | 'save_favorite' | null
  >(null);
  const [pickingOnMap, setPickingOnMap] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingStep, setConfirmingStep] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [earlyPayOpen, setEarlyPayOpen] = useState(false);
  const [mapFocusMode, setMapFocusMode] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [driverDetailsOpen, setDriverDetailsOpen] = useState(false);
  const [shareModalToken, setShareModalToken] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [sosConfirmOpen, setSosConfirmOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [orderValidationError, setOrderValidationError] = useState<string | null>(null);
  const [messageBanner, setMessageBanner] = useState<string | null>(null);
  const [rideMessages, setRideMessages] = useState<RideMessage[]>([]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [copiedOrangePhone, setCopiedOrangePhone] = useState(false);
  const [paydunyaLoading, setPaydunyaLoading] = useState(false);
  const [paydunyaMessage, setPaydunyaMessage] = useState<{
    kind: 'info' | 'error';
    text: string;
  } | null>(null);
  const [localCheckoutUrl, setLocalCheckoutUrl] = useState<string | null>(null);
  const lastStatusRef = useRef<string | null>(null);
  const lastDriverStartReqRef = useRef<boolean>(false);
  const lastDriverFinishReqRef = useRef<boolean>(false);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    setCustomPickup(null);
    setDropoff(null);
    setSheetMode(null);
    setPickingOnMap(false);
    setPaymentMethod((prev) =>
      getSafePaymentForMode(mode, getSafePaymentForMode(mode, prev))
    );
  }, [mode, activeIsland]);

  useEffect(() => {
    setPaymentMethod(getSafePaymentForMode(mode, profile.defaultPayment));
  }, [mode, profile.defaultPayment]);

  // Live subscription to active ride chat messages with automatic retry on transient errors
  const activeRideId = activeRide?.id ?? null;
  const activeDriverName = activeRide?.driverName ?? '';
  useEffect(() => {
    seenMsgIdsRef.current.clear();
    if (!activeRideId) {
      setRideMessages([]);
      setMessageBanner(null);
      return;
    }

    let initialized = false;
    let disposed = false;
    let retryTimer: number | null = null;
    let currentUnsub: (() => void) | null = null;

    const subscribe = () => {
      if (disposed) return;
      const q = query(collection(db, 'rides', activeRideId, 'messages'), limit(80));
      currentUnsub = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<RideMessage, 'id'>) }))
            .sort(
              (a, b) =>
                (a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER) -
                (b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER)
            );
          setRideMessages(rows);

          if (!initialized) {
            for (const r of rows) seenMsgIdsRef.current.add(r.id);
            initialized = true;
            return;
          }

          for (const r of rows) {
            if (!seenMsgIdsRef.current.has(r.id)) {
              seenMsgIdsRef.current.add(r.id);
              if (r.senderId !== profile.uid && !r.isRead && !chatOpenRef.current) {
                playMessageDingSound();
                vibrateDevice([200, 100, 200]);
                const sender = activeDriverName || r.senderName;
                setMessageBanner(`${t.newMessageFrom} ${sender}`);
                window.setTimeout(() => setMessageBanner(null), 5000);
              }
            }
          }
        },
        (err) => {
          console.warn('Passenger chat listener error, retrying:', err);
          if (!disposed) {
            retryTimer = window.setTimeout(subscribe, 2500);
          }
        }
      );
    };

    subscribe();

    return () => {
      disposed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      currentUnsub?.();
    };
  }, [activeRideId, activeDriverName, profile.uid, t.newMessageFrom]);

  const unreadCount = useMemo(
    () =>
      rideMessages.filter((m) => m.senderId !== profile.uid && !m.isRead).length,
    [rideMessages, profile.uid]
  );

  useEffect(() => {
    const status = activeRide?.status ?? null;
    if (
      status &&
      lastStatusRef.current &&
      status !== lastStatusRef.current &&
      (status === 'accepted' || status === 'arriving' || status === 'in_progress')
    ) {
      playPassengerMatchSound();
      vibrateDevice([220, 100, 220]);
      const statusMessage =
        status === 'accepted'
          ? `${activeRide?.driverName || 'Votre chauffeur'} a accepté votre course.`
          : status === 'arriving'
            ? `${activeRide?.driverName || 'Votre chauffeur'} est arrivé au point de départ.`
            : 'Votre course a commencé. Bon trajet à Bamako !';
      showPwaNotification('Bamada', statusMessage, `ride-status-${activeRide?.id ?? 'active'}`);
      if (status === 'accepted') {
        setMapFocusMode(false);
      }
    }
    lastStatusRef.current = status;
  }, [activeRide?.status, activeRide?.driverName, activeRide?.id]);

  useEffect(() => {
    const startReq = Boolean(
      activeRide?.status === 'arriving' &&
        activeRide.driverStartRequested &&
        !activeRide.passengerStartConfirmed
    );
    const finishReq = Boolean(
      activeRide?.status === 'in_progress' &&
        activeRide.driverFinishRequested &&
        !activeRide.passengerFinishConfirmed
    );
    if (
      (startReq && !lastDriverStartReqRef.current) ||
      (finishReq && !lastDriverFinishReqRef.current)
    ) {
      playPassengerMatchSound();
      vibrateDevice([260, 110, 260]);
      showPwaNotification(
        'Bamada',
        startReq
          ? 'Votre chauffeur demande de confirmer le départ de la course.'
          : 'Votre chauffeur demande de confirmer la fin de la course.',
        `ride-confirm-${activeRide?.id ?? 'active'}`
      );
    }
    lastDriverStartReqRef.current = startReq;
    lastDriverFinishReqRef.current = finishReq;
  }, [
    activeRide?.status,
    activeRide?.driverStartRequested,
    activeRide?.passengerStartConfirmed,
    activeRide?.driverFinishRequested,
    activeRide?.passengerFinishConfirmed,
  ]);

  useEffect(() => {
    setConfirmError(null);
    if (activeRide) {
      setPickingOnMap(false);
      setSheetMode(null);
    }
    if (!activeRide || activeRide.status !== 'in_progress') {
      setEarlyPayOpen(false);
    }
  }, [activeRide]);

  useEffect(() => {
    setDriverDetailsOpen(false);
    setShareModalToken(null);
    setSosConfirmOpen(false);
    setChatOpen(false);
    setMapFocusMode(false);
    setConfirmError(null);
    setEarlyPayOpen(false);
  }, [activeRideId]);

  useEffect(() => {
    if (completedRideToPay) {
      setPickingOnMap(false);
      setSheetMode(null);
      setDriverDetailsOpen(false);
      setShareModalToken(null);
      setSosConfirmOpen(false);
      setChatOpen(false);
      setMessageBanner(null);
      setConfirmError(null);
      setEarlyPayOpen(false);
    }
  }, [completedRideToPay]);

  const pickup: LatLngPoint = useMemo(() => {
    if (customPickup) return customPickup;
    if (gpsStatus === 'live') {
      const distToRegion = haversineKm(
        gps.lat,
        gps.lng,
        mapCenter.lat,
        mapCenter.lng
      );
      if (distToRegion <= 120) {
        const near = findNearestNeighborhood(gps.lat, gps.lng, 2.5, mode);
        return {
          lat: gps.lat,
          lng: gps.lng,
          label: near ? near.label : t.gpsLocationLabel,
          city: near ? near.city : fallbackPickup.city,
        };
      }
    }
    return fallbackPickup;
  }, [
    customPickup,
    gpsStatus,
    gps.lat,
    gps.lng,
    mapCenter.lat,
    mapCenter.lng,
    mode,
    t.gpsLocationLabel,
    fallbackPickup,
  ]);

  const estimate = useMemo(() => {
    if (!dropoff) {
      const v = getVehicleOption(vehicleType, mode);
      return {
        price: v.basePrice,
        durationMin: vehicleType === 'moto' ? 5 : 8,
        roadKm: 0,
        currency,
      };
    }
    const rawKm = haversineKm(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng);
    return calculateFareForMode(rawKm, vehicleType, mode);
  }, [pickup.lat, pickup.lng, dropoff, vehicleType, mode, currency]);

  const handleOrder = async () => {
    void unlockAudio();
    if (!dropoff || !vehicleType || !profile?.uid) {
      setOrderValidationError(t.chooseDestAndVehicleError);
      return;
    }
    setOrderValidationError(null);
    setOrdering(true);
    try {
      await onCreateRide({
        pickup,
        dropoff,
        vehicleType,
        paymentMethod,
        distanceKm: estimate.roadKm,
        durationMin: estimate.durationMin,
        price: estimate.price,
        currency: estimate.currency,
      });
      setPickingOnMap(false);
      setSheetMode(null);
      setMapFocusMode(false);
      vibrateDevice(100);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      if (msg.includes('NO_ACTIVE_SESSION')) {
        setOrderValidationError(
          mode === 'espana'
            ? 'Tu sesión caducó. Vuelve a iniciar sesión para pedir viaje.'
            : 'Votre session a expiré. Reconnectez-vous pour commander.'
        );
      } else if (msg.includes('ACTIVE_RIDE_EXISTS')) {
        setOrderValidationError(
          mode === 'espana'
            ? 'Ya tienes un viaje o búsqueda activa.'
            : 'Vous avez déjà une course ou recherche active.'
        );
      } else if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setOrderValidationError(
          mode === 'espana'
            ? 'Permiso denegado al enviar el viaje. Recarga la página e inténtalo de nuevo.'
            : 'Permission refusée lors de la commande. Rechargez la page et réessayez.'
        );
      } else {
        setOrderValidationError(t.orderError);
      }
    } finally {
      setOrdering(false);
    }
  };

  const handleCancel = async () => {
    if (!activeRide || cancelling) return;
    setCancelling(true);
    try {
      await onCancelRide(activeRide.id);
      setMapFocusMode(false);
      setChatOpen(false);
      setDriverDetailsOpen(false);
      setShareModalToken(null);
    } catch {
      showToast(t.orderError);
    } finally {
      setCancelling(false);
    }
  };

  const handleOpenShare = async () => {
    if (!activeRide || shareBusy) return;
    setShareBusy(true);
    try {
      const token = await onEnableShare(activeRide);
      setShareModalToken(token);
    } catch {
      showToast(t.orderError);
    } finally {
      setShareBusy(false);
    }
  };

  const shareUrl = useMemo(() => {
    if (!shareModalToken || typeof window === 'undefined') return '';
    return `${window.location.origin}/?track=${shareModalToken}`;
  }, [shareModalToken]);

  const handleConfirmSos = async () => {
    if (!activeRide) return;
    setSosConfirmOpen(false);
    vibrateDevice([400, 150, 400]);
    try {
      await onTriggerSos(activeRide.id);
      showToast(t.sosSent);
    } catch {
      showToast(t.sosFallback);
    }
  };

  const handleMapPick = (lat: number, lng: number) => {
    if (!pickingOnMap) return;
    const near = findNearestNeighborhood(lat, lng, 1.8, mode);
    setDropoff({
      lat,
      lng,
      label: near ? near.label : t.pointOnMap,
      city: near ? near.city : fallbackPickup.city,
    });
    setPickingOnMap(false);
  };

  const mapPickup: LatLngPoint = activeRide
    ? {
        lat: activeRide.pickupLat,
        lng: activeRide.pickupLng,
        label: activeRide.pickupLabel,
        city: activeRide.city,
      }
    : pickup;

  const mapDropoff: LatLngPoint | null = activeRide
    ? {
        lat: activeRide.dropoffLat,
        lng: activeRide.dropoffLng,
        label: activeRide.dropoffLabel,
        city: activeRide.city,
      }
    : dropoff;

  const activeDriverPoint =
    activeRide && (activeRide.driverLat !== 0 || activeRide.driverLng !== 0)
      ? { lat: activeRide.driverLat, lng: activeRide.driverLng }
      : null;

  const routeFrom =
    activeRide &&
    (activeRide.status === 'accepted' || activeRide.status === 'arriving') &&
    activeDriverPoint
      ? activeDriverPoint
      : mapPickup;

  const routeTo =
    activeRide &&
    (activeRide.status === 'accepted' || activeRide.status === 'arriving') &&
    activeDriverPoint
      ? mapPickup
      : mapDropoff;

  const bottomPaddingPx = activeRide
    ? activeRide.status === 'searching'
      ? 295
      : mapFocusMode || activeRide.status === 'in_progress'
        ? 250
        : 340
    : pickingOnMap
      ? 96
      : dropoff
        ? 420
        : 220;

  const libreDrivers = useMemo(
    () =>
      nearbyDrivers.filter(
        (d) =>
          d.availabilityStatus !== 'ocupado' &&
          (mode !== 'espana' || !d.island || d.island === activeIsland)
      ),
    [nearbyDrivers, mode, activeIsland]
  );

  const within3KmCount = libreDrivers.filter(
    (d) => haversineKm(d.lastLat, d.lastLng, pickup.lat, pickup.lng) <= 3
  ).length;

  const activeRideCurrency: CurrencyCode = activeRide?.currency ?? currency;

  const savedShortcuts: {
    slot: SavedPlaceSlot;
    label: string;
    sheetKey: 'save_home' | 'save_work' | 'save_favorite';
    icon: typeof Home;
  }[] = [
    { slot: 'home', label: t.tabHome, sheetKey: 'save_home', icon: Home },
    { slot: 'work', label: t.tabWork, sheetKey: 'save_work', icon: Briefcase },
    { slot: 'favorite', label: t.tabFavorites, sheetKey: 'save_favorite', icon: Star },
  ];

  const handleShortcutTap = (
    slot: SavedPlaceSlot,
    sheetKey: 'save_home' | 'save_work' | 'save_favorite'
  ) => {
    const saved = savedPlaces[slot];
    if (saved) {
      logButtonAction(`Elegir destino guardado: ${slot}`);
      setDropoff(saved);
      setOrderValidationError(null);
    } else {
      logButtonAction(`Configurar destino guardado: ${slot}`);
      setSheetMode(sheetKey);
    }
  };

  const hasUnreadReceipt = Boolean(
    lastCompletedRide &&
      (lastCompletedRide.paymentStatus !== 'paid' || !lastCompletedRide.reviewRating)
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#EAECE9]">
      <LiveMap
        appMode={mode}
        modeCenter={mapCenter}
        userGps={gps}
        gpsLive={gpsStatus === 'live'}
        pickup={mapPickup}
        dropoff={mapDropoff}
        driverPoint={activeDriverPoint}
        nearbyDrivers={activeRide ? [] : libreDrivers}
        routeFrom={routeFrom}
        routeTo={routeTo}
        pickingOnMap={pickingOnMap}
        bottomPaddingPx={bottomPaddingPx}
        mapPickInstruction={t.mapPickInstruction}
        recenterLabel={t.recenterLabel}
        onMapPick={handleMapPick}
        onRecenter={onRefreshGps}
      />

      {/* SCREEN 3 TOP HEADER & FLOATING SEARCH BAR */}
      {!activeRide && !dropoff && !pickingOnMap && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[450]">
          <header className="pt-safe pointer-events-auto flex items-center justify-between gap-2 border-b border-neutral-100 bg-white/95 px-4 pb-3 shadow-sm backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                logButtonAction('Abrir menú perfil');
                onOpenSettings('menu');
              }}
              aria-label={t.myProfileTitle}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#00A651] text-white">
                <MapPin className="h-4 w-4 stroke-[2.5]" />
              </span>
              <span className="truncate text-lg font-extrabold tracking-tight text-neutral-950">
                Bamada
              </span>
              {mode === 'espana' && (
                <select
                  aria-label={t.islandLabel}
                  value={activeIsland}
                  onChange={(e) => {
                    const next = e.target.value as CanaryIsland;
                    logButtonAction(`Cambiar isla Pasajero: ${next}`);
                    onChangeIsland(next);
                  }}
                  className="h-8 max-w-[118px] rounded-xl border border-neutral-200 bg-neutral-50 px-2 text-xs font-extrabold text-neutral-900 focus:border-[#00A651] focus:outline-none"
                >
                  {CANARY_ISLANDS.map((isl) => (
                    <option key={isl} value={isl}>
                      {isl}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (lastCompletedRide) {
                  logButtonAction('Abrir recibo/reseña desde campana', lastCompletedRide.id);
                  onOpenReceipt(lastCompletedRide);
                } else {
                  logButtonAction('Abrir historial desde campana');
                  onOpenSettings('trips');
                }
              }}
              aria-label={t.viewReceiptBtn}
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
            >
              <Bell className="h-5 w-5" />
              {hasUnreadReceipt && (
                <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-[#00A651] ring-2 ring-white" />
              )}
            </button>
          </header>

          {/* Floating "¿Dónde vas?" search bar + pickup strip */}
          <div className="space-y-2 px-4 pt-3">
            <button
              type="button"
              onClick={() => {
                logButtonAction('Abrir selector ¿Dónde vas?');
                setSheetMode('dropoff');
              }}
              className="pointer-events-auto flex h-14 w-full items-center gap-3 rounded-2xl bg-white px-4 text-left shadow-xl ring-1 ring-black/10 transition-transform active:scale-[0.99]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00A651]">
                <Search className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1 truncate text-base font-extrabold text-neutral-800">
                {t.whereToQuestion}
              </span>
              <ArrowRight className="h-5 w-5 shrink-0 text-[#00A651]" />
            </button>

            <button
              type="button"
              onClick={() => {
                logButtonAction('Elegir punto de recogida');
                setPickingOnMap(false);
                setSheetMode('pickup');
              }}
              className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs font-bold text-neutral-800 shadow-md ring-1 ring-black/10 backdrop-blur-md active:scale-[0.99]"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#00A651]" />
              <span className="truncate">{pickup.label}</span>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
            </button>
          </div>
        </div>
      )}

      {/* Cancel map pin picking bar */}
      {pickingOnMap && !activeRide && (
        <div className="absolute inset-x-4 bottom-5 z-[500]">
          <button
            type="button"
            onClick={() => {
              logButtonAction('Cancelar selección en mapa');
              setPickingOnMap(false);
            }}
            className="h-14 w-full rounded-2xl bg-white text-base font-extrabold text-neutral-950 shadow-xl ring-1 ring-black/10"
          >
            {t.cancel}
          </button>
        </div>
      )}

      {/* Top incoming chat notification */}
      {messageBanner && !completedRideToPay && (
        <div className="pt-safe absolute inset-x-4 top-2 z-[860]">
          <button
            type="button"
            onClick={() => {
              logButtonAction('Abrir chat desde notificación');
              setMessageBanner(null);
              setChatOpen(true);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#00A651] px-4 py-3 text-left text-white shadow-2xl ring-2 ring-white"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <MessageCircle className="h-5 w-5 shrink-0" />
              <span className="truncate text-base font-extrabold">
                {messageBanner}
              </span>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0" />
          </button>
        </div>
      )}

      {/* Toast message */}
      {toast && (
        <div className="absolute inset-x-4 top-24 z-[850] flex justify-center">
          <div className="rounded-2xl bg-neutral-950 px-5 py-3 text-center text-base font-bold text-white shadow-xl">
            {toast}
          </div>
        </div>
      )}

      {/* SCREEN 3 BOTTOM DOCK: Casa / Trabajo / Favoritos */}
      {!activeRide && !dropoff && !pickingOnMap && (
        <div className="absolute inset-x-0 bottom-0 z-[500] rounded-t-[28px] bg-white pb-1 pt-3 shadow-[0_-10px_32px_rgba(0,0,0,0.14)]">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />

          <div className="px-4 pb-2.5">
            <button
              type="button"
              onClick={() => {
                logButtonAction('Abrir lista de conductores disponibles');
                onOpenSettings('trips');
              }}
              className="flex h-11 w-full items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 text-left active:scale-[0.98]"
            >
              <span className="flex min-w-0 items-center gap-2 text-xs font-extrabold text-[#008A43]">
                <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#00A651]" />
                <span className="truncate">
                  {mode === 'espana'
                    ? `Conductores disponibles (${libreDrivers.length}) · Chatear y acordar hora`
                    : `Chauffeurs disponibles (${libreDrivers.length}) · Discuter & planifier`}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#00A651]" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 px-4 pb-3">
            {savedShortcuts.map((item) => {
              const Icon = item.icon;
              const saved = savedPlaces[item.slot];
              return (
                <div
                  key={item.slot}
                  className="relative flex flex-col rounded-2xl border border-neutral-200 bg-neutral-50/70 p-2.5 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handleShortcutTap(item.slot, item.sheetKey)}
                    className="flex flex-col items-start text-left active:scale-[0.98]"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-[#00A651]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="mt-2 block w-full truncate text-sm font-extrabold text-neutral-950">
                      {item.label}
                    </span>
                    <span className="block w-full truncate text-[11px] font-medium text-neutral-500">
                      {saved ? saved.label : t.savedPlaceTapHint}
                    </span>
                  </button>
                  {saved && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        logButtonAction(`Editar acceso rápido: ${item.slot}`);
                        setSheetMode(item.sheetKey);
                      }}
                      aria-label={item.label}
                      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-neutral-500 shadow-sm ring-1 ring-neutral-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SCREEN 4: VEHICLE SELECTION SHEET (when destination is picked) */}
      {!activeRide && dropoff && !pickingOnMap && (
        <>
          <div className="pt-safe pointer-events-none absolute inset-x-4 top-0 z-[460] flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                logButtonAction('Volver al inicio desde vehículos');
                setDropoff(null);
              }}
              aria-label={t.backBtn}
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-neutral-900 shadow-lg ring-1 ring-black/10 active:scale-95"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            {within3KmCount > 0 && (
              <span className="pointer-events-auto rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-extrabold text-[#008A43] shadow-md ring-1 ring-black/10">
                {within3KmCount} {t.nearby3kmLabel}
              </span>
            )}
          </div>

          <div className="pb-safe absolute inset-x-0 bottom-0 z-[500] max-h-[78dvh] overflow-y-auto rounded-t-[28px] bg-white px-4 pb-5 pt-3 shadow-[0_-12px_36px_rgba(0,0,0,0.18)]">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-neutral-200" />

            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold tracking-tight text-neutral-950">
                {t.chooseVehicleTitle}
              </h2>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Borrar destino desde vehículos');
                  setDropoff(null);
                }}
                aria-label={t.clearDestination}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-neutral-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Clickable route summary strip */}
            <div className="mt-2.5 flex items-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cambiar recogida en selección vehículo');
                  setSheetMode('pickup');
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-neutral-700"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#00A651]" />
                <span className="truncate">{pickup.label}</span>
              </button>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cambiar destino en selección vehículo');
                  setSheetMode('dropoff');
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-neutral-950"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#00A651]" />
                <span className="truncate">{dropoff.label}</span>
              </button>
            </div>

            {/* Vertical vehicle option cards */}
            <div className="mt-3 space-y-2">
              {vehicles.map((v) => {
                const selected = vehicleType === v.id;
                const rawKm = haversineKm(
                  pickup.lat,
                  pickup.lng,
                  dropoff.lat,
                  dropoff.lng
                );
                const vEst = calculateFareForMode(rawKm, v.id, mode);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      logButtonAction(`Elegir vehículo: ${v.id}`);
                      void unlockAudio();
                      setVehicleType(v.id);
                      setOrderValidationError(null);
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition-all active:scale-[0.99] ${
                      selected
                        ? 'border-[#00A651] bg-emerald-50/70'
                        : 'border-neutral-200 bg-white'
                    }`}
                  >
                    <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-neutral-50 p-1">
                      {brokenImages[v.id] ? (
                        v.id === 'moto' ? (
                          <Bike className="h-8 w-8 text-neutral-900" />
                        ) : (
                          <Car className="h-8 w-8 text-neutral-900" />
                        )
                      ) : (
                        <img
                          src={v.image}
                          alt={v.label}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [v.id]: true }))
                          }
                          className="h-full w-full object-contain mix-blend-multiply"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-base font-extrabold text-neutral-950">
                        {v.label}
                      </p>
                      <p className="text-xs font-medium text-neutral-500">
                        {v.id === 'moto'
                          ? t.vehiclePassengersOne
                          : t.vehiclePassengersGroup}{' '}
                        · {vEst.durationMin} min · {formatDistance(vEst.roadKm)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="text-base font-extrabold tabular-nums text-neutral-950">
                        {formatMoney(vEst.price, vEst.currency)}
                      </span>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                          selected
                            ? 'border-[#00A651] bg-[#00A651] text-white'
                            : 'border-neutral-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Horizontal payment method selector */}
            <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-0.5">
              {payments.map((p) => {
                const selected = paymentMethod === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      logButtonAction(`Elegir pago: ${p.id}`);
                      setPaymentMethod(p.id);
                    }}
                    className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-bold whitespace-nowrap transition-colors active:scale-95 ${
                      selected
                        ? 'border-[#00A651] bg-[#00A651] text-white'
                        : 'border-neutral-200 bg-white text-neutral-900'
                    }`}
                  >
                    {selected ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : p.id === 'especes' ? (
                      <Banknote className="h-3.5 w-3.5 shrink-0 text-neutral-700" />
                    ) : p.id === 'carte' ? (
                      <CreditCard className="h-3.5 w-3.5 shrink-0 text-neutral-700" />
                    ) : p.id === 'paypal' ? (
                      <Wallet className="h-3.5 w-3.5 shrink-0 text-[#003087]" />
                    ) : (
                      <Smartphone className="h-3.5 w-3.5 shrink-0 text-neutral-700" />
                    )}
                    <span>{p.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'orange_money' && (
              <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#FF6600]/30 bg-[#FF6600]/10 px-3 py-2 text-xs font-semibold text-neutral-900">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6600]" />
                <span>
                  {mode === 'espana'
                    ? 'Al asignarse un conductor verás su número Orange Money con estado pago_en_attente.'
                    : 'Dès qu’un chauffeur accepte, son numéro Orange Money s’affichera (statut : pago_en_attente).'}
                </span>
              </div>
            )}

            {orderValidationError && (
              <p className="mt-2.5 rounded-xl bg-red-50 px-3.5 py-2 text-center text-sm font-extrabold text-red-600 ring-1 ring-red-200">
                {orderValidationError}
              </p>
            )}

            <button
              type="button"
              disabled={ordering}
              onClick={() => {
                logButtonAction('PEDIR VIAJE');
                void handleOrder();
              }}
              className="mt-3 flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-lg font-extrabold text-white shadow-lg shadow-[#00A651]/25 transition-transform disabled:opacity-60 active:scale-[0.98]"
            >
              {ordering ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <>
                  <span>
                    {t.confirmOrderBtn} · {formatMoney(estimate.price, estimate.currency)}
                  </span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* SCREEN 5: SEARCHING DRIVER (Split screen: live map top + crisp white bottom sheet) */}
      {activeRide && activeRide.status === 'searching' && (
        <>
          <div className="pt-safe pointer-events-none absolute inset-x-4 top-0 z-[520] flex items-center justify-between">
            <button
              type="button"
              disabled={cancelling}
              onClick={() => {
                logButtonAction('Cancelar búsqueda desde atrás', activeRide.id);
                void handleCancel();
              }}
              aria-label={t.cancel}
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-neutral-900 shadow-lg ring-1 ring-black/10 active:scale-95"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>

          <div className="pb-safe absolute inset-x-0 bottom-0 z-[540] rounded-t-[28px] bg-white px-5 pb-6 pt-5 shadow-[0_-14px_40px_rgba(0,0,0,0.18)]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />

            <div className="flex flex-col items-center text-center">
              <div className="relative flex h-24 w-24 items-center justify-center" aria-hidden="true">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-200/50" />
                <span className="absolute inset-3 rounded-full border-2 border-emerald-200" />
                <span className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-[#00A651]" />
                <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#00A651] text-white shadow-lg">
                  {activeRide.vehicleType === 'moto' ? <Bike className="h-7 w-7" /> : <Car className="h-7 w-7" />}
                </span>
                <span className="absolute right-1 top-2 h-2.5 w-2.5 animate-pulse rounded-full bg-[#00A651] ring-2 ring-white" />
                <span className="absolute bottom-2 left-1 h-2 w-2 animate-pulse rounded-full bg-emerald-400 ring-2 ring-white" />
              </div>

              <h2 className="mt-4 text-balance text-2xl font-extrabold text-neutral-950">
                {t.searchingTitle}
              </h2>
              <p className="mt-1 text-sm font-medium text-neutral-500">
                {t.searchingHint}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-neutral-950">
                  {activeRide.pickupLabel} → {activeRide.dropoffLabel}
                </p>
                <p className="text-xs font-medium text-neutral-500">
                  {getPaymentOption(activeRide.paymentMethod, mode).label}
                </p>
              </div>
              <span className="shrink-0 text-base font-extrabold tabular-nums text-[#00A651]">
                {formatMoney(activeRide.priceFcfa, activeRideCurrency)}
              </span>
            </div>

            <button
              type="button"
              disabled={cancelling}
              onClick={() => {
                logButtonAction('Cancelar búsqueda de viaje', activeRide.id);
                void handleCancel();
              }}
              className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-neutral-100 text-base font-extrabold text-neutral-900 active:scale-[0.98]"
            >
              {cancelling ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <span>{t.cancel}</span>
              )}
            </button>
          </div>
        </>
      )}

      {/* SCREEN 6 & SCREEN 7: ASSIGNED / ARRIVING / IN PROGRESS */}
      {activeRide &&
        (activeRide.status === 'accepted' ||
          activeRide.status === 'arriving' ||
          activeRide.status === 'in_progress') && (
          <>
            {!mapFocusMode && activeRide.status !== 'in_progress' ? (
              /* SCREEN 6: DRIVER FOUND WHITE CARD VIEW */
              <div className="pt-safe pb-safe absolute inset-0 z-[540] flex flex-col justify-between overflow-y-auto bg-white px-5 pb-6">
                <div>
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Pasar a mapa desde conductor encontrado');
                        setMapFocusMode(true);
                      }}
                      aria-label={t.viewOnMap}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>

                    <span className="text-sm font-extrabold text-neutral-500">
                      {activeRide.status === 'arriving'
                        ? t.driverArrived
                        : `${activeRide.durationMin} min`}
                    </span>

                    <button
                      type="button"
                      disabled={shareBusy}
                      onClick={() => {
                        logButtonAction('Compartir viaje en directo');
                        void handleOpenShare();
                      }}
                      aria-label={t.share}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
                    >
                      {shareBusy ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Share2 className="h-5 w-5" />
                      )}
                    </button>
                  </div>

                  <div className="mt-5 flex flex-col items-center text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-[#00A651]">
                      <CheckCircle2 className="h-9 w-9" />
                    </div>
                    <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-neutral-950">
                      {t.driverFoundTitle}
                    </h2>
                    <p className="mt-1 text-sm font-medium text-neutral-500">
                      {activeRide.status === 'arriving'
                        ? t.driverArrived
                        : t.driverOnWay}
                    </p>
                  </div>

                  {/* Driver + Vehicle Bordered Card */}
                  <div className="mt-5 overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm">
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Ver perfil del conductor');
                        setDriverDetailsOpen(true);
                      }}
                      className="flex w-full items-center gap-3.5 p-4 text-left active:bg-neutral-50"
                    >
                      <img
                        src={activeRide.driverPhoto || DEFAULT_DRIVER_AVATAR}
                        alt={activeRide.driverName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            DEFAULT_DRIVER_AVATAR;
                        }}
                        className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-[#00A651]/25"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-lg font-extrabold text-neutral-950">
                            {activeRide.driverName}
                          </h3>
                          {activeRide.driverVerified && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00A651]" />
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-neutral-700">
                          <Star className="h-4 w-4 fill-[#FCD116] text-[#FCD116]" />
                          <span className="tabular-nums">
                            {Number(activeRide.driverRating ?? 4.9).toFixed(1)}
                          </span>
                          <span className="text-xs font-medium text-neutral-500">
                            ({activeRide.driverCompletedRides || 128} {t.tripsCountSuffix})
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-semibold text-neutral-600">
                          {activeRide.driverModel}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <img
                          src={
                            activeRide.driverVehiclePhoto ||
                            getVehicleOption(activeRide.vehicleType, mode).image
                          }
                          alt={activeRide.driverModel}
                          referrerPolicy="no-referrer"
                          className="h-10 w-14 rounded-lg bg-neutral-50 object-contain p-0.5"
                        />
                        <span className="rounded-md bg-neutral-950 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-[#FCD116]">
                          {activeRide.driverPlate}
                        </span>
                      </div>
                    </button>

                    <div className="grid grid-cols-2 divide-x divide-neutral-200 border-t border-neutral-200">
                      <a
                        href={activeRide.driverPhone ? `tel:${activeRide.driverPhone}` : '#'}
                        onClick={(e) => {
                          logButtonAction('Llamar al conductor');
                          if (!activeRide.driverPhone) {
                            e.preventDefault();
                            showToast(t.noPhoneHint);
                          }
                        }}
                        className="flex h-13 items-center justify-center gap-2 text-sm font-extrabold text-neutral-900 active:bg-neutral-50"
                      >
                        <Phone className="h-4 w-4 text-[#00A651]" />
                        <span>{t.call}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          logButtonAction('Abrir chat (Mensaje)');
                          setMessageBanner(null);
                          setChatOpen(true);
                        }}
                        className="relative flex h-13 items-center justify-center gap-2 text-sm font-extrabold text-neutral-900 active:bg-neutral-50"
                      >
                        <MessageCircle className="h-4 w-4 text-[#00A651]" />
                        <span>{t.message}</span>
                        {unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-extrabold text-white">
                            {unreadCount}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Route + Fare Strip */}
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-neutral-50 px-4 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-neutral-950">
                        {activeRide.pickupLabel} → {activeRide.dropoffLabel}
                      </p>
                      <p className="text-xs font-medium text-neutral-500">
                        {getPaymentOption(activeRide.paymentMethod, mode).label}
                      </p>
                    </div>
                    <span className="shrink-0 text-lg font-extrabold tabular-nums text-neutral-950">
                      {formatMoney(activeRide.priceFcfa, activeRideCurrency)}
                    </span>
                  </div>
                </div>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      logButtonAction('Ver viaje en el mapa');
                      setMapFocusMode(true);
                    }}
                    className="flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-lg shadow-[#00A651]/25 active:scale-[0.98]"
                  >
                    <span>{t.viewOnMap}</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => {
                        logButtonAction('Cancelar viaje aceptado', activeRide.id);
                        void handleCancel();
                      }}
                      className="h-12 flex-1 rounded-xl border border-neutral-200 text-sm font-bold text-neutral-700 active:bg-neutral-50"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Abrir SOS');
                        setSosConfirmOpen(true);
                      }}
                      className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-5 text-sm font-extrabold text-white active:scale-95"
                    >
                      <AlertOctagon className="h-4 w-4" />
                      <span>SOS</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* SCREEN 7: IN-ROUTE / LIVE MAP VIEW */
              <>
                <header className="pt-safe absolute inset-x-0 top-0 z-[520] flex items-center justify-between gap-2 border-b border-neutral-100 bg-white/95 px-4 pb-3 shadow-sm backdrop-blur-md">
                  {activeRide.status !== 'in_progress' ? (
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Volver a tarjeta conductor');
                        setMapFocusMode(false);
                      }}
                      aria-label={t.backBtn}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[#00A651]">
                      <MapPin className="h-5 w-5" />
                    </span>
                  )}

                  <div className="min-w-0 flex-1 text-center">
                    <p className="truncate text-sm font-extrabold text-neutral-950">
                      {activeRide.status === 'accepted' && t.driverOnWay}
                      {activeRide.status === 'arriving' && t.driverArrived}
                      {activeRide.status === 'in_progress' && t.rideInProgress}
                    </p>
                    <p className="truncate text-xs font-medium text-neutral-500">
                      {activeRide.status === 'in_progress'
                        ? `${t.toPrefix} ${activeRide.dropoffLabel}`
                        : `${t.pickupPrefix} ${activeRide.pickupLabel}`}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={shareBusy}
                      onClick={() => {
                        logButtonAction('Compartir viaje en directo');
                        void handleOpenShare();
                      }}
                      aria-label={t.share}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
                    >
                      {shareBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Share2 className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Abrir SOS');
                        setSosConfirmOpen(true);
                      }}
                      aria-label="SOS"
                      className="flex h-10 items-center justify-center gap-1 rounded-full bg-red-600 px-3 text-xs font-extrabold text-white active:scale-95"
                    >
                      <AlertOctagon className="h-3.5 w-3.5" />
                      <span>SOS</span>
                    </button>
                  </div>
                </header>

                <div className="pb-safe absolute inset-x-0 bottom-0 z-[520] rounded-t-[28px] bg-white px-5 pb-5 pt-3.5 shadow-[0_-14px_40px_rgba(0,0,0,0.18)]">
                  <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />

                  {/* ETA + Distance */}
                  <div className="grid grid-cols-2 gap-3 rounded-2xl bg-neutral-50 px-3.5 py-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-neutral-500">
                        {t.etaLabel}
                      </p>
                      <p className="text-base font-extrabold tabular-nums text-neutral-950">
                        {activeRide.status === 'arriving'
                          ? t.hereShort
                          : `${activeRide.durationMin} min`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-semibold text-neutral-500">
                        {t.distanceLabel}
                      </p>
                      <p className="text-base font-extrabold tabular-nums text-neutral-950">
                        {formatDistance(activeRide.distanceKm)}
                      </p>
                    </div>
                  </div>

                  {/* Driver row + circular Phone/Chat buttons */}
                  <div className="mt-3.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Ver perfil del conductor');
                        setDriverDetailsOpen(true);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <img
                        src={activeRide.driverPhoto || DEFAULT_DRIVER_AVATAR}
                        alt={activeRide.driverName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src =
                            DEFAULT_DRIVER_AVATAR;
                        }}
                        className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-[#00A651]/25"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-base font-extrabold text-neutral-950">
                            {activeRide.driverName}
                          </span>
                          {activeRide.driverVerified && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00A651]" />
                          )}
                        </div>
                        <p className="truncate font-mono text-xs font-bold text-neutral-600">
                          {activeRide.driverPlate} · {activeRide.driverModel}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <a
                        href={activeRide.driverPhone ? `tel:${activeRide.driverPhone}` : '#'}
                        onClick={(e) => {
                          logButtonAction('Llamar al conductor');
                          if (!activeRide.driverPhone) {
                            e.preventDefault();
                            showToast(t.noPhoneHint);
                          }
                        }}
                        aria-label={t.call}
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-[#00A651] active:scale-95"
                      >
                        <Phone className="h-5 w-5" />
                      </a>
                      <a
                        href={buildSmsHref(
                          privateInfo?.phone || activeRide.driverPhone || '',
                          formatRideConfirmationSms(
                            activeRide,
                            activeRide.status === 'arriving' ? 'arriving' : 'accepted',
                            config
                          ),
                          privateInfo?.countryCode || config.defaultCountryCode
                        )}
                        onClick={() => logButtonAction('Confirmation SMS de course')}
                        aria-label={mode === 'espana' ? 'Confirmación SMS' : 'Confirmation SMS'}
                        title={mode === 'espana' ? 'Confirmación SMS' : 'Confirmation SMS'}
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700 active:scale-95"
                      >
                        <MessageSquareText className="h-5 w-5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          logButtonAction('Abrir chat (Mensaje)');
                          setMessageBanner(null);
                          setChatOpen(true);
                        }}
                        aria-label={t.message}
                        className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[#00A651] text-white active:scale-95"
                      >
                        <MessageCircle className="h-5 w-5" />
                        {unreadCount > 0 && (
                          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
                            {unreadCount}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Fare & Payment + Action button */}
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-neutral-100 pt-3 text-sm">
                    <span className="truncate font-semibold text-neutral-600">
                      {getPaymentOption(activeRide.paymentMethod, mode).label} ·{' '}
                      <strong className="text-neutral-950">
                        {formatMoney(activeRide.priceFcfa, activeRideCurrency)}
                      </strong>
                    </span>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                        activeRide.paymentStatus === 'paid'
                          ? 'bg-emerald-100 text-[#008A43]'
                          : activeRide.paymentStatus === 'pago_en_attente'
                            ? 'bg-[#FF6600]/15 text-[#CC5200]'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {activeRide.paymentStatus === 'paid'
                        ? t.paidStatusBadge
                        : activeRide.paymentStatus === 'pago_en_attente'
                          ? 'pago_en_attente'
                          : t.pendingPaymentBadge}
                    </span>
                  </div>

                  {activeRide.paymentMethod === 'orange_money' &&
                    activeRide.paymentStatus !== 'paid' &&
                    (() => {
                      const orangeNumber =
                        activeRide.driverPaymentPhone || activeRide.driverPhone || '';
                      const paymentStatus = activePayment?.status ?? 'en_attente';
                      const candidateUrl =
                        localCheckoutUrl || activePayment?.checkoutUrl || '';
                      const validCheckoutUrl = isSafeHttpsUrl(candidateUrl)
                        ? candidateUrl
                        : null;
                      return (
                        <div className="mt-3 rounded-2xl border border-[#FF6600]/35 bg-[#FF6600]/10 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#CC5200]">
                              <Smartphone className="h-4 w-4 text-[#FF6600]" />
                              Orange Money · PayDunya
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ring-1 ${
                                paymentStatus === 'payé'
                                  ? 'bg-emerald-50 text-[#008A43] ring-emerald-200'
                                  : paymentStatus === 'échoué'
                                    ? 'bg-red-50 text-red-700 ring-red-200'
                                    : 'bg-white text-[#CC5200] ring-[#FF6600]/25'
                              }`}
                            >
                              {paymentStatus}
                            </span>
                          </div>

                          {onStartOrangeMoneyPayment && paymentStatus !== 'payé' && (
                            <div className="mt-2.5 flex flex-col gap-2">
                              {validCheckoutUrl ? (
                                <a
                                  href={validCheckoutUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF6600] px-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
                                >
                                  <ExternalLink className="h-4 w-4" />
                                  <span>
                                    {mode === 'espana'
                                      ? 'Abrir PayDunya'
                                      : 'Ouvrir PayDunya'}
                                  </span>
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled={paydunyaLoading}
                                  onClick={async () => {
                                    logButtonAction(
                                      'Pagar vía Orange Money (PayDunya)',
                                      activeRide.id
                                    );
                                    setPaydunyaLoading(true);
                                    setPaydunyaMessage(null);
                                    try {
                                      const res =
                                        await onStartOrangeMoneyPayment(activeRide);
                                      if (res.status === 'ready') {
                                        setLocalCheckoutUrl(res.checkoutUrl);
                                        setPaydunyaMessage({
                                          kind: 'info',
                                          text:
                                            mode === 'espana'
                                              ? 'Sesión lista. Esperando confirmación PayDunya en tiempo real…'
                                              : 'En attente de confirmation PayDunya en temps réel…',
                                        });
                                      } else if (res.status === 'not_configured') {
                                        setPaydunyaMessage({
                                          kind: 'info',
                                          text:
                                            mode === 'espana'
                                              ? 'PayDunya (create-payment) aún no está configurado en Supabase. Configura VITE_PAYDUNYA_EDGE_FUNCTION_URL y los secrets.'
                                              : res.message,
                                        });
                                      } else {
                                        setPaydunyaMessage({
                                          kind: 'error',
                                          text: res.message,
                                        });
                                      }
                                    } finally {
                                      setPaydunyaLoading(false);
                                    }
                                  }}
                                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF6600] px-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
                                >
                                  {paydunyaLoading ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <CreditCard className="h-4 w-4" />
                                  )}
                                  <span>
                                    {mode === 'espana'
                                      ? 'Pagar con Orange Money (PayDunya)'
                                      : 'Payer via Orange Money (PayDunya)'}
                                  </span>
                                </button>
                              )}

                              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#CC5200]">
                                <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                                <span>
                                  {mode === 'espana'
                                    ? 'Esperando confirmación automática de PayDunya…'
                                    : 'En attente de confirmation PayDunya en temps réel…'}
                                </span>
                              </p>

                              {paydunyaMessage && (
                                <p
                                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                                    paydunyaMessage.kind === 'error'
                                      ? 'bg-red-50 text-red-700'
                                      : 'bg-white/80 text-neutral-700'
                                  }`}
                                >
                                  {paydunyaMessage.text}
                                </p>
                              )}
                            </div>
                          )}

                          {orangeNumber ? (
                            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-[#FF6600]/20">
                              <div className="min-w-0">
                                <span className="block text-[10px] font-bold uppercase text-neutral-500">
                                  {mode === 'espana'
                                    ? 'Nº Orange Money conductor (ref.)'
                                    : 'Nº Orange Money chauffeur (réf.)'}
                                </span>
                                <span className="block truncate font-mono text-sm font-extrabold text-neutral-950">
                                  {orangeNumber}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  logButtonAction('Copiar número Orange Money', activeRide.id);
                                  try {
                                    await navigator.clipboard.writeText(orangeNumber);
                                  } catch {
                                    const ta = document.createElement('textarea');
                                    ta.value = orangeNumber;
                                    ta.style.position = 'fixed';
                                    ta.style.opacity = '0';
                                    document.body.appendChild(ta);
                                    ta.select();
                                    try {
                                      document.execCommand('copy');
                                    } finally {
                                      document.body.removeChild(ta);
                                    }
                                  }
                                  setCopiedOrangePhone(true);
                                  showToast(
                                    mode === 'espana'
                                      ? 'Número Orange Money copiado'
                                      : 'Numéro Orange Money copié'
                                  );
                                  window.setTimeout(() => setCopiedOrangePhone(false), 2200);
                                }}
                                className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#FF6600] px-3 text-xs font-extrabold text-white active:scale-95"
                              >
                                {copiedOrangePhone ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>{mode === 'espana' ? 'Copiado' : 'Copié'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>{mode === 'espana' ? 'Copiar' : 'Copier'}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          ) : (
                            <p className="mt-1.5 text-xs font-semibold text-neutral-700">
                              {mode === 'espana'
                                ? 'Monto del viaje: '
                                : 'Montant de la course : '}
                              {formatMoney(activeRide.priceFcfa, activeRideCurrency)}
                            </p>
                          )}
                        </div>
                      );
                    })()}

                  {activeRide.status === 'in_progress' &&
                  activeRide.paymentStatus !== 'paid' &&
                  activeRide.paymentMethod !== 'orange_money' ? (
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Pagar viaje ahora (en curso)');
                        setEarlyPayOpen(true);
                      }}
                      className="mt-3 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-md active:scale-[0.98]"
                    >
                      <CreditCard className="h-5 w-5" />
                      <span>
                        {t.payNowInRideBtn} ·{' '}
                        {formatMoney(activeRide.priceFcfa, activeRideCurrency)}
                      </span>
                    </button>
                  ) : activeRide.status !== 'in_progress' ? (
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          logButtonAction('Ver tarjeta conductor');
                          setMapFocusMode(false);
                        }}
                        className="h-11 flex-1 rounded-xl bg-neutral-100 text-sm font-extrabold text-neutral-900"
                      >
                        {t.details}
                      </button>
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={() => {
                          logButtonAction('Cancelar viaje aceptado', activeRide.id);
                          void handleCancel();
                        }}
                        className="h-11 rounded-xl border border-neutral-200 px-4 text-sm font-bold text-neutral-700"
                      >
                        {t.cancel}
                      </button>
                    </div>
                  ) : null}
                </div>
              </>
            )}

            {/* MUTUAL START / FINISH CONFIRMATION MODAL FOR PASSENGER */}
            {!chatOpen &&
              ((activeRide.status === 'arriving' &&
                activeRide.driverStartRequested &&
                !activeRide.passengerStartConfirmed) ||
                (activeRide.status === 'in_progress' &&
                  activeRide.driverFinishRequested &&
                  !activeRide.passengerFinishConfirmed)) && (
                <div className="absolute inset-0 z-[720] flex items-end justify-center bg-black/65 p-4 backdrop-blur-sm">
                  <div className="max-h-[88dvh] w-full overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={activeRide.driverPhoto || DEFAULT_DRIVER_AVATAR}
                        alt={activeRide.driverName}
                        className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[#00A651]/30"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded-lg bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-[#008A43]">
                          {activeRide.driverName} · {activeRide.driverPlate}
                        </span>
                        <h3 className="mt-1 text-xl font-extrabold text-neutral-950">
                          {activeRide.status === 'arriving'
                            ? t.passengerConfirmStartTitle
                            : t.passengerConfirmFinishTitle}
                        </h3>
                      </div>
                    </div>

                    <p className="mt-3 text-base text-neutral-600">
                      {activeRide.status === 'arriving'
                        ? t.passengerConfirmStartDesc
                        : t.passengerConfirmFinishDesc}
                    </p>

                    <div className="mt-4 rounded-2xl bg-neutral-100 px-4 py-3">
                      <p className="truncate text-sm font-bold text-neutral-900">
                        {activeRide.pickupLabel} → {activeRide.dropoffLabel}
                      </p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-2">
                        <p className="text-lg font-extrabold tabular-nums text-[#00A651]">
                          {formatMoney(activeRide.priceFcfa, activeRideCurrency)} ·{' '}
                          {getPaymentOption(activeRide.paymentMethod, mode).label}
                        </p>
                        {typeof activeRide.estimatedPrice === 'number' &&
                          activeRide.estimatedPrice !== activeRide.priceFcfa && (
                            <span className="text-xs font-bold text-neutral-500 line-through">
                              {t.estimatedLabel}:{' '}
                              {formatMoney(activeRide.estimatedPrice, activeRideCurrency)}
                            </span>
                          )}
                      </div>
                    </div>

                    {confirmError && (
                      <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-center text-sm font-extrabold text-red-600 ring-1 ring-red-200">
                        {confirmError}
                      </p>
                    )}

                    <div className="mt-5 space-y-2.5">
                      <button
                        type="button"
                        disabled={confirmingStep}
                        onClick={async () => {
                          logButtonAction(
                            activeRide.status === 'arriving'
                              ? 'Pasajero confirma inicio de viaje'
                              : 'Pasajero confirma fin de viaje'
                          );
                          setConfirmingStep(true);
                          setConfirmError(null);
                          try {
                            if (activeRide.status === 'arriving') {
                              await onConfirmStartRide(activeRide);
                              setMapFocusMode(false);
                            } else {
                              await onConfirmFinishRide(activeRide);
                              setMapFocusMode(false);
                            }
                            vibrateDevice(140);
                          } catch {
                            setConfirmError(t.orderError);
                            showToast(t.orderError);
                          } finally {
                            setConfirmingStep(false);
                          }
                        }}
                        className="flex h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-lg font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
                      >
                        {confirmingStep ? (
                          <Loader2 className="h-6 w-6 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle2 className="h-6 w-6" />
                            <span>
                              {activeRide.status === 'arriving'
                                ? t.passengerConfirmStartBtn
                                : t.passengerConfirmFinishBtn}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          logButtonAction('Todavía no · Abrir Chat');
                          setChatOpen(true);
                        }}
                        className="relative flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-neutral-100 text-base font-bold text-neutral-900 active:scale-[0.98]"
                      >
                        <MessageCircle className="h-5 w-5" />
                        <span>{t.notYetChatBtn}</span>
                        {unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-extrabold text-white animate-pulse">
                            {unreadCount}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
          </>
        )}

      {/* DRIVER DETAILS MODAL (safe verified badge, NEVER shows DNI) */}
      {driverDetailsOpen && activeRide && (
        <div className="absolute inset-0 z-[810] flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm">
          <div className="max-h-[90%] w-full overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold text-neutral-950">
                {t.driverDetailsTitle}
              </h3>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cerrar detalles conductor');
                  setDriverDetailsOpen(false);
                }}
                aria-label={t.close}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <img
                src={activeRide.driverPhoto || DEFAULT_DRIVER_AVATAR}
                alt={activeRide.driverName}
                className="h-24 w-24 shrink-0 rounded-full object-cover ring-4 ring-[#00A651]/25"
              />
              <div className="min-w-0 flex-1">
                <h4 className="truncate text-2xl font-extrabold text-neutral-950">
                  {activeRide.driverName}
                </h4>
                <div className="mt-1 flex items-center gap-1.5 text-base font-bold text-neutral-700">
                  <Star className="h-5 w-5 fill-[#FCD116] text-[#FCD116]" />
                  <span>{Number(activeRide.driverRating ?? 4.9).toFixed(1)}</span>
                  <span>·</span>
                  <span>
                    {activeRide.driverExperienceYears || 4} {t.experienceYearsSuffix}
                  </span>
                </div>
                <p className="mt-0.5 text-sm font-semibold text-neutral-600">
                  {activeRide.driverCompletedRides || 128} {t.completedTripsSuffix}
                </p>
                <span
                  className={`mt-2 inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold ${
                    activeRide.driverVerified
                      ? 'bg-emerald-100 text-[#008A43]'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {activeRide.driverVerified
                      ? t.verifiedDocBadge
                      : t.pendingDocBadge}
                  </span>
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3.5 rounded-2xl bg-neutral-100 p-3.5">
              <img
                src={
                  activeRide.driverVehiclePhoto ||
                  getVehicleOption(activeRide.vehicleType, mode).image
                }
                alt={activeRide.driverModel}
                className="h-16 w-20 shrink-0 rounded-xl bg-white object-cover p-1"
              />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate text-base font-extrabold text-neutral-950">
                  {activeRide.driverModel}{' '}
                  {activeRide.driverColor ? `· ${activeRide.driverColor}` : ''}
                </p>
                <p className="mt-0.5 font-mono text-sm font-extrabold text-neutral-800">
                  {activeRide.driverPlate}
                </p>
                <p className="mt-0.5 text-neutral-600">
                  {activeRide.driverCompany || t.companyPlaceholder}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h5 className="text-base font-extrabold text-neutral-950">
                {t.reviewsTitle}
              </h5>
              <div className="mt-2.5 space-y-2.5">
                {t.sampleReviews.map((rev) => (
                  <div
                    key={rev.author}
                    className="rounded-2xl border border-neutral-200 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between font-bold text-neutral-950">
                      <span>{rev.author}</span>
                      <span className="flex items-center gap-1 text-xs">
                        <Star className="h-3.5 w-3.5 fill-[#FCD116] text-[#FCD116]" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-1 text-neutral-600">{rev.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE SHARE WITH FAMILY MODAL */}
      {shareModalToken && activeRide && (
        <div className="absolute inset-0 z-[820] flex items-end justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="max-h-[88dvh] w-full overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold text-neutral-950">
                {t.shareModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cerrar modal compartir');
                  setShareModalToken(null);
                }}
                aria-label={t.close}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-sm text-neutral-600">{t.shareModalDesc}</p>

            <div className="mt-4 rounded-2xl bg-neutral-100 px-3.5 py-3 font-mono text-xs font-bold break-all text-neutral-900">
              {shareUrl}
            </div>

            <div className="mt-4 space-y-2.5">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Sigue mi viaje en vivo (${activeRide.pickupLabel} → ${activeRide.dropoffLabel}) con ${activeRide.driverName} (${activeRide.driverPlate}): ${shareUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => logButtonAction('Compartir por WhatsApp', shareUrl)}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-base font-extrabold text-neutral-950 shadow active:scale-[0.98]"
              >
                <Share2 className="h-5 w-5" />
                <span>{t.shareWhatsappBtn}</span>
              </a>

              <button
                type="button"
                onClick={async () => {
                  logButtonAction('Copiar enlace de viaje', shareUrl);
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    showToast(t.linkCopied);
                  } catch {
                    try {
                      const ta = document.createElement('textarea');
                      ta.value = shareUrl;
                      ta.style.position = 'fixed';
                      ta.style.opacity = '0';
                      document.body.appendChild(ta);
                      ta.focus();
                      ta.select();
                      const ok = document.execCommand('copy');
                      document.body.removeChild(ta);
                      if (ok) {
                        showToast(t.linkCopied);
                      } else {
                        showToast(t.orderError);
                      }
                    } catch {
                      showToast(t.orderError);
                    }
                  }
                }}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-neutral-950 text-base font-extrabold text-white active:scale-[0.98]"
              >
                <Copy className="h-5 w-5" />
                <span>{t.copyLinkBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  logButtonAction('Abrir vista en vivo compartida', shareModalToken);
                  const tok = shareModalToken;
                  setShareModalToken(null);
                  onPreviewTrack(tok);
                }}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#00A651] text-base font-extrabold text-[#008A43] active:scale-[0.98]"
              >
                <ExternalLink className="h-5 w-5" />
                <span>{t.previewTrackBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SOS confirmation modal */}
      {sosConfirmOpen && (
        <div className="absolute inset-0 z-[820] flex items-end justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600">
              <AlertOctagon className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-2xl font-extrabold text-neutral-950">
              {t.sosTitle}
            </h3>
            <p className="mt-2 text-base text-neutral-600">
              {t.sosDescription}
            </p>
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Enviar alerta SOS');
                  void handleConfirmSos();
                }}
                className="h-14 w-full rounded-2xl bg-red-600 text-lg font-extrabold text-white"
              >
                {t.sendSos}
              </button>
              <a
                href={`tel:${t.emergencyNumber}`}
                onClick={() => logButtonAction('Llamar emergencias', t.emergencyNumber)}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-neutral-950 text-base font-extrabold text-white"
              >
                <Phone className="h-5 w-5" />
                <span>{t.callPolice}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cerrar modal SOS');
                  setSosConfirmOpen(false);
                }}
                className="h-14 w-full rounded-2xl bg-neutral-100 text-base font-bold text-neutral-800"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Destination / Pickup / Saved-place selector sheet */}
      {sheetMode && (
        <DestinationSheet
          mode={sheetMode === 'pickup' ? 'pickup' : 'dropoff'}
          config={config}
          referencePoint={pickup}
          onSelect={(point) => {
            if (sheetMode === 'pickup') {
              setCustomPickup(point);
            } else if (
              sheetMode === 'save_home' ||
              sheetMode === 'save_work' ||
              sheetMode === 'save_favorite'
            ) {
              const slot: SavedPlaceSlot =
                sheetMode === 'save_home'
                  ? 'home'
                  : sheetMode === 'save_work'
                    ? 'work'
                    : 'favorite';
              const nextPlaces: SavedPlacesMap = { ...savedPlaces, [slot]: point };
              setSavedPlaces(nextPlaces);
              writeSavedPlaces(nextPlaces);
              setDropoff(point);
              setOrderValidationError(null);
            } else {
              setDropoff(point);
              setOrderValidationError(null);
            }
            setSheetMode(null);
          }}
          onUseGps={() => {
            setCustomPickup(null);
            onRefreshGps();
            setSheetMode(null);
          }}
          onPickOnMap={() => {
            setSheetMode(null);
            setPickingOnMap(true);
          }}
          onClose={() => setSheetMode(null)}
        />
      )}

      {/* Live in-ride chat */}
      {chatOpen && activeRide && !completedRideToPay && (
        <RideChatModal
          rideId={activeRide.id}
          config={config}
          messages={rideMessages}
          currentUid={profile.uid}
          currentName={profile.displayName}
          otherName={activeRide.driverName}
          isDriver={false}
          onClose={() => setChatOpen(false)}
        />
      )}

      {/* In-ride early payment flow (during in_progress before exiting) */}
      {earlyPayOpen &&
        activeRide &&
        activeRide.status === 'in_progress' &&
        !completedRideToPay && (
          <PaymentFlowModal
            key={`early-${activeRide.id}`}
            ride={activeRide}
            config={config}
            defaultPhone={
              privateInfo?.paymentPhone ||
              (privateInfo?.phone ? `${privateInfo.countryCode} ${privateInfo.phone}` : '')
            }
            onConfirmPaid={(ref) => onConfirmPayment(activeRide.id, ref)}
            onSubmitReview={onSubmitReview}
            onOpenHistory={() => setEarlyPayOpen(false)}
            onDone={() => setEarlyPayOpen(false)}
          />
        )}

      {/* Payment & receipt screen */}
      {completedRideToPay && (
        <PaymentFlowModal
          key={completedRideToPay.id}
          ride={completedRideToPay}
          config={config}
          defaultPhone={
            privateInfo?.paymentPhone ||
            (privateInfo?.phone ? `${privateInfo.countryCode} ${privateInfo.phone}` : '')
          }
          onConfirmPaid={(ref) => onConfirmPayment(completedRideToPay.id, ref)}
          onSubmitReview={onSubmitReview}
          onOpenHistory={() => {
            setChatOpen(false);
            setMessageBanner(null);
            setDropoff(null);
            onDismissReceipt();
            onOpenSettings('trips');
          }}
          onDone={() => {
            setChatOpen(false);
            setMessageBanner(null);
            setDropoff(null);
            onDismissReceipt();
          }}
        />
      )}
    </div>
  );
}
