import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertOctagon,
  Clock,
  Home,
  Loader2,
  MessageCircle,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AuthGate,
  DriverRegistrationWizard,
  DriverVerificationPending,
  EmailVerificationPending,
  PassengerRegistration,
  ResetPasswordScreen,
  RoleMismatchPrompt,
} from './components/AuthGate';
import { DriverView } from './components/DriverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LegalDocumentModal, type LegalDocTab } from './components/LegalDocumentModal';
import { MessagesView } from './components/MessagesView';
import { PassengerView } from './components/PassengerView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { LocationPermissionGate } from './components/LocationPermissionGate';
import { ProfileView, type ProfileSection } from './components/ProfileView';
import { PublicTrackView } from './components/PublicTrackView';
import { TripsView } from './components/TripsView';
import {
  CANARY_ISLANDS,
  clearSessionUser,
  getCanaryIslandConfig,
  getConfigByMode,
  getStoredAppMode,
  getStoredCanaryIsland,
  getStoredSessionUser,
  saveAppMode,
  saveCanaryIsland,
  saveSessionUser,
  type ModeTranslations,
  type StoredSessionUser,
} from './config';
import {
  DEFAULT_DRIVER_AVATAR,
  getVehicleOption,
} from './data/locations';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { useGeolocation } from './hooks/useGeolocation';
import { syncRegisteredPhoneIndex } from './services/orangeSmsOtpService';
import {
  createPayDunyaCheckoutSession,
  type PayDunyaCheckoutResult,
} from './services/paydunyaService';
import type {
  AppMode,
  AppTheme,
  CanaryIsland,
  CountryCode,
  CurrencyCode,
  FavoriteDriver,
  LatLngPoint,
  PaymentMethod,
  PaymentRecord,
  Ride,
  UserMode,
  UserPrivateInfo,
  UserProfile,
  VehicleType,
} from './types';
import { logButtonAction, unlockAudio } from './utils/alerts';
import { generateShareToken } from './utils/imageUpload';
import { applyTheme, readStoredTheme } from './utils/theme';

function sortByNewest(rides: Ride[]): Ride[] {
  return [...rides].sort(
    (a, b) =>
      (b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER) -
      (a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER)
  );
}

function detectInitialTrackToken(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(
    /^\/track\/([a-zA-Z0-9_-]{4,24})\/?$/
  );
  if (pathMatch) return pathMatch[1];
  const param = new URLSearchParams(window.location.search).get('track');
  if (param && /^[a-zA-Z0-9_-]{4,24}$/.test(param)) return param;
  return null;
}

function detectInitialResetOobCode(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const modeParam = params.get('mode');
  const code = params.get('oobCode');
  if (modeParam === 'resetPassword' && code && code.length >= 6) {
    return code;
  }
  return null;
}

function detectInitialLegalTab(): LegalDocTab | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('legal')?.toLowerCase();
  if (param === 'privacy' || param === 'terms' || param === 'deletion') {
    return param;
  }
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (hash === 'privacy' || hash === 'terms' || hash === 'deletion') {
    return hash;
  }
  return null;
}

const PENDING_EMAIL_SIGNUP_KEY = 'bamakoride_pending_email_signup';

interface PendingEmailSignup {
  displayName: string;
  phone: string;
  countryCode: CountryCode;
  role: UserMode;
}

function savePendingEmailSignup(draft: PendingEmailSignup): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_EMAIL_SIGNUP_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage restriction
  }
}

function readPendingEmailSignup(): PendingEmailSignup | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PENDING_EMAIL_SIGNUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingEmailSignup>;
    if (
      parsed &&
      typeof parsed.displayName === 'string' &&
      typeof parsed.phone === 'string' &&
      (parsed.countryCode === '+223' ||
        parsed.countryCode === '+34' ||
        parsed.countryCode === '+229') &&
      (parsed.role === 'passenger' || parsed.role === 'driver')
    ) {
      return {
        displayName: parsed.displayName,
        phone: parsed.phone,
        countryCode: parsed.countryCode,
        role: parsed.role,
      };
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

function clearPendingEmailSignup(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_EMAIL_SIGNUP_KEY);
  } catch {
    // Ignore
  }
}

function isPasswordProviderUser(u: User | null): boolean {
  if (!u) return false;
  return u.providerData.some((p) => p.providerId === 'password');
}

function isValidRoleValue(val: unknown): val is UserMode {
  return val === 'passenger' || val === 'driver';
}

function isQuickTestStub(data: Record<string, unknown>): boolean {
  return (
    data.lastName === 'Test' &&
    (data.firstName === 'Chauffeur' || data.firstName === 'Pasajero')
  );
}

const VALID_VEHICLE_TYPES = new Set<string>(['moto', 'taxi', 'confort']);
const VALID_PAYMENT_METHODS = new Set<string>([
  'especes',
  'orange_money',
  'moov_money',
  'wave',
  'bizum',
  'carte',
  'paypal',
]);
const VALID_COUNTRY_CODES = new Set<string>(['+223', '+229', '+34']);
const VALID_CANARY_ISLANDS = new Set<string>(CANARY_ISLANDS);
const VALID_AVAILABILITY_STATUSES = new Set<string>(['libre', 'ocupado', 'offline']);
const REQUIRED_USER_PROFILE_KEYS = [
  'uid',
  'role',
  'displayName',
  'firstName',
  'lastName',
  'photoUrl',
  'vehicleType',
  'vehicleBrand',
  'vehicleModel',
  'vehicleColor',
  'vehicleYear',
  'vehiclePlate',
  'vehiclePhotoUrl',
  'company',
  'driverVerified',
  'experienceYears',
  'isOnline',
  'rating',
  'completedRides',
  'defaultPayment',
  'lastLat',
  'lastLng',
  'createdAt',
  'updatedAt',
] as const;
const OPTIONAL_USER_PROFILE_KEYS = new Set<string>([
  'island',
  'municipality',
  'availabilityStatus',
]);
const USER_PROFILE_KEY_SET = new Set<string>(REQUIRED_USER_PROFILE_KEYS);

const REQUIRED_PRIVATE_INFO_KEYS = [
  'uid',
  'email',
  'phone',
  'countryCode',
  'paymentPhone',
  'passwordHash',
  'createdAt',
  'updatedAt',
] as const;
const OPTIONAL_PRIVATE_INFO_KEYS = new Set<string>(['iban']);
const PRIVATE_INFO_KEY_SET = new Set<string>(REQUIRED_PRIVATE_INFO_KEYS);

function isCompleteValidUserProfileDoc(
  data: Record<string, unknown> | null | undefined,
  expectedRole?: UserMode
): boolean {
  if (!data || typeof data !== 'object') return false;
  const keys = Object.keys(data);
  if (keys.length < REQUIRED_USER_PROFILE_KEYS.length) return false;
  for (const k of keys) {
    if (!USER_PROFILE_KEY_SET.has(k) && !OPTIONAL_USER_PROFILE_KEYS.has(k)) return false;
  }
  for (const k of REQUIRED_USER_PROFILE_KEYS) {
    if (!(k in data)) return false;
  }
  if (typeof data.uid !== 'string' || data.uid.length < 1 || data.uid.length > 128) return false;
  if (data.role !== 'passenger' && data.role !== 'driver') return false;
  if (expectedRole && data.role !== expectedRole) return false;
  if (typeof data.displayName !== 'string' || data.displayName.length < 1 || data.displayName.length > 80) return false;
  if (typeof data.firstName !== 'string' || data.firstName.length > 40) return false;
  if (typeof data.lastName !== 'string' || data.lastName.length > 50) return false;
  if (typeof data.photoUrl !== 'string' || data.photoUrl.length > 90000) return false;
  if (typeof data.vehicleType !== 'string' || !VALID_VEHICLE_TYPES.has(data.vehicleType)) return false;
  if (typeof data.vehicleBrand !== 'string' || data.vehicleBrand.length > 40) return false;
  if (typeof data.vehicleModel !== 'string' || data.vehicleModel.length > 60) return false;
  if (typeof data.vehicleColor !== 'string' || data.vehicleColor.length > 30) return false;
  if (typeof data.vehicleYear !== 'string' || data.vehicleYear.length > 8) return false;
  if (typeof data.vehiclePlate !== 'string' || data.vehiclePlate.length > 24) return false;
  if (typeof data.vehiclePhotoUrl !== 'string' || data.vehiclePhotoUrl.length > 90000) return false;
  if (typeof data.company !== 'string' || data.company.length > 60) return false;
  if (typeof data.driverVerified !== 'boolean') return false;
  if (typeof data.experienceYears !== 'number' || data.experienceYears < 0 || data.experienceYears > 60) return false;
  if (typeof data.isOnline !== 'boolean') return false;
  if (typeof data.rating !== 'number' || data.rating < 1 || data.rating > 5) return false;
  if (typeof data.completedRides !== 'number' || data.completedRides < 0 || data.completedRides > 100000) return false;
  if (typeof data.defaultPayment !== 'string' || !VALID_PAYMENT_METHODS.has(data.defaultPayment)) return false;
  if (typeof data.lastLat !== 'number' || data.lastLat < -90 || data.lastLat > 90) return false;
  if (typeof data.lastLng !== 'number' || data.lastLng < -180 || data.lastLng > 180) return false;
  if ('island' in data && (typeof data.island !== 'string' || !VALID_CANARY_ISLANDS.has(data.island))) return false;
  if ('municipality' in data && (typeof data.municipality !== 'string' || data.municipality.length > 60)) return false;
  if ('availabilityStatus' in data && (typeof data.availabilityStatus !== 'string' || !VALID_AVAILABILITY_STATUSES.has(data.availabilityStatus))) return false;
  if (!data.createdAt || !data.updatedAt) return false;
  return true;
}

function isCompleteValidPrivateInfoDoc(
  data: Record<string, unknown> | null | undefined
): boolean {
  if (!data || typeof data !== 'object') return false;
  const keys = Object.keys(data);
  if (keys.length < REQUIRED_PRIVATE_INFO_KEYS.length) return false;
  for (const k of keys) {
    if (!PRIVATE_INFO_KEY_SET.has(k) && !OPTIONAL_PRIVATE_INFO_KEYS.has(k)) return false;
  }
  for (const k of REQUIRED_PRIVATE_INFO_KEYS) {
    if (!(k in data)) return false;
  }
  if (typeof data.uid !== 'string' || data.uid.length < 1 || data.uid.length > 128) return false;
  if (typeof data.email !== 'string' || data.email.length > 160) return false;
  if (typeof data.phone !== 'string' || data.phone.length > 24) return false;
  if (typeof data.countryCode !== 'string' || !VALID_COUNTRY_CODES.has(data.countryCode)) return false;
  if (typeof data.paymentPhone !== 'string' || data.paymentPhone.length > 24) return false;
  if (typeof data.passwordHash !== 'string' || data.passwordHash.length > 128) return false;
  if ('iban' in data && (typeof data.iban !== 'string' || data.iban.length > 34)) return false;
  if (!data.createdAt || !data.updatedAt) return false;
  return true;
}

const PENDING_AUTH_STORAGE_KEY = 'bamakoride_pending_auth';

interface PendingRedirectAuth {
  role: UserMode;
  quickPreset: 'passenger' | 'driver' | null;
  ts: number;
}

function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function isEmbeddedInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|BytedanceWebview|musical_ly|TikTok|Snapchat|LinkedInApp|; wv\)/i.test(
    ua
  );
}

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ''
  );
}

function savePendingRedirectAuth(
  role: UserMode,
  quickPreset: 'passenger' | 'driver' | null
): void {
  if (typeof window === 'undefined') return;
  const payload = JSON.stringify({ role, quickPreset, ts: Date.now() });
  try {
    window.sessionStorage.setItem(PENDING_AUTH_STORAGE_KEY, payload);
  } catch {
    // Ignore storage restriction
  }
  try {
    window.localStorage.setItem(PENDING_AUTH_STORAGE_KEY, payload);
  } catch {
    // Ignore storage restriction
  }
}

function readPendingRedirectAuth(): PendingRedirectAuth | null {
  if (typeof window === 'undefined') return null;
  const sources = [
    () => window.sessionStorage.getItem(PENDING_AUTH_STORAGE_KEY),
    () => window.localStorage.getItem(PENDING_AUTH_STORAGE_KEY),
  ];
  for (const read of sources) {
    try {
      const raw = read();
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<PendingRedirectAuth>;
      if (
        parsed &&
        (parsed.role === 'passenger' || parsed.role === 'driver') &&
        typeof parsed.ts === 'number' &&
        Date.now() - parsed.ts < 10 * 60 * 1000
      ) {
        return {
          role: parsed.role,
          quickPreset:
            parsed.quickPreset === 'passenger' || parsed.quickPreset === 'driver'
              ? parsed.quickPreset
              : null,
          ts: parsed.ts,
        };
      }
    } catch {
      // Ignore parse/storage errors
    }
  }
  return null;
}

