import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertOctagon,
  ArrowLeft,
  Bell,
  BellOff,
  Briefcase,
  Camera,
  Car,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  Globe,
  Home,
  Loader2,
  LogOut,
  MapPin,
  MessageSquareText,
  Moon,
  RefreshCw,
  ShieldCheck,
  Star,
  Sun,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  BAMAKO_NEIGHBORHOODS,
  CANARY_ISLANDS,
  getCanaryIslandConfig,
  getSafePaymentForMode,
  type AppModeConfig,
} from '../config';
import {
  DEFAULT_DRIVER_AVATAR,
  formatMoney,
  formatRideStatus,
  getPaymentOption,
  isTodayTimestamp,
} from '../data/locations';
import { db } from '../firebase';
import type {
  AppMode,
  AppTheme,
  CanaryIsland,
  CountryCode,
  DriverDocuments,
  Neighborhood,
  PaymentMethod,
  Ride,
  UserPrivateInfo,
  UserProfile,
  VehicleType,
} from '../types';
import { logButtonAction } from '../utils/alerts';
import {
  getNotificationPermissionState,
  requestPwaNotificationPermission,
  showPwaNotification,
  type NotificationPermissionState,
} from '../utils/notifications';
import { LegalDocumentModal, type LegalDocTab } from './LegalDocumentModal';
import { PWAInstallButton } from './PWAInstallButton';
import {
  readSavedPlaces,
  writeSavedPlaces,
  type SavedPlaceSlot,
  type SavedPlacesMap,
} from './PassengerView';
import { validateAndCorrectPhone } from '../utils/validation';
import { compressImageFile } from '../utils/imageUpload';
import {
  getSmsConfirmationsEnabled,
  setSmsConfirmationsEnabled,
} from '../services/smsService';
import { FieldFeedback } from './FieldFeedback';

export type ProfileSection =
  | 'menu'
  | 'trips'
  | 'payments'
  | 'addresses'
  | 'region'
  | 'admin'
  | 'account';

interface ProfileViewProps {
  config: AppModeConfig;
  appMode: AppMode;
  onChangeAppMode: (nextMode: AppMode) => void;
  activeIsland: CanaryIsland;
  onChangeIsland: (island: CanaryIsland) => void;
  profile: UserProfile;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  rideHistory: Ride[];
  theme?: AppTheme;
  onToggleTheme?: () => void;
  initialSection?: ProfileSection;
  onBack: () => void;
  onOpenTripsTab?: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    countryCode: CountryCode;
    phone: string;
    paymentPhone: string;
    defaultPayment: PaymentMethod;
    vehicleType: VehicleType;
    vehiclePlate: string;
    vehicleModel: string;
    island?: CanaryIsland;
    municipality?: string;
    iban?: string;
    photoUrl?: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchRoleSignOut: () => Promise<void>;
  onOpenRideReceipt?: (ride: Ride) => void;
}

