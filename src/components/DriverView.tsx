import {
  collection,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  Banknote,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Power,
  Settings,
  Smartphone,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CANARY_ISLANDS,
  type AppModeConfig,
} from '../config';
import {
  formatDistance,
  formatMoney,
  getPaymentOption,
  haversineKm,
  isTodayTimestamp,
} from '../data/locations';
import { db } from '../firebase';
import type {
  CanaryIsland,
  GpsPosition,
  GpsStatus,
  PaymentRecord,
  Ride,
  RideMessage,
  UserProfile,
  VehicleType,
} from '../types';
import {
  logButtonAction,
  playDriverAlertSound,
  playMessageDingSound,
  playPassengerMatchSound,
  releaseWakeLock,
  requestWakeLock,
  unlockAudio,
  vibrateDevice,
} from '../utils/alerts';
import { showPwaNotification } from '../utils/notifications';
import { LiveMap } from './LiveMap';
import { RideChatModal } from './RideChatModal';
import { downloadRideReceipt } from '../utils/receiptDownload';

interface DriverViewProps {
  config: AppModeConfig;
  activeIsland: CanaryIsland;
  onChangeIsland: (island: CanaryIsland) => void;
  profile: UserProfile;
  gps: GpsPosition;
  gpsStatus: GpsStatus;
  onRefreshGps: () => void;
  incomingRides: Ride[];
  activeRide: Ride | null;
  completedRides: Ride[];
  payments?: PaymentRecord[];
  onOpenSettings: () => void;
  onToggleOnline: (nextOnline: boolean) => Promise<void>;
  onQuickVehicleUpdate: (vehicleType: VehicleType, plate: string) => Promise<void>;
  onAcceptRide: (ride: Ride) => Promise<boolean>;
  onAdvanceRideStatus: (
    ride: Ride,
    nextStatus: 'arriving' | 'in_progress' | 'completed'
  ) => Promise<void>;
  onRequestStartRide: (ride: Ride) => Promise<void>;
  onRequestFinishRide: (ride: Ride, finalFareOverride?: number) => Promise<void>;
  onUpdateDriverLocation: (rideId: string, lat: number, lng: number) => Promise<void>;
  onUpdateDriverProfileLocation: (lat: number, lng: number) => Promise<void>;
  onCancelRide: (rideId: string) => Promise<void>;
  onMarkCashPaid: (rideId: string) => Promise<void>;
}