function clearPendingRedirectAuth(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
  try {
    window.localStorage.removeItem(PENDING_AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function isIdentityToolkit403Error(err: unknown): boolean {
  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const msg = String((err as { message?: string })?.message ?? '').toLowerCase();
  return (
    code.includes('requests-from-referer') ||
    code.includes('api-key') ||
    code.includes('admin-restricted-operation') ||
    msg.includes('403') ||
    msg.includes('identitytoolkit') ||
    msg.includes('referer') ||
    msg.includes('permission_denied') ||
    msg.includes('api key') ||
    msg.includes('blocked')
  );
}

function formatEmailAuthError(err: unknown, isFr: boolean): string {
  const code = (err as { code?: string })?.code ?? '';
  if (isIdentityToolkit403Error(err)) {
    return isFr
      ? 'Accès temporairement bloqué par la configuration Firebase. Vérifiez les restrictions de la clé API et les domaines autorisés.'
      : 'Acceso bloqueado por la configuración de Firebase. Revisa las restricciones de la clave API y los dominios autorizados.';
  }
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return isFr
        ? 'Email ou mot de passe incorrect.'
        : 'Correo o contraseña incorrectos.';
    case 'auth/email-already-in-use':
      return isFr
        ? 'Cet email est déjà utilisé. Connecte-toi avec Connexion.'
        : 'Este correo ya está registrado. Inicia sesión en Entrar.';
    case 'auth/weak-password':
      return isFr
        ? 'Le mot de passe doit contenir au moins 6 caractères.'
        : 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/invalid-email':
      return isFr
        ? 'Adresse email invalide.'
        : 'Dirección de correo no válida.';
    case 'auth/user-disabled':
      return isFr
        ? 'Ce compte a été désactivé. Contacte le support.'
        : 'Esta cuenta ha sido desactivada. Contacta con soporte.';
    case 'auth/too-many-requests':
      return isFr
        ? 'Trop de tentatives. Réessaie dans quelques minutes.'
        : 'Demasiados intentos. Vuelve a intentarlo en unos minutos.';
    case 'auth/operation-not-allowed':
      return isFr
        ? 'Connexion Email/Mot de passe non activée dans Firebase Console.'
        : 'Inicio con Email/Contraseña no activado en Firebase Console.';
    case 'auth/unauthorized-domain':
      return isFr
        ? 'Ce domaine n’est pas encore autorisé dans Firebase Authentication.'
        : 'Este dominio aún no está autorizado en Firebase Authentication.';
    case 'auth/network-request-failed':
      return isFr
        ? 'Erreur réseau. Vérifie ta connexion internet.'
        : 'Error de red. Revisa tu conexión a internet.';
    default:
      return isFr
        ? 'Impossible de finaliser la connexion. Vérifie tes informations et réessaie.'
        : 'No se pudo completar el acceso. Revisa tus datos e inténtalo de nuevo.';
  }
}

function formatAuthError(
  err: unknown,
  translations: ModeTranslations
): { message: string; offerRedirect: boolean } {
  const code = (err as { code?: string })?.code ?? '';
  const msg = (err as { message?: string })?.message ?? '';
  const canRedirect = !isInsideIframe();

  if (isEmbeddedInAppBrowser() || msg.includes('disallowed_useragent')) {
    return { message: translations.authInAppBrowser, offerRedirect: false };
  }
  if (isIdentityToolkit403Error(err)) {
    return {
      message:
        'Accès bloqué par la configuration Firebase (clé API ou domaine non autorisé).',
      offerRedirect: false,
    };
  }
  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/web-storage-unsupported' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return { message: translations.authPopupBlocked, offerRedirect: canRedirect };
  }
  if (code === 'auth/popup-closed-by-user') {
    return { message: translations.authCancelled, offerRedirect: canRedirect };
  }
  if (code === 'auth/unauthorized-domain') {
    return {
      message: translations.authDomainError,
      offerRedirect: false,
    };
  }
  if (code === 'auth/network-request-failed') {
    return { message: translations.authNetworkError, offerRedirect: false };
  }
  return {
    message: translations.authError,
    offerRedirect: canRedirect,
  };
}

function buildProfileFromSession(
  session: StoredSessionUser,
  mode: AppMode
): UserProfile {
  const cfg = getConfigByMode(mode);
  const parts = session.name.trim().split(/\s+/);
  return {
    uid: session.id,
    role: session.role,
    displayName:
      session.name || (session.role === 'driver' ? cfg.t.roleDriver : cfg.t.rolePassenger),
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ') || '',
    photoUrl: DEFAULT_DRIVER_AVATAR,
    vehicleType: 'moto',
    vehicleBrand: cfg.defaultVehicleBrand,
    vehicleModel: cfg.defaultVehicleModel,
    vehicleColor: cfg.defaultVehicleColor,
    vehicleYear: '2024',
    vehiclePlate: cfg.defaultPlatePlaceholder,
    vehiclePhotoUrl: '',
    company: cfg.t.companyPlaceholder,
    driverVerified: mode === 'espana',
    experienceYears: 3,
    isOnline: false,
    rating: 4.9,
    completedRides: 0,
    defaultPayment: 'especes',
    lastLat: cfg.mapCenter.lat,
    lastLng: cfg.mapCenter.lng,
  };
}

function buildPublicTrackPayload(
  ride: Ride,
  shareToken: string,
  overrides: {
    status?: Ride['status'];
    shareEnabled?: boolean;
    driverId?: string;
    driverName?: string;
    driverPhoto?: string;
    driverRating?: number;
    driverPlate?: string;
    driverModel?: string;
    driverColor?: string;
    driverVehiclePhoto?: string;
    driverLat?: number;
    driverLng?: number;
  } = {}
) {
  return {
    shareToken,
    rideId: ride.id,
    passengerId: ride.passengerId,
    driverId: (overrides.driverId ?? ride.driverId ?? '').slice(0, 128),
    mode: ride.mode ?? 'espana',
    currency: ride.currency ?? 'EUR',
    pickupLabel: ride.pickupLabel.slice(0, 120),
    pickupLat: ride.pickupLat,
    pickupLng: ride.pickupLng,
    dropoffLabel: ride.dropoffLabel.slice(0, 120),
    dropoffLat: ride.dropoffLat,
    dropoffLng: ride.dropoffLng,
    vehicleType: ride.vehicleType,
    priceFcfa: ride.priceFcfa,
    paymentMethod: ride.paymentMethod,
    status: overrides.status ?? ride.status,
    shareEnabled: overrides.shareEnabled ?? ride.shareEnabled,
    driverName: (overrides.driverName ?? ride.driverName ?? '').slice(0, 80),
    driverPhoto: (overrides.driverPhoto ?? ride.driverPhoto ?? '').slice(0, 90000),
    driverRating: overrides.driverRating ?? ride.driverRating ?? 0,
    driverPlate: (overrides.driverPlate ?? ride.driverPlate ?? '').slice(0, 24),
    driverModel: (overrides.driverModel ?? ride.driverModel ?? '').slice(0, 60),
    driverColor: (overrides.driverColor ?? ride.driverColor ?? '').slice(0, 30),
    driverVehiclePhoto: (
      overrides.driverVehiclePhoto ??
      ride.driverVehiclePhoto ??
      ''
    ).slice(0, 90000),
    driverLat: overrides.driverLat ?? ride.driverLat ?? 0,
    driverLng: overrides.driverLng ?? ride.driverLng ?? 0,
    updatedAt: serverTimestamp(),
  };
}

function BamakoRideShell() {
  const [urlTrackToken] = useState<string | null>(() =>
    detectInitialTrackToken()
  );
  const [previewTrackToken, setPreviewTrackToken] = useState<string | null>(
    null
  );

  const [appMode, setAppMode] = useState<AppMode>(() => getStoredAppMode());
  const [activeIsland, setActiveIsland] = useState<CanaryIsland>(() =>
    getStoredCanaryIsland()
  );
  const config = useMemo(
    () =>
      getConfigByMode(appMode, appMode === 'espana' ? activeIsland : undefined),
    [appMode, activeIsland]
  );
  const { t } = config;

  const { position: gps, status: gpsStatus, refreshPosition, permission: gpsPermission } =
    useGeolocation(appMode);
  const [storedSession, setStoredSession] = useState<StoredSessionUser | null>(
    () => getStoredSessionUser()
  );
  const storedSessionRef = useRef(storedSession);
  storedSessionRef.current = storedSession;
  const appModeRef = useRef(appMode);
  appModeRef.current = appMode;
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [resetOobCode, setResetOobCode] = useState<string | null>(() =>
    detectInitialResetOobCode()
  );
  const [legalOverlayTab, setLegalOverlayTab] = useState<LegalDocTab | null>(() =>
    detectInitialLegalTab()
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authOfferRedirect, setAuthOfferRedirect] = useState(false);
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const [emailVerifiedTick, setEmailVerifiedTick] = useState(0);
  const [phoneVerifiedUid, setPhoneVerifiedUid] = useState<string | null>(null);
  const [pendingEmailDraft, setPendingEmailDraft] = useState<PendingEmailSignup | null>(
    () => readPendingEmailSignup()
  );
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileChecked, setProfileChecked] = useState(false);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [pendingSignupRole, setPendingSignupRole] = useState<UserMode | null>(
    null
  );
  const [roleConflict, setRoleConflict] = useState<{
    existingRole: UserMode;
    requestedRole: UserMode;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'trips' | 'messages' | 'profile'>('home');
  const [settingsInitialSection, setSettingsInitialSection] =
    useState<ProfileSection>('menu');
  const [authAttemptSeq, setAuthAttemptSeq] = useState(0);

  // Tracks explicit role button tapped on AuthGate (restoring any mobile redirect intent)
  const initialPendingRedirectRef = useRef<PendingRedirectAuth | null>(
    readPendingRedirectAuth()
  );
  const tappedRoleRef = useRef<UserMode | null>(
    initialPendingRedirectRef.current?.role ?? null
  );
  const quickTestPresetRef = useRef<'passenger' | 'driver' | null>(
    initialPendingRedirectRef.current?.quickPreset ?? null
  );
  const lastAuthIntentRef = useRef<{
    role: UserMode;
    quickPreset: 'passenger' | 'driver' | null;
  }>({ role: 'passenger', quickPreset: null });
  const bootstrappingRef = useRef(false);

  const [passengerRides, setPassengerRides] = useState<Ride[]>([]);
  const [driverRides, setDriverRides] = useState<Ride[]>([]);
  const [trackedPassengerRideId, setTrackedPassengerRideId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('bamakoride_tracked_passenger_ride');
    } catch {
      return null;
    }
  });
  const [trackedPassengerRide, setTrackedPassengerRide] = useState<Ride | null>(null);
  const [trackedDriverRideId, setTrackedDriverRideId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('bamakoride_tracked_driver_ride');
    } catch {
      return null;
    }
  });
  const [trackedDriverRide, setTrackedDriverRide] = useState<Ride | null>(null);
  const [incomingRides, setIncomingRides] = useState<Ride[]>([]);
  const [nearbyDrivers, setNearbyDrivers] = useState<UserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [favoriteDrivers, setFavoriteDrivers] = useState<FavoriteDriver[]>([]);
  const [directDriverToMessage, setDirectDriverToMessage] =
    useState<FavoriteDriver | null>(null);
  const [theme, setTheme] = useState<AppTheme>(() => readStoredTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);
  const [dismissedReceiptIds, setDismissedReceiptIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('bamakoride_dismissed_receipts');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((id): id is string => typeof id === 'string');
        }
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });
  const [backendError, setBackendError] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => {
      setGmpQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const handleChangeAppMode = useCallback((_nextMode: AppMode) => {
    saveAppMode('bamako');
    setAppMode('bamako');
  }, []);

  const handleChangeIsland = useCallback((nextIsland: CanaryIsland) => {
    saveCanaryIsland(nextIsland);
    setActiveIsland(nextIsland);
  }, []);

  // Unlock Chrome audio on first user tap anywhere
  useEffect(() => {
    const onFirstTap = () => {
      void unlockAudio();
    };
    window.addEventListener('pointerdown', onFirstTap, { once: true });
    return () => window.removeEventListener('pointerdown', onFirstTap);
  }, []);

  // Auth state listener + authStateReady() + 5-second failsafe so persisted sessions restore cleanly
  useEffect(() => {
    let active = true;
    const bootTimer = window.setTimeout(() => {
      if (active) setAuthReady(true);
    }, 5000);

    void getRedirectResult(auth)
      .then((result) => {
        if (!active) return;
        if (result?.user) {
          const pending = readPendingRedirectAuth();
          if (pending) {
            tappedRoleRef.current = pending.role;
            quickTestPresetRef.current = pending.quickPreset;
          }
          setAuthError(null);
          setAuthOfferRedirect(false);
          setUser(result.user);
          setAuthReady(true);
          setAuthAttemptSeq((n) => n + 1);
        } else if (!auth.currentUser) {
          const abandonedRedirect = readPendingRedirectAuth();
          clearPendingRedirectAuth();
          if (abandonedRedirect) {
            setAuthError(getConfigByMode(appModeRef.current).t.authPopupBlocked);
            setAuthOfferRedirect(false);
          }
        }
      })
      .catch((err) => {
        console.error('Google redirect auth error:', err);
        clearPendingRedirectAuth();
        tappedRoleRef.current = null;
        quickTestPresetRef.current = null;
        if (!active) return;
        const formatted = formatAuthError(
          err,
          getConfigByMode(appModeRef.current).t
        );
        setAuthError(formatted.message);
        setAuthOfferRedirect(formatted.offerRedirect);
      });

    void auth
      .authStateReady()
      .then(() => {
        if (!active) return;
        window.clearTimeout(bootTimer);
        setUser(auth.currentUser);
        setAuthReady(true);
      })
      .catch(() => {
        // Fallback handled by onAuthStateChanged + bootTimer
      });

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      window.clearTimeout(bootTimer);
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setProfileChecked(false);
        setPrivateInfo(null);
        setPendingSignupRole(null);
        setRoleConflict(null);
        setActiveTab('home');
        setBackendError(null);
        setPassengerRides([]);
        setDriverRides([]);
        setTrackedPassengerRide(null);
        setTrackedDriverRide(null);
        setIncomingRides([]);
        setNearbyDrivers([]);
      } else {
        const cached = storedSessionRef.current;
        if (
          cached &&
          cached.id === nextUser.uid &&
          !tappedRoleRef.current &&
          !quickTestPresetRef.current
        ) {
          console.log('SESIÓN RESTAURADA DESDE localStorage:', cached);
          setProfile((prev) => prev ?? buildProfileFromSession(cached, appModeRef.current));
          setProfileChecked(true);
        }
      }
    });
    return () => {
      active = false;
      window.clearTimeout(bootTimer);
      unsub();
    };
  }, []);

  // Bootstrap and subscribe to user's public & isolated private profile docs
  const uid = user?.uid ?? null;
  const userNeedsEmailVerification = Boolean(
    user && isPasswordProviderUser(user) && !user.emailVerified
  );
  const inActiveEmailSignupWizard = Boolean(
    user &&
      isPasswordProviderUser(user) &&
      !user.emailVerified &&
      !profile &&
      (pendingSignupRole || pendingEmailDraft)
  );
  useEffect(() => {
    if (!authReady || !user || !uid) return;
    if (userNeedsEmailVerification) {
      // Allow new email/password signups to finish the registration form & reach the dual verification step
      if (!profile && (pendingSignupRole || pendingEmailDraft)) {
        if (!pendingSignupRole && pendingEmailDraft?.role) {
          setPendingSignupRole(pendingEmailDraft.role);
        }
        setProfileChecked(true);
      }
      return;
    }

    let cancelled = false;
    const publicRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'info');

    // Failsafe so "Preparando tu cuenta..." never hangs indefinitely on slow mobile networks
    const checkFailsafe = window.setTimeout(() => {
      if (!cancelled) {
        setProfileChecked(true);
      }
    }, 6500);

    const ensureProfile = async () => {
      bootstrappingRef.current = true;
      try {
        const snap = await Promise.race([
          getDocFromServer(publicRef),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('profile-server-timeout')), 3500)
          ),
        ]).catch(() => getDoc(publicRef));
        if (cancelled) return;

        const pendingRedirect = readPendingRedirectAuth();
        const quickPreset =
          quickTestPresetRef.current ?? pendingRedirect?.quickPreset ?? null;
        const tappedRole =
          tappedRoleRef.current ?? pendingRedirect?.role ?? null;
        quickTestPresetRef.current = null;
        tappedRoleRef.current = null;
        clearPendingRedirectAuth();

        if (quickPreset) {
          const cfg = getConfigByMode(appModeRef.current);
          const isQuickDriver = quickPreset === 'driver';
          const displayName = isQuickDriver
            ? cfg.mode === 'espana'
              ? 'Conductor Test'
              : 'Chauffeur Test'
            : cfg.mode === 'espana'
              ? 'Pasajero Test'
              : 'Passager Test';
          const firstName = isQuickDriver
            ? cfg.mode === 'espana'
              ? 'Conductor'
              : 'Chauffeur'
            : cfg.mode === 'espana'
              ? 'Pasajero'
              : 'Passager';
          const lastName = 'Test';
          const privateEmail = isQuickDriver
            ? 'conductor@test.com'
            : 'pasajero@test.com';

          const quickProfile: UserProfile = {
            uid,
            role: quickPreset,
            displayName,
            firstName,
            lastName,
            photoUrl: DEFAULT_DRIVER_AVATAR,
            vehicleType: 'moto',
            vehicleBrand: cfg.defaultVehicleBrand,
            vehicleModel: cfg.defaultVehicleModel,
            vehicleColor: cfg.defaultVehicleColor,
            vehicleYear: '2024',
            vehiclePlate: cfg.defaultPlatePlaceholder,
            vehiclePhotoUrl: '',
            company: cfg.t.companyPlaceholder,
            driverVerified: true,
            experienceYears: 4,
            isOnline: false,
            rating: 4.9,
            completedRides: 128,
            defaultPayment: 'especes',
            lastLat: cfg.mapCenter.lat,
            lastLng: cfg.mapCenter.lng,
          };

          const existingData = snap.exists()
            ? (snap.data() as Record<string, unknown>)
            : null;
          const publicDocValid = isCompleteValidUserProfileDoc(
            existingData,
            quickPreset
          );

          if (!publicDocValid) {
            if (snap.exists()) {
              await deleteDoc(publicRef);
            }
            await setDoc(publicRef, {
              ...quickProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(publicRef, {
              displayName,
              firstName,
              lastName,
              vehicleType: 'moto',
              vehiclePlate: cfg.defaultPlatePlaceholder,
              vehicleModel: cfg.defaultVehicleModel,
              driverVerified: true,
              updatedAt: serverTimestamp(),
            });
          }

          const privSnap = await getDoc(privateRef);
          const privData = privSnap.exists()
            ? (privSnap.data() as Record<string, unknown>)
            : null;
          if (!isCompleteValidPrivateInfoDoc(privData)) {
            if (privSnap.exists()) {
              await deleteDoc(privateRef);
            }
            await setDoc(privateRef, {
              uid,
              email: privateEmail,
              phone: '',
              countryCode: cfg.defaultCountryCode,
              paymentPhone: '',
              passwordHash: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(privateRef, {
              email: privateEmail,
              updatedAt: serverTimestamp(),
            });
          }

          const sessionObj: StoredSessionUser = {
            id: uid,
            name: displayName,
            role: quickPreset,
            phone: '',
          };
          saveSessionUser(sessionObj);
          setStoredSession(sessionObj);
          setProfile(quickProfile);
          setRoleConflict(null);
          setPendingSignupRole(null);
          setBackendError(null);
          setProfileChecked(true);
          return;
        }

        // Handle legacy pre-role-separation docs cleanly so users are never trapped
        if (snap.exists() && !cancelled) {
          const raw = snap.data() as Record<string, unknown>;
          const existingRole = raw.role;

          if (!isValidRoleValue(existingRole)) {
            await Promise.allSettled([
              deleteDoc(doc(db, 'users', uid, 'private', 'driver_docs')),
              deleteDoc(privateRef),
              deleteDoc(publicRef),
            ]);
            clearSessionUser();
            setStoredSession(null);
            setProfile(null);

            if (tappedRole) {
              setPendingSignupRole(tappedRole);
              setProfileChecked(true);
            } else {
              await signOut(auth);
            }
            return;
          }

          // If user explicitly tapped [SOY PASAJERO] or [SOY CONDUCTOR] and existing doc is Quick-Test stub, run real registration
          if (tappedRole && isQuickTestStub(raw)) {
            await Promise.allSettled([
              deleteDoc(doc(db, 'users', uid, 'private', 'driver_docs')),
              deleteDoc(publicRef),
            ]);
            clearSessionUser();
            setStoredSession(null);
            setProfile(null);
            setPendingSignupRole(tappedRole);
            setProfileChecked(true);
            return;
          }

          // If user tapped a DIFFERENT role than their registered real role, offer 1-tap reset or continue
          if (tappedRole && tappedRole !== existingRole) {
            setRoleConflict({
              existingRole,
              requestedRole: tappedRole,
            });
            setProfile(snap.data() as UserProfile);
            setProfileChecked(true);
            return;
          }

          const cfg = getConfigByMode(appModeRef.current);
          const existingName =
            typeof raw.displayName === 'string' && raw.displayName.trim()
              ? raw.displayName.trim().slice(0, 80)
              : existingRole === 'driver'
                ? 'Conductor'
                : 'Pasajero';
          const normalizedProfile: UserProfile = {
            uid,
            role: existingRole,
            displayName: existingName,
            firstName:
              typeof raw.firstName === 'string'
                ? raw.firstName.slice(0, 40)
                : existingName.split(' ')[0]?.slice(0, 40) ?? '',
            lastName:
              typeof raw.lastName === 'string' ? raw.lastName.slice(0, 50) : '',
            photoUrl:
              typeof raw.photoUrl === 'string' && raw.photoUrl.length <= 90000
                ? raw.photoUrl || DEFAULT_DRIVER_AVATAR
                : DEFAULT_DRIVER_AVATAR,
            vehicleType:
              typeof raw.vehicleType === 'string' &&
              VALID_VEHICLE_TYPES.has(raw.vehicleType)
                ? (raw.vehicleType as VehicleType)
                : 'moto',
            vehicleBrand:
              typeof raw.vehicleBrand === 'string'
                ? raw.vehicleBrand.slice(0, 40)
                : cfg.defaultVehicleBrand,
            vehicleModel:
              typeof raw.vehicleModel === 'string'
                ? raw.vehicleModel.slice(0, 60)
                : cfg.defaultVehicleModel,
            vehicleColor:
              typeof raw.vehicleColor === 'string'
                ? raw.vehicleColor.slice(0, 30)
                : cfg.defaultVehicleColor,
            vehicleYear:
              typeof raw.vehicleYear === 'string'
                ? raw.vehicleYear.slice(0, 8)
                : '2024',
            vehiclePlate:
              typeof raw.vehiclePlate === 'string'
                ? raw.vehiclePlate.slice(0, 24)
                : '',
            vehiclePhotoUrl:
              typeof raw.vehiclePhotoUrl === 'string' &&
              raw.vehiclePhotoUrl.length <= 90000
                ? raw.vehiclePhotoUrl
                : '',
            company:
              typeof raw.company === 'string' ? raw.company.slice(0, 60) : '',
            driverVerified: Boolean(raw.driverVerified),
            experienceYears:
              typeof raw.experienceYears === 'number' &&
              raw.experienceYears >= 0 &&
              raw.experienceYears <= 60
                ? raw.experienceYears
                : 3,
            isOnline: Boolean(raw.isOnline),
            rating:
              typeof raw.rating === 'number' && raw.rating >= 1 && raw.rating <= 5
                ? raw.rating
                : 4.9,
            completedRides:
              typeof raw.completedRides === 'number' &&
              raw.completedRides >= 0 &&
              raw.completedRides <= 100000
                ? raw.completedRides
                : 0,
            defaultPayment:
              typeof raw.defaultPayment === 'string' &&
              VALID_PAYMENT_METHODS.has(raw.defaultPayment)
                ? (raw.defaultPayment as PaymentMethod)
                : 'especes',
            lastLat:
              typeof raw.lastLat === 'number' &&
              raw.lastLat >= -90 &&
              raw.lastLat <= 90
                ? raw.lastLat
                : cfg.mapCenter.lat,
            lastLng:
              typeof raw.lastLng === 'number' &&
              raw.lastLng >= -180 &&
              raw.lastLng <= 180
                ? raw.lastLng
                : cfg.mapCenter.lng,
          };

          if (!isCompleteValidUserProfileDoc(raw, existingRole)) {
            await deleteDoc(publicRef);
            await setDoc(publicRef, {
              ...normalizedProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const sessionObj: StoredSessionUser = {
            id: uid,
            name: existingName,
            role: existingRole,
            phone: privateInfo?.phone
              ? `${privateInfo.countryCode}${privateInfo.phone}`
              : (storedSessionRef.current?.phone ?? ''),
          };
          saveSessionUser(sessionObj);
          setStoredSession(sessionObj);
          setProfile(normalizedProfile);
          setRoleConflict(null);
          setPendingSignupRole(null);
          setBackendError(null);
          setProfileChecked(true);
          return;
        }

        if (!snap.exists() && !cancelled) {
          const emailDraft = readPendingEmailSignup();
          const effectiveSignupRole = tappedRole ?? emailDraft?.role ?? null;
          if (effectiveSignupRole) {
            clearSessionUser();
            setStoredSession(null);
            setProfile(null);
            setPendingSignupRole(effectiveSignupRole);
            if (emailDraft) setPendingEmailDraft(emailDraft);
            setProfileChecked(true);
          } else if (!snap.metadata.fromCache) {
            // Firestore doc does not exist on server: never leave a broken ghost localStorage session
            clearSessionUser();
            setStoredSession(null);
            setProfile(null);
            setProfileChecked(true);
            await signOut(auth);
          } else {
            // Offline / slow mobile cache miss: surface retryable backend error instead of trapping user
            setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
            setProfileChecked(true);
          }
        }
      } catch (err) {
        console.error('Profile bootstrap error:', err);
        if (!cancelled) {
          setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
          setProfileChecked(true);
        }
      } finally {
        bootstrappingRef.current = false;
      }
    };

    void ensureProfile();

    const unsubPublic = onSnapshot(
      publicRef,
      (snap) => {
        if (bootstrappingRef.current) return;
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          if (isValidRoleValue(data.role)) {
            setProfile(data);
            setProfileChecked(true);
            setPendingSignupRole(null);
            setBackendError(null);
            const sessionObj: StoredSessionUser = {
              id: uid,
              name: data.displayName || '',
              role: data.role,
              phone: privateInfo?.phone
                ? `${privateInfo.countryCode}${privateInfo.phone}`
                : (storedSessionRef.current?.phone ?? ''),
            };
            saveSessionUser(sessionObj);
            setStoredSession(sessionObj);
          } else {
            setProfile(null);
          }
        } else if (!snap.metadata.fromCache) {
          clearSessionUser();
          setStoredSession(null);
          setProfile(null);
        }
      },
      (err) => {
        console.error('Public profile listener error:', err);
        setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
      }
    );

    const unsubPrivate = onSnapshot(
      privateRef,
      (snap) => {
        if (snap.exists()) {
          const pInfo = snap.data() as UserPrivateInfo;
          setPrivateInfo(pInfo);
          const fullPhone = pInfo.phone ? `${pInfo.countryCode}${pInfo.phone}` : '';
          setStoredSession((prev) => {
            if (!prev || prev.id !== uid || prev.phone === fullPhone) return prev;
            const next = { ...prev, phone: fullPhone };
            saveSessionUser(next);
            return next;
          });
        }
      },
      (err) => {
        console.warn('Private info listener error:', err);
      }
    );

    return () => {
      cancelled = true;
      window.clearTimeout(checkFailsafe);
      unsubPublic();
      unsubPrivate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid, authAttemptSeq, userNeedsEmailVerification, emailVerifiedTick]);

  const userRole = profile?.role ?? null;

  const persistTrackedPassengerRideId = useCallback((rideId: string | null) => {
    setTrackedPassengerRideId(rideId);
    try {
      if (rideId) {
        window.localStorage.setItem('bamakoride_tracked_passenger_ride', rideId);
      } else {
        window.localStorage.removeItem('bamakoride_tracked_passenger_ride');
      }
    } catch {
      // Ignore storage restriction
    }
  }, []);

  const persistTrackedDriverRideId = useCallback((rideId: string | null) => {
    setTrackedDriverRideId(rideId);
    try {
      if (rideId) {
        window.localStorage.setItem('bamakoride_tracked_driver_ride', rideId);
      } else {
        window.localStorage.removeItem('bamakoride_tracked_driver_ride');
      }
    } catch {
      // Ignore storage restriction
    }
  }, []);

  // Live subscription: passenger's own rides (only for passengers)
  useEffect(() => {
    if (!authReady || !uid || userRole !== 'passenger') {
      setPassengerRides([]);
      return;
    }
    const q = query(
      collection(db, 'rides'),
      where('passengerId', '==', uid),
      limit(150)
    );
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Ride, 'id'>),
        }));
        setPassengerRides(sortByNewest(rows));
        setBackendError(null);
      },
      (err) => {
        console.error('Passenger rides listener error:', err);
        setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
      }
    );
  }, [authReady, uid, userRole]);

  // Direct live subscription to the passenger's most recently created ride (prevents limit() from ever hiding a new ride)
  useEffect(() => {
    if (!authReady || !uid || userRole !== 'passenger' || !trackedPassengerRideId) {
      setTrackedPassengerRide(null);
      return;
    }
    return onSnapshot(
      doc(db, 'rides', trackedPassengerRideId),
      (snap) => {
        if (!snap.exists()) {
          setTrackedPassengerRide((prev) =>
            prev?.id === trackedPassengerRideId ? prev : null
          );
          return;
        }
        const data = snap.data() as Omit<Ride, 'id'>;
        if (data.passengerId !== uid) {
          setTrackedPassengerRide(null);
          return;
        }
        setTrackedPassengerRide({ id: snap.id, ...data });
      },
      (err) => {
        console.error('Tracked passenger ride listener error:', err);
        setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
      }
    );
  }, [authReady, uid, userRole, trackedPassengerRideId]);

  // Live subscription: driver's assigned & completed rides (only for drivers)
  useEffect(() => {
    if (!authReady || !uid || userRole !== 'driver') {
      setDriverRides([]);
      return;
    }
    const q = query(
      collection(db, 'rides'),
      where('driverId', '==', uid),
      limit(150)
    );
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Ride, 'id'>),
        }));
        setDriverRides(sortByNewest(rows));
        setBackendError(null);
      },
      (err) => {
        console.error('Driver rides listener error:', err);
        setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
      }
    );
  }, [authReady, uid, userRole]);

  // Direct live subscription to driver's currently accepted ride
  useEffect(() => {
    if (!authReady || !uid || userRole !== 'driver' || !trackedDriverRideId) {
      setTrackedDriverRide(null);
      return;
    }
    return onSnapshot(
      doc(db, 'rides', trackedDriverRideId),
      (snap) => {
        if (!snap.exists()) {
          setTrackedDriverRide(null);
          return;
        }
        const data = snap.data() as Omit<Ride, 'id'>;
        if (data.driverId !== uid) {
          setTrackedDriverRide(null);
          return;
        }
        setTrackedDriverRide({ id: snap.id, ...data });
      },
      (err) => {
        console.error('Tracked driver ride listener error:', err);
        setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
      }
    );
  }, [authReady, uid, userRole, trackedDriverRideId]);

  // Live subscription: all searching rides (single-field index, never blocked by missing composite index)
  const driverIsOnline = Boolean(
    profile?.role === 'driver' &&
      (profile?.driverVerified || appMode === 'espana') &&
      profile?.isOnline
  );
  const driverVehicleType = profile?.vehicleType ?? 'moto';
  useEffect(() => {
    if (!authReady || !uid || !driverIsOnline) {
      setIncomingRides([]);
      return;
    }
    const q = query(
      collection(db, 'rides'),
      where('status', '==', 'searching'),
      limit(120)
    );
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Ride, 'id'>),
        }));
        setIncomingRides(sortByNewest(rows));
        setBackendError(null);
      },
      (err) => {
        console.error('Incoming rides listener error:', err);
        setBackendError(getConfigByMode(appModeRef.current).t.backendErrorBanner);
      }
    );
  }, [authReady, uid, driverIsOnline]);

  // Live subscription: nearby online drivers displayed on passenger map (prefers real-time drivers collection)
  useEffect(() => {
    if (!authReady || !uid || userRole !== 'passenger') {
      setNearbyDrivers([]);
      return;
    }
    const driversQuery = query(
      collection(db, 'drivers'),
      where('isOnline', '==', true),
      limit(25)
    );
    const usersQuery = query(
      collection(db, 'users'),
      where('isOnline', '==', true),
      limit(25)
    );
    let latestDrivers: UserProfile[] = [];
    let latestUsers: UserProfile[] = [];
    const mergeOnline = () => {
      const byUid = new Map<string, UserProfile>();
      for (const u of latestUsers) {
        if (u?.uid) byUid.set(u.uid, u);
      }
      for (const d of latestDrivers) {
        if (d?.uid) {
          const prev = byUid.get(d.uid);
          byUid.set(d.uid, {
            ...(prev ?? ({} as UserProfile)),
            ...d,
            role: 'driver',
          });
        }
      }
      setNearbyDrivers(Array.from(byUid.values()));
    };
    const unsubDrivers = onSnapshot(
      driversQuery,
      (snap) => {
        latestDrivers = snap.docs.map((d) => ({
          ...(d.data() as UserProfile),
          uid: d.id,
          role: 'driver',
        }));
        mergeOnline();
      },
      () => undefined
    );
    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        latestUsers = snap.docs.map((d) => d.data() as UserProfile);
        mergeOnline();
      },
      () => undefined
    );
    return () => {
      unsubDrivers();
      unsubUsers();
    };
  }, [authReady, uid, userRole]);

  // Live subscription: payments collection for real-time PayDunya/Orange Money status
  useEffect(() => {
    if (!authReady || !uid || !userRole) {
      setPayments([]);
      return;
    }
    const field = userRole === 'driver' ? 'driverId' : 'passengerId';
    const q = query(
      collection(db, 'payments'),
      where(field, '==', uid),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentRecord, 'id'>),
        }));
        setPayments(rows);
      },
      () => {
        // Non-fatal if rules/index not ready yet
      }
    );
  }, [authReady, uid, userRole]);

  // Live subscription: user's favorite past drivers
  useEffect(() => {
    if (!authReady || !uid || userRole !== 'passenger') {
      setFavoriteDrivers([]);
      return;
    }
    const q = query(
      collection(db, 'users', uid, 'favoriteDrivers'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        setFavoriteDrivers(
          snap.docs.map((d) => d.data() as FavoriteDriver)
        );
      },
      () => {
        // Non-fatal fallback
      }
    );
  }, [authReady, uid, userRole]);

  const mergedPassengerRides = useMemo(() => {
    if (!trackedPassengerRide) return passengerRides;
    const exists = passengerRides.some((r) => r.id === trackedPassengerRide.id);
    const combined = exists
      ? passengerRides.map((r) =>
          r.id === trackedPassengerRide.id ? trackedPassengerRide : r
        )
      : [trackedPassengerRide, ...passengerRides];
    return sortByNewest(combined);
  }, [passengerRides, trackedPassengerRide]);

  const mergedDriverRides = useMemo(() => {
    if (!trackedDriverRide) return driverRides;
    const exists = driverRides.some((r) => r.id === trackedDriverRide.id);
    const combined = exists
      ? driverRides.map((r) =>
          r.id === trackedDriverRide.id ? trackedDriverRide : r
        )
      : [trackedDriverRide, ...driverRides];
    return sortByNewest(combined);
  }, [driverRides, trackedDriverRide]);

  // Strictly isolate rides between 'espana' and 'bamako' modes
  const modePassengerRides = useMemo(
    () => mergedPassengerRides.filter((r) => (r.mode ?? 'bamako') === appMode),
    [mergedPassengerRides, appMode]
  );

  const modeDriverRides = useMemo(
    () => mergedDriverRides.filter((r) => (r.mode ?? 'bamako') === appMode),
    [mergedDriverRides, appMode]
  );

  const modeIncomingRides = useMemo(() => {
    const inMode = incomingRides.filter((r) => (r.mode ?? 'bamako') === appMode);
    if (appMode === 'espana') {
      // In Spain test mode, deliver all searching rides (prioritizing matching vehicleType first)
      return [...inMode].sort((a, b) => {
        const aMatch = a.vehicleType === driverVehicleType ? 0 : 1;
        const bMatch = b.vehicleType === driverVehicleType ? 0 : 1;
        return aMatch - bMatch;
      });
    }
    return inMode.filter(
      (r) => r.vehicleType === driverVehicleType && (r.driverId ?? '') === ''
    );
  }, [incomingRides, appMode, driverVehicleType]);

  const activePassengerRide = useMemo(
    () =>
      modePassengerRides.find((r) =>
        ['searching', 'accepted', 'arriving', 'in_progress'].includes(r.status)
      ) ?? null,
    [modePassengerRides]
  );

  const [activeReceiptId, setActiveReceiptId] = useState<string | null>(null);
  const [receiptRideSnapshot, setReceiptRideSnapshot] = useState<Ride | null>(null);
  const prevActivePassengerRideRef = useRef<Ride | null>(null);

  useEffect(() => {
    const prev = prevActivePassengerRideRef.current;
    if (prev && (!activePassengerRide || activePassengerRide.id !== prev.id)) {
      const finishedMatch = modePassengerRides.find(
        (r) => r.id === prev.id && r.status === 'completed'
      );
      if (finishedMatch && !dismissedReceiptIds.includes(finishedMatch.id)) {
        setActiveReceiptId(finishedMatch.id);
        setReceiptRideSnapshot(finishedMatch);
      }
    }
    prevActivePassengerRideRef.current = activePassengerRide;
  }, [activePassengerRide, modePassengerRides, dismissedReceiptIds]);

  const pendingCompletedRide = useMemo(() => {
    if (activePassengerRide) return null;
    const now = Date.now();
    return (
      modePassengerRides.find((r) => {
        if (r.status !== 'completed' || dismissedReceiptIds.includes(r.id)) {
          return false;
        }
        const tsMs = r.updatedAt?.toMillis() ?? r.createdAt?.toMillis() ?? now;
        if (r.paymentStatus !== 'paid') {
          return tsMs >= now - 2 * 60 * 60 * 1000;
        }
        return tsMs >= now - 5 * 60 * 1000 && !r.reviewRating;
      }) ?? null
    );
  }, [activePassengerRide, modePassengerRides, dismissedReceiptIds]);

  useEffect(() => {
    if (pendingCompletedRide && pendingCompletedRide.id !== activeReceiptId) {
      setActiveReceiptId(pendingCompletedRide.id);
      setReceiptRideSnapshot(pendingCompletedRide);
    }
  }, [pendingCompletedRide, activeReceiptId]);

  const completedRideToPay = useMemo(() => {
    if (activePassengerRide) return null;
    if (activeReceiptId && !dismissedReceiptIds.includes(activeReceiptId)) {
      return (
        modePassengerRides.find((r) => r.id === activeReceiptId) ??
        (receiptRideSnapshot?.id === activeReceiptId ? receiptRideSnapshot : null) ??
        pendingCompletedRide
      );
    }
    return pendingCompletedRide;
  }, [
    activePassengerRide,
    activeReceiptId,
    dismissedReceiptIds,
    modePassengerRides,
    receiptRideSnapshot,
    pendingCompletedRide,
  ]);

  const activeDriverRide = useMemo(
    () =>
      modeDriverRides.find((r) =>
        ['accepted', 'arriving', 'in_progress'].includes(r.status)
      ) ?? null,
    [modeDriverRides]
  );

  // Sync driver availabilityStatus back to 'libre' once an active ride ends/cancels
  useEffect(() => {
    if (
      !authReady ||
      !uid ||
      profile?.role !== 'driver' ||
      !profile.isOnline ||
      activeDriverRide ||
      profile.availabilityStatus !== 'ocupado'
    ) {
      return;
    }
    void updateDoc(doc(db, 'users', uid), {
      availabilityStatus: 'libre',
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
    void updateDoc(doc(db, 'drivers', uid), {
      availabilityStatus: 'libre',
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }, [
    authReady,
    uid,
    profile?.role,
    profile?.isOnline,
    profile?.availabilityStatus,
    activeDriverRide,
  ]);

  const completedDriverRides = useMemo(
    () => modeDriverRides.filter((r) => r.status === 'completed'),
    [modeDriverRides]
  );

  const combinedHistory = useMemo(
    () => (userRole === 'driver' ? modeDriverRides : modePassengerRides),
    [userRole, modeDriverRides, modePassengerRides]
  );

  const isAdmin = Boolean(
    user?.email === ADMIN_EMAIL && user?.emailVerified
  );

  const runGoogleSignIn = async (
    role: UserMode,
    quickPreset: 'passenger' | 'driver' | null
  ) => {
    setAuthError(null);
    setAuthOfferRedirect(false);
    lastAuthIntentRef.current = { role, quickPreset };
    quickTestPresetRef.current = quickPreset;
    tappedRoleRef.current = role;

    // If user is already signed in with Google (e.g. landed back on AuthGate), enter directly without a redundant mobile popup
    const prevUid = auth.currentUser?.uid ?? null;
    if (prevUid) {
      savePendingRedirectAuth(role, quickPreset);
      setAuthAttemptSeq((n) => n + 1);
      return;
    }

    if (isEmbeddedInAppBrowser() && !isInsideIframe()) {
      tappedRoleRef.current = null;
      quickTestPresetRef.current = null;
      setAuthError(t.authInAppBrowser);
      setAuthOfferRedirect(false);
      return;
    }

    if (isMobileDevice() && !isInsideIframe() && !isEmbeddedInAppBrowser()) {
      try {
        savePendingRedirectAuth(role, quickPreset);
        await signInWithRedirect(auth, googleProvider);
        return;
      } catch (redirectErr) {
        console.error('Mobile Google signInWithRedirect failed:', redirectErr);
        clearPendingRedirectAuth();
        quickTestPresetRef.current = null;
        tappedRoleRef.current = null;
        const formatted = formatAuthError(redirectErr, t);
        setAuthError(formatted.message);
        setAuthOfferRedirect(false);
        return;
      }
    }

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.uid === prevUid) {
        setAuthAttemptSeq((n) => n + 1);
      }
    } catch (err) {
      console.error('Google signInWithPopup failed:', err);
      const code = (err as { code?: string })?.code ?? '';
      const shouldAutoRedirect =
        !isInsideIframe() &&
        !isEmbeddedInAppBrowser() &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment' ||
          code === 'auth/web-storage-unsupported');

      if (shouldAutoRedirect) {
        try {
          savePendingRedirectAuth(role, quickPreset);
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          console.error('Google signInWithRedirect fallback failed:', redirectErr);
          clearPendingRedirectAuth();
          quickTestPresetRef.current = null;
          tappedRoleRef.current = null;
          const formatted = formatAuthError(redirectErr, t);
          setAuthError(formatted.message);
          setAuthOfferRedirect(false);
          return;
        }
      }

      quickTestPresetRef.current = null;
      tappedRoleRef.current = null;
      const formatted = formatAuthError(err, t);
      setAuthError(formatted.message);
      setAuthOfferRedirect(formatted.offerRedirect);
    }
  };

  const handleSelectRoleSignIn = async (role: UserMode) => {
    setAuthNotice(null);
    await runGoogleSignIn(role, null);
  };

  const handleQuickTestSignIn = async (preset: 'passenger' | 'driver') => {
    if (!import.meta.env.DEV) return;
    setAuthNotice(null);
    await runGoogleSignIn(preset, preset);
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    const isFr = appMode !== 'espana';
    setAuthError(null);
    setAuthNotice(null);
    setAuthOfferRedirect(false);
    tappedRoleRef.current = null;
    quickTestPresetRef.current = null;
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (!cred.user.emailVerified) {
        setAuthNotice(
          isFr
            ? 'Ton email n’est pas encore vérifié. Vérifie ta boîte mail.'
            : 'Tu correo aún no está verificado. Revisa tu bandeja.'
        );
      }
      setAuthAttemptSeq((n) => n + 1);
    } catch (err) {
      setAuthError(formatEmailAuthError(err, isFr));
    }
  };

  const handleEmailSignUp = async (data: {
    name: string;
    phone: string;
    countryCode: CountryCode;
    email: string;
    password: string;
    role: UserMode;
  }) => {
    const isFr = appMode !== 'espana';
    setAuthError(null);
    setAuthNotice(null);
    setAuthOfferRedirect(false);
    tappedRoleRef.current = data.role;
    quickTestPresetRef.current = null;
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        data.email,
        data.password
      );
      const cleanName = data.name.trim().slice(0, 80);
      const cleanPhone = data.phone.trim().slice(0, 24);
      const safeCountry: CountryCode =
        data.countryCode === '+223' ||
        data.countryCode === '+34' ||
        data.countryCode === '+229'
          ? data.countryCode
          : '+223';

      await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);

      // Defer creating users/{uid} and sending verification until the user finishes
      // the registration form and picks Email or Phone (+223 WhatsApp/SMS) at the final step.
      const draft: PendingEmailSignup = {
        displayName: cleanName,
        phone: cleanPhone,
        countryCode: safeCountry,
        role: data.role,
      };
      savePendingEmailSignup(draft);
      setPendingEmailDraft(draft);
      setPendingSignupRole(data.role);
      setProfileChecked(true);
      setAuthNotice(
        isFr
          ? 'Compte créé ! Complète ton profil pour choisir ta vérification (e-mail ou téléphone).'
          : '¡Cuenta creada! Completa tu perfil para elegir tu verificación (correo o teléfono).'
      );
      setAuthAttemptSeq((n) => n + 1);
    } catch (err) {
      tappedRoleRef.current = null;
      setAuthError(formatEmailAuthError(err, isFr));
    }
  };

  const handlePasswordResetRequest = async (email: string) => {
    const isFr = appMode !== 'espana';
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, email, {
        url: window.location.origin,
        handleCodeInApp: false,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/unauthorized-continue-uri' ||
        code === 'auth/invalid-continue-uri'
      ) {
        try {
          await sendPasswordResetEmail(auth, email);
          return;
        } catch (retryErr) {
          setAuthError(formatEmailAuthError(retryErr, isFr));
          throw retryErr;
        }
      }
      setAuthError(formatEmailAuthError(err, isFr));
      throw err;
    }
  };

  const handlePhoneRecoverySendOtp = async (fullPhoneE164: string) => {
    const isFr = appMode !== 'espana';
    setAuthError(null);
    setAuthNotice(null);
    try {
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        recaptchaVerifierRef.current = null;
      }
      const container = document.getElementById('bamada-recaptcha-container');
      if (!container) {
        throw new Error('recaptcha_container_missing');
      }
      const verifier = new RecaptchaVerifier(auth, container, {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;
      const confirmation = await signInWithPhoneNumber(auth, fullPhoneE164, verifier);
      phoneConfirmationRef.current = confirmation;
      setAuthNotice(
        isFr
          ? `Un code SMS a été envoyé au ${fullPhoneE164}.`
          : `Hemos enviado un código SMS al ${fullPhoneE164}.`
      );
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      let msg: string;
      if (code === 'auth/operation-not-allowed') {
        msg = isFr
          ? 'La récupération par SMS n’est pas encore activée. Utilisez « Par e-mail » ou activez « Téléphone » dans Firebase Console → Authentication.'
          : 'La recuperación por SMS aún no está activada. Usa «Por correo» o activa «Teléfono» en Firebase Console → Authentication.';
      } else if (code === 'auth/billing-not-enabled') {
        msg = isFr
          ? 'L’envoi de SMS Firebase nécessite le forfait Blaze. Utilisez « Par e-mail » pour récupérer votre mot de passe.'
          : 'El envío de SMS en Firebase requiere el plan Blaze. Usa «Por correo» para recuperar tu contraseña.';
      } else if (code === 'auth/invalid-phone-number') {
        msg = isFr
          ? 'Numéro de téléphone invalide. Vérifiez l’indicatif +223 et les 8 chiffres.'
          : 'Número de teléfono no válido. Revisa el prefijo +223 y los 8 dígitos.';
      } else if (code === 'auth/too-many-requests') {
        msg = isFr
          ? 'Trop de tentatives SMS. Patientez quelques minutes ou utilisez « Par e-mail ».'
          : 'Demasiados intentos SMS. Espera unos minutos o usa «Por correo».';
      } else if (code === 'auth/captcha-check-failed') {
        msg = isFr
          ? 'La vérification anti-robot a échoué sur ce domaine. Vérifiez les domaines autorisés Firebase ou utilisez « Par e-mail ».'
          : 'La verificación anti-bot falló en este dominio. Usa «Por correo» o revisa los dominios autorizados en Firebase.';
      } else {
        msg = isFr
          ? 'Impossible d’envoyer le code SMS pour le moment. Essayez « Par e-mail ».'
          : 'No se pudo enviar el código SMS ahora. Prueba «Por correo».';
      }
      setAuthError(msg);
      throw err;
    }
  };

  const handlePhoneRecoveryVerifyOtp = async (code: string) => {
    const isFr = appMode !== 'espana';
    setAuthError(null);
    setAuthNotice(null);
    if (!phoneConfirmationRef.current) {
      const msg = isFr
        ? 'Demandez d’abord un nouveau code SMS.'
        : 'Solicita primero un nuevo código SMS.';
      setAuthError(msg);
      throw new Error('no_confirmation');
    }
    try {
      await phoneConfirmationRef.current.confirm(code);
      phoneConfirmationRef.current = null;
      if (recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current.clear();
        recaptchaVerifierRef.current = null;
      }
    } catch (err) {
      const errCode = (err as { code?: string })?.code ?? '';
      const msg =
        errCode === 'auth/code-expired'
          ? isFr
            ? 'Le code SMS a expiré. Demandez-en un nouveau.'
            : 'El código SMS ha caducado. Solicita uno nuevo.'
          : isFr
            ? 'Code SMS incorrect. Vérifiez les 6 chiffres reçus.'
            : 'Código SMS incorrecto. Revisa los 6 dígitos recibidos.';
      setAuthError(msg);
      throw err;
    }
  };

  const handleVerifyResetCode = useCallback(async (code: string) => {
    return verifyPasswordResetCode(auth, code);
  }, []);

  const handleConfirmNewPassword = useCallback(
    async (code: string, newPassword: string) => {
      await confirmPasswordReset(auth, code, newPassword);
    },
    []
  );

  const handleExitResetScreen = useCallback(() => {
    setResetOobCode(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleResendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser, {
        url: window.location.origin,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/unauthorized-continue-uri' ||
        code === 'auth/invalid-continue-uri'
      ) {
        await sendEmailVerification(auth.currentUser);
        return;
      }
      throw err;
    }
  };

  const handleRefreshEmailVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      setEmailVerifiedTick((n) => n + 1);
      setAuthAttemptSeq((n) => n + 1);
      return true;
    }
    return false;
  };

  const handleRedirectSignInFallback = async () => {
    setAuthError(null);
    setAuthOfferRedirect(false);
    const { role, quickPreset } = lastAuthIntentRef.current;
    savePendingRedirectAuth(role, quickPreset);
    quickTestPresetRef.current = quickPreset;
    tappedRoleRef.current = role;
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      console.error('Manual Google signInWithRedirect failed:', err);
      clearPendingRedirectAuth();
      quickTestPresetRef.current = null;
      tappedRoleRef.current = null;
      const formatted = formatAuthError(err, t);
      setAuthError(formatted.message);
      setAuthOfferRedirect(false);
    }
  };

  const handleResetConflictToNewRole = async () => {
    if (!uid || !roleConflict) return;
    const targetRole = roleConflict.requestedRole;
    await Promise.allSettled([
      deleteDoc(doc(db, 'users', uid, 'private', 'driver_docs')),
      deleteDoc(doc(db, 'users', uid, 'private', 'info')),
      deleteDoc(doc(db, 'users', uid)),
    ]);
    clearSessionUser();
    setStoredSession(null);
    setProfile(null);
    setRoleConflict(null);
    setPendingSignupRole(targetRole);
  };

  const handleCompletePassengerReg = async (data: {
    firstName: string;
    lastName: string;
    countryCode: CountryCode;
    phone: string;
    passwordHash: string;
    photoUrl: string;
    defaultPayment: PaymentMethod;
    verificationMethod?: 'email' | 'phone' | 'phone_skipped';
  }) => {
    if (!user || !uid) return;
    const displayName =
      `${data.firstName} ${data.lastName}`.trim().slice(0, 80) || 'Pasajero';
    const nextProfile: UserProfile = {
      uid,
      role: 'passenger',
      displayName,
      firstName: data.firstName.slice(0, 40),
      lastName: data.lastName.slice(0, 50),
      photoUrl: (data.photoUrl || DEFAULT_DRIVER_AVATAR).slice(0, 90000),
      vehicleType: 'moto',
      vehicleBrand: '',
      vehicleModel: '',
      vehicleColor: '',
      vehicleYear: '',
      vehiclePlate: '',
      vehiclePhotoUrl: '',
      company: '',
      driverVerified: false,
      experienceYears: 0,
      isOnline: false,
      rating: 5.0,
      completedRides: 0,
      defaultPayment: data.defaultPayment,
      lastLat: config.mapCenter.lat,
      lastLng: config.mapCenter.lng,
    };
    try {
      const userRef = doc(db, 'users', uid);
      const existingSnap = await getDoc(userRef);
      if (!existingSnap.exists()) {
        await setDoc(userRef, {
          ...nextProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const privRef = doc(db, 'users', uid, 'private', 'info');
      const existingPriv = await getDoc(privRef);
      if (!existingPriv.exists()) {
        await setDoc(privRef, {
          uid,
          email: (user.email || '').slice(0, 160),
          phone: data.phone.slice(0, 24),
          countryCode: data.countryCode,
          paymentPhone: data.phone.slice(0, 24),
          passwordHash: data.passwordHash.slice(0, 128),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const finalProfile = existingSnap.exists()
        ? (existingSnap.data() as UserProfile)
        : nextProfile;
      const sessionObj: StoredSessionUser = {
        id: uid,
        name: finalProfile.displayName || displayName,
        role: finalProfile.role || 'passenger',
        phone: `${data.countryCode}${data.phone}`.slice(0, 24),
      };
      clearPendingEmailSignup();
      setPendingEmailDraft(null);
      if (data.verificationMethod === 'phone') {
        setPhoneVerifiedUid(uid);
      }
      saveSessionUser(sessionObj);
      setStoredSession(sessionObj);
      setProfile(finalProfile);
      setPendingSignupRole(null);
      setProfileChecked(true);
      if (data.countryCode === '+223' && user) {
        void user.getIdToken().then((token) =>
          syncRegisteredPhoneIndex({
            phone: data.phone,
            countryCode: data.countryCode,
            firebaseIdToken: token,
          }),
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  };

  const handleCompleteDriverReg = async (data: {
    firstName: string;
    lastName: string;
    countryCode: CountryCode;
    phone: string;
    paymentPhone: string;
    passwordHash: string;
    photoUrl: string;
    vehicleType: VehicleType;
    vehicleBrand: string;
    vehicleModel: string;
    vehicleColor: string;
    vehicleYear: string;
    vehiclePlate: string;
    vehiclePhotoUrl: string;
    company: string;
    licenseNumber: string;
    dniFrontPhoto: string;
    dniBackPhoto: string;
    licensePhoto: string;
    island?: CanaryIsland;
    municipality?: string;
    iban?: string;
    verificationMethod?: 'email' | 'phone' | 'phone_skipped';
  }) => {
    if (!user || !uid) return;
    const displayName =
      `${data.firstName} ${data.lastName}`.trim().slice(0, 80) || 'Conductor';
    const fullModel = `${data.vehicleBrand} ${data.vehicleModel}`
      .trim()
      .slice(0, 60);
    const autoVerified = appMode === 'espana';
    const resolvedIsland = data.island ?? activeIsland;
    const resolvedMunicipality = (
      data.municipality ?? getCanaryIslandConfig(resolvedIsland).defaultMunicipality
    ).slice(0, 60);
    const nextProfile: UserProfile = {
      uid,
      role: 'driver',
      displayName,
      firstName: data.firstName.slice(0, 40),
      lastName: data.lastName.slice(0, 50),
      photoUrl: (data.photoUrl || DEFAULT_DRIVER_AVATAR).slice(0, 90000),
      vehicleType: data.vehicleType,
      vehicleBrand: data.vehicleBrand.slice(0, 40),
      vehicleModel: fullModel,
      vehicleColor: data.vehicleColor.slice(0, 30),
      vehicleYear: data.vehicleYear.slice(0, 8),
      vehiclePlate: data.vehiclePlate.slice(0, 24),
      vehiclePhotoUrl: data.vehiclePhotoUrl.slice(0, 90000),
      company: data.company.slice(0, 60),
      driverVerified: autoVerified,
      experienceYears: 3,
      isOnline: false,
      availabilityStatus: 'offline',
      rating: 4.9,
      completedRides: 0,
      defaultPayment: 'especes',
      lastLat: config.mapCenter.lat,
      lastLng: config.mapCenter.lng,
      ...(appMode === 'espana'
        ? { island: resolvedIsland, municipality: resolvedMunicipality }
        : {}),
    };
    try {
      const userRef = doc(db, 'users', uid);
      const existingSnap = await getDoc(userRef);
      if (!existingSnap.exists()) {
        await setDoc(userRef, {
          ...nextProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const privRef = doc(db, 'users', uid, 'private', 'info');
      const existingPriv = await getDoc(privRef);
      if (!existingPriv.exists()) {
        await setDoc(privRef, {
          uid,
          email: (user.email || '').slice(0, 160),
          phone: data.phone.slice(0, 24),
          countryCode: data.countryCode,
          paymentPhone: (data.paymentPhone || data.phone).slice(0, 24),
          passwordHash: data.passwordHash.slice(0, 128),
          iban: (data.iban ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 34),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const docsRef = doc(db, 'users', uid, 'private', 'driver_docs');
      const existingDocs = await getDoc(docsRef);
      if (!existingDocs.exists()) {
        await setDoc(docsRef, {
          uid,
          company: data.company.slice(0, 60),
          licenseNumber: data.licenseNumber.slice(0, 40),
          dniFrontPhoto: data.dniFrontPhoto.slice(0, 90000),
          dniBackPhoto: data.dniBackPhoto.slice(0, 90000),
          licensePhoto: data.licensePhoto.slice(0, 90000),
          verificationStatus: autoVerified ? 'approved' : 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const driverRef = doc(db, 'drivers', uid);
      const existingDriver = await getDoc(driverRef).catch(() => null);
      if (!existingDriver || !existingDriver.exists()) {
        await setDoc(driverRef, {
          uid,
          displayName: nextProfile.displayName,
          photoUrl: nextProfile.photoUrl,
          vehicleType: nextProfile.vehicleType,
          vehicleModel: nextProfile.vehicleModel,
          vehicleColor: nextProfile.vehicleColor,
          vehiclePlate: nextProfile.vehiclePlate,
          vehiclePhotoUrl: nextProfile.vehiclePhotoUrl,
          driverVerified: autoVerified,
          isOnline: false,
          availabilityStatus: 'offline',
          rating: nextProfile.rating,
          completedRides: nextProfile.completedRides,
          lastLat: nextProfile.lastLat,
          lastLng: nextProfile.lastLng,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      const finalProfile = existingSnap.exists()
        ? (existingSnap.data() as UserProfile)
        : nextProfile;
      const sessionObj: StoredSessionUser = {
        id: uid,
        name: finalProfile.displayName || displayName,
        role: finalProfile.role || 'driver',
        phone: `${data.countryCode}${data.phone}`.slice(0, 24),
      };
      clearPendingEmailSignup();
      setPendingEmailDraft(null);
      if (data.verificationMethod === 'phone') {
        setPhoneVerifiedUid(uid);
      }
      saveSessionUser(sessionObj);
      setStoredSession(sessionObj);
      setProfile(finalProfile);
      setPendingSignupRole(null);
      setProfileChecked(true);
      if (data.countryCode === '+223' && user) {
        void user.getIdToken().then((token) =>
          syncRegisteredPhoneIndex({
            phone: data.phone,
            countryCode: data.countryCode,
            firebaseIdToken: token,
          }),
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  };

  const handleAutoApproveDriverTest = async () => {
    if (!import.meta.env.DEV) return;
    if (!uid || !profile) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        driverVerified: true,
        updatedAt: serverTimestamp(),
      });
      try {
        await updateDoc(doc(db, 'users', uid, 'private', 'driver_docs'), {
          verificationStatus: 'approved',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Optional private doc update
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const handleSaveProfile = useCallback(
    async (updates: {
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
    }) => {
      if (!uid || !profile) return;
      const publicRef = doc(db, 'users', uid);
      const privateRef = doc(db, 'users', uid, 'private', 'info');
      const vOpt = getVehicleOption(updates.vehicleType, appMode);
      const cleanIban =
        typeof updates.iban === 'string'
          ? updates.iban.replace(/\s+/g, '').toUpperCase().slice(0, 34)
          : (privateInfo?.iban ?? '').slice(0, 34);
      const cleanPhoto =
        typeof updates.photoUrl === 'string' && updates.photoUrl.trim().length > 0
          ? updates.photoUrl.trim().slice(0, 90000)
          : undefined;
      if (updates.island) {
        handleChangeIsland(updates.island);
      }
      try {
        await updateDoc(publicRef, {
          displayName: updates.displayName.slice(0, 80) || profile.displayName,
          ...(cleanPhoto ? { photoUrl: cleanPhoto } : {}),
          vehicleType:
            profile.role === 'driver' ? updates.vehicleType : profile.vehicleType,
          vehiclePlate:
            profile.role === 'driver'
              ? updates.vehiclePlate.slice(0, 24)
              : profile.vehiclePlate,
          vehicleModel:
            profile.role === 'driver'
              ? (updates.vehicleModel || vOpt.defaultModel).slice(0, 60)
              : profile.vehicleModel,
          defaultPayment:
            profile.role === 'passenger'
              ? updates.defaultPayment
              : profile.defaultPayment,
          ...(updates.island ? { island: updates.island } : {}),
          ...(typeof updates.municipality === 'string'
            ? { municipality: updates.municipality.trim().slice(0, 60) }
            : {}),
          updatedAt: serverTimestamp(),
        });

        if (
          privateInfo &&
          isCompleteValidPrivateInfoDoc(
            privateInfo as unknown as Record<string, unknown>
          )
        ) {
          await updateDoc(privateRef, {
            countryCode: updates.countryCode,
            phone: updates.phone.slice(0, 24),
            paymentPhone: (
              updates.paymentPhone ??
              privateInfo.paymentPhone ??
              updates.phone
            ).slice(0, 24),
            iban: cleanIban,
            updatedAt: serverTimestamp(),
          });
        } else {
          await deleteDoc(privateRef).catch(() => undefined);
          await setDoc(privateRef, {
            uid,
            email: (user?.email || '').slice(0, 160),
            phone: updates.phone.slice(0, 24),
            countryCode: updates.countryCode,
            paymentPhone: (updates.paymentPhone || updates.phone).slice(0, 24),
            passwordHash:
              typeof privateInfo?.passwordHash === 'string'
                ? privateInfo.passwordHash.slice(0, 128)
                : '',
            iban: cleanIban,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (updates.countryCode === '+223' && user) {
          void user.getIdToken().then((token) =>
            syncRegisteredPhoneIndex({
              phone: updates.phone,
              countryCode: updates.countryCode,
              firebaseIdToken: token,
            }),
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, profile, privateInfo, user, appMode, handleChangeIsland]
  );

  const handleCreateRide = useCallback(
    async (payload: {
      pickup: LatLngPoint;
      dropoff: LatLngPoint;
      vehicleType: VehicleType;
      paymentMethod: PaymentMethod;
      distanceKm: number;
      durationMin: number;
      price: number;
      currency: CurrencyCode;
    }) => {
      const effectiveUid = auth.currentUser?.uid ?? uid;
      if (!effectiveUid || !profile) {
        throw new Error('NO_ACTIVE_SESSION');
      }
      if (activePassengerRide) {
        throw new Error('ACTIVE_RIDE_EXISTS');
      }
      const safeMode: AppMode = appMode === 'bamako' ? 'bamako' : 'espana';
      const safeCurrency: CurrencyCode =
        payload.currency === 'FCFA' ? 'FCFA' : 'EUR';
      const safeIsland: CanaryIsland = VALID_CANARY_ISLANDS.has(activeIsland)
        ? activeIsland
        : 'Gran Canaria';
      const safeMunicipality = getCanaryIslandConfig(safeIsland)
        .defaultMunicipality.trim()
        .slice(0, 60);
      const safeVehicleType: VehicleType = VALID_VEHICLE_TYPES.has(
        payload.vehicleType
      )
        ? payload.vehicleType
        : 'taxi';
      const safePaymentMethod: PaymentMethod = VALID_PAYMENT_METHODS.has(
        payload.paymentMethod
      )
        ? payload.paymentMethod
        : 'especes';

      const rawPrice = Number.isFinite(payload.price) ? payload.price : 2.5;
      const normalizedPrice =
        safeCurrency === 'EUR'
          ? Math.min(500, Math.max(1, Math.round(rawPrice * 100) / 100))
          : Math.min(500000, Math.max(500, Math.round(rawPrice)));

      const safePickupLat =
        Number.isFinite(payload.pickup.lat) &&
        payload.pickup.lat >= -90 &&
        payload.pickup.lat <= 90
          ? payload.pickup.lat
          : config.mapCenter.lat;
      const safePickupLng =
        Number.isFinite(payload.pickup.lng) &&
        payload.pickup.lng >= -180 &&
        payload.pickup.lng <= 180
          ? payload.pickup.lng
          : config.mapCenter.lng;
      const safeDropoffLat =
        Number.isFinite(payload.dropoff.lat) &&
        payload.dropoff.lat >= -90 &&
        payload.dropoff.lat <= 90
          ? payload.dropoff.lat
          : config.mapCenter.lat;
      const safeDropoffLng =
        Number.isFinite(payload.dropoff.lng) &&
        payload.dropoff.lng >= -180 &&
        payload.dropoff.lng <= 180
          ? payload.dropoff.lng
          : config.mapCenter.lng;

      const safeCity: Ride['city'] =
        payload.dropoff.city === 'bamako' ||
        payload.dropoff.city === 'las_palmas' ||
        payload.dropoff.city === 'gps'
          ? payload.dropoff.city
          : safeMode === 'espana'
            ? 'las_palmas'
            : 'bamako';

      const safeDistanceKm = Number.isFinite(payload.distanceKm)
        ? Math.min(500, Math.max(0.5, payload.distanceKm))
        : 1;
      const safeDurationMin = Number.isFinite(payload.durationMin)
        ? Math.min(600, Math.max(1, Math.round(payload.durationMin)))
        : 5;

      const rideBase: Omit<Ride, 'id' | 'createdAt' | 'updatedAt'> = {
        mode: safeMode,
        currency: safeCurrency,
        passengerId: effectiveUid,
        passengerName:
          String(profile.displayName || 'Pasajero')
            .trim()
            .slice(0, 80) || 'Pasajero',
        pickupLabel:
          String(payload.pickup.label || config.fallbackPickup.label)
            .trim()
            .slice(0, 120) || 'Recogida',
        pickupLat: safePickupLat,
        pickupLng: safePickupLng,
        dropoffLabel:
          String(payload.dropoff.label || 'Destino')
            .trim()
            .slice(0, 120) || 'Destino',
        dropoffLat: safeDropoffLat,
        dropoffLng: safeDropoffLng,
        city: safeCity,
        ...(safeMode === 'espana'
          ? {
              island: safeIsland,
              municipality: safeMunicipality,
            }
          : {}),
        vehicleType: safeVehicleType,
        distanceKm: safeDistanceKm,
        durationMin: safeDurationMin,
        priceFcfa: normalizedPrice,
        estimatedPrice: normalizedPrice,
        finalPrice: normalizedPrice,
        commissionAmount: Math.round(normalizedPrice * 0.1 * 100) / 100,
        paymentMethod: safePaymentMethod,
        paymentStatus:
          safePaymentMethod === 'orange_money' ? 'pago_en_attente' : 'pending',
        paymentRef: '',
        status: 'searching',
        shareToken: '',
        shareEnabled: false,
        driverId: '',
        driverName: '',
        driverPhone: '',
        driverPaymentPhone: '',
        driverPhoto: '',
        driverPlate: '',
        driverModel: '',
        driverColor: '',
        driverVehiclePhoto: '',
        driverCompany: '',
        driverExperienceYears: 0,
        driverCompletedRides: 0,
        driverVerified: false,
        driverRating: 0,
        driverLat: 0,
        driverLng: 0,
        sosTriggered: false,
        driverStartRequested: false,
        passengerStartConfirmed: false,
        driverFinishRequested: false,
        passengerFinishConfirmed: false,
      };

      const rideDocRef = doc(collection(db, 'rides'));
      const writeRide = async () =>
        setDoc(rideDocRef, {
          ...rideBase,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

      try {
        try {
          await writeRide();
        } catch (firstErr) {
          const code = (firstErr as { code?: string })?.code ?? '';
          if (code === 'permission-denied' && auth.currentUser) {
            await auth.currentUser.getIdToken(true).catch(() => undefined);
            await writeRide();
          } else {
            throw firstErr;
          }
        }
        if (safePaymentMethod === 'orange_money') {
          const paymentDocRef = doc(db, 'payments', rideDocRef.id);
          await setDoc(paymentDocRef, {
            rideId: rideDocRef.id,
            passengerId: effectiveUid,
            driverId: '',
            amount: normalizedPrice,
            currency: safeCurrency,
            method: 'orange_money',
            status: 'en_attente',
            externalRef: '',
            checkoutUrl: '',
            provider: 'paydunya',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((payErr) => {
            console.warn('Could not create initial payment record:', payErr);
          });
        }
        setActiveReceiptId(null);
        setReceiptRideSnapshot(null);
        persistTrackedPassengerRideId(rideDocRef.id);
        setTrackedPassengerRide({
          id: rideDocRef.id,
          ...rideBase,
          createdAt: null,
          updatedAt: null,
        });
      } catch (err) {
        const tokenClaims = await auth.currentUser
          ?.getIdTokenResult()
          .then((res) => ({
            emailVerifiedClaim: res.claims?.email_verified,
            signInProvider: res.signInProvider,
          }))
          .catch(() => null);
        const diagPayload = {
          rideId: rideDocRef.id,
          errCode: (err as { code?: string })?.code ?? 'unknown',
          tokenClaims,
          keysCount: Object.keys(rideBase).length + 2,
          mode: rideBase.mode,
          currency: rideBase.currency,
          city: rideBase.city,
          island: rideBase.island,
          municipalityLen: rideBase.municipality?.length ?? -1,
          passengerNameLen: rideBase.passengerName.length,
          pickupLabelLen: rideBase.pickupLabel.length,
          dropoffLabelLen: rideBase.dropoffLabel.length,
          pickupLat: rideBase.pickupLat,
          pickupLng: rideBase.pickupLng,
          dropoffLat: rideBase.dropoffLat,
          dropoffLng: rideBase.dropoffLng,
          vehicleType: rideBase.vehicleType,
          paymentMethod: rideBase.paymentMethod,
          priceFcfa: rideBase.priceFcfa,
          estimatedPrice: rideBase.estimatedPrice,
          finalPrice: rideBase.finalPrice,
          commissionAmount: rideBase.commissionAmount,
          distanceKm: rideBase.distanceKm,
          durationMin: rideBase.durationMin,
          uidMatch: rideBase.passengerId === auth.currentUser?.uid,
        };
        console.warn('Ride create failed diagnostic:', diagPayload);
        const baseMsg = err instanceof Error ? err.message : String(err);
        handleFirestoreError(
          new Error(`${baseMsg} [diag:${JSON.stringify(diagPayload)}]`),
          OperationType.CREATE,
          'rides'
        );
      }
    },
    [
      uid,
      profile,
      activePassengerRide,
      appMode,
      activeIsland,
      config.fallbackPickup.label,
      config.mapCenter.lat,
      config.mapCenter.lng,
      persistTrackedPassengerRideId,
    ]
  );

  const handleToggleOnline = useCallback(
    async (nextOnline: boolean) => {
      if (!uid || !profile) return;
      if (appMode !== 'espana' && !profile.driverVerified) return;
      try {
        await updateDoc(doc(db, 'users', uid), {
          isOnline: nextOnline,
          availabilityStatus: nextOnline ? 'libre' : 'offline',
          ...(appMode === 'espana' ? { driverVerified: true } : {}),
          ...(appMode === 'espana' && !profile.island ? { island: activeIsland } : {}),
          lastLat: gps.lat,
          lastLng: gps.lng,
          updatedAt: serverTimestamp(),
        });
        const driverRef = doc(db, 'drivers', uid);
        await updateDoc(driverRef, {
          isOnline: nextOnline,
          availabilityStatus: nextOnline ? 'libre' : 'offline',
          lastLat: gps.lat,
          lastLng: gps.lng,
          updatedAt: serverTimestamp(),
        }).catch(async () => {
          await setDoc(driverRef, {
            uid,
            displayName: (profile.displayName || 'Chauffeur').slice(0, 80),
            photoUrl: (profile.photoUrl || DEFAULT_DRIVER_AVATAR).slice(0, 90000),
            vehicleType: profile.vehicleType,
            vehicleModel: (profile.vehicleModel || '').slice(0, 60),
            vehicleColor: (profile.vehicleColor || '').slice(0, 30),
            vehiclePlate: (profile.vehiclePlate || '').slice(0, 24),
            vehiclePhotoUrl: (profile.vehiclePhotoUrl || '').slice(0, 90000),
            driverVerified: Boolean(profile.driverVerified),
            isOnline: nextOnline,
            availabilityStatus: nextOnline ? 'libre' : 'offline',
            rating: Math.min(5, Math.max(1, Number(profile.rating) || 4.9)),
            completedRides: Math.max(0, Number(profile.completedRides) || 0),
            lastLat: gps.lat,
            lastLng: gps.lng,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, profile, appMode, activeIsland, gps.lat, gps.lng]
  );

  const handleQuickVehicleUpdate = useCallback(
    async (vehicleType: VehicleType, plate: string) => {
      if (!uid) return;
      const vOpt = getVehicleOption(vehicleType, appMode);
      try {
        await updateDoc(doc(db, 'users', uid), {
          vehicleType,
          vehiclePlate: plate.slice(0, 24),
          vehicleModel: vOpt.defaultModel,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, appMode]
  );

  const syncTrackIfShared = useCallback(
    async (
      ride: Ride,
      overrides: Parameters<typeof buildPublicTrackPayload>[2]
    ) => {
      if (!ride.shareEnabled || !ride.shareToken) return;
      try {
        await setDoc(
          doc(db, 'tracks', ride.shareToken),
          buildPublicTrackPayload(ride, ride.shareToken, overrides)
        );
      } catch {
        // Non-blocking mirror sync
      }
    },
    []
  );

  const handleEnableShare = useCallback(
    async (ride: Ride): Promise<string> => {
      const token = ride.shareToken || generateShareToken(6);
      try {
        if (!ride.shareEnabled || ride.shareToken !== token) {
          await updateDoc(doc(db, 'rides', ride.id), {
            shareToken: token,
            shareEnabled: true,
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(
          doc(db, 'tracks', token),
          buildPublicTrackPayload(ride, token, { shareEnabled: true })
        );
      } catch (err) {
        console.error('Share ride error:', err);
        setBackendError(config.t.backendErrorBanner);
        handleFirestoreError(err, OperationType.UPDATE, `rides/${ride.id}`);
      }
      return token;
    },
    [config.t.backendErrorBanner]
  );

  const handleAcceptRide = useCallback(
    async (ride: Ride): Promise<boolean> => {
      const effectiveUid = auth.currentUser?.uid ?? uid;
      if (!effectiveUid || !profile) return false;
      const rideRef = doc(db, 'rides', ride.id);
      const rawPhone =
        typeof privateInfo?.phone === 'string' ? privateInfo.phone : '';
      const rawCode =
        typeof privateInfo?.countryCode === 'string' ? privateInfo.countryCode : '';
      const formattedPhone = rawPhone
        ? `${rawCode}${rawPhone.replace(/\s+/g, '')}`.slice(0, 24)
        : '';
      const rawPaymentPhone =
        typeof privateInfo?.paymentPhone === 'string'
          ? privateInfo.paymentPhone.trim()
          : '';
      const formattedPaymentPhone = rawPaymentPhone
        ? (rawPaymentPhone.startsWith('+')
            ? rawPaymentPhone
            : `${rawCode}${rawPaymentPhone.replace(/\s+/g, '')}`
          ).slice(0, 24)
        : formattedPhone;
      const driverName =
        (typeof profile.displayName === 'string' ? profile.displayName : '')
          .trim()
          .slice(0, 80) || config.t.roleDriver;
      const driverPhoto = (
        typeof profile.photoUrl === 'string' && profile.photoUrl
          ? profile.photoUrl
          : DEFAULT_DRIVER_AVATAR
      ).slice(0, 90000);
      const driverPlate = (
        typeof profile.vehiclePlate === 'string' && profile.vehiclePlate
          ? profile.vehiclePlate
          : config.defaultPlatePlaceholder
      ).slice(0, 24);
      const driverModel = (
        typeof profile.vehicleModel === 'string' && profile.vehicleModel
          ? profile.vehicleModel
          : getVehicleOption(profile.vehicleType, appMode).defaultModel
      ).slice(0, 60);
      const driverColor = (
        typeof profile.vehicleColor === 'string' ? profile.vehicleColor : ''
      ).slice(0, 30);
      const driverVehiclePhoto = (
        typeof profile.vehiclePhotoUrl === 'string' ? profile.vehiclePhotoUrl : ''
      ).slice(0, 90000);
      const driverCompany = (
        typeof profile.company === 'string' && profile.company
          ? profile.company
          : t.companyPlaceholder
      ).slice(0, 60);
      const rawExp = Number(profile.experienceYears);
      const driverExperienceYears = Number.isFinite(rawExp)
        ? Math.min(60, Math.max(0, rawExp))
        : 3;
      const rawCompleted = Number(profile.completedRides);
      const driverCompletedRides = Number.isFinite(rawCompleted)
        ? Math.min(100000, Math.max(0, rawCompleted))
        : 0;
      const driverVerified = Boolean(profile.driverVerified);
      const rawRating = Number(profile.rating);
      const driverRating = Number.isFinite(rawRating)
        ? Math.min(5, Math.max(0, rawRating || 4.9))
        : 4.9;
      const safeLat =
        Number.isFinite(gps.lat) && gps.lat >= -90 && gps.lat <= 90
          ? gps.lat
          : config.mapCenter.lat;
      const safeLng =
        Number.isFinite(gps.lng) && gps.lng >= -180 && gps.lng <= 180
          ? gps.lng
          : config.mapCenter.lng;

      if (activeDriverRide) {
        return false;
      }
      if (ride.status !== 'searching' || (ride.driverId ?? '') !== '') {
        return false;
      }

      try {
        const claimed = await runTransaction(db, async (tx) => {
          const snap = await tx.get(rideRef);
          if (!snap.exists()) return false;
          const latest = snap.data() as Partial<Ride>;
          if (latest.status !== 'searching' || (latest.driverId ?? '') !== '') {
            return false;
          }
          tx.update(rideRef, {
            status: 'accepted',
            driverId: effectiveUid,
            driverName,
            driverPhone: formattedPhone,
            driverPaymentPhone: formattedPaymentPhone,
            driverPhoto,
            driverPlate,
            driverModel,
            driverColor,
            driverVehiclePhoto,
            driverCompany,
            driverExperienceYears,
            driverCompletedRides,
            driverVerified,
            driverRating,
            driverLat: safeLat,
            driverLng: safeLng,
            updatedAt: serverTimestamp(),
          });
          return true;
        });

        if (!claimed) {
          return false;
        }

        await updateDoc(doc(db, 'users', effectiveUid), {
          availabilityStatus: 'ocupado',
          lastLat: safeLat,
          lastLng: safeLng,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        await updateDoc(doc(db, 'drivers', effectiveUid), {
          availabilityStatus: 'ocupado',
          lastLat: safeLat,
          lastLng: safeLng,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);

        if (ride.paymentMethod === 'orange_money') {
          await updateDoc(doc(db, 'payments', ride.id), {
            driverId: effectiveUid,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }

        persistTrackedDriverRideId(ride.id);
        const freshSnap = await getDocFromServer(rideRef).catch(() =>
          getDoc(rideRef)
        );
        if (freshSnap.exists()) {
          const freshRide = {
            id: freshSnap.id,
            ...(freshSnap.data() as Omit<Ride, 'id'>),
          };
          setTrackedDriverRide(freshRide);
          await syncTrackIfShared(freshRide, {
            status: 'accepted',
            driverId: effectiveUid,
            driverName,
            driverPhoto,
            driverRating,
            driverPlate,
            driverModel,
            driverColor,
            driverVehiclePhoto,
            driverLat: safeLat,
            driverLng: safeLng,
          });
        }
        return true;
      } catch (err) {
        try {
          const latestSnap = await getDocFromServer(rideRef).catch(() =>
            getDoc(rideRef)
          );
          const latestData = latestSnap.data() as Partial<Ride> | undefined;
          if (
            !latestSnap.exists() ||
            latestData?.status !== 'searching' ||
            (latestData?.driverId ?? '') !== ''
          ) {
            return false;
          }
        } catch {
          // Fall through to standard error handling
        }
        handleFirestoreError(err, OperationType.UPDATE, `rides/${ride.id}`);
      }
    },
    [
      uid,
      profile,
      privateInfo,
      activeDriverRide,
      gps.lat,
      gps.lng,
      config.mapCenter.lat,
      config.mapCenter.lng,
      config.defaultPlatePlaceholder,
      config.t.roleDriver,
      appMode,
      t.companyPlaceholder,
      syncTrackIfShared,
      persistTrackedDriverRideId,
    ]
  );

  const handleAdvanceRideStatus = useCallback(
    async (ride: Ride, nextStatus: 'arriving' | 'in_progress' | 'completed') => {
      const rideRef = doc(db, 'rides', ride.id);
      const safeLat =
        Number.isFinite(gps.lat) && gps.lat >= -90 && gps.lat <= 90
          ? gps.lat
          : config.mapCenter.lat;
      const safeLng =
        Number.isFinite(gps.lng) && gps.lng >= -180 && gps.lng <= 180
          ? gps.lng
          : config.mapCenter.lng;
      try {
        await updateDoc(rideRef, {
          status: nextStatus,
          driverLat: safeLat,
          driverLng: safeLng,
          updatedAt: serverTimestamp(),
        });
        await syncTrackIfShared(ride, {
          status: nextStatus,
          shareEnabled: nextStatus !== 'completed',
          driverLat: safeLat,
          driverLng: safeLng,
        });
      } catch (err) {
        try {
          const latestSnap = await getDocFromServer(rideRef).catch(() =>
            getDoc(rideRef)
          );
          const latestStatus = latestSnap.data()?.status;
          if (
            !latestSnap.exists() ||
            latestStatus === nextStatus ||
            latestStatus === 'cancelled' ||
            latestStatus === 'completed'
          ) {
            return;
          }
        } catch {
          // Fall through
        }
        handleFirestoreError(err, OperationType.UPDATE, `rides/${ride.id}`);
      }
    },
    [gps.lat, gps.lng, config.mapCenter.lat, config.mapCenter.lng, syncTrackIfShared]
  );

  const handleRequestStartRide = useCallback(
    async (ride: Ride) => {
      const rideRef = doc(db, 'rides', ride.id);
      const safeLat =
        Number.isFinite(gps.lat) && gps.lat >= -90 && gps.lat <= 90
          ? gps.lat
          : config.mapCenter.lat;
      const safeLng =
        Number.isFinite(gps.lng) && gps.lng >= -180 && gps.lng <= 180
          ? gps.lng
          : config.mapCenter.lng;
      try {
        await updateDoc(rideRef, {
          status: 'arriving',
          driverStartRequested: true,
          driverLat: safeLat,
          driverLng: safeLng,
          updatedAt: serverTimestamp(),
        });
        await syncTrackIfShared(ride, {
          status: 'arriving',
          driverLat: safeLat,
          driverLng: safeLng,
        });
      } catch (err) {
        try {
          const latestSnap = await getDocFromServer(rideRef).catch(() =>
            getDoc(rideRef)
          );
          const latest = latestSnap.data() as Partial<Ride> | undefined;
          if (
            !latestSnap.exists() ||
            latest?.driverStartRequested === true ||
            latest?.status === 'in_progress' ||
            latest?.status === 'completed' ||
            latest?.status === 'cancelled'
          ) {
            return;
          }
        } catch {
          // Fall through
        }
        handleFirestoreError(err, OperationType.UPDATE, `rides/${ride.id}`);
      }
    },
    [gps.lat, gps.lng, config.mapCenter.lat, config.mapCenter.lng, syncTrackIfShared]
  );

  const handleConfirmStartRide = useCallback(
    async (ride: Ride) => {
      const rideRef = doc(db, 'rides', ride.id);
      try {
        await updateDoc(rideRef, {
          status: 'in_progress',
          passengerStartConfirmed: true,
          updatedAt: serverTimestamp(),
        });
        setTrackedPassengerRide((prev) =>
          prev && prev.id === ride.id
            ? { ...prev, status: 'in_progress', passengerStartConfirmed: true }
            : prev
        );
        await syncTrackIfShared(ride, {
          status: 'in_progress',
        });
      } catch (err) {
        try {
          const latestSnap = await getDocFromServer(rideRef).catch(() =>
            getDoc(rideRef)
          );
          const latest = latestSnap.data() as Partial<Ride> | undefined;
          if (
            !latestSnap.exists() ||
            latest?.passengerStartConfirmed === true ||
            latest?.status === 'in_progress' ||
            latest?.status === 'completed' ||
            latest?.status === 'cancelled'
          ) {
            if (latestSnap.exists() && latest) {
              setTrackedPassengerRide({
                ...ride,
                ...(latest as Omit<Ride, 'id'>),
              });
            }
            return;
          }
        } catch {
          // Fall through
        }
        handleFirestoreError(err, OperationType.UPDATE, `rides/${ride.id}`);
      }
    },
    [syncTrackIfShared]
  );

  const handleRequestFinishRide = useCallback(
    async (ride: Ride, finalFareOverride?: number) => {
      const rideRef = doc(db, 'rides', ride.id);
      const safeLat =
        Number.isFinite(gps.lat) && gps.lat >= -90 && gps.lat <= 90
          ? gps.lat
          : config.mapCenter.lat;
      const safeLng =
        Number.isFinite(gps.lng) && gps.lng >= -180 && gps.lng <= 180
          ? gps.lng
          : config.mapCenter.lng;

      const rawPrice =
        typeof finalFareOverride === 'number' && Number.isFinite(finalFareOverride)
          ? finalFareOverride
          : ride.finalPrice ?? ride.priceFcfa;
      const isEur = (ride.currency ?? config.currency) === 'EUR';
      const normalizedFinal = isEur
        ? Math.min(500, Math.max(1, Math.round(rawPrice * 100) / 100))
        : Math.min(500000, Math.max(50, Math.round(rawPrice)));
      const commissionAmount = Math.round(normalizedFinal * 0.1 * 100) / 100;

      try {
        await updateDoc(rideRef, {
          driverFinishRequested: true,
          driverLat: safeLat,
          driverLng: safeLng,
          finalPrice: normalizedFinal,
          priceFcfa: normalizedFinal,
          commissionAmount,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        try {
          const latestSnap = await getDocFromServer(rideRef).catch(() =>
            getDoc(rideRef)
          );
          const latest = latestSnap.data() as Partial<Ride> | undefined;
          if (
            !latestSnap.exists() ||
            latest?.driverFinishRequested === true ||
            latest?.status === 'completed' ||
            latest?.status === 'cancelled'
          ) {
            return;
          }
        } catch {
          // Fall through
        }
        handleFirestoreError(err, OperationType.UPDATE, `rides/${ride.id}`);
      }
    },
    [gps.lat, gps.lng, config.mapCenter.lat, config.mapCenter.lng, config.currency]
  );

  const handleConfirmFinishRide = useCallback(
    async (ride: Ride) => {
      const rideRef = doc(db, 'rides', ride.id);
      try {
        await updateDoc(rideRef, {
          status: 'completed',
          passengerFinishConfirmed: true,
          updatedAt: serverTimestamp(),
        });
        setDismissedReceiptIds((ids) => ids.filter((id) => id !== ride.id));
        const completedRide: Ride = {
          ...ride,
          status: 'completed',
          passengerFinishConfirmed: true,
        };
        setTrackedPassengerRide((prev) =>
          prev && prev.id === ride.id ? completedRide : prev
        );
        setActiveReceiptId(ride.id);
        setReceiptRideSnapshot(completedRide);
        await syncTrackIfShared(ride, {
          status: 'completed',
          shareEnabled: false,
        });
      } catch (err) {
        try {
          const latestSnap = await getDoc(rideRef);
          const latest = latestSnap.data() as Partial<Ride> | undefined;
          if (
            !latestSnap.exists() ||
            latest?.status === 'completed' ||
            latest?.status === 'cancelled'
          ) {
            if (latest?.status === 'completed') {
              setDismissedReceiptIds((ids) => ids.filter((id) => id !== ride.id));
              const completedRide: Ride = {
                ...ride,
                ...(latest as Omit<Ride, 'id'>),
              };
              setTrackedPassengerRide((prev) =>
                prev && prev.id === ride.id ? completedRide : prev
              );
              setActiveReceiptId(ride.id);
              setReceiptRideSnapshot(completedRide);
            }
            return;
          }
        } catch {
          // Fall through
        }
        handleFirestoreError(err, OperationType.UPDATE, `rides/${ride.id}`);
      }
    },
    [syncTrackIfShared]
  );

  const handleSubmitRideReview = useCallback(
    async (rideId: string, rating: number, comment: string) => {
      const normalizedRating = Math.min(5, Math.max(1, Math.round(rating)));
      const normalizedComment = comment.trim().slice(0, 400);
      const rideRef = doc(db, 'rides', rideId);
      try {
        await updateDoc(rideRef, {
          reviewRating: normalizedRating,
          reviewComment: normalizedComment,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setReceiptRideSnapshot((prev) =>
          prev && prev.id === rideId
            ? {
                ...prev,
                reviewRating: normalizedRating,
                reviewComment: normalizedComment,
              }
            : prev
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    },
    []
  );

  const handleUpdateDriverLocation = useCallback(
    async (rideId: string, lat: number, lng: number) => {
      try {
        await updateDoc(doc(db, 'rides', rideId), {
          driverLat: lat,
          driverLng: lng,
          updatedAt: serverTimestamp(),
        });
        if (activeDriverRide && activeDriverRide.id === rideId) {
          await syncTrackIfShared(activeDriverRide, {
            driverLat: lat,
            driverLng: lng,
          });
        }
      } catch {
        // Silent ignore for throttled GPS tick races
      }
    },
    [activeDriverRide, syncTrackIfShared]
  );

  const handleUpdateDriverProfileLocation = useCallback(
    async (lat: number, lng: number) => {
      const effectiveUid = auth.currentUser?.uid ?? uid;
      if (!effectiveUid || profile?.role !== 'driver') return;
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return;
      }
      try {
        await updateDoc(doc(db, 'users', effectiveUid), {
          lastLat: lat,
          lastLng: lng,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'drivers', effectiveUid), {
          lastLat: lat,
          lastLng: lng,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      } catch {
        // Silent ignore for throttled GPS tick races
      }
    },
    [uid, profile?.role]
  );

  const handleCancelRide = useCallback(
    async (rideId: string) => {
      const rideRef = doc(db, 'rides', rideId);
      try {
        const snap = await getDoc(rideRef);
        if (!snap.exists()) {
          if (trackedPassengerRideId === rideId) {
            persistTrackedPassengerRideId(null);
            setTrackedPassengerRide(null);
          }
          if (trackedDriverRideId === rideId) {
            persistTrackedDriverRideId(null);
            setTrackedDriverRide(null);
          }
          return;
        }
        const currentStatus = snap.data()?.status;
        if (currentStatus === 'cancelled' || currentStatus === 'completed') {
          if (trackedPassengerRideId === rideId && currentStatus === 'cancelled') {
            persistTrackedPassengerRideId(null);
            setTrackedPassengerRide(null);
          }
          if (trackedDriverRideId === rideId) {
            persistTrackedDriverRideId(null);
            setTrackedDriverRide(null);
          }
          return;
        }
        try {
          await updateDoc(rideRef, {
            status: 'cancelled',
            updatedAt: serverTimestamp(),
          });
        } catch {
          try {
            await deleteDoc(rideRef);
          } catch {
            // Ride may already be cancelled/completed concurrently
          }
          if (trackedPassengerRideId === rideId) {
            persistTrackedPassengerRideId(null);
            setTrackedPassengerRide(null);
          }
          if (trackedDriverRideId === rideId) {
            persistTrackedDriverRideId(null);
            setTrackedDriverRide(null);
          }
          return;
        }
        if (trackedPassengerRideId === rideId) {
          persistTrackedPassengerRideId(null);
          setTrackedPassengerRide(null);
        }
        if (trackedDriverRideId === rideId) {
          persistTrackedDriverRideId(null);
          setTrackedDriverRide(null);
        }
        const rideData = {
          id: snap.id,
          ...(snap.data() as Omit<Ride, 'id'>),
        };
        await syncTrackIfShared(rideData, {
          status: 'cancelled',
          shareEnabled: false,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    },
    [
      syncTrackIfShared,
      trackedPassengerRideId,
      trackedDriverRideId,
      persistTrackedPassengerRideId,
      persistTrackedDriverRideId,
    ]
  );

  const handleConfirmPayment = useCallback(
    async (rideId: string, paymentRef: string) => {
      const targetRide =
        mergedPassengerRides.find((r) => r.id === rideId) ??
        (receiptRideSnapshot?.id === rideId ? receiptRideSnapshot : undefined);
      if (targetRide) {
        setActiveReceiptId(rideId);
        setReceiptRideSnapshot({
          ...targetRide,
          paymentStatus: 'paid',
          paymentRef: paymentRef.slice(0, 60),
        });
      }
      if (targetRide?.paymentStatus === 'paid') {
        return;
      }
      const rideRef = doc(db, 'rides', rideId);
      try {
        await updateDoc(rideRef, {
          paymentStatus: 'paid',
          paymentRef: paymentRef.slice(0, 60),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        try {
          const latestSnap = await getDoc(rideRef);
          const latestData = latestSnap.data();
          if (
            !latestSnap.exists() ||
            latestData?.paymentStatus === 'paid' ||
            latestData?.status === 'cancelled'
          ) {
            return;
          }
        } catch {
          // Fall through to standard error handling
        }
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    },
    [mergedPassengerRides, receiptRideSnapshot]
  );

  const handleStartOrangeMoneyPayment = useCallback(
    async (ride: Ride): Promise<PayDunyaCheckoutResult> => {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://app.bamada.ml';
      const idToken = auth.currentUser
        ? await auth.currentUser.getIdToken().catch(() => undefined)
        : undefined;
      const result = await createPayDunyaCheckoutSession(
        {
          rideId: ride.id,
          amountFcfa: Math.round(ride.finalPrice ?? ride.priceFcfa),
          description: `Course Bamada: ${ride.pickupLabel} → ${ride.dropoffLabel}`.slice(
            0,
            180
          ),
          customerName: (profile?.displayName || ride.passengerName || 'Client').slice(
            0,
            80
          ),
          customerPhone: privateInfo?.phone
            ? `${privateInfo.countryCode || '+223'}${privateInfo.phone}`.slice(0, 24)
            : undefined,
          returnUrl: `${origin}/?payment=return&ride=${encodeURIComponent(ride.id)}`,
          cancelUrl: `${origin}/?payment=cancel&ride=${encodeURIComponent(ride.id)}`,
        },
        idToken
      );

      if (result.status === 'ready') {
        const paymentDocRef = doc(db, 'payments', ride.id);
        await updateDoc(paymentDocRef, {
          externalRef: result.invoiceToken.slice(0, 128),
          checkoutUrl: result.checkoutUrl.slice(0, 500),
          updatedAt: serverTimestamp(),
        }).catch(async () => {
          // If the initial payment doc was missing, create it once in en_attente
          const effectiveUid = auth.currentUser?.uid ?? uid;
          if (!effectiveUid) return;
          await setDoc(paymentDocRef, {
            rideId: ride.id,
            passengerId: effectiveUid,
            driverId: ride.driverId || '',
            amount: Math.max(1, ride.finalPrice ?? ride.priceFcfa),
            currency: ride.currency ?? 'FCFA',
            method: 'orange_money',
            status: 'en_attente',
            externalRef: result.invoiceToken.slice(0, 128),
            checkoutUrl: result.checkoutUrl.slice(0, 500),
            provider: 'paydunya',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        });
      }

      return result;
    },
    [profile?.displayName, privateInfo?.phone, privateInfo?.countryCode, uid]
  );

  const handleToggleFavoriteDriver = useCallback(
    async (driver: FavoriteDriver, isCurrentlyFav: boolean) => {
      const effectiveUid = auth.currentUser?.uid ?? uid;
      if (!effectiveUid || !driver.driverId) return;
      const favRef = doc(db, 'users', effectiveUid, 'favoriteDrivers', driver.driverId);
      try {
        if (isCurrentlyFav) {
          await deleteDoc(favRef);
        } else {
          await setDoc(favRef, {
            driverId: driver.driverId,
            driverName: (driver.driverName || 'Chauffeur').slice(0, 80),
            driverPhoto: (driver.driverPhoto || '').slice(0, 90000),
            driverPlate: (driver.driverPlate || '').slice(0, 24),
            driverModel: (driver.driverModel || '').slice(0, 60),
            driverColor: (driver.driverColor || '').slice(0, 30),
            driverRating: Math.min(5, Math.max(0, Number(driver.driverRating) || 4.9)),
            driverPhone: (driver.driverPhone || '').slice(0, 24),
            lastRideId: (driver.lastRideId || '').slice(0, 128),
            tripsCount: Math.min(100000, Math.max(0, Math.round(Number(driver.tripsCount) || 1))),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isCurrentlyFav ? OperationType.DELETE : OperationType.CREATE,
          `users/${effectiveUid}/favoriteDrivers/${driver.driverId}`
        );
      }
    },
    [uid]
  );

  const handleTriggerSos = useCallback(async (rideId: string) => {
    try {
      await updateDoc(doc(db, 'rides', rideId), {
        sosTriggered: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
    }
  }, []);

  const handleSignOut = async () => {
    if (uid && profile?.isOnline) {
      try {
        await updateDoc(doc(db, 'users', uid), {
          isOnline: false,
          availabilityStatus: 'offline',
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'drivers', uid), {
          isOnline: false,
          availabilityStatus: 'offline',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      } catch {
        // Proceed with sign-out
      }
    }
    clearSessionUser();
    clearPendingEmailSignup();
    setPendingEmailDraft(null);
    persistTrackedPassengerRideId(null);
    persistTrackedDriverRideId(null);
    setTrackedPassengerRide(null);
    setTrackedDriverRide(null);
    setActiveReceiptId(null);
    setReceiptRideSnapshot(null);
    setStoredSession(null);
    setPendingSignupRole(null);
    setRoleConflict(null);
    setAuthError(null);
    setAuthNotice(null);
    setActiveTab('home');
    await signOut(auth);
  };

  // Required to change role: deletes current immutable role profile, clears localStorage session, and signs out
  const handleSwitchRoleSignOut = async () => {
    if (uid) {
      await Promise.allSettled([
        deleteDoc(doc(db, 'users', uid, 'private', 'driver_docs')),
        deleteDoc(doc(db, 'users', uid, 'private', 'info')),
        deleteDoc(doc(db, 'users', uid)),
      ]);
    }
    clearSessionUser();
    clearPendingEmailSignup();
    setPendingEmailDraft(null);
    persistTrackedPassengerRideId(null);
    persistTrackedDriverRideId(null);
    setTrackedPassengerRide(null);
    setTrackedDriverRide(null);
    setActiveReceiptId(null);
    setReceiptRideSnapshot(null);
    setStoredSession(null);
    setPendingSignupRole(null);
    setRoleConflict(null);
    setAuthError(null);
    setAuthNotice(null);
    setActiveTab('home');
    await signOut(auth);
  };

  const activeTrackToken = urlTrackToken || previewTrackToken;

  return (
    <div className="flex h-[100dvh] w-full items-center justify-center bg-neutral-950 md:p-5">
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden bg-white md:h-[min(896px,94dvh)] md:rounded-[36px] md:shadow-[0_28px_90px_rgba(0,0,0,0.65)] md:ring-1 md:ring-white/15">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <OfflineIndicator label={t.offlineBanner} />
        <LocationPermissionGate appMode={appMode} status={gpsStatus} permission={gpsPermission} onRequest={refreshPosition} />

        {backendError && (
          <div className="pt-safe absolute inset-x-3 top-2 z-[960] flex items-center justify-between gap-2 rounded-2xl bg-red-600 px-3.5 py-2.5 text-white shadow-2xl ring-2 ring-white/30">
            <div className="flex min-w-0 items-center gap-2">
              <AlertOctagon className="h-5 w-5 shrink-0" />
              <span className="truncate text-xs font-extrabold">{backendError}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Reintentar conexión backend');
                  setBackendError(null);
                  setAuthAttemptSeq((n) => n + 1);
                }}
                className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-red-700"
              >
                {t.retryBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cerrar aviso de error');
                  setBackendError(null);
                }}
                aria-label={t.close}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/20 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {legalOverlayTab ? (
          <LegalDocumentModal
            initialTab={legalOverlayTab}
            defaultLocale={appMode === 'espana' ? 'es' : 'fr'}
            onClose={() => {
              setLegalOverlayTab(null);
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.delete('legal');
                if (
                  url.hash === '#privacy' ||
                  url.hash === '#terms' ||
                  url.hash === '#deletion'
                ) {
                  url.hash = '';
                }
                window.history.replaceState({}, '', url.pathname + url.search + url.hash);
              }
            }}
          />
        ) : activeTrackToken ? (
          <PublicTrackView
            shareToken={activeTrackToken}
            onExitPreview={
              urlTrackToken ? undefined : () => setPreviewTrackToken(null)
            }
          />
        ) : resetOobCode ? (
          <ResetPasswordScreen
            config={config}
            oobCode={resetOobCode}
            onVerifyCode={handleVerifyResetCode}
            onConfirmPassword={handleConfirmNewPassword}
            onBackToLogin={handleExitResetScreen}
          />
        ) : !authReady ? (
          <div className="flex h-full flex-col items-center justify-center bg-neutral-950 text-white">
            <Loader2 className="h-10 w-10 animate-spin text-[#00A651]" />
            <p className="mt-4 text-lg font-bold">Bamada</p>
          </div>
        ) : !user ? (
          <AuthGate
            config={config}
            onSelectRoleSignIn={handleSelectRoleSignIn}
            onQuickTestSignIn={handleQuickTestSignIn}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
            onPasswordResetRequest={handlePasswordResetRequest}
            onPhoneRecoverySendOtp={handlePhoneRecoverySendOtp}
            onPhoneRecoveryVerifyOtp={handlePhoneRecoveryVerifyOtp}
            error={authError}
            notice={authNotice}
            onClearMessages={() => {
              setAuthError(null);
              setAuthNotice(null);
            }}
            offerRedirect={authOfferRedirect}
            onRedirectFallback={handleRedirectSignInFallback}
          />
        ) : userNeedsEmailVerification && !inActiveEmailSignupWizard ? (
          <EmailVerificationPending
            config={config}
            email={user.email || ''}
            phoneAlreadyVerified={phoneVerifiedUid === uid}
            onResend={handleResendVerificationEmail}
            onRefreshVerified={handleRefreshEmailVerification}
            onSignOut={handleSignOut}
          />
        ) : !profileChecked && !profile ? (
          <div className="flex h-full flex-col items-center justify-center bg-white text-neutral-950">
            <Loader2 className="h-10 w-10 animate-spin text-[#00A651]" />
            <p className="mt-4 text-lg font-bold">{t.preparingAccount}</p>
          </div>
        ) : roleConflict && profile ? (
          <RoleMismatchPrompt
            config={config}
            existingRole={roleConflict.existingRole}
            requestedRole={roleConflict.requestedRole}
            onContinueExisting={() => {
              logButtonAction('Continuar con rol actual');
              setRoleConflict(null);
            }}
            onResetAndRegisterNew={handleResetConflictToNewRole}
            onSignOut={handleSignOut}
          />
        ) : !profile && pendingSignupRole === 'passenger' ? (
          <PassengerRegistration
            config={config}
            initialName={pendingEmailDraft?.displayName || user.displayName || ''}
            initialPhoto={user.photoURL || ''}
            initialPhone={pendingEmailDraft?.phone || ''}
            initialCountryCode={pendingEmailDraft?.countryCode}
            skipPasswordField={isPasswordProviderUser(user)}
            userEmail={user.email || ''}
            isEmailVerified={user.emailVerified}
            getFirebaseIdToken={() => user.getIdToken()}
            onSendEmailVerification={handleResendVerificationEmail}
            onRefreshEmailVerified={handleRefreshEmailVerification}
            onComplete={handleCompletePassengerReg}
            onSwitchRoleSignOut={handleSwitchRoleSignOut}
          />
        ) : !profile && pendingSignupRole === 'driver' ? (
          <DriverRegistrationWizard
            config={config}
            initialName={pendingEmailDraft?.displayName || user.displayName || ''}
            initialPhoto={user.photoURL || ''}
            initialPhone={pendingEmailDraft?.phone || ''}
            initialCountryCode={pendingEmailDraft?.countryCode}
            skipPasswordField={isPasswordProviderUser(user)}
            userEmail={user.email || ''}
            isEmailVerified={user.emailVerified}
            getFirebaseIdToken={() => user.getIdToken()}
            onSendEmailVerification={handleResendVerificationEmail}
            onRefreshEmailVerified={handleRefreshEmailVerification}
            onSubmitDriverDocs={handleCompleteDriverReg}
            onSwitchRoleSignOut={handleSwitchRoleSignOut}
          />
        ) : !profile ? (
          <AuthGate
            config={config}
            onSelectRoleSignIn={handleSelectRoleSignIn}
            onQuickTestSignIn={handleQuickTestSignIn}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
            onPasswordResetRequest={handlePasswordResetRequest}
            onPhoneRecoverySendOtp={handlePhoneRecoverySendOtp}
            onPhoneRecoveryVerifyOtp={handlePhoneRecoveryVerifyOtp}
            error={authError}
            notice={authNotice}
            onClearMessages={() => {
              setAuthError(null);
              setAuthNotice(null);
            }}
            connectedEmail={user.email}
            offerRedirect={authOfferRedirect}
            onRedirectFallback={handleRedirectSignInFallback}
            onSwitchAccount={handleSignOut}
          />
        ) : appMode !== 'espana' && profile.role === 'driver' && !profile.driverVerified ? (
          <DriverVerificationPending
            config={config}
            driverName={profile.displayName}
            vehiclePlate={profile.vehiclePlate || config.defaultPlatePlaceholder}
            onAutoApproveTest={handleAutoApproveDriverTest}
            onSwitchRoleSignOut={handleSwitchRoleSignOut}
          />
        ) : (
          <>
            <main className="relative min-h-0 flex-1 overflow-hidden">
              {activeTab === 'trips' ? (
                <TripsView
                  config={config}
                  role={profile.role}
                  rideHistory={combinedHistory}
                  nearbyDrivers={nearbyDrivers}
                  userGps={gps}
                  favoriteDrivers={favoriteDrivers}
                  onToggleFavoriteDriver={handleToggleFavoriteDriver}
                  onMessageDriver={(driver) => {
                    setDirectDriverToMessage(driver);
                    setActiveTab('messages');
                  }}
                  onGoHome={() => setActiveTab('home')}
                  onOpenRideReceipt={(ride) => {
                    setDismissedReceiptIds((ids) => ids.filter((id) => id !== ride.id));
                    setActiveReceiptId(ride.id);
                    setReceiptRideSnapshot(ride);
                    setActiveTab('home');
                  }}
                />
              ) : activeTab === 'messages' ? (
                <MessagesView
                  config={config}
                  role={profile.role}
                  currentUid={profile.uid}
                  currentName={profile.displayName}
                  activeRide={
                    profile.role === 'passenger' ? activePassengerRide : activeDriverRide
                  }
                  rideHistory={combinedHistory}
                  nearbyDrivers={nearbyDrivers}
                  userGps={gps}
                  favoriteDrivers={favoriteDrivers}
                  initialDirectDriver={directDriverToMessage}
                  onClearInitialDirectDriver={() => setDirectDriverToMessage(null)}
                  onGoHome={() => setActiveTab('home')}
                />
              ) : activeTab === 'profile' ? (
                <ProfileView
                  config={config}
                  appMode={appMode}
                  onChangeAppMode={handleChangeAppMode}
                  activeIsland={activeIsland}
                  onChangeIsland={handleChangeIsland}
                  profile={profile}
                  privateInfo={privateInfo}
                  isAdmin={isAdmin}
                  rideHistory={combinedHistory}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  initialSection={settingsInitialSection}
                  onBack={() => setActiveTab('home')}
                  onOpenTripsTab={() => setActiveTab('trips')}
                  onSaveProfile={handleSaveProfile}
                  onSignOut={handleSignOut}
                  onSwitchRoleSignOut={handleSwitchRoleSignOut}
                  onOpenRideReceipt={(ride) => {
                    setDismissedReceiptIds((ids) => ids.filter((id) => id !== ride.id));
                    setActiveReceiptId(ride.id);
                    setReceiptRideSnapshot(ride);
                    setActiveTab('home');
                  }}
                />
              ) : profile.role === 'passenger' ? (
                <PassengerView
                  config={config}
                  activeIsland={activeIsland}
                  onChangeIsland={handleChangeIsland}
                  profile={profile}
                  privateInfo={privateInfo}
                  gps={gps}
                  gpsStatus={gpsStatus}
                  onRefreshGps={refreshPosition}
                  activeRide={activePassengerRide}
                  activePayment={
                    activePassengerRide
                      ? (payments.find((p) => p.rideId === activePassengerRide.id) ?? null)
                      : null
                  }
                  onStartOrangeMoneyPayment={handleStartOrangeMoneyPayment}
                  completedRideToPay={completedRideToPay}
                  lastCompletedRide={
                    modePassengerRides.find((r) => r.status === 'completed') ?? null
                  }
                  nearbyDrivers={nearbyDrivers}
                  onOpenSettings={(section = 'menu') => {
                    if (section === 'trips') {
                      setActiveTab('trips');
                      return;
                    }
                    setSettingsInitialSection(section);
                    setActiveTab('profile');
                  }}
                  onCreateRide={handleCreateRide}
                  onCancelRide={handleCancelRide}
                  onConfirmStartRide={handleConfirmStartRide}
                  onConfirmFinishRide={handleConfirmFinishRide}
                  onConfirmPayment={handleConfirmPayment}
                  onSubmitReview={handleSubmitRideReview}
                  onTriggerSos={handleTriggerSos}
                  onEnableShare={handleEnableShare}
                  onPreviewTrack={(tok) => setPreviewTrackToken(tok)}
                  onOpenReceipt={(ride) => {
                    setDismissedReceiptIds((ids) => ids.filter((id) => id !== ride.id));
                    setActiveReceiptId(ride.id);
                    setReceiptRideSnapshot(ride);
                  }}
                  onDismissReceipt={() => {
                    if (completedRideToPay) {
                      if (trackedPassengerRideId === completedRideToPay.id) {
                        persistTrackedPassengerRideId(null);
                        setTrackedPassengerRide(null);
                      }
                      setDismissedReceiptIds((ids) => {
                        const next = ids.includes(completedRideToPay.id)
                          ? ids
                          : [...ids, completedRideToPay.id].slice(-40);
                        try {
                          window.localStorage.setItem(
                            'bamakoride_dismissed_receipts',
                            JSON.stringify(next)
                          );
                        } catch {
                          // Ignore storage restriction
                        }
                        return next;
                      });
                    }
                    setActiveReceiptId(null);
                    setReceiptRideSnapshot(null);
                  }}
                />
              ) : (
                <DriverView
                  config={config}
                  activeIsland={activeIsland}
                  onChangeIsland={handleChangeIsland}
                  profile={profile}
                  gps={gps}
                  gpsStatus={gpsStatus}
                  onRefreshGps={refreshPosition}
                  incomingRides={modeIncomingRides}
                  activeRide={activeDriverRide}
                  completedRides={completedDriverRides}
                  payments={payments}
                  onOpenSettings={() => {
                    setSettingsInitialSection('menu');
                    setActiveTab('profile');
                  }}
                  onToggleOnline={handleToggleOnline}
                  onQuickVehicleUpdate={handleQuickVehicleUpdate}
                  onAcceptRide={handleAcceptRide}
                  onAdvanceRideStatus={handleAdvanceRideStatus}
                  onRequestStartRide={handleRequestStartRide}
                  onRequestFinishRide={handleRequestFinishRide}
                  onUpdateDriverLocation={handleUpdateDriverLocation}
                  onUpdateDriverProfileLocation={handleUpdateDriverProfileLocation}
                  onCancelRide={handleCancelRide}
                  onMarkCashPaid={(rideId) =>
                    handleConfirmPayment(
                      rideId,
                      `CASH-${rideId.slice(0, 5).toUpperCase()}`
                    )
                  }
                />
              )}
            </main>

            {!(
              activeTab === 'home' &&
              profile.role === 'passenger' &&
              Boolean(completedRideToPay)
            ) && (
              <nav
                aria-label="Navegación principal"
                className="pb-safe grid shrink-0 grid-cols-4 border-t border-neutral-200 bg-white pt-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Nav principal: Inicio');
                    setActiveTab('home');
                  }}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 transition-colors ${
                    activeTab === 'home'
                      ? 'text-[#00A651]'
                      : 'text-neutral-500 active:text-neutral-900'
                  }`}
                >
                  <Home className="h-5 w-5" />
                  <span
                    className={`text-[11px] ${
                      activeTab === 'home' ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    {t.navHome}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Nav principal: Viajes');
                    setActiveTab('trips');
                  }}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 transition-colors ${
                    activeTab === 'trips'
                      ? 'text-[#00A651]'
                      : 'text-neutral-500 active:text-neutral-900'
                  }`}
                >
                  <Clock className="h-5 w-5" />
                  <span
                    className={`text-[11px] ${
                      activeTab === 'trips' ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    {t.navTrips}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Nav principal: Mensajes');
                    setActiveTab('messages');
                  }}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 transition-colors ${
                    activeTab === 'messages'
                      ? 'text-[#00A651]'
                      : 'text-neutral-500 active:text-neutral-900'
                  }`}
                >
                  <MessageCircle className="h-5 w-5" />
                  <span
                    className={`text-[11px] ${
                      activeTab === 'messages' ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    {t.navMessages}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    logButtonAction('Nav principal: Perfil');
                    setSettingsInitialSection('menu');
                    setActiveTab('profile');
                  }}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 transition-colors ${
                    activeTab === 'profile'
                      ? 'text-[#00A651]'
                      : 'text-neutral-500 active:text-neutral-900'
                  }`}
                >
                  <UserIcon className="h-5 w-5" />
                  <span
                    className={`text-[11px] ${
                      activeTab === 'profile' ? 'font-bold' : 'font-semibold'
                    }`}
                  >
                    {t.navProfile}
                  </span>
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BamakoRideShell />
    </ErrorBoundary>
  );
}