export function ProfileView({
  config,
  appMode,
  onChangeAppMode,
  activeIsland,
  onChangeIsland,
  profile,
  privateInfo,
  isAdmin,
  rideHistory,
  theme = 'light',
  onToggleTheme,
  initialSection = 'menu',
  onBack,
  onOpenTripsTab,
  onSaveProfile,
  onSignOut,
  onSwitchRoleSignOut,
  onOpenRideReceipt,
}: ProfileViewProps) {
  const { t, payments, vehicles, currency } = config;
  const isDriver = profile.role === 'driver';

  const [activeSection, setActiveSection] = useState<ProfileSection>(initialSection);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [countryCode, setCountryCode] = useState<CountryCode>(
    privateInfo?.countryCode || config.defaultCountryCode
  );
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [paymentPhone, setPaymentPhone] = useState(privateInfo?.paymentPhone || '');
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl || '');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [smsEnabled, setSmsEnabled] = useState(() => getSmsConfirmationsEnabled());
  const [touchedPhone, setTouchedPhone] = useState(false);
  const [touchedPayPhone, setTouchedPayPhone] = useState(false);
  const isFr = appMode !== 'espana';
  const phoneCheck =
    touchedPhone || phone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(phone, countryCode, isFr)
      : null;
  const payPhoneCheck =
    paymentPhone.trim().length > 0 &&
    (touchedPayPhone || paymentPhone.replace(/\D/g, '').length >= 3)
      ? validateAndCorrectPhone(paymentPhone, countryCode, isFr)
      : null;
  const [defaultPayment, setDefaultPayment] = useState<PaymentMethod>(() =>
    getSafePaymentForMode(appMode, profile.defaultPayment)
  );
  const [vehicleType, setVehicleType] = useState<VehicleType>(profile.vehicleType);
  const [vehiclePlate, setVehiclePlate] = useState(profile.vehiclePlate);
  const [vehicleModel, setVehicleModel] = useState(profile.vehicleModel);
  const [island, setIsland] = useState<CanaryIsland>(profile.island || activeIsland);
  const [municipality, setMunicipality] = useState(
    profile.municipality ||
      getCanaryIslandConfig(profile.island || activeIsland).defaultMunicipality
  );
  const [iban, setIban] = useState(privateInfo?.iban || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [switchingRole, setSwitchingRole] = useState(false);

  const [savedPlaces, setSavedPlaces] = useState<SavedPlacesMap>(() =>
    readSavedPlaces()
  );
  const [editingSlot, setEditingSlot] = useState<SavedPlaceSlot | null>(null);

  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminStats, setAdminStats] = useState<{
    todayRides: number;
    onlineDrivers: number;
    totalRevenue: number;
    sosRides: Ride[];
  } | null>(null);
  const [pendingDrivers, setPendingDrivers] = useState<
    Array<{ profile: UserProfile; docs: DriverDocuments | null }>
  >([]);
  const [reviewingDriverId, setReviewingDriverId] = useState<string | null>(null);
  const [zoomedDocUrl, setZoomedDocUrl] = useState<string | null>(null);
  const [notifState, setNotifState] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<LegalDocTab | null>(null);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setDefaultPayment(getSafePaymentForMode(appMode, profile.defaultPayment));
    setVehicleType(profile.vehicleType);
    setVehiclePlate(profile.vehiclePlate);
    setVehicleModel(profile.vehicleModel);
    const nextIsland = profile.island || activeIsland;
    setIsland(nextIsland);
    setMunicipality(
      profile.municipality || getCanaryIslandConfig(nextIsland).defaultMunicipality
    );
  }, [profile, appMode, activeIsland]);

  useEffect(() => {
    if (privateInfo) {
      setCountryCode(privateInfo.countryCode || config.defaultCountryCode);
      setPhone(privateInfo.phone || '');
      setPaymentPhone(privateInfo.paymentPhone || '');
      setIban(privateInfo.iban || '');
    }
  }, [privateInfo, config.defaultCountryCode]);

  const loadAdminStats = useCallback(async () => {
    if (!isAdmin) return;
    setAdminLoading(true);
    setAdminError(null);
    try {
      const [ridesSnap, driversSnap, allDriversSnap] = await Promise.all([
        getDocs(query(collection(db, 'rides'), limit(120))),
        getDocs(query(collection(db, 'users'), where('isOnline', '==', true), limit(100))),
        getDocs(query(collection(db, 'users'), where('role', '==', 'driver'), limit(60))),
      ]);
      const allRides = ridesSnap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Ride, 'id'>),
        }))
        .filter((r) => (r.mode ?? 'bamako') === appMode);

      let todayRides = 0;
      let totalRevenue = 0;
      const sosRides: Ride[] = [];
      for (const r of allRides) {
        const ms = r.createdAt?.toMillis() ?? 0;
        if (ms > 0 && isTodayTimestamp(ms)) {
          todayRides += 1;
        }
        if (r.status === 'completed' && r.paymentStatus === 'paid') {
          totalRevenue += r.priceFcfa;
        }
        if (r.sosTriggered && r.status !== 'completed' && r.status !== 'cancelled') {
          sosRides.push(r);
        }
      }

      const unverifiedProfiles = allDriversSnap.docs
        .map((d) => ({
          ...(d.data() as UserProfile),
          uid: d.id,
        }))
        .filter((p) => !p.driverVerified);

      const pendingWithDocs = await Promise.all(
        unverifiedProfiles.map(async (driverProfile) => {
          try {
            const docSnap = await getDoc(
              doc(db, 'users', driverProfile.uid, 'private', 'driver_docs')
            );
            return {
              profile: driverProfile,
              docs: docSnap.exists() ? (docSnap.data() as DriverDocuments) : null,
            };
          } catch {
            return { profile: driverProfile, docs: null };
          }
        })
      );

      setAdminStats({
        todayRides,
        onlineDrivers: driversSnap.size,
        totalRevenue,
        sosRides,
      });
      setPendingDrivers(pendingWithDocs);
    } catch (err) {
      console.error('Admin stats error:', err);
      setAdminError(t.backendErrorBanner);
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin, appMode, t.backendErrorBanner]);

  const handleDecisionDriver = async (targetUid: string, approve: boolean) => {
    if (!isAdmin) return;
    logButtonAction(approve ? `Approuver chauffeur ${targetUid}` : `Refuser chauffeur ${targetUid}`);
    setReviewingDriverId(targetUid);
    setAdminError(null);
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        driverVerified: approve,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'drivers', targetUid), {
        driverVerified: approve,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      await updateDoc(doc(db, 'users', targetUid, 'private', 'driver_docs'), {
        verificationStatus: approve ? 'approved' : 'rejected',
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);

      if (approve) {
        setPendingDrivers((prev) => prev.filter((item) => item.profile.uid !== targetUid));
      } else {
        setPendingDrivers((prev) =>
          prev.map((item) =>
            item.profile.uid === targetUid && item.docs
              ? {
                  ...item,
                  docs: { ...item.docs, verificationStatus: 'rejected' },
                }
              : item
          )
        );
      }
      void loadAdminStats();
    } catch (err) {
      console.error('Driver decision error:', err);
      setAdminError(t.backendErrorBanner);
    } finally {
      setReviewingDriverId(null);
    }
  };

  const handleToggleNotifications = async () => {
    logButtonAction('Activer notifications PWA');
    setNotifFeedback(null);
    const current = getNotificationPermissionState();
    if (current === 'unsupported') {
      setNotifState('unsupported');
      setNotifFeedback('Non pris en charge sur ce navigateur.');
      return;
    }
    if (current === 'denied') {
      setNotifState('denied');
      setNotifFeedback('Autorisez les notifications dans les réglages du navigateur.');
      return;
    }
    const result = await requestPwaNotificationPermission();
    setNotifState(result);
    if (result === 'granted') {
      setNotifFeedback('Notifications activées pour les nouvelles courses et statuts.');
      showPwaNotification(
        'Bamada',
        'Notifications activées — vous serez alerté à Bamako.',
        'bamada-notif-test'
      );
    } else if (result === 'denied') {
      setNotifFeedback('Notifications bloquées dans les réglages du navigateur.');
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAdminStats();
    }
  }, [isAdmin, loadAdminStats]);

  const persistProfileUpdates = async () => {
    logButtonAction('Guardar perfil');
    setSaveError(null);
    let nextPhone = phone.trim();
    if (nextPhone) {
      setTouchedPhone(true);
      const phoneRes = validateAndCorrectPhone(nextPhone, countryCode, isFr);
      if (!phoneRes.valid) {
        setSaveError(phoneRes.error || (isFr ? 'Numéro de téléphone invalide.' : 'Número de teléfono no válido.'));
        return;
      }
      nextPhone = phoneRes.normalized;
      if (nextPhone !== phone) setPhone(nextPhone);
    }
    let nextPayPhone = paymentPhone.trim();
    if (nextPayPhone) {
      setTouchedPayPhone(true);
      const payRes = validateAndCorrectPhone(nextPayPhone, countryCode, isFr);
      if (!payRes.valid) {
        setSaveError(payRes.error || (isFr ? 'Numéro de paiement invalide.' : 'Número de pago no válido.'));
        return;
      }
      nextPayPhone = payRes.normalized;
      if (nextPayPhone !== paymentPhone) setPaymentPhone(nextPayPhone);
    }

    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim() || profile.displayName,
        countryCode,
        phone: nextPhone,
        paymentPhone: nextPayPhone,
        defaultPayment,
        vehicleType,
        vehiclePlate: vehiclePlate.trim().toUpperCase(),
        vehicleModel: vehicleModel.trim() || config.defaultVehicleModel,
        ...(photoUrl && photoUrl !== profile.photoUrl ? { photoUrl } : {}),
        ...(appMode === 'espana'
          ? {
              island,
              municipality:
                municipality.trim() ||
                getCanaryIslandConfig(island).defaultMunicipality,
              ...(isDriver
                ? { iban: iban.replace(/\s+/g, '').toUpperCase().slice(0, 34) }
                : {}),
            }
          : {}),
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } catch (err) {
      console.error('Save profile error:', err);
      setSaveError(t.backendErrorBanner);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistProfileUpdates();
  };

  const availableNeighborhoods: Neighborhood[] =
    appMode === 'espana'
      ? getCanaryIslandConfig(island).neighborhoods
      : BAMAKO_NEIGHBORHOODS;

  const savedCount = (['home', 'work', 'favorite'] as SavedPlaceSlot[]).filter((s) =>
    Boolean(savedPlaces[s])
  ).length;

  const handleSaveSlotPlace = (slot: SavedPlaceSlot, n: Neighborhood) => {
    const next: SavedPlacesMap = {
      ...savedPlaces,
      [slot]: { lat: n.lat, lng: n.lng, label: n.label, city: n.city },
    };
    setSavedPlaces(next);
    writeSavedPlaces(next);
    setEditingSlot(null);
  };

  const handleClearSlot = (slot: SavedPlaceSlot) => {
    const next: SavedPlacesMap = { ...savedPlaces };
    delete next[slot];
    setSavedPlaces(next);
    writeSavedPlaces(next);
  };

  const sectionTitle =
    activeSection === 'trips'
      ? t.menuMyTrips
      : activeSection === 'payments'
        ? isDriver
          ? t.myDriverVehicleLabel
          : t.menuPaymentMethods
        : activeSection === 'addresses'
          ? t.menuSavedAddresses
          : activeSection === 'region'
            ? t.menuRegionMode
            : activeSection === 'admin'
              ? t.menuAdminPanel
              : activeSection === 'account'
                ? t.menuAccountSettings
                : t.myProfileTitle;

  const phoneDisplay = phone.trim()
    ? `${countryCode} ${phone.trim()}`
    : privateInfo?.email || '';

  return (
    <div className="flex h-full w-full flex-col bg-white">
      {/* Crisp Top Header */}
      <header className="pt-safe flex shrink-0 items-center justify-between border-b border-neutral-100 bg-white px-4 pb-3 pt-3.5">
        {activeSection !== 'menu' ? (
          <button
            type="button"
            onClick={() => {
              logButtonAction(`Volver al menú perfil desde ${activeSection}`);
              setEditingSlot(null);
              setActiveSection('menu');
            }}
            aria-label={t.backBtn}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              logButtonAction('Volver desde Perfil');
              onBack();
            }}
            aria-label={t.backBtn}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}

        <h1 className="text-lg font-extrabold text-neutral-950">{sectionTitle}</h1>

        <div className="flex items-center gap-1.5">
          {onToggleTheme && (
            <button
              type="button"
              onClick={() => {
                logButtonAction(
                  theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo negro'
                );
                onToggleTheme();
              }}
              aria-label={theme === 'dark' ? 'Modo claro' : 'Modo negro'}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#FCD116]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          )}
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-[#008A43]">
            {isDriver ? t.roleDriver : t.rolePassenger}
          </span>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-5">

        {activeSection === 'menu' && (
          <div className="space-y-6">
            {/* Profile Hero */}
            <div className="flex items-center gap-4">
              <img
                src={profile.photoUrl || DEFAULT_DRIVER_AVATAR}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
                }}
                className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-neutral-100"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-xl font-extrabold text-neutral-950">
                    {profile.displayName}
                  </h2>
                  {isDriver && profile.driverVerified && (
                    <ShieldCheck className="h-5 w-5 shrink-0 text-[#00A651]" />
                  )}
                </div>
                {phoneDisplay && (
                  <p className="mt-0.5 truncate text-sm font-medium text-neutral-500">
                    {phoneDisplay}
                  </p>
                )}
              </div>
            </div>

            {/* Clean Menu List */}
            <div className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Perfil -> Mis viajes');
                  if (onOpenTripsTab) {
                    onOpenTripsTab();
                  } else {
                    setActiveSection('trips');
                  }
                }}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-neutral-800">
                    <Clock className="h-5 w-5" />
                  </span>
                  <span className="text-base font-bold text-neutral-950">
                    {t.menuMyTrips}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tabular-nums text-neutral-500">
                    {rideHistory.length}
                  </span>
                  <ChevronRight className="h-5 w-5 text-neutral-400" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  logButtonAction('Perfil -> Métodos de pago / vehículo');
                  setActiveSection('payments');
                }}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-neutral-800">
                    {isDriver ? (
                      <Car className="h-5 w-5" />
                    ) : (
                      <CreditCard className="h-5 w-5" />
                    )}
                  </span>
                  <span className="text-base font-bold text-neutral-950">
                    {isDriver ? t.myDriverVehicleLabel : t.menuPaymentMethods}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-neutral-500">
                    {isDriver
                      ? profile.vehiclePlate || config.defaultPlatePlaceholder
                      : getPaymentOption(defaultPayment, appMode).shortLabel}
                  </span>
                  <ChevronRight className="h-5 w-5 text-neutral-400" />
                </div>
              </button>

              {!isDriver && (
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Perfil -> Direcciones guardadas');
                    setSavedPlaces(readSavedPlaces());
                    setActiveSection('addresses');
                  }}
                  className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-neutral-800">
                      <MapPin className="h-5 w-5" />
                    </span>
                    <span className="text-base font-bold text-neutral-950">
                      {t.menuSavedAddresses}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold tabular-nums text-neutral-500">
                      {savedCount}/3
                    </span>
                    <ChevronRight className="h-5 w-5 text-neutral-400" />
                  </div>
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Perfil -> Panel admin');
                    setActiveSection('admin');
                  }}
                  className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#00A651]">
                      <ShieldCheck className="h-5 w-5" />
                    </span>
                    <span className="text-base font-bold text-neutral-950">
                      {t.menuAdminPanel}
                    </span>
                  </div>
                  <ChevronRight className="h-5 w-5 text-neutral-400" />
                </button>
              )}

              {onToggleTheme && (
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction(
                      theme === 'dark'
                        ? 'Menú perfil: activar modo claro'
                        : 'Menú perfil: activar modo negro'
                    );
                    onToggleTheme();
                  }}
                  className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-neutral-800">
                      {theme === 'dark' ? (
                        <Sun className="h-5 w-5 text-[#FCD116]" />
                      ) : (
                        <Moon className="h-5 w-5" />
                      )}
                    </span>
                    <span className="text-base font-bold text-neutral-950">
                      {appMode === 'espana' ? 'Modo negro' : 'Mode sombre'}
                    </span>
                  </div>
                  <div
                    className={`relative h-7 w-12 rounded-full transition-colors ${
                      theme === 'dark' ? 'bg-[#00A651]' : 'bg-neutral-300'
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        theme === 'dark' ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleToggleNotifications()}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      notifState === 'granted'
                        ? 'bg-emerald-50 text-[#00A651]'
                        : 'bg-neutral-100 text-neutral-800'
                    }`}
                  >
                    {notifState === 'denied' ? (
                      <BellOff className="h-5 w-5 text-red-500" />
                    ) : (
                      <Bell className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <span className="block text-base font-bold text-neutral-950">
                      Notifications (PWA)
                    </span>
                    {notifFeedback && (
                      <span className="block text-xs font-medium text-neutral-500">
                        {notifFeedback}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                    notifState === 'granted'
                      ? 'bg-emerald-50 text-[#008A43]'
                      : notifState === 'denied'
                        ? 'bg-red-50 text-red-600'
                        : 'bg-neutral-100 text-neutral-700'
                  }`}
                >
                  {notifState === 'granted'
                    ? 'Activées'
                    : notifState === 'denied'
                      ? 'Bloquées'
                      : notifState === 'unsupported'
                        ? 'Indisponible'
                        : 'Activer'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !smsEnabled;
                  setSmsEnabled(next);
                  setSmsConfirmationsEnabled(next);
                  logButtonAction(`Confirmations SMS: ${next ? 'ON' : 'OFF'}`);
                }}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      smsEnabled
                        ? 'bg-emerald-50 text-[#00A651]'
                        : 'bg-neutral-100 text-neutral-800'
                    }`}
                  >
                    <MessageSquareText className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-base font-bold text-neutral-950">
                      {isFr ? 'Confirmations par SMS' : 'Confirmaciones por SMS'}
                    </span>
                    <span className="block truncate text-xs font-medium text-neutral-500">
                      {phone
                        ? `${countryCode} ${phone} · ${isFr ? 'Course, arrivée, reçu' : 'Viaje, llegada, recibo'}`
                        : isFr
                          ? 'Ajoutez un numéro +223 dans votre compte'
                          : 'Añade un número +223 en tu cuenta'}
                    </span>
                  </div>
                </div>
                <div
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    smsEnabled ? 'bg-[#00A651]' : 'bg-neutral-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      smsEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  logButtonAction('Perfil -> Datos de la cuenta');
                  setActiveSection('account');
                }}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-neutral-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-neutral-800">
                    <User className="h-5 w-5" />
                  </span>
                  <span className="text-base font-bold text-neutral-950">
                    {t.menuAccountSettings}
                  </span>
                </div>
                <ChevronRight className="h-5 w-5 text-neutral-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  logButtonAction('Perfil -> Confidentialité et conditions');
                  setLegalTab('privacy');
                }}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 border-t border-neutral-100 px-4 py-3 text-left active:bg-neutral-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#00A651]">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <span className="text-base font-bold text-neutral-950">
                    {isFr ? 'Confidentialité & conditions' : 'Privacidad y condiciones'}
                  </span>
                </div>
                <ChevronRight className="h-5 w-5 text-neutral-400" />
              </button>
            </div>

            <PWAInstallButton t={t} />

            {/* Sign out & Switch role actions */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cerrar sesión');
                  void onSignOut();
                }}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 text-base font-extrabold text-red-600 active:scale-[0.98]"
              >
                <LogOut className="h-4 w-4" />
                <span>{t.signOutButton}</span>
              </button>

              <button
                type="button"
                disabled={switchingRole}
                onClick={async () => {
                  logButtonAction('Cerrar sesión y cambiar de rol');
                  setSwitchingRole(true);
                  try {
                    await onSwitchRoleSignOut();
                  } finally {
                    setSwitchingRole(false);
                  }
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-neutral-100 text-xs font-bold text-neutral-700 active:bg-neutral-200"
              >
                {switchingRole ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>{t.switchRoleSignOutBtn}</span>
                )}
              </button>
            </div>
          </div>
        )}

        {activeSection === 'trips' && (
          <div>
            {rideHistory.length === 0 ? (
              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-5 py-10 text-center">
                <Clock className="mx-auto h-10 w-10 text-neutral-300" />
                <p className="mt-3 text-base font-semibold text-neutral-600">
                  {t.noHistoryHint}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white">
                {rideHistory.slice(0, 20).map((r) => (
                  <div key={r.id} className="p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-neutral-950">
                          {r.pickupLabel} → {r.dropoffLabel}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-neutral-500">
                          {formatRideStatus(r.status, appMode)} ·{' '}
                          {getPaymentOption(r.paymentMethod, appMode).shortLabel}
                        </p>
                      </div>
                      <span className="shrink-0 text-base font-extrabold tabular-nums text-neutral-950">
                        {formatMoney(r.priceFcfa, r.currency ?? currency)}
                      </span>
                    </div>
                    {r.status === 'completed' && (
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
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
                          {r.reviewRating && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">
                              <Star className="h-3.5 w-3.5 fill-[#FCD116] text-[#FCD116]" />
                              {r.reviewRating}/5
                            </span>
                          )}
                        </div>
                        {!isDriver && onOpenRideReceipt && (
                          <button
                            type="button"
                            onClick={() => {
                              logButtonAction(`Abrir recibo desde historial: ${r.id}`);
                              onOpenRideReceipt(r);
                            }}
                            className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-[#008A43] active:scale-95"
                          >
                            {t.viewReceiptBtn}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeSection === 'payments' && (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            {!isDriver ? (
              <>
                <div>
                  <label className="block text-sm font-extrabold uppercase tracking-wider text-neutral-500">
                    {t.preferredPaymentLabel}
                  </label>
                  <div className="mt-2.5 space-y-2">
                    {payments.map((p) => {
                      const selected = defaultPayment === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            logButtonAction(`Pago preferido perfil: ${p.id}`);
                            setDefaultPayment(p.id);
                          }}
                          className={`flex min-h-[54px] w-full items-center justify-between rounded-2xl border px-4 py-3 text-left ${
                            selected
                              ? 'border-[#00A651] bg-emerald-50/50 ring-1 ring-[#00A651]'
                              : 'border-neutral-200 bg-white'
                          }`}
                        >
                          <span className="text-base font-bold text-neutral-950">
                            {p.label}
                          </span>
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                              selected
                                ? 'border-[#00A651] bg-[#00A651] text-white'
                                : 'border-neutral-300 bg-white'
                            }`}
                          >
                            {selected && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-neutral-900">
                    {t.paymentPhoneLabel}
                  </label>
                  <input
                    type="tel"
                    value={paymentPhone}
                    onChange={(e) => {
                      setPaymentPhone(e.target.value);
                      setSaveError(null);
                    }}
                    onBlur={() => {
                      if (!paymentPhone.trim()) return;
                      setTouchedPayPhone(true);
                      const res = validateAndCorrectPhone(paymentPhone, countryCode, isFr);
                      if (res.valid && res.normalized !== paymentPhone) {
                        setPaymentPhone(res.normalized);
                      }
                    }}
                    maxLength={24}
                    placeholder={config.paymentPhonePlaceholder}
                    className="mt-1.5 h-14 w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:bg-white focus:outline-none"
                  />
                  <FieldFeedback
                    result={payPhoneCheck}
                    isFr={isFr}
                    showValidBadge={touchedPayPhone}
                    validLabel={isFr ? 'Numéro de paiement valide' : 'Número válido'}
                    onApplySuggestion={(val) => {
                      setPaymentPhone(val);
                      setSaveError(null);
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-extrabold uppercase tracking-wider text-neutral-500">
                    {t.myDriverVehicleLabel}
                  </label>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {vehicles.map((v) => {
                      const selected = vehicleType === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            logButtonAction(`Vehículo perfil conductor: ${v.id}`);
                            setVehicleType(v.id);
                            setVehicleModel(v.defaultModel);
                          }}
                          className={`h-13 rounded-xl border-2 text-sm font-extrabold ${
                            selected
                              ? 'border-[#00A651] bg-emerald-50 text-[#008A43]'
                              : 'border-neutral-200 bg-white text-neutral-800'
                          }`}
                        >
                          {v.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.plateLabel}
                    </label>
                    <input
                      type="text"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                      maxLength={20}
                      placeholder={config.defaultPlatePlaceholder}
                      className="mt-1.5 h-13 w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 font-mono text-base font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.modelLabel}
                    </label>
                    <input
                      type="text"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      maxLength={40}
                      placeholder={config.defaultVehicleModel}
                      className="mt-1.5 h-13 w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {appMode === 'espana' && (
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.ibanLabel}
                    </label>
                    <input
                      type="text"
                      value={iban}
                      onChange={(e) => setIban(e.target.value.toUpperCase())}
                      maxLength={34}
                      placeholder={t.ibanPlaceholder}
                      className="mt-1.5 h-13 w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 font-mono text-base font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}
              </>
            )}

            {saveError && (
              <p className="rounded-xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white">
                {saveError}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-sm disabled:opacity-60 active:scale-[0.98]"
            >
              {saving ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : savedNotice ? (
                <>
                  <Check className="h-5 w-5" />
                  <span>{t.savedLabel}</span>
                </>
              ) : (
                <span>{t.saveChangesButton}</span>
              )}
            </button>
          </form>
        )}

        {activeSection === 'addresses' && (
          <div className="space-y-4">
            {(
              [
                { slot: 'home' as SavedPlaceSlot, label: t.tabHome, Icon: Home },
                { slot: 'work' as SavedPlaceSlot, label: t.tabWork, Icon: Briefcase },
                { slot: 'favorite' as SavedPlaceSlot, label: t.tabFavorites, Icon: Star },
              ] as const
            ).map(({ slot, label, Icon }) => {
              const saved = savedPlaces[slot];
              const isEditing = editingSlot === slot;
              return (
                <div
                  key={slot}
                  className="rounded-2xl border border-neutral-200 bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00A651]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-neutral-950">{label}</p>
                        <p className="truncate text-sm text-neutral-500">
                          {saved ? saved.label : t.noSavedAddressesHint}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {saved && (
                        <button
                          type="button"
                          onClick={() => {
                            logButtonAction(`Borrar dirección guardada: ${slot}`);
                            handleClearSlot(slot);
                          }}
                          aria-label={t.savedPlaceClearBtn}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600 active:scale-95"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingSlot(isEditing ? null : slot)}
                        className="rounded-xl bg-neutral-950 px-3 py-1.5 text-xs font-extrabold text-white active:scale-95"
                      >
                        {isEditing
                          ? t.close
                          : appMode === 'espana'
                            ? 'Cambiar'
                            : 'Modifier'}
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-3 max-h-52 divide-y divide-neutral-100 overflow-y-auto rounded-xl border border-neutral-100 bg-neutral-50">
                      {availableNeighborhoods.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleSaveSlotPlace(slot, n)}
                          className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold text-neutral-900 active:bg-white"
                        >
                          <span className="truncate">{n.label}</span>
                          <span className="ml-2 shrink-0 text-xs text-neutral-500">
                            {n.subtitle}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeSection === 'region' && (
          <div className="space-y-4">
            <section className="rounded-3xl bg-neutral-950 p-5 text-center text-white">
              <div className="mx-auto flex h-4 w-16 overflow-hidden rounded-sm ring-1 ring-white/20">
                <span className="flex-1 bg-[#14B53A]" />
                <span className="flex-1 bg-[#FCD116]" />
                <span className="flex-1 bg-[#CE1126]" />
              </div>
              <h2 className="mt-3 text-xl font-extrabold">Bamako • Mali</h2>
              <p className="mt-1.5 text-sm font-medium text-neutral-300">
                Bougez à Bamako — Taxis, moto-taxis Jakarta et chauffeurs vérifiés à Bamako.
              </p>
            </section>
          </div>
        )}

        {activeSection === 'admin' && isAdmin && (
          <div className="space-y-4">
            <section className="rounded-3xl bg-neutral-950 p-5 text-white">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-white">
                  {t.adminDashboardTitle} · {config.cityLabel}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Actualizar estadísticas admin');
                    void loadAdminStats();
                  }}
                  aria-label={t.adminDashboardTitle}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white active:scale-95"
                >
                  <RefreshCw className={`h-5 w-5 ${adminLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {adminError && (
                <p className="mt-3 rounded-xl bg-red-600 px-3 py-2 text-xs font-extrabold text-white">
                  {adminError}
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/10 p-3.5">
                  <p className="text-sm text-neutral-300">{t.adminTodayRides}</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-white">
                    {adminStats?.todayRides ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 p-3.5">
                  <p className="text-sm text-neutral-300">{t.adminOnlineDrivers}</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#00A651]">
                    {adminStats?.onlineDrivers ?? 0}
                  </p>
                </div>
                <div className="col-span-2 rounded-2xl bg-white/10 p-3.5">
                  <p className="text-sm text-neutral-300">{t.adminTotalRevenue}</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#FCD116]">
                    {formatMoney(adminStats?.totalRevenue ?? 0, currency)}
                  </p>
                </div>
              </div>

              {adminStats && adminStats.sosRides.length > 0 && (
                <div className="mt-3 rounded-2xl bg-red-600 p-3.5">
                  <div className="flex items-center gap-2 text-base font-extrabold">
                    <AlertOctagon className="h-5 w-5" />
                    <span>
                      {adminStats.sosRides.length} {t.adminSosAlertSuffix}
                    </span>
                  </div>
                  {adminStats.sosRides.map((r) => (
                    <p key={r.id} className="mt-1 text-sm text-white/95">
                      {r.passengerName} · {r.pickupLabel} → {r.dropoffLabel} ({r.driverPlate})
                    </p>
                  ))}
                </div>
              )}

              {isDriver && !profile.driverVerified && (
                <button
                  type="button"
                  disabled={reviewingDriverId === profile.uid}
                  onClick={() => void handleDecisionDriver(profile.uid, true)}
                  className="mt-3 h-11 w-full rounded-xl bg-[#00A651] text-sm font-extrabold text-white disabled:opacity-60"
                >
                  {t.adminApproveBtn}
                </button>
              )}
            </section>

            {/* Pending driver verification queue (admin-only) */}
            <section className="rounded-3xl border border-neutral-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-base font-extrabold text-neutral-950">
                  Chauffeurs en attente de validation
                </h4>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-amber-800">
                  {pendingDrivers.length}
                </span>
              </div>

              {pendingDrivers.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-neutral-50 px-4 py-6 text-center text-sm font-medium text-neutral-500">
                  Aucun chauffeur en attente pour le moment.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  {pendingDrivers.map(({ profile: dp, docs }) => {
                    const isBusy = reviewingDriverId === dp.uid;
                    const isRejected = docs?.verificationStatus === 'rejected';
                    const safeUrl = (url?: string) =>
                      url &&
                      (url.startsWith('https://') ||
                        url.startsWith('http://') ||
                        url.startsWith('data:image/'))
                        ? url
                        : '';
                    const docPhotos = [
                      { label: 'Véhicule', url: safeUrl(dp.vehiclePhotoUrl) },
                      { label: 'Permis', url: safeUrl(docs?.licensePhoto) },
                      { label: 'CNI recto', url: safeUrl(docs?.dniFrontPhoto) },
                      { label: 'CNI verso', url: safeUrl(docs?.dniBackPhoto) },
                    ].filter((item) => Boolean(item.url));

                    return (
                      <article
                        key={dp.uid}
                        className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={safeUrl(dp.photoUrl) || DEFAULT_DRIVER_AVATAR}
                            alt={dp.displayName}
                            referrerPolicy="no-referrer"
                            onClick={() => {
                              const u = safeUrl(dp.photoUrl);
                              if (u) setZoomedDocUrl(u);
                            }}
                            className="h-14 w-14 shrink-0 cursor-pointer rounded-full object-cover ring-2 ring-white"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-base font-extrabold text-neutral-950">
                                {dp.displayName}
                              </p>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                  isRejected
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {isRejected ? 'Refusé' : 'En attente'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs font-semibold text-neutral-600">
                              {dp.vehiclePlate || '—'} · {dp.vehicleModel || '—'}
                              {dp.vehicleColor ? ` (${dp.vehicleColor})` : ''}
                            </p>
                            <p className="mt-0.5 text-xs text-neutral-500">
                              Permis : {docs?.licenseNumber || 'Non fourni'}
                              {docs?.company ? ` · ${docs.company}` : ''}
                            </p>
                          </div>
                        </div>

                        {docPhotos.length > 0 && (
                          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {docPhotos.map((photo) => (
                              <button
                                key={photo.label}
                                type="button"
                                onClick={() => setZoomedDocUrl(photo.url)}
                                className="group overflow-hidden rounded-xl border border-neutral-200 bg-white text-left"
                              >
                                <img
                                  src={photo.url}
                                  alt={photo.label}
                                  referrerPolicy="no-referrer"
                                  className="h-20 w-full object-cover transition-transform group-active:scale-95"
                                />
                                <span className="block px-2 py-1 text-[10px] font-bold text-neutral-700">
                                  {photo.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecisionDriver(dp.uid, true)}
                            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#00A651] text-sm font-extrabold text-white disabled:opacity-60 active:scale-[0.98]"
                          >
                            {isBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <>
                                <Check className="h-4 w-4" />
                                <span>Approuver</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecisionDriver(dp.uid, false)}
                            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-sm font-extrabold text-red-700 disabled:opacity-60 active:scale-[0.98]"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Refuser</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {activeSection === 'account' && (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="flex items-center gap-4 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
              <img
                src={photoUrl || profile.photoUrl || DEFAULT_DRIVER_AVATAR}
                alt={displayName || profile.displayName}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
                }}
                className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-[#00A651]/30"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-neutral-950">
                  {isFr ? 'Votre photo de profil' : 'Tu foto de perfil'}
                </p>
                <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-[#008A43] ring-1 ring-emerald-200 active:scale-95">
                  {photoBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {photoBusy
                      ? '...'
                      : isFr
                        ? 'Changer ma photo'
                        : 'Cambiar mi foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setPhotoBusy(true);
                      setSaveError(null);
                      try {
                        const compressed = await compressImageFile(file);
                        setPhotoUrl(compressed);
                      } catch {
                        setSaveError(
                          isFr
                            ? 'Format d’image non compatible (utilisez JPG ou PNG).'
                            : 'Formato de imagen no compatible (usa JPG o PNG).'
                        );
                      } finally {
                        setPhotoBusy(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.displayNameLabel}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                className="mt-1.5 h-14 w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.phoneLabel}
              </label>
              <div className="mt-1.5 flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value as CountryCode)}
                  aria-label={t.phoneLabel}
                  className="h-14 rounded-2xl border border-neutral-200 bg-neutral-50 px-3 text-base font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                >
                  <option value="+34">+34 ES</option>
                  <option value="+223">+223 ML</option>
                  <option value="+229">+229 BJ</option>
                </select>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setSaveError(null);
                  }}
                  onBlur={() => {
                    setTouchedPhone(true);
                    const res = validateAndCorrectPhone(phone, countryCode, isFr);
                    if (res.valid && res.normalized !== phone) {
                      setPhone(res.normalized);
                    }
                  }}
                  maxLength={20}
                  placeholder={config.phonePlaceholder}
                  className="h-14 flex-1 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:bg-white focus:outline-none"
                />
              </div>
              <FieldFeedback
                result={phoneCheck}
                isFr={isFr}
                showValidBadge={touchedPhone}
                validLabel={isFr ? 'Numéro valide' : 'Número válido'}
                onApplySuggestion={(val) => {
                  setPhone(val);
                  setSaveError(null);
                }}
              />
            </div>

            {saveError && (
              <p className="rounded-xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white">
                {saveError}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-sm disabled:opacity-60 active:scale-[0.98]"
            >
              {saving ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : savedNotice ? (
                <>
                  <Check className="h-5 w-5" />
                  <span>{t.savedLabel}</span>
                </>
              ) : (
                <span>{t.saveChangesButton}</span>
              )}
            </button>
          </form>
        )}
      </div>

      {zoomedDocUrl && (
        <div
          onClick={() => setZoomedDocUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setZoomedDocUrl(null)}
            aria-label="Fermer"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={zoomedDocUrl}
            alt="Document"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
      {legalTab && (
        <LegalDocumentModal
          initialTab={legalTab}
          defaultLocale={isFr ? 'fr' : 'es'}
          onClose={() => setLegalTab(null)}
        />
      )}
    </div>
  );
}