export function DriverView({
  config,
  activeIsland,
  onChangeIsland,
  profile,
  gps,
  gpsStatus,
  onRefreshGps,
  incomingRides,
  activeRide,
  completedRides,
  payments = [],
  onOpenSettings,
  onToggleOnline,
  onQuickVehicleUpdate,
  onAcceptRide,
  onAdvanceRideStatus,
  onRequestStartRide,
  onRequestFinishRide,
  onUpdateDriverLocation,
  onUpdateDriverProfileLocation,
  onCancelRide,
  onMarkCashPaid,
}: DriverViewProps) {
  const { t, mode, vehicles, mapCenter, currency } = config;
  const [toggling, setToggling] = useState(false);
  const [declinedIds, setDeclinedIds] = useState<string[]>([]);
  const [accepting, setAccepting] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [justFinishedRide, setJustFinishedRide] = useState<Ride | null>(null);
  const [receiptSaved, setReceiptSaved] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [earningsOpen, setEarningsOpen] = useState(false);
  const [editingPlate, setEditingPlate] = useState(false);
  const [plateDraft, setPlateDraft] = useState(profile.vehiclePlate);
  const [taximeterDraft, setTaximeterDraft] = useState('');
  const [soundTested, setSoundTested] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [messageBanner, setMessageBanner] = useState<string | null>(null);
  const [rideMessages, setRideMessages] = useState<RideMessage[]>([]);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const lastPushedLocRef = useRef<number>(0);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const seenIncomingIdsRef = useRef<Set<string>>(new Set());
  const gpsRef = useRef({ lat: gps.lat, lng: gps.lng, status: gpsStatus });
  gpsRef.current = { lat: gps.lat, lng: gps.lng, status: gpsStatus };
  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;
  const prevActiveRideIdRef = useRef<string | null>(null);
  const lastFinishedPaymentStatusRef = useRef<string | null>(null);

  useEffect(() => {
    setPlateDraft(profile.vehiclePlate);
  }, [profile.vehiclePlate]);

  useEffect(() => {
    if (activeRide) {
      setTaximeterDraft(String(activeRide.finalPrice ?? activeRide.priceFcfa));
    } else {
      setTaximeterDraft('');
    }
  }, [activeRide?.id, activeRide?.finalPrice, activeRide?.priceFcfa]);

  useEffect(() => {
    setDeclinedIds([]);
    setJustFinishedRide(null);
    lastFinishedPaymentStatusRef.current = null;
  }, [mode]);

  // Detect when activeRide transitions to 'completed' after passenger confirms finish
  useEffect(() => {
    const prevId = prevActiveRideIdRef.current;
    if (prevId && activeRide?.id !== prevId) {
      const completedMatch = completedRides.find((r) => r.id === prevId);
      if (completedMatch) {
        setChatOpen(false);
        setReceiptSaved(false);
        lastFinishedPaymentStatusRef.current = completedMatch.paymentStatus;
        setJustFinishedRide(completedMatch);
        vibrateDevice([180, 90, 260]);
      }
    }
    prevActiveRideIdRef.current = activeRide?.id ?? null;
  }, [activeRide?.id, completedRides]);

  // Keep justFinishedRide synced with latest payment/review updates
  const syncedFinishedRide = useMemo(() => {
    if (!justFinishedRide) return null;
    return (
      completedRides.find((r) => r.id === justFinishedRide.id) ?? justFinishedRide
    );
  }, [justFinishedRide, completedRides]);

  // Alert driver immediately when passenger completes digital/cash payment
  useEffect(() => {
    if (!syncedFinishedRide) {
      lastFinishedPaymentStatusRef.current = null;
      return;
    }
    if (
      lastFinishedPaymentStatusRef.current === 'pending' &&
      syncedFinishedRide.paymentStatus === 'paid'
    ) {
      playPassengerMatchSound();
      vibrateDevice([180, 80, 220]);
    }
    lastFinishedPaymentStatusRef.current = syncedFinishedRide.paymentStatus;
  }, [syncedFinishedRide]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  // Live subscription to active ride chat messages with automatic retry on transient errors
  const activeRideId = activeRide?.id ?? null;
  const activePassengerName = activeRide?.passengerName ?? '';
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
                const sender = activePassengerName || r.senderName;
                setMessageBanner(`${t.newMessageFrom} ${sender}`);
                window.setTimeout(() => setMessageBanner(null), 5000);
              }
            }
          }
        },
        (err) => {
          console.warn('Driver chat listener error, retrying:', err);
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
  }, [activeRideId, activePassengerName, profile.uid, t.newMessageFrom]);

  const unreadCount = useMemo(
    () =>
      rideMessages.filter((m) => m.senderId !== profile.uid && !m.isRead).length,
    [rideMessages, profile.uid]
  );

  useEffect(() => {
    if (!profile.isOnline) {
      void releaseWakeLock();
      return;
    }
    void requestWakeLock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && profile.isOnline) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [profile.isOnline]);

  const sortedIncomingRides = useMemo(() => {
    if (!profile.isOnline || activeRide || justFinishedRide) return [];
    const baseLat = Number.isFinite(gps.lat) ? gps.lat : mapCenter.lat;
    const baseLng = Number.isFinite(gps.lng) ? gps.lng : mapCenter.lng;
    return incomingRides
      .filter((r) => !declinedIds.includes(r.id) && (r.driverId ?? '') === '')
      .map((ride) => ({
        ride,
        pickupKm: haversineKm(baseLat, baseLng, ride.pickupLat, ride.pickupLng),
      }))
      .sort((a, b) => a.pickupKm - b.pickupKm);
  }, [
    profile.isOnline,
    activeRide,
    justFinishedRide,
    incomingRides,
    declinedIds,
    gps.lat,
    gps.lng,
    mapCenter.lat,
    mapCenter.lng,
  ]);

  const currentOffer: Ride | null = sortedIncomingRides[0]?.ride ?? null;
  const incomingSignature = sortedIncomingRides.map((item) => item.ride.id).join(',');

  // Play sound & vibrate whenever a new searching ride arrives
  useEffect(() => {
    if (!profile.isOnline || activeRide || justFinishedRide) {
      seenIncomingIdsRef.current.clear();
      return;
    }
    let hasNew = false;
    for (const item of sortedIncomingRides) {
      if (!seenIncomingIdsRef.current.has(item.ride.id)) {
        seenIncomingIdsRef.current.add(item.ride.id);
        hasNew = true;
      }
    }
    if (hasNew) {
      playDriverAlertSound();
      vibrateDevice([450, 180, 450]);
      const newest = sortedIncomingRides[0]?.ride;
      showPwaNotification(
        'Nouvelle course Bamada',
        newest
          ? `${newest.pickupLabel} → ${newest.dropoffLabel} · ${newest.priceFcfa} FCFA`
          : 'Un passager recherche un chauffeur à Bamako.',
        newest ? `ride-offer-${newest.id}` : 'ride-offer'
      );
    }
  }, [incomingSignature, profile.isOnline, activeRide, justFinishedRide, sortedIncomingRides]);

  // Every 5 seconds while online, push chauffeur lat/lng to profile and active ride
  useEffect(() => {
    if (!profile.isOnline) return;

    const pushNow = () => {
      const { lat, lng } = gpsRef.current;
      const safeLat = Number.isFinite(lat) ? lat : mapCenter.lat;
      const safeLng = Number.isFinite(lng) ? lng : mapCenter.lng;
      const now = Date.now();
      if (now - lastPushedLocRef.current < 4500) return;
      lastPushedLocRef.current = now;
      void onUpdateDriverProfileLocation(safeLat, safeLng);
      if (activeRide) {
        void onUpdateDriverLocation(activeRide.id, safeLat, safeLng);
      }
    };

    pushNow();
    const timer = window.setInterval(pushNow, 5000);
    return () => {
      window.clearInterval(timer);
    };
  }, [
    profile.isOnline,
    activeRide,
    mapCenter.lat,
    mapCenter.lng,
    onUpdateDriverProfileLocation,
    onUpdateDriverLocation,
  ]);

  const todayStats = useMemo(() => {
    let paidTotal = 0;
    let pendingTotal = 0;
    let count = 0;
    let allTimePaid = 0;
    let allTimePending = 0;
    for (const r of completedRides) {
      if (r.paymentStatus === 'paid') {
        allTimePaid += r.priceFcfa;
      } else {
        allTimePending += r.priceFcfa;
      }
      const ms = r.updatedAt?.toMillis() ?? r.createdAt?.toMillis() ?? Date.now();
      if (isTodayTimestamp(ms)) {
        count += 1;
        if (r.paymentStatus === 'paid') {
          paidTotal += r.priceFcfa;
        } else {
          pendingTotal += r.priceFcfa;
        }
      }
    }
    return { paidTotal, pendingTotal, count, allTimePaid, allTimePending };
  }, [completedRides]);

  const handleToggle = async () => {
    if (mode !== 'espana' && !profile.driverVerified) {
      showToast(t.verifyRequiredWarning);
      return;
    }
    await unlockAudio();
    setToggling(true);
    try {
      const next = !profile.isOnline;
      await onToggleOnline(next);
      if (next) {
        vibrateDevice([120, 60, 120]);
        setDeclinedIds([]);
      }
    } catch {
      showToast(t.statusChangeError);
    } finally {
      setToggling(false);
    }
  };

  const handleAccept = async (rideToAccept?: Ride) => {
    const target = rideToAccept ?? currentOffer;
    if (!target || accepting || acceptingId) return;
    await unlockAudio();
    vibrateDevice(140);
    setAccepting(true);
    setAcceptingId(target.id);
    try {
      const ok = await onAcceptRide(target);
      if (ok) {
        showToast(t.rideAcceptedNotice);
      } else {
        showToast(t.rideAlreadyTaken);
        setDeclinedIds((ids) => (ids.includes(target.id) ? ids : [...ids, target.id]));
      }
    } catch {
      showToast(t.statusChangeError);
    } finally {
      setAccepting(false);
      setAcceptingId(null);
    }
  };

  const handleRefuse = (rideToRefuse?: Ride) => {
    const target = rideToRefuse ?? currentOffer;
    if (!target) return;
    vibrateDevice(0);
    setDeclinedIds((ids) => (ids.includes(target.id) ? ids : [...ids, target.id]));
  };

  const handleAdvance = async () => {
    if (!activeRide || advancing) return;
    setAdvancing(true);
    try {
      if (activeRide.status === 'accepted') {
        await onAdvanceRideStatus(activeRide, 'arriving');
      } else if (activeRide.status === 'arriving') {
        if (!activeRide.driverStartRequested) {
          await onRequestStartRide(activeRide);
        }
      } else if (activeRide.status === 'in_progress') {
        if (!activeRide.driverFinishRequested) {
          const parsedFare = Number(taximeterDraft.replace(',', '.'));
          const override =
            Number.isFinite(parsedFare) && parsedFare > 0 ? parsedFare : undefined;
          await onRequestFinishRide(activeRide, override);
        }
      }
    } catch {
      showToast(t.statusChangeError);
    } finally {
      setAdvancing(false);
    }
  };

  const handleSavePlate = async () => {
    const cleaned =
      plateDraft.trim().toUpperCase() || config.defaultPlatePlaceholder;
    await onQuickVehicleUpdate(profile.vehicleType, cleaned);
    setEditingPlate(false);
    showToast(`${t.plateSavedPrefix} ${cleaned}`);
  };

  const routeTarget = activeRide
    ? activeRide.status === 'in_progress'
      ? { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng }
      : { lat: activeRide.pickupLat, lng: activeRide.pickupLng }
    : null;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-neutral-950">
      <div className="relative flex-1 overflow-hidden">
        <LiveMap
          appMode={mode}
          modeCenter={mapCenter}
          userGps={gps}
          gpsLive={gpsStatus === 'live'}
          pickup={
            activeRide
              ? {
                  lat: activeRide.pickupLat,
                  lng: activeRide.pickupLng,
                  label: activeRide.pickupLabel,
                  city: activeRide.city,
                }
              : null
          }
          dropoff={
            activeRide
              ? {
                  lat: activeRide.dropoffLat,
                  lng: activeRide.dropoffLng,
                  label: activeRide.dropoffLabel,
                  city: activeRide.city,
                }
              : null
          }
          routeFrom={activeRide ? { lat: gps.lat, lng: gps.lng } : null}
          routeTo={routeTarget}
          bottomPaddingPx={activeRide ? 240 : 120}
          mapPickInstruction={t.mapPickInstruction}
          recenterLabel={t.recenterLabel}
          onRecenter={onRefreshGps}
        />

        {/* Top banner + Island switcher + Settings gear + ONLINE / OFFLINE toggle */}
        {!activeRide && (
          <div className="pt-safe absolute inset-x-4 top-0 z-[460] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <div
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold tracking-wider shadow-md ${
                    mode === 'espana'
                      ? 'bg-[#FCD116] text-neutral-950 ring-1 ring-black/15'
                      : 'bg-neutral-950 text-[#00A651] ring-1 ring-white/15'
                  }`}
                >
                  <span className="truncate">{config.bannerText}</span>
                </div>
                {mode === 'espana' && (
                  <select
                    aria-label={t.islandLabel}
                    value={activeIsland}
                    onChange={(e) => {
                      const next = e.target.value as CanaryIsland;
                      logButtonAction(`Cambiar isla Conductor: ${next}`);
                      onChangeIsland(next);
                    }}
                    className="h-7 rounded-xl bg-white/95 px-2 text-xs font-extrabold text-neutral-950 shadow-md ring-1 ring-black/15 focus:outline-none"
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
                  logButtonAction('Abrir Ajustes Conductor');
                  onOpenSettings();
                }}
                aria-label={t.settingsTitle}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/95 text-neutral-950 shadow-lg"
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              disabled={toggling}
              onClick={() => {
                logButtonAction(
                  profile.isOnline ? 'Conductor: DESCONECTARSE' : 'Conductor: EN LÍNEA'
                );
                void handleToggle();
              }}
              className={`flex h-[74px] w-full items-center justify-between rounded-3xl px-5 text-white shadow-2xl transition-all active:scale-[0.98] ${
                profile.isOnline ? 'bg-[#00A651]' : 'bg-red-600'
              }`}
            >
              <span className="flex items-center gap-3.5">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-black/20">
                  {toggling ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : (
                    <Power className="h-7 w-7 stroke-[2.6]" />
                  )}
                </span>
                <span className="text-left leading-tight">
                  <span className="flex items-center gap-2">
                    <span className="text-2xl font-extrabold tracking-wide">
                      {profile.isOnline ? t.onlineLabel : t.offlineLabel}
                    </span>
                    <span className="rounded-lg bg-black/25 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                      {profile.availabilityStatus === 'ocupado'
                        ? t.availabilityOcupado
                        : profile.isOnline
                          ? t.availabilityLibre
                          : t.offlineLabel}
                    </span>
                  </span>
                  <span className="block text-sm font-semibold text-white/90">
                    {profile.isOnline
                      ? t.driverOnlineWaiting
                      : t.offlineHint}
                  </span>
                </span>
              </span>
              <span
                className={`flex h-9 w-16 items-center rounded-full bg-black/25 p-1 transition-all ${
                  profile.isOnline ? 'justify-end' : 'justify-start'
                }`}
              >
                <span className="h-7 w-7 rounded-full bg-white shadow" />
              </span>
            </button>

            <div className="rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-black/10 backdrop-blur-md">
              <div className="grid grid-cols-3 gap-1.5">
                {vehicles.map((v) => {
                  const selected = profile.vehicleType === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        logButtonAction(`Conductor cambia vehículo: ${v.id}`);
                        void unlockAudio();
                        void onQuickVehicleUpdate(
                          v.id,
                          profile.vehiclePlate || config.defaultPlatePlaceholder
                        );
                      }}
                      className={`h-11 rounded-xl text-base font-extrabold transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-neutral-950 text-[#FCD116]'
                          : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                {editingPlate ? (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="text"
                      value={plateDraft}
                      onChange={(e) => setPlateDraft(e.target.value.toUpperCase())}
                      maxLength={20}
                      placeholder={config.defaultPlatePlaceholder}
                      className="h-11 flex-1 rounded-xl border-2 border-[#00A651] px-3 font-mono text-base font-bold uppercase text-neutral-950 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        logButtonAction('Guardar matrícula rápida');
                        void handleSavePlate();
                      }}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#00A651] text-white"
                      aria-label={t.saveChangesButton}
                    >
                      <Check className="h-5 w-5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      logButtonAction('Editar matrícula rápida');
                      setEditingPlate(true);
                    }}
                    className="h-11 rounded-xl bg-neutral-100 px-3 font-mono text-base font-bold text-neutral-950"
                  >
                    {profile.vehiclePlate || config.defaultPlatePlaceholder}
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    logButtonAction('Probar sonido alerta conductor');
                    await unlockAudio();
                    playDriverAlertSound();
                    vibrateDevice([220, 100, 220]);
                    setSoundTested(true);
                    window.setTimeout(() => setSoundTested(false), 2000);
                  }}
                  className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 text-base font-bold text-[#008A43] active:scale-95 whitespace-nowrap"
                >
                  <Volume2 className="h-5 w-5" />
                  <span>{soundTested ? t.soundOk : t.testSound}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Top Settings button during active ride */}
        {activeRide && (
          <div className="pt-safe absolute right-4 top-2 z-[520]">
            <button
              type="button"
              onClick={() => {
                logButtonAction('Abrir Ajustes Conductor (en viaje)');
                onOpenSettings();
              }}
              aria-label={t.settingsTitle}
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/95 text-neutral-950 shadow-xl"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* Top incoming chat notification */}
        {messageBanner && (
          <div className="pt-safe absolute inset-x-4 top-2 z-[860]">
            <button
              type="button"
              onClick={() => {
                logButtonAction('Abrir chat conductor desde notificación');
                setMessageBanner(null);
                setChatOpen(true);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#00A651] px-4 py-3 text-left text-white shadow-2xl ring-2 ring-white"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageCircle className="h-5 w-5 shrink-0" />
                <span className="truncate text-base font-extrabold">
                  {messageBanner}
                </span>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0" />
            </button>
          </div>
        )}

        {toast && (
          <div className="absolute inset-x-4 bottom-24 z-[600] flex justify-center">
            <div className="rounded-2xl bg-neutral-950 px-5 py-3 text-center text-base font-bold text-white shadow-xl">
              {toast}
            </div>
          </div>
        )}

        {/* ACTIVE RIDE SHEET FOR DRIVER */}
        {activeRide && (
          <div className="pb-safe absolute inset-x-0 bottom-0 z-[500] max-h-[75dvh] overflow-y-auto rounded-t-[28px] bg-white px-5 pb-4 pt-4 shadow-[0_-12px_36px_rgba(0,0,0,0.22)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-bold text-[#00A651]">
                  {activeRide.status === 'accepted' && t.goToPassenger}
                  {activeRide.status === 'arriving' && t.waitForPassenger}
                  {activeRide.status === 'in_progress' && t.driveToDestination}
                </p>
                <h3 className="mt-0.5 truncate text-2xl font-extrabold text-neutral-950">
                  {activeRide.status === 'in_progress'
                    ? activeRide.dropoffLabel
                    : activeRide.pickupLabel}
                </h3>
                <p className="mt-0.5 truncate text-base font-medium text-neutral-600">
                  {t.passengerLabel} {activeRide.passengerName} ·{' '}
                  {formatDistance(activeRide.distanceKm)}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-2xl font-extrabold tabular-nums text-neutral-950">
                  {formatMoney(activeRide.priceFcfa, activeRide.currency ?? currency)}
                </p>
                <p className="text-sm font-bold text-neutral-600">
                  {getPaymentOption(activeRide.paymentMethod, mode).label}
                </p>
                <span
                  className={`mt-1 inline-block rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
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
            </div>

            {activeRide.paymentStatus !== 'paid' &&
              activeRide.paymentMethod === 'orange_money' && (() => {
                const payStatus =
                  payments.find((p) => p.rideId === activeRide.id)?.status ??
                  'en_attente';
                return (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#FF6600]/35 bg-[#FF6600]/10 px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2 text-xs font-extrabold text-[#CC5200]">
                      <Smartphone className="h-4 w-4 shrink-0 text-[#FF6600]" />
                      <span className="truncate">
                        {mode === 'espana'
                          ? 'Orange Money · confirmación automática PayDunya'
                          : 'Orange Money · confirmation auto PayDunya'}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                        payStatus === 'payé'
                          ? 'bg-emerald-100 text-[#008A43]'
                          : payStatus === 'échoué'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-white text-[#CC5200]'
                      }`}
                    >
                      {payStatus}
                    </span>
                  </div>
                );
              })()}

            {activeRide.status !== 'in_progress' && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-neutral-100 px-3.5 py-2.5 text-base font-semibold text-neutral-800">
                <MapPin className="h-5 w-5 shrink-0 text-[#00A651]" />
                <span className="truncate">
                  {t.thenToPrefix} {activeRide.dropoffLabel}
                </span>
              </div>
            )}

            {/* OCUPADO status pill + Official Taximeter adjustment when in_progress */}
            {activeRide.status === 'in_progress' && !activeRide.driverFinishRequested && (() => {
              const rideCurrency = activeRide.currency ?? currency;
              const parsedFare = Number(taximeterDraft.replace(',', '.'));
              const effectiveFare =
                Number.isFinite(parsedFare) && parsedFare > 0
                  ? parsedFare
                  : activeRide.priceFcfa;
              const commissionPreview = Math.round(effectiveFare * 0.1 * 100) / 100;
              return (
                <div className="mt-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="driver-taximeter-input"
                      className="text-xs font-extrabold uppercase tracking-wider text-neutral-700"
                    >
                      {t.taximeterLabel} ({rideCurrency})
                    </label>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-900">
                      {t.availabilityOcupado}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="driver-taximeter-input"
                      type="number"
                      step={rideCurrency === 'EUR' ? '0.10' : '50'}
                      min={rideCurrency === 'EUR' ? '1' : '50'}
                      value={taximeterDraft}
                      onChange={(e) => setTaximeterDraft(e.target.value)}
                      className="h-11 w-32 rounded-xl border-2 border-[#00A651] bg-white px-3 text-lg font-extrabold tabular-nums text-neutral-950 focus:outline-none"
                    />
                    <div className="min-w-0 flex-1 text-right text-xs">
                      <p className="font-bold text-neutral-600">
                        {t.commissionLabel}:{' '}
                        <span className="tabular-nums text-neutral-950">
                          {formatMoney(commissionPreview, rideCurrency)}
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-neutral-500">
                        {t.taximeterHint}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {((activeRide.status === 'arriving' && activeRide.driverStartRequested) ||
              (activeRide.status === 'in_progress' && activeRide.driverFinishRequested)) && (
              <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-left">
                <div className="flex items-center gap-2 text-base font-extrabold text-amber-900">
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-amber-700" />
                  <span>
                    {activeRide.status === 'arriving'
                      ? t.waitingPassengerStartTitle
                      : t.waitingPassengerFinishTitle}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-amber-800">
                  {activeRide.status === 'arriving'
                    ? t.waitingPassengerStartHint
                    : t.waitingPassengerFinishHint}
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={
                advancing ||
                (activeRide.status === 'arriving' && Boolean(activeRide.driverStartRequested)) ||
                (activeRide.status === 'in_progress' && Boolean(activeRide.driverFinishRequested))
              }
              onClick={() => {
                logButtonAction(
                  activeRide.status === 'accepted'
                    ? 'Conductor pulsa HE LLEGADO'
                    : activeRide.status === 'arriving'
                      ? 'Conductor pulsa INICIAR VIAJE'
                      : 'Conductor pulsa TERMINAR VIAJE',
                  activeRide.id
                );
                void handleAdvance();
              }}
              className={`mt-4 flex h-[66px] w-full items-center justify-center gap-2.5 rounded-2xl text-xl font-extrabold text-white shadow-lg disabled:opacity-70 active:scale-[0.98] ${
                (activeRide.status === 'arriving' && activeRide.driverStartRequested) ||
                (activeRide.status === 'in_progress' && activeRide.driverFinishRequested)
                  ? 'bg-neutral-800 shadow-neutral-900/20'
                  : 'bg-[#00A651] shadow-[#00A651]/30'
              }`}
            >
              {advancing ||
              (activeRide.status === 'arriving' && activeRide.driverStartRequested) ||
              (activeRide.status === 'in_progress' && activeRide.driverFinishRequested) ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span>
                    {activeRide.status === 'arriving'
                      ? t.waitingPassengerStartTitle
                      : activeRide.status === 'in_progress'
                        ? t.waitingPassengerFinishTitle
                        : t.btnArriving}
                  </span>
                </>
              ) : (
                <>
                  <Navigation className="h-6 w-6" />
                  <span>
                    {activeRide.status === 'accepted' && t.btnArriving}
                    {activeRide.status === 'arriving' && t.btnStartRide}
                    {activeRide.status === 'in_progress' && t.btnFinishRide}
                  </span>
                </>
              )}
            </button>

            <div className="mt-2.5 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Conductor abre chat (Mensaje)');
                  setMessageBanner(null);
                  setChatOpen(true);
                }}
                className="relative flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-neutral-950 text-base font-extrabold text-white active:scale-[0.98]"
              >
                <MessageCircle className="h-5 w-5" />
                <span>{t.message}</span>
                {unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-extrabold text-white shadow ring-2 ring-white animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>
              {activeRide.status !== 'in_progress' && (
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Conductor cancela viaje', activeRide.id);
                    void onCancelRide(activeRide.id);
                  }}
                  className="h-14 rounded-2xl bg-neutral-100 px-5 text-base font-bold text-neutral-800"
                >
                  {t.cancel}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM DAILY EARNINGS STRIP */}
      <button
        type="button"
        onClick={() => {
          logButtonAction('Abrir Mis Ingresos');
          setEarningsOpen(true);
        }}
        className="flex min-h-[58px] w-full shrink-0 items-center justify-between border-t border-neutral-800 bg-neutral-950 px-5 py-3 text-white active:bg-neutral-900"
      >
        <div className="flex items-baseline gap-2.5">
          <span className="text-base font-semibold text-neutral-400">
            {t.earnedTodayPaidLabel}
          </span>
          <span className="text-xl font-extrabold tabular-nums text-[#FCD116]">
            {formatMoney(todayStats.paidTotal, currency)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-base font-bold tabular-nums text-neutral-200">
          <span>
            {todayStats.count} {todayStats.count > 1 ? t.ridePlural : t.rideSingular}
          </span>
          <ChevronUp className="h-5 w-5 text-neutral-400" />
        </div>
      </button>

      {/* LIVE PROXIMITY-SORTED LIST OF SEARCHING RIDES */}
      {sortedIncomingRides.length > 0 && (
        <div className="pb-safe absolute inset-x-0 bottom-[58px] z-[880] max-h-[68dvh] overflow-y-auto rounded-t-[28px] bg-white px-4 pb-5 pt-4 shadow-[0_-14px_40px_rgba(0,0,0,0.3)] ring-1 ring-black/10">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#00A651] animate-pulse" />
              <h2 className="text-lg font-extrabold tracking-tight text-neutral-950">
                {t.newRideAlert} ({sortedIncomingRides.length})
              </h2>
            </div>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-[#008A43]">
              {mode === 'espana' ? 'Por cercanía' : 'Par proximité'}
            </span>
          </div>

          <div className="space-y-3">
            {sortedIncomingRides.map(({ ride, pickupKm }) => {
              const isBusy = acceptingId === ride.id;
              return (
                <div
                  key={ride.id}
                  className="rounded-2xl border-2 border-[#00A651]/25 bg-neutral-50 p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start gap-2">
                        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-neutral-950 ring-2 ring-[#FCD116]" />
                        <p className="truncate text-sm font-extrabold text-neutral-950">
                          {ride.pickupLabel}
                        </p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#00A651] ring-2 ring-emerald-200" />
                        <p className="truncate text-sm font-bold text-neutral-700">
                          {ride.dropoffLabel}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xl font-extrabold tabular-nums text-[#00A651]">
                        {formatMoney(ride.priceFcfa, ride.currency ?? currency)}
                      </p>
                      <p className="text-[11px] font-bold text-neutral-600">
                        {getPaymentOption(ride.paymentMethod, mode).shortLabel}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-neutral-200 pt-2 text-xs font-bold text-neutral-600">
                    <span>
                      {mode === 'espana' ? 'Recogida' : 'Départ'} :{' '}
                      <strong className="text-neutral-950">
                        {formatDistance(pickupKm)}
                      </strong>
                    </span>
                    <span>
                      {mode === 'espana' ? 'Trayecto' : 'Trajet'} :{' '}
                      <strong className="text-neutral-950">
                        {formatDistance(ride.distanceKm)}
                      </strong>
                    </span>
                  </div>

                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      disabled={acceptingId !== null}
                      onClick={() => {
                        logButtonAction('Conductor pulsa ACEPTAR viaje', ride.id);
                        void handleAccept(ride);
                      }}
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#00A651] text-base font-extrabold text-white shadow-sm disabled:opacity-60 active:scale-[0.98]"
                    >
                      {isBusy ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <>
                          <Check className="h-5 w-5 stroke-[2.75]" />
                          <span>{t.acceptButton}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        logButtonAction('Conductor rechaza viaje', ride.id);
                        handleRefuse(ride);
                      }}
                      aria-label={t.refuseButton}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-700 active:scale-95"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* COMPLETED RIDE PAYMENT STATUS & CELEBRATION */}
      {syncedFinishedRide && (() => {
        const isPaid = syncedFinishedRide.paymentStatus === 'paid';
        const isCash = syncedFinishedRide.paymentMethod === 'especes';
        const payLabel = getPaymentOption(syncedFinishedRide.paymentMethod, mode).label;
        const formattedAmount = formatMoney(
          syncedFinishedRide.priceFcfa,
          syncedFinishedRide.currency ?? currency
        );

        return (
          <div className="pt-safe absolute inset-0 z-[820] flex flex-col justify-between overflow-y-auto bg-white px-6 pb-8 pt-12 text-center">
            <div>
              {isPaid ? (
                <>
                  <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#00A651] text-white shadow-xl">
                    <CheckCircle2 className="h-14 w-14" />
                  </div>
                  <p className="mt-4 inline-block rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#008A43]">
                    {t.driverPaymentReceivedTitle}
                  </p>
                  <p className="mt-2 text-xl font-bold text-neutral-600">
                    {t.youEarned}
                  </p>
                  <p className="mt-1.5 text-5xl font-extrabold tabular-nums text-neutral-950">
                    {formattedAmount}
                  </p>
                  <p className="mt-4 text-lg font-semibold text-neutral-700">
                    {syncedFinishedRide.pickupLabel} → {syncedFinishedRide.dropoffLabel}
                  </p>
                  <p className="mt-1 text-base font-bold text-[#00A651]">
                    {t.paymentPrefix} {payLabel}
                    {syncedFinishedRide.paymentRef
                      ? ` · ${syncedFinishedRide.paymentRef}`
                      : ''}
                  </p>
                  {typeof syncedFinishedRide.commissionAmount === 'number' &&
                    syncedFinishedRide.commissionAmount > 0 && (
                      <p className="mt-1 text-xs font-semibold text-neutral-500">
                        {t.commissionLabel}:{' '}
                        {formatMoney(
                          syncedFinishedRide.commissionAmount,
                          syncedFinishedRide.currency ?? currency
                        )}
                      </p>
                    )}
                </>
              ) : (
                <>
                  <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-amber-100 text-amber-700 shadow-lg ring-4 ring-amber-200/70">
                    {isCash ? (
                      <Banknote className="h-12 w-12" />
                    ) : (
                      <Clock className="h-12 w-12" />
                    )}
                  </div>
                  <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                    {!isCash && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      {syncedFinishedRide.paymentStatus === 'pago_en_attente'
                        ? 'pago_en_attente'
                        : t.pendingPaymentBadge}
                    </span>
                  </p>
                  <h3 className="mt-3 text-2xl font-extrabold text-neutral-950">
                    {isCash ? t.driverCollectCashTitle : t.driverWaitingPaymentTitle}
                  </h3>
                  <p className="mt-2 text-5xl font-extrabold tabular-nums text-neutral-950">
                    {formattedAmount}
                  </p>
                  <p className="mt-3 text-base text-neutral-600">
                    {isCash ? t.driverCollectCashHint : t.driverWaitingPaymentHint}
                  </p>
                  <div className="mt-4 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm">
                    <p className="font-bold text-neutral-900">
                      {syncedFinishedRide.pickupLabel} → {syncedFinishedRide.dropoffLabel}
                    </p>
                    <p className="mt-1 font-extrabold text-amber-800">
                      {t.paymentPrefix} {payLabel} · {t.pendingPaymentBadge}
                    </p>
                  </div>
                </>
              )}

              {syncedFinishedRide.reviewRating && (
                <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-amber-900">
                      {syncedFinishedRide.passengerName}
                    </span>
                    <span className="flex items-center gap-1 text-sm font-extrabold text-amber-800">
                      <Star className="h-4 w-4 fill-[#FCD116] text-[#FCD116]" />
                      {syncedFinishedRide.reviewRating}/5
                    </span>
                  </div>
                  {syncedFinishedRide.reviewComment && (
                    <p className="mt-1.5 text-sm font-medium text-neutral-800">
                      {syncedFinishedRide.reviewComment}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              {!isPaid && isCash && (
                <button
                  type="button"
                  onClick={async () => {
                    logButtonAction('Conductor confirma Efectivo cobrado', syncedFinishedRide.id);
                    try {
                      await onMarkCashPaid(syncedFinishedRide.id);
                    } catch {
                      showToast(t.confirmPaymentError);
                    }
                  }}
                  className="h-[60px] w-full rounded-2xl bg-[#00A651] text-lg font-extrabold text-white shadow-lg active:scale-[0.98]"
                >
                  Confirmer espèces reçues · {formattedAmount}
                </button>
              )}

              {!isPaid && syncedFinishedRide.paymentMethod === 'orange_money' && (() => {
                const payStatus =
                  payments.find((p) => p.rideId === syncedFinishedRide.id)?.status ??
                  'en_attente';
                return (
                  <div className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#FF6600]/35 bg-[#FF6600]/10 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-[#CC5200]">
                      <Smartphone className="h-5 w-5 shrink-0 text-[#FF6600]" />
                      <span>
                        {mode === 'espana'
                          ? 'Esperando confirmación PayDunya…'
                          : 'En attente de confirmation PayDunya…'}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                        payStatus === 'payé'
                          ? 'bg-emerald-100 text-[#008A43]'
                          : payStatus === 'échoué'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-white text-[#CC5200]'
                      }`}
                    >
                      {payStatus}
                    </span>
                  </div>
                );
              })()}

              {isPaid && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      logButtonAction('Conductor descarga recibo', syncedFinishedRide.id);
                      await downloadRideReceipt(
                        syncedFinishedRide,
                        config,
                        syncedFinishedRide.paymentRef ||
                          `BR-${syncedFinishedRide.id.slice(0, 6).toUpperCase()}`
                      );
                      setReceiptSaved(true);
                    }}
                    className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-neutral-200 bg-white text-base font-extrabold text-neutral-900 active:scale-[0.98]"
                  >
                    {receiptSaved ? (
                      <Check className="h-5 w-5 text-[#00A651]" />
                    ) : (
                      <Download className="h-5 w-5" />
                    )}
                    <span>
                      {receiptSaved ? t.receiptDownloadedBtn : t.downloadReceiptBtn}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logButtonAction('Ver Mis Ingresos post-viaje');
                      setJustFinishedRide(null);
                      setEarningsOpen(true);
                    }}
                    className="h-[52px] w-full rounded-2xl bg-neutral-100 text-base font-bold text-neutral-900 active:scale-[0.98]"
                  >
                    {t.myEarningsTitle}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logButtonAction('Volver en línea');
                      setJustFinishedRide(null);
                    }}
                    className="h-[60px] w-full rounded-2xl bg-[#00A651] text-xl font-extrabold text-white shadow-lg"
                  >
                    {t.backOnline}
                  </button>
                </>
              )}

              {!isPaid && (
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Volver en línea (cobro pendiente)');
                    setJustFinishedRide(null);
                  }}
                  className="h-13 w-full rounded-2xl bg-neutral-100 text-base font-bold text-neutral-700 active:scale-[0.98]"
                >
                  {t.backOnlinePendingBtn}
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Earnings & completed history drawer */}
      {earningsOpen && (
        <div className="absolute inset-0 z-[760] flex flex-col bg-white">
          <div className="pt-safe flex items-center justify-between border-b border-neutral-200 px-5 pb-4">
            <div>
              <h3 className="text-2xl font-extrabold text-neutral-950">
                {t.myEarningsTitle}
              </h3>
              <p className="text-base font-bold tabular-nums text-[#00A651]">
                {t.earnedTodayPaidLabel} {formatMoney(todayStats.paidTotal, currency)} ·{' '}
                {todayStats.count}{' '}
                {todayStats.count > 1 ? t.ridePlural : t.rideSingular}
              </p>
              {todayStats.allTimePending > 0 && (
                <p className="mt-0.5 text-xs font-extrabold tabular-nums text-amber-700">
                  {t.pendingCollectionLabel}: {formatMoney(todayStats.allTimePending, currency)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                logButtonAction('Cerrar Mis Ingresos');
                setEarningsOpen(false);
              }}
              aria-label={t.close}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-900"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-left">
              <p className="text-sm font-extrabold text-neutral-950">
                {t.howDriverReceivesTitle}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                {t.howDriverReceivesCash}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                {t.howDriverReceivesDigital}
              </p>
            </div>

            {completedRides.length === 0 ? (
              <p className="py-12 text-center text-base text-neutral-500">
                {t.noCompletedRides}
              </p>
            ) : (
              <div className="divide-y divide-neutral-200">
                {completedRides.slice(0, 20).map((r) => {
                  const rowPaid = r.paymentStatus === 'paid';
                  return (
                    <div key={r.id} className="py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-lg font-bold text-neutral-950">
                            {r.pickupLabel} → {r.dropoffLabel}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
                            <span>
                              {formatDistance(r.distanceKm)} ·{' '}
                              {getPaymentOption(r.paymentMethod, mode).label}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-extrabold ${
                                rowPaid
                                  ? 'bg-emerald-100 text-[#008A43]'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {rowPaid ? t.paidStatusBadge : t.pendingPaymentBadge}
                            </span>
                          </div>
                        </div>
                        <p
                          className={`shrink-0 text-lg font-extrabold tabular-nums ${
                            rowPaid ? 'text-[#00A651]' : 'text-amber-700'
                          }`}
                        >
                          {formatMoney(r.priceFcfa, r.currency ?? currency)}
                        </p>
                      </div>
                      {!rowPaid && r.paymentMethod === 'especes' && (
                        <button
                          type="button"
                          onClick={async () => {
                            logButtonAction('Efectivo cobrado desde historial', r.id);
                            try {
                              await onMarkCashPaid(r.id);
                            } catch {
                              showToast(t.confirmPaymentError);
                            }
                          }}
                          className="mt-2 h-10 rounded-xl bg-neutral-950 px-3.5 text-xs font-extrabold text-[#FCD116]"
                        >
                          Confirmer espèces reçues
                        </button>
                      )}
                      {!rowPaid && r.paymentMethod === 'orange_money' && (() => {
                        const payStatus =
                          payments.find((p) => p.rideId === r.id)?.status ??
                          'en_attente';
                        return (
                          <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#FF6600]/10 px-3 py-1.5 text-xs font-bold text-[#CC5200]">
                            <Smartphone className="h-3.5 w-3.5 text-[#FF6600]" />
                            <span>PayDunya · {payStatus}</span>
                          </div>
                        );
                      })()}
                      {r.reviewRating && (
                        <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-neutral-800">
                          <div className="flex items-center gap-1.5 font-bold text-amber-900">
                            <Star className="h-4 w-4 fill-[#FCD116] text-[#FCD116]" />
                            <span>{r.reviewRating}/5</span>
                            <span>· {r.passengerName}</span>
                          </div>
                          {r.reviewComment && (
                            <p className="mt-0.5 text-neutral-700">{r.reviewComment}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Driver in-ride chat */}
      {chatOpen && activeRide && (
        <RideChatModal
          rideId={activeRide.id}
          config={config}
          messages={rideMessages}
          currentUid={profile.uid}
          currentName={profile.displayName}
          otherName={activeRide.passengerName}
          isDriver
          onClose={() => setChatOpen(false)}
        />
      )}
    </div>
  );
}
