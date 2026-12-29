import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileCheck,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Upload,
  User,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CANARY_ISLANDS,
  getCanaryIslandConfig,
  type AppModeConfig,
} from '../config';
import { DEFAULT_DRIVER_AVATAR } from '../data/locations';
import type {
  CanaryIsland,
  CountryCode,
  PaymentMethod,
  UserMode,
  VehicleType,
} from '../types';
import { logButtonAction, unlockAudio } from '../utils/alerts';
import { compressImageFile, createTestPlaceholderImage, hashPassword } from '../utils/imageUpload';
import {
  validateAndCorrectEmail,
  validateAndCorrectPhone,
} from '../utils/validation';
import { formatMaliDisplay } from '../services/orangeSmsOtpService';
import { FieldFeedback } from './FieldFeedback';
import { LegalDocumentModal, type LegalDocTab } from './LegalDocumentModal';
import { MaliSmsVerifyScreen } from './MaliSmsVerifyScreen';
import { SignupVerificationScreen } from './SignupVerificationScreen';

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|BytedanceWebview|musical_ly|TikTok|Snapchat|LinkedInApp|; wv\)/i.test(
    navigator.userAgent || ''
  );
}

interface AuthGateProps {
  config: AppModeConfig;
  onSelectRoleSignIn: (role: UserMode) => Promise<void>;
  onQuickTestSignIn: (preset: 'passenger' | 'driver') => Promise<void>;
  onEmailSignIn?: (email: string, password: string) => Promise<void>;
  onEmailSignUp?: (data: {
    name: string;
    phone: string;
    countryCode: CountryCode;
    email: string;
    password: string;
    role: UserMode;
  }) => Promise<void>;
  onPasswordResetRequest?: (email: string) => Promise<void>;
  onPhoneRecoverySendOtp?: (fullPhoneE164: string) => Promise<void>;
  onPhoneRecoveryVerifyOtp?: (code: string) => Promise<void>;
  error: string | null;
  notice?: string | null;
  onClearMessages?: () => void;
  connectedEmail?: string | null;
  offerRedirect?: boolean;
  onRedirectFallback?: () => Promise<void>;
  onSwitchAccount?: () => Promise<void>;
}

export function BrandPinMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim =
    size === 'lg'
      ? 'h-[76px] w-[76px] rounded-[24px]'
      : size === 'sm'
        ? 'h-9 w-9 rounded-xl'
        : 'h-12 w-12 rounded-2xl';
  const svgDim = size === 'lg' ? 'h-10 w-10' : size === 'sm' ? 'h-5 w-5' : 'h-7 w-7';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-b from-[#20C95A] to-[#009947] text-white shadow-[0_12px_36px_rgba(0,166,81,0.45)] ${dim}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={svgDim}
        aria-hidden="true"
      >
        <path
          d="M12 2.5C7.86 2.5 4.5 5.86 4.5 10c0 5.25 7.5 11.5 7.5 11.5s7.5-6.25 7.5-11.5c0-4.14-3.36-7.5-7.5-7.5Z"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="10" r="2.6" fill="#FCD116" />
      </svg>
    </span>
  );
}

function MaliFlagIcon() {
  return (
    <svg
      viewBox="0 0 18 12"
      className="h-3 w-[18px] shrink-0 overflow-hidden rounded-[3px] shadow-sm"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="6" height="12" fill="#14B53A" />
      <rect x="6" y="0" width="6" height="12" fill="#FCD116" />
      <rect x="12" y="0" width="6" height="12" fill="#CE1126" />
    </svg>
  );
}

function GoogleMarkIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.27a12 12 0 0 0 0 10.78l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthGate({
  config,
  onSelectRoleSignIn,
  onQuickTestSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordResetRequest,
  onPhoneRecoverySendOtp,
  onPhoneRecoveryVerifyOtp,
  error,
  notice = null,
  onClearMessages,
  connectedEmail = null,
  offerRedirect = false,
  onRedirectFallback,
  onSwitchAccount,
}: AuthGateProps) {
  const { t, mode } = config;
  const isFr = mode !== 'espana';
  const [screen, setScreen] = useState<'welcome' | 'auth' | 'sms_mali'>(() =>
    error || notice || connectedEmail || offerRedirect ? 'auth' : 'welcome'
  );
  const [verifiedSmsPhone, setVerifiedSmsPhone] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<LegalDocTab | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signup');
  const [selectedRole, setSelectedRole] = useState<UserMode>('passenger');
  const [loadingTarget, setLoadingTarget] = useState<
    | 'passenger'
    | 'driver'
    | 'email_signin'
    | 'email_signup'
    | 'email_reset'
    | 'phone_otp_send'
    | 'phone_otp_verify'
    | 'test_passenger'
    | 'test_driver'
    | 'redirect'
    | null
  >(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [inAppBrowser] = useState(() => detectInAppBrowser());

  // Email/Password form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState<CountryCode>(
    mode === 'espana' ? '+34' : '+223'
  );
  const [phone, setPhone] = useState('');
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [touchedPhone, setTouchedPhone] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [recoveryMethod, setRecoveryMethod] = useState<'email' | 'phone'>('email');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');

  const emailCheck =
    touchedEmail || email.includes('@') || email.length >= 6
      ? validateAndCorrectEmail(email, isFr)
      : null;
  const phoneCheck =
    touchedPhone || phone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(phone, countryCode, isFr)
      : null;

  useEffect(() => {
    setCountryCode(mode === 'espana' ? '+34' : '+223');
  }, [mode]);

  useEffect(() => {
    if (error || notice || connectedEmail || offerRedirect) {
      setScreen('auth');
    }
  }, [error, notice, connectedEmail, offerRedirect]);

  const switchAuthMode = (next: 'signin' | 'signup' | 'forgot') => {
    setAuthMode(next);
    setLocalError(null);
    setResetSent(false);
    setOtpSent(false);
    setOtpCode('');
    setTouchedEmail(false);
    setTouchedPhone(false);
    onClearMessages?.();
  };

  const handleRoleClick = async (role: UserMode) => {
    logButtonAction(`Seleccionar rol: ${role}`);
    void unlockAudio();
    setLocalError(null);
    setLoadingTarget(role);
    try {
      await onSelectRoleSignIn(role);
    } finally {
      setLoadingTarget(null);
    }
  };

  const handleEmailSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEmailSignIn) return;
    setLocalError(null);
    setTouchedEmail(true);
    const emailRes = validateAndCorrectEmail(email, isFr);
    if (emailRes.suggestion && emailRes.needsCorrection) {
      setLocalError(emailRes.error || (isFr ? 'Vérifie ton adresse e-mail.' : 'Revisa tu correo electrónico.'));
      return;
    }
    if (!emailRes.valid) {
      setLocalError(emailRes.error || (isFr ? 'Entre une adresse email valide.' : 'Introduce un correo electrónico válido.'));
      return;
    }
    if (emailRes.normalized !== email) setEmail(emailRes.normalized);
    if (!password) {
      setLocalError(isFr ? 'Entre ton mot de passe.' : 'Introduce tu contraseña.');
      return;
    }
    void unlockAudio();
    setLoadingTarget('email_signin');
    try {
      await onEmailSignIn(emailRes.normalized, password);
    } finally {
      setLoadingTarget(null);
    }
  };

  const handleEmailSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEmailSignUp) return;
    setLocalError(null);
    setTouchedEmail(true);
    setTouchedPhone(true);
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setLocalError(isFr ? 'Entre ton nom complet.' : 'Introduce tu nombre completo.');
      return;
    }
    const phoneRes = validateAndCorrectPhone(phone, countryCode, isFr);
    if (!phoneRes.valid) {
      setLocalError(phoneRes.error || (isFr ? 'Numéro de téléphone invalide.' : 'Número de teléfono no válido.'));
      return;
    }
    if (phoneRes.normalized !== phone) setPhone(phoneRes.normalized);

    const emailRes = validateAndCorrectEmail(email, isFr);
    if (emailRes.suggestion && emailRes.needsCorrection) {
      setLocalError(emailRes.error || (isFr ? 'Vérifie ton adresse e-mail.' : 'Revisa tu correo electrónico.'));
      return;
    }
    if (!emailRes.valid) {
      setLocalError(emailRes.error || (isFr ? 'Entre une adresse email valide.' : 'Introduce un correo electrónico válido.'));
      return;
    }
    if (emailRes.normalized !== email) setEmail(emailRes.normalized);

    if (password.length < 6) {
      setLocalError(
        isFr
          ? 'Le mot de passe doit contenir au moins 6 caractères.'
          : 'La contraseña debe tener al menos 6 caracteres.'
      );
      return;
    }
    void unlockAudio();
    setLoadingTarget('email_signup');
    try {
      await onEmailSignUp({
        name: trimmedName,
        phone: phoneRes.normalized,
        countryCode,
        email: emailRes.normalized,
        password,
        role: selectedRole,
      });
    } finally {
      setLoadingTarget(null);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onPasswordResetRequest) return;
    setLocalError(null);
    setResetSent(false);
    setTouchedEmail(true);
    const emailRes = validateAndCorrectEmail(email, isFr);
    if (emailRes.suggestion && emailRes.needsCorrection) {
      setLocalError(emailRes.error || (isFr ? 'Vérifie ton adresse e-mail.' : 'Revisa tu correo electrónico.'));
      return;
    }
    if (!emailRes.valid) {
      setLocalError(emailRes.error || (isFr ? 'Entre ton adresse email.' : 'Introduce tu correo electrónico.'));
      return;
    }
    if (emailRes.normalized !== email) setEmail(emailRes.normalized);
    setLoadingTarget('email_reset');
    try {
      await onPasswordResetRequest(emailRes.normalized);
      setResetSent(true);
    } catch {
      // Error surfaced via parent error prop
    } finally {
      setLoadingTarget(null);
    }
  };

  const handlePhoneRecoverySend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onPhoneRecoverySendOtp) return;
    setLocalError(null);
    setTouchedPhone(true);
    const phoneRes = validateAndCorrectPhone(phone, countryCode, isFr);
    if (!phoneRes.valid) {
      setLocalError(
        phoneRes.error ||
          (isFr
            ? 'Numéro de téléphone invalide.'
            : 'Número de teléfono no válido.')
      );
      return;
    }
    if (phoneRes.normalized !== phone) setPhone(phoneRes.normalized);
    const digitsOnly = phoneRes.normalized.replace(/\D/g, '');
    const fullE164 = `${countryCode}${digitsOnly}`;
    setLoadingTarget('phone_otp_send');
    try {
      await onPhoneRecoverySendOtp(fullE164);
      setOtpSent(true);
    } catch {
      // Friendly error surfaced via parent error prop
    } finally {
      setLoadingTarget(null);
    }
  };

  const handlePhoneRecoveryVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onPhoneRecoveryVerifyOtp) return;
    setLocalError(null);
    const cleanCode = otpCode.replace(/\D/g, '').trim();
    if (cleanCode.length < 6) {
      setLocalError(
        isFr
          ? 'Veuillez saisir le code SMS à 6 chiffres.'
          : 'Introduce el código SMS de 6 dígitos.'
      );
      return;
    }
    setLoadingTarget('phone_otp_verify');
    try {
      await onPhoneRecoveryVerifyOtp(cleanCode);
    } catch {
      // Friendly error surfaced via parent error prop
    } finally {
      setLoadingTarget(null);
    }
  };

  const handleQuickTest = async (preset: 'passenger' | 'driver') => {
    logButtonAction(`Entrada test rápida: ${preset}`);
    void unlockAudio();
    setLoadingTarget(preset === 'passenger' ? 'test_passenger' : 'test_driver');
    try {
      await onQuickTestSignIn(preset);
    } finally {
      setLoadingTarget(null);
    }
  };

  const handleRedirectClick = async () => {
    if (!onRedirectFallback) return;
    logButtonAction('Entrar con redirección Google');
    void unlockAudio();
    setLoadingTarget('redirect');
    try {
      await onRedirectFallback();
    } finally {
      setLoadingTarget(null);
    }
  };

  const handleCopyCurrentLink = async () => {
    logButtonAction('Copiar enlace para abrir en navegador móvil');
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      setCopiedLink(false);
    }
  };

  // SCREEN 0: Orange SMS Mali (+223) server-side OTP verification
  if (screen === 'sms_mali') {
    return (
      <MaliSmsVerifyScreen
        defaultLocale={isFr ? 'fr' : 'es'}
        purpose={authMode === 'forgot' ? 'recovery' : authMode === 'signup' ? 'signup' : 'verify_phone'}
        initialPhone={countryCode === '+223' ? phone : ''}
        onBack={() => setScreen('auth')}
        onVerified={(phoneE164) => {
          setVerifiedSmsPhone(phoneE164);
          setCountryCode('+223');
          const localDigits = phoneE164.replace(/^\+223/, '');
          const spaced = localDigits.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
          if (spaced) {
            setPhone(spaced);
            setTouchedPhone(true);
          }
        }}
      />
    );
  }

  // SCREEN 1: Welcome / Inicio Hero (Bamako • Mali emerald & obsidian identity)
  if (screen === 'welcome') {
    const isSignupTab = authMode !== 'signin';
    return (
      <div
        className="relative flex h-full w-full flex-col justify-between overflow-y-auto bg-[#030A05] text-white"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 10%, rgba(20, 128, 62, 0.58) 0%, rgba(8, 52, 26, 0.65) 38%, rgba(3, 10, 5, 1) 82%)',
        }}
      >
        {/* Subtle Mali tricolor top accent strip */}
        <div
          aria-hidden="true"
          className="fixed inset-x-0 top-0 z-20 flex h-[3px] w-full opacity-90"
        >
          <span className="flex-1 bg-[#14B53A]" />
          <span className="flex-1 bg-[#FCD116]" />
          <span className="flex-1 bg-[#CE1126]" />
        </div>

        {/* Hero Identity Block */}
        <div className="pt-safe relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-4 pt-10 text-center">
          <BrandPinMark size="lg" />

          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3.5 py-1.5 backdrop-blur-sm">
            <MaliFlagIcon />
            <span className="text-[11px] font-extrabold tracking-[0.16em] text-white/95">
              BAMAKO • MALI
            </span>
          </div>

          <h1 className="mt-3 text-[40px] font-extrabold leading-none tracking-[0.04em] text-white">
            BAMADA
          </h1>

          <h2 className="mt-3 max-w-[290px] text-balance text-[26px] font-extrabold leading-[1.18] tracking-tight text-white">
            {isFr ? 'Bougez à Bamako' : 'Muévete en Bamako'}
          </h2>

          <p className="mt-3 max-w-[300px] text-[14px] font-medium leading-relaxed text-neutral-300">
            {isFr
              ? 'Taxis, moto-taxis Jakarta et chauffeurs vérifiés à Bamako.'
              : 'Taxis, mototaxis Jakarta y conductores verificados en Bamako.'}
            <br />
            {isFr ? 'Payez en ' : 'Paga en '}
            <span className="font-extrabold text-[#FCD116]">XOF</span>
            {isFr ? ' ou ' : ' o '}
            <span className="font-extrabold text-[#FF6600]">Orange Money</span>.
          </p>

          <p className="mt-2.5 text-[13px] font-bold tracking-wide text-[#34D399]">
            {isFr
              ? 'I ni ce • Bienvenue à Bamako'
              : 'I ni ce • Bienvenido a Bamako'}
          </p>
        </div>

        {/* Bottom Frosted Auth Card */}
        <div className="pb-safe relative z-10 px-4 pb-5">
          <div className="mx-auto max-w-md rounded-[28px] border border-white/12 bg-black/45 p-4 shadow-2xl backdrop-blur-xl">
            {/* Segmented Toggle */}
            <div className="grid grid-cols-2 gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1">
              <button
                type="button"
                onClick={() => switchAuthMode('signup')}
                className={`h-10 rounded-full text-xs font-extrabold transition-all ${
                  isSignupTab
                    ? 'bg-[#18B84A] text-white shadow-md shadow-[#18B84A]/30'
                    : 'text-neutral-300'
                }`}
              >
                {isFr ? 'Nouveau compte' : 'Cuenta nueva'}
              </button>
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Bienvenida: Déjà inscrit -> Email/Password');
                  void unlockAudio();
                  switchAuthMode('signin');
                  setScreen('auth');
                }}
                className={`h-10 rounded-full text-xs font-extrabold transition-all ${
                  !isSignupTab
                    ? 'bg-[#18B84A] text-white shadow-md shadow-[#18B84A]/30'
                    : 'text-neutral-300'
                }`}
              >
                {isFr ? 'Déjà inscrit' : 'Ya tengo cuenta'}
              </button>
            </div>

            {/* Primary Google Button */}
            <button
              type="button"
              disabled={loadingTarget !== null}
              onClick={() => void handleRoleClick(selectedRole)}
              className="mt-3.5 flex h-[50px] w-full items-center justify-center gap-2.5 rounded-full bg-white px-4 text-[15px] font-extrabold text-neutral-950 shadow-lg transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {loadingTarget === selectedRole ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#00A651]" />
              ) : (
                <GoogleMarkIcon />
              )}
              <span>
                {isFr ? 'Continuer avec Google' : 'Continuar con Google'}
              </span>
            </button>

            {/* Secondary Email Button */}
            <button
              type="button"
              disabled={loadingTarget !== null}
              onClick={() => {
                logButtonAction('Bienvenida: Continuar con Email');
                void unlockAudio();
                setScreen('auth');
              }}
              className="mt-2.5 flex h-[48px] w-full items-center justify-center gap-2.5 rounded-full border border-white/15 bg-black/80 px-4 text-[14px] font-extrabold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              <Mail className="h-4 w-4 text-neutral-200" />
              <span>
                {isFr ? 'Continuer avec Email' : 'Continuar con Email'}
              </span>
            </button>

            {/* Quick Test Passenger & Driver Row (dev only, hidden in published builds) */}
            {import.meta.env.DEV && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  disabled={loadingTarget !== null}
                  onClick={() => void handleQuickTest('passenger')}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/15 px-3 text-xs font-extrabold text-[#6EE7B7] transition-transform active:scale-[0.97] disabled:opacity-60"
                >
                  {loadingTarget === 'test_passenger' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <User className="h-3.5 w-3.5" />
                  )}
                  <span className="truncate">
                    {isFr ? 'Passager test' : 'Pasajero prueba'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={loadingTarget !== null}
                  onClick={() => void handleQuickTest('driver')}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#FCD116]/30 bg-[#FCD116]/12 px-3 text-xs font-extrabold text-[#FDE047] transition-transform active:scale-[0.97] disabled:opacity-60"
                >
                  {loadingTarget === 'test_driver' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Car className="h-3.5 w-3.5" />
                  )}
                  <span className="truncate">
                    {isFr ? 'Chauffeur test' : 'Conductor prueba'}
                  </span>
                </button>
              </div>
            )}

            <p className="mt-3 text-center text-[11px] font-medium leading-snug text-neutral-400">
              {isFr ? 'En continuant, vous acceptez nos ' : 'Al continuar, aceptas nuestros '}
              <button
                type="button"
                onClick={() => setLegalTab('terms')}
                className="font-bold text-neutral-200 underline underline-offset-2 hover:text-white"
              >
                {isFr ? 'Conditions' : 'Términos'}
              </button>
              {isFr ? ' et notre ' : ' y nuestra '}
              <button
                type="button"
                onClick={() => setLegalTab('privacy')}
                className="font-bold text-neutral-200 underline underline-offset-2 hover:text-white"
              >
                {isFr ? 'Politique de confidentialité' : 'Política de privacidad'}
              </button>
              .
            </p>
          </div>
        </div>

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

  // SCREEN 2: Sign-In / Role Choice (cohesive Bamako emerald & obsidian theme)
  return (
    <div
      className="pb-safe relative flex h-full w-full flex-col justify-between overflow-y-auto bg-[#030A05] px-5 pb-7 pt-[max(1.25rem,env(safe-area-inset-top))] text-white"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(20, 128, 62, 0.50) 0%, rgba(8, 52, 26, 0.55) 36%, rgba(3, 10, 5, 1) 80%)',
      }}
    >
      {/* Subtle Mali tricolor top accent strip */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-20 flex h-[3px] w-full opacity-90"
      >
        <span className="flex-1 bg-[#14B53A]" />
        <span className="flex-1 bg-[#FCD116]" />
        <span className="flex-1 bg-[#CE1126]" />
      </div>

      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              logButtonAction('Volver a bienvenida');
              setScreen('welcome');
            }}
            aria-label={t.backBtn}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white backdrop-blur-sm active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <BrandPinMark size="sm" />
            <span className="text-lg font-extrabold tracking-tight text-white">
              Bamada
            </span>
          </div>

          <span className="w-11" aria-hidden="true" />
        </div>

        <div className="mt-5 text-center">
          <h1 className="text-balance text-2xl font-extrabold tracking-tight text-white">
            {authMode === 'signin'
              ? isFr
                ? 'Connexion'
                : 'Iniciar sesión'
              : authMode === 'signup'
                ? isFr
                  ? 'Inscription'
                  : 'Crear cuenta'
                : isFr
                  ? 'Mot de passe oublié'
                  : 'Contraseña olvidada'}
          </h1>
          <p className="mt-1 text-sm font-medium text-neutral-300">
            {authMode === 'forgot'
              ? isFr
                ? 'Reçois un lien par email ou un code sur ton numéro.'
                : 'Recibe un enlace por email o un código en tu número.'
              : t.heroSubtitle}
          </p>
        </div>

        {/* Connexion / Inscription Switcher */}
        {authMode === 'signup' && (
          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-white/[0.05] p-1">
            <button
              type="button"
              onClick={() => switchAuthMode('signin')}
              className={`h-10 rounded-xl text-sm font-extrabold transition-all ${
                authMode === 'signin'
                  ? 'bg-[#18B84A] text-white shadow-md shadow-[#18B84A]/30'
                  : 'text-neutral-300'
              }`}
            >
              {isFr ? 'Connexion' : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={() => switchAuthMode('signup')}
              className={`h-10 rounded-xl text-sm font-extrabold transition-all ${
                authMode === 'signup'
                  ? 'bg-[#18B84A] text-white shadow-md shadow-[#18B84A]/30'
                  : 'text-neutral-300'
              }`}
            >
              {isFr ? 'Inscription' : 'Registro'}
            </button>
          </div>
        )}

        {/* Segmented Passager / Chauffeur role toggle */}
        {authMode !== 'forgot' && (
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-1.5">
            <button
              type="button"
              onClick={() => {
                logButtonAction('Toggle rol: pasajero');
                setSelectedRole('passenger');
              }}
              className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition-all ${
                selectedRole === 'passenger'
                  ? 'bg-emerald-500/20 text-[#6EE7B7] ring-1 ring-[#20C95A]/45'
                  : 'text-neutral-300'
              }`}
            >
              <User className="h-4 w-4" />
              <span>{t.rolePassenger}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                logButtonAction('Toggle rol: conductor');
                setSelectedRole('driver');
              }}
              className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition-all ${
                selectedRole === 'driver'
                  ? 'bg-[#FCD116]/15 text-[#FDE047] ring-1 ring-[#FCD116]/40'
                  : 'text-neutral-300'
              }`}
            >
              <Car className="h-4 w-4" />
              <span>{t.roleDriver}</span>
            </button>
          </div>
        )}

        {inAppBrowser && (
          <div className="mt-4 rounded-2xl border border-amber-400/35 bg-amber-500/15 p-3.5 text-amber-100">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <p className="text-xs font-semibold leading-relaxed sm:text-sm">
                {t.authInAppBrowser}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCurrentLink()}
              className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/50 px-3 text-xs font-extrabold text-white active:scale-[0.98]"
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-[#34D399]" />
                  <span>{t.authLinkCopiedMsg}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>{t.authCopyLinkBtn}</span>
                </>
              )}
            </button>
          </div>
        )}

        {(localError || error) && (
          <div className="mt-4 rounded-2xl border border-red-400/35 bg-red-500/15 p-3.5 text-red-100">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
              <p className="text-sm font-semibold leading-snug">{localError || error}</p>
            </div>
            {offerRedirect && onRedirectFallback && (
              <button
                type="button"
                disabled={loadingTarget !== null}
                onClick={() => void handleRedirectClick()}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-extrabold text-neutral-950 shadow-sm disabled:opacity-60 active:scale-[0.98]"
              >
                {loadingTarget === 'redirect' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>{t.authRedirectBtn}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {notice && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-3.5 text-[#6EE7B7]">
            <Check className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm font-semibold leading-snug">{notice}</p>
          </div>
        )}

        {verifiedSmsPhone && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-extrabold text-[#6EE7B7]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {isFr
                ? `Numéro Mali vérifié : ${formatMaliDisplay(verifiedSmsPhone)}`
                : `Número de Malí verificado: ${formatMaliDisplay(verifiedSmsPhone)}`}
            </span>
          </div>
        )}

        {connectedEmail && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5">
            <span className="truncate text-xs font-bold text-[#6EE7B7]">
              {t.authConnectedAsPrefix} {connectedEmail}
            </span>
            {onSwitchAccount && (
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cambiar cuenta Google');
                  void onSwitchAccount();
                }}
                className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-neutral-950"
              >
                {t.authSwitchAccountBtn}
              </button>
            )}
          </div>
        )}

        {/* Email / Password Forms */}
        {authMode === 'forgot' ? (
          <div className="mt-4 space-y-3 rounded-[28px] border border-white/12 bg-black/45 p-4 shadow-2xl backdrop-blur-xl">
            <p className="text-sm font-bold text-neutral-200">{recoveryMethod === 'email' ? (isFr ? 'Récupérer avec ton e-mail' : 'Recuperar con tu correo') : (isFr ? 'Vérifier avec ton numéro' : 'Verificar con tu número')}</p>
            {recoveryMethod === 'email' ? (
              <form onSubmit={(e) => void handleForgotSubmit(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200">
                    Email
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setLocalError(null);
                      }}
                      onBlur={() => {
                        setTouchedEmail(true);
                        const res = validateAndCorrectEmail(email, isFr);
                        if (res.valid && !res.needsCorrection && res.normalized !== email) {
                          setEmail(res.normalized);
                        }
                      }}
                      placeholder="nom@gmail.com"
                      className="h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] pl-10 pr-3.5 text-sm font-semibold text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                    />
                  </div>
                  <FieldFeedback
                    theme="dark"
                    result={emailCheck}
                    isFr={isFr}
                    showValidBadge={touchedEmail}
                    onApplySuggestion={(val) => {
                      setEmail(val);
                      setLocalError(null);
                    }}
                  />
                </div>

                {resetSent && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-3 text-xs font-bold text-[#6EE7B7]">
                    {isFr
                      ? 'Email envoyé ! Ouvre le lien reçu (vérifie aussi les spams) pour créer un nouveau mot de passe.'
                      : '¡Email enviado! Abre el enlace recibido (revisa también spam) para crear tu nueva contraseña.'}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loadingTarget !== null}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/25 disabled:opacity-60 active:scale-[0.98]"
                >
                  {loadingTarget === 'email_reset' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      <span>{isFr ? 'Envoyer le lien' : 'Enviar enlace'}</span>
                    </>
                  )}
                </button>
              <button type="button" onClick={() => { setRecoveryMethod('phone'); setLocalError(null); setResetSent(false); onClearMessages?.(); }} className="w-full pt-1 text-center text-xs font-extrabold text-[#34D399] hover:underline">{isFr ? "Je n'ai pas accès à cet e-mail" : 'No tengo acceso a este correo'}</button>
              </form>
            ) : !otpSent ? (
              <form onSubmit={(e) => void handlePhoneRecoverySend(e)} className="space-y-3">
                <p className="text-xs font-medium leading-relaxed text-neutral-300">
                  {isFr
                    ? 'Recevez un code de vérification sur votre numéro +223 enregistré pour accéder à votre compte.'
                    : 'Recibe un código de verificación en tu número +223 registrado para acceder a tu cuenta.'}
                </p>
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200">
                    {isFr ? 'Téléphone (+223)' : t.phoneLabel}
                  </label>
                  <div className="mt-1 flex gap-2">
                    <select
                      value={countryCode}
                      onChange={(e) => {
                        setCountryCode(e.target.value as CountryCode);
                        setLocalError(null);
                      }}
                      aria-label={t.phoneLabel}
                      className="h-12 rounded-2xl border border-white/15 bg-white/[0.06] px-2.5 text-xs font-extrabold text-white focus:border-[#20C95A] focus:outline-none"
                    >
                      <option value="+223" className="bg-neutral-950 text-white">+223 ML</option>
                      <option value="+34" className="bg-neutral-950 text-white">+34 ES</option>
                      <option value="+229" className="bg-neutral-950 text-white">+229 BJ</option>
                    </select>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setLocalError(null);
                      }}
                      onBlur={() => {
                        setTouchedPhone(true);
                        const res = validateAndCorrectPhone(phone, countryCode, isFr);
                        if (res.valid && res.normalized !== phone) {
                          setPhone(res.normalized);
                        }
                      }}
                      maxLength={20}
                      placeholder={countryCode === '+223' ? '70 12 34 56' : config.phonePlaceholder}
                      className="h-12 flex-1 rounded-2xl border border-white/15 bg-white/[0.06] px-3.5 text-sm font-semibold tabular-nums text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                    />
                  </div>
                  <FieldFeedback
                    theme="dark"
                    result={phoneCheck}
                    isFr={isFr}
                    showValidBadge={touchedPhone}
                    validLabel={isFr ? 'Numéro valide' : 'Número válido'}
                    onApplySuggestion={(val) => {
                      setPhone(val);
                      setLocalError(null);
                    }}
                  />
                </div>

                <div id="bamada-recaptcha-container" className="flex justify-center" />

                <button
                  type="submit"
                  disabled={loadingTarget !== null || !onPhoneRecoverySendOtp}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/25 disabled:opacity-60 active:scale-[0.98]"
                >
                  {loadingTarget === 'phone_otp_send' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      <span>{isFr ? 'Envoyer le code SMS' : 'Enviar código SMS'}</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handlePhoneRecoveryVerify(e)} className="space-y-3">
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-3 text-xs font-bold text-[#6EE7B7]">
                  {isFr
                    ? `Code SMS envoyé au ${countryCode} ${phone}. Saisissez les 6 chiffres.`
                    : `Código SMS enviado al ${countryCode} ${phone}. Introduce los 6 dígitos.`}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setLocalError(null);
                  }}
                  placeholder="123456"
                  className="h-14 w-full rounded-2xl border border-white/15 bg-white/[0.06] px-4 text-center font-mono text-2xl font-extrabold tracking-[0.4em] text-white placeholder:text-neutral-500 focus:border-[#20C95A] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loadingTarget !== null || otpCode.length < 6}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18B84A] text-base font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
                >
                  {loadingTarget === 'phone_otp_verify' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <span>{isFr ? 'Vérifier et entrer' : 'Verificar y entrar'}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                  }}
                  className="w-full py-1 text-center text-xs font-bold text-neutral-300 underline"
                >
                  {isFr ? 'Changer de numéro' : 'Cambiar número'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => switchAuthMode('signin')}
              className="w-full py-1 text-center text-xs font-extrabold text-neutral-200 underline"
            >
              {isFr ? 'Retour à la connexion' : 'Volver a iniciar sesión'}
            </button>
          </div>
        ) : (
          <div className="mt-4 rounded-[28px] border border-white/12 bg-black/45 p-4 shadow-2xl backdrop-blur-xl">
            {authMode === 'signin' ? (
              <form onSubmit={(e) => void handleEmailSignInSubmit(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200">
                    Email
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setLocalError(null);
                      }}
                      onBlur={() => {
                        setTouchedEmail(true);
                        const res = validateAndCorrectEmail(email, isFr);
                        if (res.valid && !res.needsCorrection && res.normalized !== email) {
                          setEmail(res.normalized);
                        }
                      }}
                      placeholder="nom@gmail.com"
                      className="h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] pl-10 pr-3.5 text-sm font-semibold text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                    />
                  </div>
                  <FieldFeedback
                    theme="dark"
                    result={emailCheck}
                    isFr={isFr}
                    onApplySuggestion={(val) => {
                      setEmail(val);
                      setLocalError(null);
                    }}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-extrabold text-neutral-200">
                      {t.passwordLabel}
                    </label>
                    <button
                      type="button"
                      onClick={() => switchAuthMode('forgot')}
                      className="text-xs font-extrabold text-[#34D399] hover:underline"
                    >
                      {isFr ? 'Mot de passe oublié ?' : '¿Olvidaste tu contraseña?'}
                    </button>
                  </div>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] pl-3.5 pr-11 text-sm font-semibold text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Masquer' : 'Afficher'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-neutral-300"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loadingTarget !== null || !onEmailSignIn}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/25 disabled:opacity-60 active:scale-[0.98]"
                >
                  {loadingTarget === 'email_signin' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <span>{isFr ? 'Connexion' : 'Iniciar sesión'}</span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleEmailSignUpSubmit(e)} className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-neutral-200">
                    {isFr ? 'Nom complet' : 'Nombre completo'}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    maxLength={80}
                    placeholder={isFr ? 'Ex : Mamadou Diarra' : 'Ej: Ana García'}
                    className="mt-1 h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] px-3.5 text-sm font-semibold text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-200">
                    {isFr ? 'Téléphone malien (+223)' : t.phoneLabel}
                  </label>
                  <div className="mt-1 flex gap-2">
                    <select
                      value={countryCode}
                      onChange={(e) => {
                        setCountryCode(e.target.value as CountryCode);
                        setLocalError(null);
                      }}
                      aria-label={t.phoneLabel}
                      className="h-12 rounded-2xl border border-white/15 bg-white/[0.06] px-2.5 text-xs font-extrabold text-white focus:border-[#20C95A] focus:outline-none"
                    >
                      <option value="+223" className="bg-neutral-950 text-white">+223 ML</option>
                      <option value="+34" className="bg-neutral-950 text-white">+34 ES</option>
                      <option value="+229" className="bg-neutral-950 text-white">+229 BJ</option>
                    </select>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setLocalError(null);
                      }}
                      onBlur={() => {
                        setTouchedPhone(true);
                        const res = validateAndCorrectPhone(phone, countryCode, isFr);
                        if (res.valid && res.normalized !== phone) {
                          setPhone(res.normalized);
                        }
                      }}
                      maxLength={20}
                      placeholder={countryCode === '+223' ? '70 12 34 56' : config.phonePlaceholder}
                      className="h-12 flex-1 rounded-2xl border border-white/15 bg-white/[0.06] px-3.5 text-sm font-semibold tabular-nums text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                    />
                  </div>
                  <FieldFeedback
                    theme="dark"
                    result={phoneCheck}
                    isFr={isFr}
                    showValidBadge={touchedPhone}
                    validLabel={isFr ? 'Numéro valide' : 'Número válido'}
                    onApplySuggestion={(val) => {
                      setPhone(val);
                      setLocalError(null);
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-200">
                    Email
                  </label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setLocalError(null);
                      }}
                      onBlur={() => {
                        setTouchedEmail(true);
                        const res = validateAndCorrectEmail(email, isFr);
                        if (res.valid && !res.needsCorrection && res.normalized !== email) {
                          setEmail(res.normalized);
                        }
                      }}
                      placeholder="nom@gmail.com"
                      className="h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] pl-10 pr-3.5 text-sm font-semibold text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                    />
                  </div>
                  <FieldFeedback
                    theme="dark"
                    result={emailCheck}
                    isFr={isFr}
                    showValidBadge={touchedEmail}
                    validLabel={isFr ? 'E-mail valide' : 'Correo válido'}
                    onApplySuggestion={(val) => {
                      setEmail(val);
                      setLocalError(null);
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-neutral-200">
                    {t.passwordLabel}
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isFr ? 'Minimum 6 caractères' : 'Mínimo 6 caracteres'}
                      className="h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] pl-3.5 pr-11 text-sm font-semibold text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Masquer' : 'Afficher'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-neutral-300"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loadingTarget !== null || !onEmailSignUp}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/25 disabled:opacity-60 active:scale-[0.98]"
                >
                  {loadingTarget === 'email_signup' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      <span>
                        {isFr
                          ? `S’inscrire (${selectedRole === 'driver' ? 'Chauffeur' : 'Passager'})`
                          : `Registrarse (${selectedRole === 'driver' ? 'Conductor' : 'Pasajero'})`}
                      </span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              </form>
            )}

            {authMode === 'signup' && (<>
            <div className="my-3.5 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/12" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                {isFr ? 'ou' : 'o'}
              </span>
              <div className="h-px flex-1 bg-white/12" />
            </div>

            <button
              type="button"
              disabled={loadingTarget !== null}
              onClick={() => void handleRoleClick(selectedRole)}
              className="flex h-[50px] w-full items-center justify-center gap-2.5 rounded-full bg-white text-sm font-extrabold text-neutral-950 shadow-lg transition-transform disabled:opacity-60 active:scale-[0.98]"
            >
              {loadingTarget === selectedRole ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#00A651]" />
              ) : (
                <>
                  <GoogleMarkIcon />
                  <span>{t.signInWithGoogleBtn}</span>
                </>
              )}
            </button>

            {authMode === 'signin' && (
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Auth: Vérification WhatsApp Mali (+223)');
                  setScreen('sms_mali');
                }}
                className="mt-2.5 flex h-[44px] w-full items-center justify-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 text-xs font-extrabold text-[#6EE7B7] transition-transform active:scale-[0.98]"
              >
                <MessageSquareText className="h-4 w-4 text-[#34D399]" />
                <span>
                  {isFr
                    ? 'Vérifier mon numéro déjà inscrit (WhatsApp)'
                    : 'Verificar mi número registrado (WhatsApp)'}
                </span>
              </button>
            )}
          
            </>)}
          </div>
        )}
      </div>

      {/* Quick Test Accounts (dev only, hidden in published builds) */}
      <div className="mx-auto mt-5 w-full max-w-md">
        {import.meta.env.DEV && (
          <div className="rounded-2xl border border-white/12 bg-black/45 p-3.5 backdrop-blur-xl">
            <div className="flex items-center gap-2 text-xs font-extrabold text-white">
              <Zap className="h-4 w-4 shrink-0 text-[#34D399]" />
              <span>{t.quickTestTitle}</span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-300">{t.quickTestSubtitle}</p>

            <div className="mt-3 grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={loadingTarget !== null}
                onClick={() => void handleQuickTest('passenger')}
                className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/15 px-3.5 py-2 text-left text-sm font-extrabold text-[#6EE7B7] transition-transform disabled:opacity-60 active:scale-[0.98]"
              >
                <span className="truncate">{t.quickTestPassenger}</span>
                {loadingTarget === 'test_passenger' ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#34D399]" />
                ) : (
                  <span className="shrink-0 font-mono text-[11px] text-emerald-200/80">
                    pasajero@test.com
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={loadingTarget !== null}
                onClick={() => void handleQuickTest('driver')}
                className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border border-[#FCD116]/30 bg-[#FCD116]/12 px-3.5 py-2 text-left text-sm font-extrabold text-[#FDE047] transition-transform disabled:opacity-60 active:scale-[0.98]"
              >
                <span className="truncate">{t.quickTestDriver}</span>
                {loadingTarget === 'test_driver' ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#FDE047]" />
                ) : (
                  <span className="shrink-0 font-mono text-[11px] text-[#FDE047]/80">
                    conductor@test.com
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-neutral-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" />
          <span>{t.syncNote}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-semibold text-neutral-300">
          <button
            type="button"
            onClick={() => setLegalTab('privacy')}
            className="underline underline-offset-2 hover:text-white"
          >
            {isFr ? 'Confidentialité' : 'Privacidad'}
          </button>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setLegalTab('terms')}
            className="underline underline-offset-2 hover:text-white"
          >
            {isFr ? 'Conditions' : 'Términos'}
          </button>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setLegalTab('deletion')}
            className="underline underline-offset-2 hover:text-white"
          >
            {isFr ? 'Mes données' : 'Mis datos'}
          </button>
        </div>
        <p className="mt-1.5 text-center text-[11px] font-medium text-neutral-400">
          {mode === 'espana' ? config.cityLabel : 'Bamako'} · {config.bannerText}
        </p>
      </div>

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

interface PhotoPickerProps {
  label: string;
  value: string;
  iconKind?: 'camera' | 'upload';
  uploadLabel: string;
  changeLabel: string;
  allowTestPlaceholder?: boolean;
  onChange: (dataUrl: string) => void;
}

function PhotoPicker({
  label,
  value,
  iconKind = 'upload',
  uploadLabel,
  changeLabel,
  allowTestPlaceholder = false,
  onChange,
}: PhotoPickerProps) {
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setPickError(null);
    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
    } catch {
      setPickError('Formato de imagen no compatible. Prueba con JPG o PNG.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="block text-sm font-bold text-neutral-900">{label}</span>
        {allowTestPlaceholder && !value && (
          <button
            type="button"
            onClick={() => {
              logButtonAction(`Foto prueba: ${label}`);
              const img = createTestPlaceholderImage(label);
              if (img) onChange(img);
            }}
            className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900 active:scale-95"
          >
            Foto prueba
          </button>
        )}
      </div>
      <label className="mt-1.5 flex min-h-[76px] cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-neutral-300 bg-neutral-50 px-4 py-2.5 transition-colors hover:border-[#00A651]">
        <div className="flex items-center gap-3">
          {value ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
              }}
              className="h-12 w-12 rounded-xl object-cover ring-1 ring-black/10"
            />
          ) : (
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-200 text-neutral-700">
              {iconKind === 'camera' ? (
                <Camera className="h-6 w-6" />
              ) : (
                <Upload className="h-6 w-6" />
              )}
            </span>
          )}
          <span className="text-base font-bold text-neutral-800">
            {busy ? '...' : value ? changeLabel : uploadLabel}
          </span>
        </div>
        {value && (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00A651] text-white">
            <Check className="h-4 w-4" />
          </span>
        )}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => void handleFile(e)}
          className="sr-only"
        />
      </label>
      {pickError && (
        <p className="mt-1 text-xs font-bold text-red-600">{pickError}</p>
      )}
    </div>
  );
}

interface PassengerRegistrationProps {
  config: AppModeConfig;
  initialName: string;
  initialPhoto: string;
  initialPhone?: string;
  initialCountryCode?: CountryCode;
  skipPasswordField?: boolean;
  userEmail?: string;
  isEmailVerified?: boolean;
  getFirebaseIdToken?: () => Promise<string | null>;
  onSendEmailVerification?: () => Promise<void>;
  onRefreshEmailVerified?: () => Promise<boolean>;
  onComplete: (data: {
    firstName: string;
    lastName: string;
    countryCode: CountryCode;
    phone: string;
    passwordHash: string;
    photoUrl: string;
    defaultPayment: PaymentMethod;
    verificationMethod?: 'email' | 'phone' | 'phone_skipped';
  }) => Promise<void>;
  onSwitchRoleSignOut: () => Promise<void>;
}

export function PassengerRegistration({
  config,
  initialName,
  initialPhoto,
  initialPhone = '',
  initialCountryCode,
  skipPasswordField = false,
  userEmail = '',
  isEmailVerified = false,
  getFirebaseIdToken,
  onSendEmailVerification,
  onRefreshEmailVerified,
  onComplete,
  onSwitchRoleSignOut,
}: PassengerRegistrationProps) {
  const { t, payments } = config;
  const parts = initialName.trim().split(/\s+/);
  const [firstName, setFirstName] = useState(parts[0] || '');
  const [lastName, setLastName] = useState(parts.slice(1).join(' ') || '');
  const [countryCode, setCountryCode] = useState<CountryCode>(
    initialCountryCode ?? config.defaultCountryCode
  );
  const [phone, setPhone] = useState(initialPhone);
  const [password, setPassword] = useState('');
  const [photoUrl, setPhotoUrl] = useState(initialPhoto || '');
  const [defaultPayment, setDefaultPayment] = useState<PaymentMethod>('especes');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingVerifyPayload, setPendingVerifyPayload] = useState<{
    firstName: string;
    lastName: string;
    countryCode: CountryCode;
    phone: string;
    passwordHash: string;
    photoUrl: string;
    defaultPayment: PaymentMethod;
  } | null>(null);

  useEffect(() => {
    if (!initialCountryCode) {
      setCountryCode(config.defaultCountryCode);
    }
    setDefaultPayment((prev) =>
      payments.some((p) => p.id === prev) ? prev : payments[0]?.id ?? 'especes'
    );
  }, [config.mode, config.defaultCountryCode, initialCountryCode, payments]);

  const isFr = config.mode !== 'espana';
  const [touchedPhone, setTouchedPhone] = useState(false);
  const phoneCheck =
    touchedPhone || phone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(phone, countryCode, isFr)
      : null;

  const finalizePassengerPayload = async (
    payload: {
      firstName: string;
      lastName: string;
      countryCode: CountryCode;
      phone: string;
      passwordHash: string;
      photoUrl: string;
      defaultPayment: PaymentMethod;
    },
    verificationMethod?: 'email' | 'phone' | 'phone_skipped'
  ) => {
    setSaving(true);
    try {
      await onComplete({ ...payload, verificationMethod });
    } catch {
      setError(t.authError);
      setPendingVerifyPayload(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    logButtonAction('Finalizar registro pasajero');
    setError(null);
    setTouchedPhone(true);
    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !phone.trim() ||
      (!skipPasswordField && password.trim().length < 4)
    ) {
      setError(t.missingRequiredError);
      return;
    }
    const phoneRes = validateAndCorrectPhone(phone, countryCode, isFr);
    if (!phoneRes.valid) {
      setError(phoneRes.error || t.missingRequiredError);
      return;
    }
    if (phoneRes.normalized !== phone) setPhone(phoneRes.normalized);
    if (!photoUrl) {
      setError(
        isFr
          ? 'Veuillez ajouter votre photo de profil pour continuer.'
          : 'Por favor, sube tu foto de perfil para continuar.'
      );
      return;
    }
    void unlockAudio();
    const passwordHash = skipPasswordField ? '' : await hashPassword(password);
    const payload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      countryCode,
      phone: phoneRes.normalized,
      passwordHash,
      photoUrl,
      defaultPayment,
    };
    // Final verification step (Email or Mali +223 WhatsApp/SMS phone) at the end of registration
    setPendingVerifyPayload(payload);
  };

  if (pendingVerifyPayload) {
    return (
      <SignupVerificationScreen
        defaultLocale={isFr ? 'fr' : 'es'}
        countryCode={pendingVerifyPayload.countryCode}
        phone={pendingVerifyPayload.phone}
        email={userEmail}
        emailVerified={isEmailVerified}
        getFirebaseIdToken={getFirebaseIdToken}
        onSendEmailVerification={onSendEmailVerification}
        onRefreshEmailVerified={onRefreshEmailVerified}
        continueLabel={isFr ? 'Terminer mon inscription' : 'Finalizar mi registro'}
        onBack={() => setPendingVerifyPayload(null)}
        onComplete={(method) => void finalizePassengerPayload(pendingVerifyPayload, method)}
      />
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-neutral-950">
              {t.passengerRegTitle}
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              {t.passengerRegSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logButtonAction('Volver registro pasajero');
              void onSwitchRoleSignOut();
            }}
            className="rounded-xl bg-neutral-100 px-3 py-2 text-xs font-bold text-neutral-700"
          >
            {t.prevStepBtn}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-bold text-neutral-900">
              {t.firstNameLabel}
            </label>
            <input
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              maxLength={40}
              className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-neutral-900">
              {t.lastNameLabel}
            </label>
            <input
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              maxLength={50}
              className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-bold text-neutral-900">
            {t.phoneLabel}
          </label>
          <div className="mt-1 flex gap-2">
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value as CountryCode)}
              aria-label={t.phoneLabel}
              className="h-12 rounded-2xl border-2 border-neutral-200 bg-neutral-50 px-2.5 text-sm font-extrabold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            >
              <option value="+34">+34 ES</option>
              <option value="+223">+223 ML</option>
              <option value="+229">+229 BJ</option>
            </select>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError(null);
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
              className="h-12 flex-1 rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
          <FieldFeedback
            result={phoneCheck}
            isFr={isFr}
            showValidBadge={touchedPhone}
            validLabel={isFr ? 'Numéro valide' : 'Número válido'}
            onApplySuggestion={(val) => {
              setPhone(val);
              setError(null);
            }}
          />
        </div>

        {!skipPasswordField && (
          <div>
            <label className="block text-sm font-bold text-neutral-900">
              {t.passwordLabel}
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
        )}

        <PhotoPicker
          label={
            isFr
              ? 'Photo de profil (obligatoire)'
              : 'Foto de perfil (obligatoria)'
          }
          value={photoUrl}
          iconKind="camera"
          uploadLabel={t.uploadPhotoBtn}
          changeLabel={t.changePhotoBtn}
          onChange={(nextUrl) => {
            setPhotoUrl(nextUrl);
            setError(null);
          }}
        />

        <div>
          <label className="block text-sm font-bold text-neutral-900">
            {t.preferredPaymentLabel}
          </label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {payments.map((p) => {
              const selected = defaultPayment === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    logButtonAction(`Elegir pago registro pasajero: ${p.id}`);
                    setDefaultPayment(p.id);
                  }}
                  className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-sm font-extrabold ${
                    selected
                      ? 'border-[#00A651] bg-[#00A651] text-white'
                      : 'border-neutral-200 bg-white text-neutral-900'
                  }`}
                >
                  {selected && <Check className="h-4 w-4 shrink-0" />}
                  <span>{p.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-600">
            {error}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={saving}
        className="mt-6 flex h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-lg font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
      >
        {saving ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : (
          <>
            <span>{t.finishRegBtn}</span>
            <ArrowRight className="h-5 w-5" />
          </>
        )}
      </button>
    </form>
  );
}

interface DriverRegistrationWizardProps {
  config: AppModeConfig;
  initialName: string;
  initialPhoto?: string;
  initialPhone?: string;
  initialCountryCode?: CountryCode;
  skipPasswordField?: boolean;
  userEmail?: string;
  isEmailVerified?: boolean;
  onSendEmailVerification?: () => Promise<void>;
  onRefreshEmailVerified?: () => Promise<boolean>;
  onSubmitDriverDocs: (data: {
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
  }) => Promise<void>;
  getFirebaseIdToken?: () => Promise<string | null>;
  onSwitchRoleSignOut: () => Promise<void>;
}

export function DriverRegistrationWizard({
  config,
  initialName,
  initialPhoto = '',
  initialPhone = '',
  initialCountryCode,
  skipPasswordField = false,
  userEmail = '',
  isEmailVerified = false,
  onSendEmailVerification,
  onRefreshEmailVerified,
  getFirebaseIdToken,
  onSubmitDriverDocs,
  onSwitchRoleSignOut,
}: DriverRegistrationWizardProps) {
  const { t, mode, vehicles } = config;
  const parts = initialName.trim().split(/\s+/);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingVerifyDriver, setPendingVerifyDriver] = useState<
    Parameters<DriverRegistrationWizardProps['onSubmitDriverDocs']>[0] | null
  >(null);

  // Step 1
  const [firstName, setFirstName] = useState(parts[0] || '');
  const [lastName, setLastName] = useState(parts.slice(1).join(' ') || '');
  const [countryCode, setCountryCode] = useState<CountryCode>(
    initialCountryCode ?? config.defaultCountryCode
  );
  const [phone, setPhone] = useState(initialPhone);
  const [paymentPhone, setPaymentPhone] = useState(initialPhone);
  const [password, setPassword] = useState('');
  const [facePhoto, setFacePhoto] = useState(initialPhoto || '');

  // Step 2
  const [vehicleType, setVehicleType] = useState<VehicleType>('moto');
  const [vehicleBrand, setVehicleBrand] = useState(config.defaultVehicleBrand);
  const [vehicleModel, setVehicleModel] = useState(config.defaultVehicleModel);
  const [vehicleColor, setVehicleColor] = useState(config.defaultVehicleColor);
  const [vehicleYear, setVehicleYear] = useState('2023');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [vehiclePhotoUrl, setVehiclePhotoUrl] = useState('');

  // Step 3
  const [island, setIsland] = useState<CanaryIsland>('Gran Canaria');
  const [municipality, setMunicipality] = useState<string>(
    getCanaryIslandConfig('Gran Canaria').defaultMunicipality
  );
  const [iban, setIban] = useState('');
  const [company, setCompany] = useState(t.companyPlaceholder);
  const [licenseNumber, setLicenseNumber] = useState('');
  const [dniFrontPhoto, setDniFrontPhoto] = useState('');
  const [dniBackPhoto, setDniBackPhoto] = useState('');
  const [licensePhoto, setLicensePhoto] = useState('');

  useEffect(() => {
    if (!initialCountryCode) {
      setCountryCode(config.defaultCountryCode);
    }
    setVehicleBrand(config.defaultVehicleBrand);
    setVehicleModel(config.defaultVehicleModel);
    setVehicleColor(config.defaultVehicleColor);
    setCompany(t.companyPlaceholder);
  }, [
    config.mode,
    config.defaultCountryCode,
    config.defaultVehicleBrand,
    config.defaultVehicleModel,
    config.defaultVehicleColor,
    initialCountryCode,
    t.companyPlaceholder,
  ]);

  const isFr = mode !== 'espana';
  const [touchedPhone, setTouchedPhone] = useState(false);
  const [touchedPayPhone, setTouchedPayPhone] = useState(false);
  const phoneCheck =
    touchedPhone || phone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(phone, countryCode, isFr)
      : null;
  const payPhoneCheck =
    touchedPayPhone || paymentPhone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(paymentPhone, countryCode, isFr)
      : null;

  const handleNext = () => {
    logButtonAction(`Siguiente paso registro conductor: ${step} -> ${step + 1}`);
    setError(null);
    if (step === 1) {
      setTouchedPhone(true);
      if (
        !firstName.trim() ||
        !lastName.trim() ||
        !phone.trim() ||
        (!skipPasswordField && password.trim().length < 4) ||
        !facePhoto
      ) {
        setError(t.missingRequiredError);
        return;
      }
      const phoneRes = validateAndCorrectPhone(phone, countryCode, isFr);
      if (!phoneRes.valid) {
        setError(phoneRes.error || t.missingRequiredError);
        return;
      }
      if (phoneRes.normalized !== phone) setPhone(phoneRes.normalized);
      if (!paymentPhone.trim()) {
        setPaymentPhone(phoneRes.normalized);
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setTouchedPayPhone(true);
      if (
        !vehicleBrand.trim() ||
        !vehicleModel.trim() ||
        !vehicleColor.trim() ||
        !vehicleYear.trim() ||
        !vehiclePlate.trim() ||
        !vehiclePhotoUrl ||
        (mode !== 'espana' && !paymentPhone.trim())
      ) {
        setError(t.missingRequiredError);
        return;
      }
      if (paymentPhone.trim()) {
        const payRes = validateAndCorrectPhone(paymentPhone, countryCode, isFr);
        if (!payRes.valid) {
          setError(
            payRes.error ||
              (isFr ? 'Numéro Orange Money invalide.' : 'Número de pago no válido.')
          );
          return;
        }
        if (payRes.normalized !== paymentPhone) setPaymentPhone(payRes.normalized);
      }
      setStep(3);
    }
  };

  const finalizeDriverPayload = async (
    payload: Parameters<DriverRegistrationWizardProps['onSubmitDriverDocs']>[0],
    verificationMethod?: 'email' | 'phone' | 'phone_skipped'
  ) => {
    setSaving(true);
    try {
      await onSubmitDriverDocs({ ...payload, verificationMethod });
    } catch {
      setError(t.authError);
      setPendingVerifyDriver(null);
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    logButtonAction('Finalizar registro conductor');
    setError(null);
    if (
      !licenseNumber.trim() ||
      !dniFrontPhoto ||
      !dniBackPhoto ||
      !licensePhoto
    ) {
      setError(t.missingRequiredError);
      return;
    }
    const cleanPhone = validateAndCorrectPhone(phone, countryCode, isFr).normalized || phone.trim();
    const cleanPayPhone = (
      validateAndCorrectPhone(paymentPhone || phone, countryCode, isFr).normalized ||
      paymentPhone.trim() ||
      cleanPhone
    ).slice(0, 24);
    void unlockAudio();
    const passwordHash = skipPasswordField ? '' : await hashPassword(password);
    const payload: Parameters<DriverRegistrationWizardProps['onSubmitDriverDocs']>[0] = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      countryCode,
      phone: cleanPhone,
      paymentPhone: cleanPayPhone,
      passwordHash,
      photoUrl: facePhoto,
      vehicleType,
      vehicleBrand: vehicleBrand.trim(),
      vehicleModel: vehicleModel.trim(),
      vehicleColor: vehicleColor.trim(),
      vehicleYear: vehicleYear.trim(),
      vehiclePlate: vehiclePlate.trim().toUpperCase(),
      vehiclePhotoUrl,
      company: company.trim() || t.companyPlaceholder,
      licenseNumber: licenseNumber.trim().toUpperCase(),
      dniFrontPhoto,
      dniBackPhoto,
      licensePhoto,
      ...(mode === 'espana'
        ? {
            island,
            municipality:
              municipality.trim() ||
              getCanaryIslandConfig(island).defaultMunicipality,
            iban: iban.replace(/\s+/g, '').toUpperCase().slice(0, 34),
          }
        : {}),
    };
    // Final verification step (Email or Mali +223 WhatsApp/SMS phone) at the end of registration
    setPendingVerifyDriver(payload);
  };

  if (pendingVerifyDriver) {
    return (
      <SignupVerificationScreen
        defaultLocale={isFr ? 'fr' : 'es'}
        countryCode={pendingVerifyDriver.countryCode}
        phone={pendingVerifyDriver.phone}
        email={userEmail}
        emailVerified={isEmailVerified}
        getFirebaseIdToken={getFirebaseIdToken}
        onSendEmailVerification={onSendEmailVerification}
        onRefreshEmailVerified={onRefreshEmailVerified}
        continueLabel={isFr ? 'Terminer mon inscription' : 'Finalizar mi registro'}
        onBack={() => setPendingVerifyDriver(null)}
        onComplete={(method) => void finalizeDriverPayload(pendingVerifyDriver, method)}
      />
    );
  }

  return (
    <form
      onSubmit={(e) => void handleFinish(e)}
      className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]"
    >
      <div>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-neutral-950">
              {t.driverRegTitle}
            </h2>
            <p className="text-sm font-bold text-[#00A651]">
              {t.stepOfPrefix} {step} {t.stepWord} 4
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logButtonAction(`Atrás registro conductor (paso ${step})`);
              if (step > 1) {
                setStep((s) => (s - 1) as 1 | 2);
              } else {
                void onSwitchRoleSignOut();
              }
            }}
            className="flex h-10 items-center gap-1 rounded-xl bg-neutral-100 px-3 text-xs font-extrabold text-neutral-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.prevStepBtn}</span>
          </button>
        </div>

        {/* 4-step Progress Bar */}
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-colors ${
                idx <= step ? 'bg-[#00A651]' : 'bg-neutral-200'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="mt-5 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.firstNameLabel}
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  maxLength={40}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.lastNameLabel}
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  maxLength={50}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.phoneLabel}
              </label>
              <div className="mt-1 flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value as CountryCode)}
                  aria-label={t.phoneLabel}
                  className="h-12 rounded-2xl border-2 border-neutral-200 bg-neutral-50 px-2.5 text-sm font-extrabold text-neutral-950 focus:border-[#00A651] focus:outline-none"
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
                    setError(null);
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
                  className="h-12 flex-1 rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
              <FieldFeedback
                result={phoneCheck}
                isFr={isFr}
                showValidBadge={touchedPhone}
                validLabel={isFr ? 'Numéro valide' : 'Número válido'}
                onApplySuggestion={(val) => {
                  setPhone(val);
                  setError(null);
                }}
              />
            </div>

            {!skipPasswordField && (
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.passwordLabel}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            )}

            <PhotoPicker
              label={t.facePhotoReqLabel}
              value={facePhoto}
              iconKind="camera"
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setFacePhoto}
            />
          </div>
        )}

        {step === 2 && (
          <div className="mt-5 space-y-3.5">
            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.vehicleTypeLabel}
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {vehicles.map((v) => {
                  const selected = vehicleType === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        logButtonAction(`Elegir vehículo registro conductor: ${v.id}`);
                        setVehicleType(v.id);
                      }}
                      className={`flex flex-col items-center rounded-2xl border-2 p-2 ${
                        selected
                          ? 'border-[#00A651] bg-emerald-50'
                          : 'border-neutral-200 bg-white'
                      }`}
                    >
                      <img
                        src={v.image}
                        alt={v.label}
                        className="h-10 w-full object-contain mix-blend-multiply"
                      />
                      <span className="mt-1 text-sm font-extrabold text-neutral-950">
                        {v.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.brandLabel}
                </label>
                <input
                  type="text"
                  value={vehicleBrand}
                  onChange={(e) => setVehicleBrand(e.target.value)}
                  maxLength={40}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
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
                  maxLength={50}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.colorLabel}
                </label>
                <input
                  type="text"
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  maxLength={30}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.yearLabel}
                </label>
                <input
                  type="text"
                  value={vehicleYear}
                  onChange={(e) => setVehicleYear(e.target.value)}
                  maxLength={6}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            </div>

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
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 font-mono text-base font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {mode === 'espana' ? t.paymentPhoneLabel : 'Numéro Orange Money (obligatoire)'}
              </label>
              <input
                type="tel"
                value={paymentPhone}
                onChange={(e) => {
                  setPaymentPhone(e.target.value);
                  setError(null);
                }}
                onBlur={() => {
                  setTouchedPayPhone(true);
                  const res = validateAndCorrectPhone(paymentPhone, countryCode, isFr);
                  if (res.valid && res.normalized !== paymentPhone) {
                    setPaymentPhone(res.normalized);
                  }
                }}
                maxLength={24}
                placeholder={config.paymentPhonePlaceholder}
                className="mt-1 h-12 w-full rounded-2xl border-2 border-[#FF6600]/40 bg-orange-50/40 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#FF6600] focus:outline-none"
              />
              <FieldFeedback
                result={payPhoneCheck}
                isFr={isFr}
                showValidBadge={touchedPayPhone}
                validLabel={isFr ? 'Numéro Orange Money valide' : 'Número válido'}
                onApplySuggestion={(val) => {
                  setPaymentPhone(val);
                  setError(null);
                }}
              />
            </div>

            <PhotoPicker
              label={t.vehiclePhotoLabel}
              value={vehiclePhotoUrl}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setVehiclePhotoUrl}
            />
          </div>
        )}

        {step === 3 && (
          <div className="mt-5 space-y-3.5">
            {mode === 'espana' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.islandLabel}
                    </label>
                    <select
                      value={island}
                      onChange={(e) => {
                        const next = e.target.value as CanaryIsland;
                        setIsland(next);
                        setMunicipality(getCanaryIslandConfig(next).defaultMunicipality);
                      }}
                      className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 bg-white px-3 text-sm font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                    >
                      {CANARY_ISLANDS.map((isl) => (
                        <option key={isl} value={isl}>
                          {isl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.municipalityLabel}
                    </label>
                    <input
                      type="text"
                      list="reg-canary-municipalities"
                      value={municipality}
                      onChange={(e) => setMunicipality(e.target.value)}
                      maxLength={60}
                      className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3 text-sm font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                    />
                    <datalist id="reg-canary-municipalities">
                      {getCanaryIslandConfig(island).municipalities.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>
                </div>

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
                    className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 font-mono text-sm font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.companyLabel}
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                maxLength={60}
                placeholder={t.companyPlaceholder}
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.licenseNumberLabel}
              </label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                maxLength={40}
                placeholder={config.defaultLicensePlaceholder}
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 font-mono text-base font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            <PhotoPicker
              label={t.dniFrontLabel}
              value={dniFrontPhoto}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setDniFrontPhoto}
            />

            <PhotoPicker
              label={t.dniBackLabel}
              value={dniBackPhoto}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setDniBackPhoto}
            />

            <PhotoPicker
              label={t.licensePhotoLabel}
              value={licensePhoto}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setLicensePhoto}
            />
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-600">
            {error}
          </p>
        )}
      </div>

      {step < 3 ? (
        <button
          type="button"
          onClick={handleNext}
          className="mt-6 flex h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-neutral-950 text-lg font-extrabold text-[#FCD116] shadow-lg active:scale-[0.98]"
        >
          <span>{t.nextStepBtn}</span>
          <ArrowRight className="h-5 w-5" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={saving}
          className="mt-6 flex h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-lg font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
        >
          {saving ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <>
              <FileCheck className="h-5 w-5" />
              <span>{t.finishRegBtn}</span>
            </>
          )}
        </button>
      )}
    </form>
  );
}

interface DriverVerificationPendingProps {
  config: AppModeConfig;
  driverName: string;
  vehiclePlate: string;
  onAutoApproveTest: () => Promise<void>;
  onSwitchRoleSignOut: () => Promise<void>;
}

export function DriverVerificationPending({
  config,
  driverName,
  vehiclePlate,
  onAutoApproveTest,
  onSwitchRoleSignOut,
}: DriverVerificationPendingProps) {
  const { t, mode } = config;
  const [approving, setApproving] = useState(false);

  return (
    <div className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-6 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
      <div>
        <div className="flex items-center justify-between text-left">
          <p className="text-sm font-extrabold text-[#00A651]">
            {t.stepOfPrefix} 4 {t.stepWord} 4
          </p>
          <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">
            {driverName} · {vehiclePlate}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="h-2 rounded-full bg-[#00A651]" />
          ))}
        </div>

        <div className="mx-auto mt-14 flex h-24 w-24 items-center justify-center rounded-full bg-amber-100 text-amber-600">
          <Clock className="h-12 w-12" />
        </div>
        <h2 className="mt-6 text-3xl font-extrabold text-neutral-950">
          {t.waitingVerifyTitle}
        </h2>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1.5 font-mono text-xs font-extrabold text-amber-900 ring-1 ring-amber-300">
          <span>en_attente_validation</span>
        </div>
        <p className="mt-3 text-base leading-relaxed text-neutral-600">
          {t.waitingVerifyDesc}
        </p>
      </div>

      <div className="mt-6 space-y-3">
        {import.meta.env.DEV && mode === 'espana' && (
          <button
            type="button"
            disabled={approving}
            onClick={async () => {
              logButtonAction('Aprobar automáticamente conductor test');
              setApproving(true);
              try {
                await onAutoApproveTest();
              } finally {
                setApproving(false);
              }
            }}
            className="flex h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FCD116] px-4 text-base font-extrabold text-neutral-950 shadow-lg active:scale-[0.98]"
          >
            {approving ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <Zap className="h-5 w-5" />
                <span>{t.autoApproveTestBtn}</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            logButtonAction('Cerrar sesión desde verificación pendiente');
            void onSwitchRoleSignOut();
          }}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-red-600 text-base font-extrabold text-white active:scale-[0.98]"
        >
          {t.switchRoleSignOutBtn}
        </button>
      </div>
    </div>
  );
}

interface RoleMismatchPromptProps {
  config: AppModeConfig;
  existingRole: UserMode;
  requestedRole: UserMode;
  onContinueExisting: () => void;
  onResetAndRegisterNew: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function RoleMismatchPrompt({
  config,
  existingRole,
  requestedRole,
  onContinueExisting,
  onResetAndRegisterNew,
  onSignOut,
}: RoleMismatchPromptProps) {
  const { t } = config;
  const [resetting, setResetting] = useState(false);

  const existingLabel = existingRole === 'driver' ? t.roleDriver : t.rolePassenger;
  const requestedLabel = requestedRole === 'driver' ? t.roleDriver : t.rolePassenger;

  return (
    <div className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-neutral-950 px-6 pb-8 pt-12 text-white">
      <div>
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FCD116] text-neutral-950">
          {requestedRole === 'driver' ? (
            <Car className="h-9 w-9" />
          ) : (
            <User className="h-9 w-9" />
          )}
        </div>
        <h2 className="mt-6 text-3xl font-extrabold leading-tight">
          {t.roleConflictTitle}
        </h2>
        <p className="mt-3 text-base text-neutral-300">
          {existingLabel} → {requestedLabel}
        </p>
      </div>

      <div className="mt-6 space-y-3">
        <button
          type="button"
          disabled={resetting}
          onClick={async () => {
            logButtonAction(`Reiniciar rol y registrar nuevo: ${requestedRole}`);
            setResetting(true);
            try {
              await onResetAndRegisterNew();
            } finally {
              setResetting(false);
            }
          }}
          className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-4 text-base font-extrabold text-white shadow-lg active:scale-[0.98]"
        >
          {resetting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <span>
              {t.roleConflictResetBtn} ({requestedLabel})
            </span>
          )}
        </button>

        <button
          type="button"
          disabled={resetting}
          onClick={() => {
            logButtonAction(`Entrar en cuenta existente: ${existingRole}`);
            onContinueExisting();
          }}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-white px-4 text-base font-extrabold text-neutral-950 active:scale-[0.98]"
        >
          {t.roleConflictContinueBtn} ({existingLabel})
        </button>

        <button
          type="button"
          disabled={resetting}
          onClick={() => {
            logButtonAction('Volver desde conflicto de rol');
            void onSignOut();
          }}
          className="flex h-12 w-full items-center justify-center rounded-2xl bg-white/10 text-sm font-bold text-neutral-300"
        >
          {t.backBtn}
        </button>
      </div>
    </div>
  );
}

interface EmailVerificationPendingProps {
  config: AppModeConfig;
  email: string;
  phoneAlreadyVerified?: boolean;
  onResend: () => Promise<void>;
  onRefreshVerified: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
}

export function EmailVerificationPending({
  config,
  email,
  phoneAlreadyVerified = false,
  onResend,
  onRefreshVerified,
  onSignOut,
}: EmailVerificationPendingProps) {
  const isFr = config.mode !== 'espana';
  const [busy, setBusy] = useState<'resend' | 'check' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div
      className="pb-safe relative flex h-full w-full flex-col justify-between overflow-y-auto bg-[#030A05] px-6 pb-8 pt-[max(2rem,env(safe-area-inset-top))] text-center text-white"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(20, 128, 62, 0.50) 0%, rgba(8, 52, 26, 0.55) 36%, rgba(3, 10, 5, 1) 80%)',
      }}
    >
      {/* Subtle Mali tricolor top accent strip */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-20 flex h-[3px] w-full opacity-90"
      >
        <span className="flex-1 bg-[#14B53A]" />
        <span className="flex-1 bg-[#FCD116]" />
        <span className="flex-1 bg-[#CE1126]" />
      </div>

      <div className="mx-auto w-full max-w-md">
        <div className="mx-auto mt-8 flex h-20 w-20 items-center justify-center rounded-3xl border border-emerald-400/30 bg-emerald-500/15 text-[#34D399]">
          <Mail className="h-10 w-10" />
        </div>

        {phoneAlreadyVerified && (
          <div className="mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-[#6EE7B7]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {isFr ? 'Numéro vérifié — profil enregistré' : 'Número verificado — perfil guardado'}
            </span>
          </div>
        )}

        <h2 className="mt-5 text-2xl font-extrabold text-white">
          {isFr ? 'Vérifie ton adresse email' : 'Verifica tu correo electrónico'}
        </h2>
        <p className="mt-2 text-sm font-semibold text-neutral-300">
          {isFr
            ? `Un lien de confirmation a été envoyé à `
            : `Hemos enviado un enlace de confirmación a `}
          <span className="break-all font-extrabold text-white">{email}</span>
        </p>
        <p className="mt-3 text-xs leading-relaxed text-neutral-400">
          {phoneAlreadyVerified
            ? isFr
              ? 'Ton inscription est bien enregistrée. Confirme maintenant ton e-mail (pense aux spams) pour débloquer les courses et la messagerie.'
              : 'Tu registro ya está guardado. Confirma ahora tu correo (revisa spam) para activar los viajes y los mensajes.'
            : isFr
              ? 'Ouvre ton email (pense à vérifier les spams), clique sur le lien de confirmation, puis appuie sur le bouton ci-dessous.'
              : 'Abre tu correo (revisa también spam), pulsa el enlace de verificación y luego pulsa el botón de abajo.'}
        </p>
        {feedback && (
          <p className="mt-4 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-100">
            {feedback}
          </p>
        )}
      </div>

      <div className="mx-auto mt-6 w-full max-w-md space-y-2.5 rounded-[28px] border border-white/12 bg-black/45 p-4 shadow-2xl backdrop-blur-xl">
        <button
          type="button"
          disabled={busy !== null}
          onClick={async () => {
            setBusy('check');
            setFeedback(null);
            try {
              const ok = await onRefreshVerified();
              if (!ok) {
                setFeedback(
                  isFr
                    ? 'Email pas encore vérifié. Clique sur le lien reçu dans ta boîte mail.'
                    : 'Correo aún no verificado. Pulsa el enlace que recibiste en tu bandeja.'
                );
              }
            } finally {
              setBusy(null);
            }
          }}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/30 disabled:opacity-60 active:scale-[0.98]"
        >
          {busy === 'check' ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <RefreshCw className="h-4 w-4" />
              <span>{isFr ? 'J’ai vérifié mon email' : 'Ya he verificado mi email'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={async () => {
            setBusy('resend');
            setFeedback(null);
            try {
              await onResend();
              setFeedback(
                isFr ? 'Nouvel email envoyé !' : '¡Nuevo email enviado!'
              );
            } catch {
              setFeedback(
                isFr
                  ? 'Attends quelques secondes avant de renvoyer.'
                  : 'Espera unos segundos antes de reenviar.'
              );
            } finally {
              setBusy(null);
            }
          }}
          className="flex h-12 w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-sm font-extrabold text-white disabled:opacity-60 active:scale-[0.98]"
        >
          {busy === 'resend' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <span>{isFr ? 'Renvoyer l’email' : 'Reenviar email'}</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="flex h-11 w-full items-center justify-center rounded-full text-sm font-bold text-red-300"
        >
          {config.t.signOutButton}
        </button>
      </div>
    </div>
  );
}

interface ResetPasswordScreenProps {
  config: AppModeConfig;
  oobCode: string;
  onVerifyCode: (code: string) => Promise<string>;
  onConfirmPassword: (code: string, newPassword: string) => Promise<void>;
  onBackToLogin: () => void;
}

export function ResetPasswordScreen({
  config,
  oobCode,
  onVerifyCode,
  onConfirmPassword,
  onBackToLogin,
}: ResetPasswordScreenProps) {
  const isFr = config.mode !== 'espana';
  const [checking, setChecking] = useState(true);
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    setChecking(true);
    setError(null);
    onVerifyCode(oobCode)
      .then((emailAddr) => {
        if (!active) return;
        setTargetEmail(emailAddr);
        setChecking(false);
      })
      .catch(() => {
        if (!active) return;
        setError(
          isFr
            ? 'Ce lien de réinitialisation est invalide ou a expiré.'
            : 'Este enlace de restablecimiento no es válido o ha caducado.'
        );
        setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [oobCode, onVerifyCode, isFr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError(
        isFr
          ? 'Le mot de passe doit contenir au moins 6 caractères.'
          : 'La contraseña debe tener al menos 6 caracteres.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        isFr
          ? 'Les mots de passe ne correspondent pas.'
          : 'Las contraseñas no coinciden.'
      );
      return;
    }
    setSaving(true);
    try {
      await onConfirmPassword(oobCode, newPassword);
      setDone(true);
    } catch {
      setError(
        isFr
          ? 'Impossible de mettre à jour le mot de passe. Demande un nouveau lien.'
          : 'No se pudo actualizar la contraseña. Solicita un nuevo enlace.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-6 pb-8 pt-[max(2rem,env(safe-area-inset-top))]">
      <div>
        <div className="flex items-center gap-2">
          <BrandPinMark size="sm" />
          <span className="text-lg font-extrabold tracking-tight text-neutral-950">
            Bamada
          </span>
        </div>

        <div className="mt-10 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-[#00A651]">
            <KeyRound className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-neutral-950">
            {isFr ? 'Nouveau mot de passe' : 'Nueva contraseña'}
          </h1>
          {targetEmail && !done && (
            <p className="mt-1 text-sm font-semibold text-neutral-500">
              {targetEmail}
            </p>
          )}
        </div>

        {checking ? (
          <div className="mt-10 flex flex-col items-center gap-3 text-neutral-500">
            <Loader2 className="h-8 w-8 animate-spin text-[#00A651]" />
            <p className="text-sm font-semibold">
              {isFr ? 'Vérification du lien…' : 'Verificando enlace…'}
            </p>
          </div>
        ) : done ? (
          <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center text-[#008A43]">
            <Check className="mx-auto h-10 w-10" />
            <p className="mt-2 text-base font-extrabold">
              {isFr
                ? 'Mot de passe mis à jour !'
                : '¡Contraseña actualizada!'}
            </p>
            <p className="mt-1 text-xs font-semibold">
              {isFr
                ? 'Tu peux maintenant te connecter avec ton nouveau mot de passe.'
                : 'Ya puedes iniciar sesión con tu nueva contraseña.'}
            </p>
          </div>
        ) : !targetEmail ? (
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-sm font-bold text-red-700">
            {error}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-extrabold text-neutral-700">
                {isFr ? 'Nouveau mot de passe' : 'Nueva contraseña'}
              </label>
              <div className="relative mt-1">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={isFr ? 'Minimum 6 caractères' : 'Mínimo 6 caracteres'}
                  className="h-12 w-full rounded-2xl border-2 border-neutral-200 bg-white pl-3.5 pr-11 text-sm font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-500"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-neutral-700">
                {isFr ? 'Confirmer le mot de passe' : 'Confirmar contraseña'}
              </label>
              <input
                type={showPass ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 bg-white px-3.5 text-sm font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
            >
              {saving ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <span>{isFr ? 'Enregistrer le mot de passe' : 'Guardar contraseña'}</span>
              )}
            </button>
          </form>
        )}
      </div>

      <button
        type="button"
        onClick={onBackToLogin}
        className="mt-6 flex h-12 w-full items-center justify-center rounded-2xl bg-neutral-100 text-sm font-extrabold text-neutral-900 active:scale-[0.98]"
      >
        {isFr ? 'Retour à la connexion' : 'Volver a iniciar sesión'}
      </button>
    </div>
  );
}
{authMode === 'signup' && (<>
            
            </>)}
          </div>
        )}
      </div>

      {/* Quick Test Accounts (dev only, hidden in published builds) */}
      <div className="mx-auto mt-5 w-full max-w-md">
        {import.meta.env.DEV && (
          <div className="rounded-2xl border border-white/12 bg-black/45 p-3.5 backdrop-blur-xl">
            <div className="flex items-center gap-2 text-xs font-extrabold text-white">
              <Zap className="h-4 w-4 shrink-0 text-[#34D399]" />
              <span>{t.quickTestTitle}</span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-300">{t.quickTestSubtitle}</p>

            <div className="mt-3 grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={loadingTarget !== null}
                onClick={() => void handleQuickTest('passenger')}
                className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/15 px-3.5 py-2 text-left text-sm font-extrabold text-[#6EE7B7] transition-transform disabled:opacity-60 active:scale-[0.98]"
              >
                <span className="truncate">{t.quickTestPassenger}</span>
                {loadingTarget === 'test_passenger' ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#34D399]" />
                ) : (
                  <span className="shrink-0 font-mono text-[11px] text-emerald-200/80">
                    pasajero@test.com
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={loadingTarget !== null}
                onClick={() => void handleQuickTest('driver')}
                className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border border-[#FCD116]/30 bg-[#FCD116]/12 px-3.5 py-2 text-left text-sm font-extrabold text-[#FDE047] transition-transform disabled:opacity-60 active:scale-[0.98]"
              >
                <span className="truncate">{t.quickTestDriver}</span>
                {loadingTarget === 'test_driver' ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#FDE047]" />
                ) : (
                  <span className="shrink-0 font-mono text-[11px] text-[#FDE047]/80">
                    conductor@test.com
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-neutral-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" />
          <span>{t.syncNote}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-semibold text-neutral-300">
          <button
            type="button"
            onClick={() => setLegalTab('privacy')}
            className="underline underline-offset-2 hover:text-white"
          >
            {isFr ? 'Confidentialité' : 'Privacidad'}
          </button>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setLegalTab('terms')}
            className="underline underline-offset-2 hover:text-white"
          >
            {isFr ? 'Conditions' : 'Términos'}
          </button>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setLegalTab('deletion')}
            className="underline underline-offset-2 hover:text-white"
          >
            {isFr ? 'Mes données' : 'Mis datos'}
          </button>
        </div>
        <p className="mt-1.5 text-center text-[11px] font-medium text-neutral-400">
          {mode === 'espana' ? config.cityLabel : 'Bamako'} · {config.bannerText}
        </p>
      </div>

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

interface PhotoPickerProps {
  label: string;
  value: string;
  iconKind?: 'camera' | 'upload';
  uploadLabel: string;
  changeLabel: string;
  allowTestPlaceholder?: boolean;
  onChange: (dataUrl: string) => void;
}

function PhotoPicker({
  label,
  value,
  iconKind = 'upload',
  uploadLabel,
  changeLabel,
  allowTestPlaceholder = false,
  onChange,
}: PhotoPickerProps) {
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setPickError(null);
    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
    } catch {
      setPickError('Formato de imagen no compatible. Prueba con JPG o PNG.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="block text-sm font-bold text-neutral-900">{label}</span>
        {allowTestPlaceholder && !value && (
          <button
            type="button"
            onClick={() => {
              logButtonAction(`Foto prueba: ${label}`);
              const img = createTestPlaceholderImage(label);
              if (img) onChange(img);
            }}
            className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900 active:scale-95"
          >
            Foto prueba
          </button>
        )}
      </div>
      <label className="mt-1.5 flex min-h-[76px] cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-neutral-300 bg-neutral-50 px-4 py-2.5 transition-colors hover:border-[#00A651]">
        <div className="flex items-center gap-3">
          {value ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
              }}
              className="h-12 w-12 rounded-xl object-cover ring-1 ring-black/10"
            />
          ) : (
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-200 text-neutral-700">
              {iconKind === 'camera' ? (
                <Camera className="h-6 w-6" />
              ) : (
                <Upload className="h-6 w-6" />
              )}
            </span>
          )}
          <span className="text-base font-bold text-neutral-800">
            {busy ? '...' : value ? changeLabel : uploadLabel}
          </span>
        </div>
        {value && (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00A651] text-white">
            <Check className="h-4 w-4" />
          </span>
        )}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => void handleFile(e)}
          className="sr-only"
        />
      </label>
      {pickError && (
        <p className="mt-1 text-xs font-bold text-red-600">{pickError}</p>
      )}
    </div>
  );
}

interface PassengerRegistrationProps {
  config: AppModeConfig;
  initialName: string;
  initialPhoto: string;
  initialPhone?: string;
  initialCountryCode?: CountryCode;
  skipPasswordField?: boolean;
  userEmail?: string;
  isEmailVerified?: boolean;
  getFirebaseIdToken?: () => Promise<string | null>;
  onSendEmailVerification?: () => Promise<void>;
  onRefreshEmailVerified?: () => Promise<boolean>;
  onComplete: (data: {
    firstName: string;
    lastName: string;
    countryCode: CountryCode;
    phone: string;
    passwordHash: string;
    photoUrl: string;
    defaultPayment: PaymentMethod;
    verificationMethod?: 'email' | 'phone' | 'phone_skipped';
  }) => Promise<void>;
  onSwitchRoleSignOut: () => Promise<void>;
}

export function PassengerRegistration({
  config,
  initialName,
  initialPhoto,
  initialPhone = '',
  initialCountryCode,
  skipPasswordField = false,
  userEmail = '',
  isEmailVerified = false,
  getFirebaseIdToken,
  onSendEmailVerification,
  onRefreshEmailVerified,
  onComplete,
  onSwitchRoleSignOut,
}: PassengerRegistrationProps) {
  const { t, payments } = config;
  const parts = initialName.trim().split(/\s+/);
  const [firstName, setFirstName] = useState(parts[0] || '');
  const [lastName, setLastName] = useState(parts.slice(1).join(' ') || '');
  const [countryCode, setCountryCode] = useState<CountryCode>(
    initialCountryCode ?? config.defaultCountryCode
  );
  const [phone, setPhone] = useState(initialPhone);
  const [password, setPassword] = useState('');
  const [photoUrl, setPhotoUrl] = useState(initialPhoto || '');
  const [defaultPayment, setDefaultPayment] = useState<PaymentMethod>('especes');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingVerifyPayload, setPendingVerifyPayload] = useState<{
    firstName: string;
    lastName: string;
    countryCode: CountryCode;
    phone: string;
    passwordHash: string;
    photoUrl: string;
    defaultPayment: PaymentMethod;
  } | null>(null);

  useEffect(() => {
    if (!initialCountryCode) {
      setCountryCode(config.defaultCountryCode);
    }
    setDefaultPayment((prev) =>
      payments.some((p) => p.id === prev) ? prev : payments[0]?.id ?? 'especes'
    );
  }, [config.mode, config.defaultCountryCode, initialCountryCode, payments]);

  const isFr = config.mode !== 'espana';
  const [touchedPhone, setTouchedPhone] = useState(false);
  const phoneCheck =
    touchedPhone || phone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(phone, countryCode, isFr)
      : null;

  const finalizePassengerPayload = async (
    payload: {
      firstName: string;
      lastName: string;
      countryCode: CountryCode;
      phone: string;
      passwordHash: string;
      photoUrl: string;
      defaultPayment: PaymentMethod;
    },
    verificationMethod?: 'email' | 'phone' | 'phone_skipped'
  ) => {
    setSaving(true);
    try {
      await onComplete({ ...payload, verificationMethod });
    } catch {
      setError(t.authError);
      setPendingVerifyPayload(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    logButtonAction('Finalizar registro pasajero');
    setError(null);
    setTouchedPhone(true);
    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !phone.trim() ||
      (!skipPasswordField && password.trim().length < 4)
    ) {
      setError(t.missingRequiredError);
      return;
    }
    const phoneRes = validateAndCorrectPhone(phone, countryCode, isFr);
    if (!phoneRes.valid) {
      setError(phoneRes.error || t.missingRequiredError);
      return;
    }
    if (phoneRes.normalized !== phone) setPhone(phoneRes.normalized);
    if (!photoUrl) {
      setError(
        isFr
          ? 'Veuillez ajouter votre photo de profil pour continuer.'
          : 'Por favor, sube tu foto de perfil para continuar.'
      );
      return;
    }
    void unlockAudio();
    const passwordHash = skipPasswordField ? '' : await hashPassword(password);
    const payload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      countryCode,
      phone: phoneRes.normalized,
      passwordHash,
      photoUrl,
      defaultPayment,
    };
    // Final verification step (Email or Mali +223 WhatsApp/SMS phone) at the end of registration
    setPendingVerifyPayload(payload);
  };

  if (pendingVerifyPayload) {
    return (
      <SignupVerificationScreen
        defaultLocale={isFr ? 'fr' : 'es'}
        countryCode={pendingVerifyPayload.countryCode}
        phone={pendingVerifyPayload.phone}
        email={userEmail}
        emailVerified={isEmailVerified}
        getFirebaseIdToken={getFirebaseIdToken}
        onSendEmailVerification={onSendEmailVerification}
        onRefreshEmailVerified={onRefreshEmailVerified}
        continueLabel={isFr ? 'Terminer mon inscription' : 'Finalizar mi registro'}
        onBack={() => setPendingVerifyPayload(null)}
        onComplete={(method) => void finalizePassengerPayload(pendingVerifyPayload, method)}
      />
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-neutral-950">
              {t.passengerRegTitle}
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              {t.passengerRegSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logButtonAction('Volver registro pasajero');
              void onSwitchRoleSignOut();
            }}
            className="rounded-xl bg-neutral-100 px-3 py-2 text-xs font-bold text-neutral-700"
          >
            {t.prevStepBtn}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-bold text-neutral-900">
              {t.firstNameLabel}
            </label>
            <input
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              maxLength={40}
              className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-neutral-900">
              {t.lastNameLabel}
            </label>
            <input
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              maxLength={50}
              className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-bold text-neutral-900">
            {t.phoneLabel}
          </label>
          <div className="mt-1 flex gap-2">
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value as CountryCode)}
              aria-label={t.phoneLabel}
              className="h-12 rounded-2xl border-2 border-neutral-200 bg-neutral-50 px-2.5 text-sm font-extrabold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            >
              <option value="+34">+34 ES</option>
              <option value="+223">+223 ML</option>
              <option value="+229">+229 BJ</option>
            </select>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError(null);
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
              className="h-12 flex-1 rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
          <FieldFeedback
            result={phoneCheck}
            isFr={isFr}
            showValidBadge={touchedPhone}
            validLabel={isFr ? 'Numéro valide' : 'Número válido'}
            onApplySuggestion={(val) => {
              setPhone(val);
              setError(null);
            }}
          />
        </div>

        {!skipPasswordField && (
          <div>
            <label className="block text-sm font-bold text-neutral-900">
              {t.passwordLabel}
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
            />
          </div>
        )}

        <PhotoPicker
          label={
            isFr
              ? 'Photo de profil (obligatoire)'
              : 'Foto de perfil (obligatoria)'
          }
          value={photoUrl}
          iconKind="camera"
          uploadLabel={t.uploadPhotoBtn}
          changeLabel={t.changePhotoBtn}
          onChange={(nextUrl) => {
            setPhotoUrl(nextUrl);
            setError(null);
          }}
        />

        <div>
          <label className="block text-sm font-bold text-neutral-900">
            {t.preferredPaymentLabel}
          </label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {payments.map((p) => {
              const selected = defaultPayment === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    logButtonAction(`Elegir pago registro pasajero: ${p.id}`);
                    setDefaultPayment(p.id);
                  }}
                  className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-sm font-extrabold ${
                    selected
                      ? 'border-[#00A651] bg-[#00A651] text-white'
                      : 'border-neutral-200 bg-white text-neutral-900'
                  }`}
                >
                  {selected && <Check className="h-4 w-4 shrink-0" />}
                  <span>{p.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-600">
            {error}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={saving}
        className="mt-6 flex h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-lg font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
      >
        {saving ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : (
          <>
            <span>{t.finishRegBtn}</span>
            <ArrowRight className="h-5 w-5" />
          </>
        )}
      </button>
    </form>
  );
}

interface DriverRegistrationWizardProps {
  config: AppModeConfig;
  initialName: string;
  initialPhoto?: string;
  initialPhone?: string;
  initialCountryCode?: CountryCode;
  skipPasswordField?: boolean;
  userEmail?: string;
  isEmailVerified?: boolean;
  onSendEmailVerification?: () => Promise<void>;
  onRefreshEmailVerified?: () => Promise<boolean>;
  onSubmitDriverDocs: (data: {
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
  }) => Promise<void>;
  getFirebaseIdToken?: () => Promise<string | null>;
  onSwitchRoleSignOut: () => Promise<void>;
}

export function DriverRegistrationWizard({
  config,
  initialName,
  initialPhoto = '',
  initialPhone = '',
  initialCountryCode,
  skipPasswordField = false,
  userEmail = '',
  isEmailVerified = false,
  onSendEmailVerification,
  onRefreshEmailVerified,
  getFirebaseIdToken,
  onSubmitDriverDocs,
  onSwitchRoleSignOut,
}: DriverRegistrationWizardProps) {
  const { t, mode, vehicles } = config;
  const parts = initialName.trim().split(/\s+/);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingVerifyDriver, setPendingVerifyDriver] = useState<
    Parameters<DriverRegistrationWizardProps['onSubmitDriverDocs']>[0] | null
  >(null);

  // Step 1
  const [firstName, setFirstName] = useState(parts[0] || '');
  const [lastName, setLastName] = useState(parts.slice(1).join(' ') || '');
  const [countryCode, setCountryCode] = useState<CountryCode>(
    initialCountryCode ?? config.defaultCountryCode
  );
  const [phone, setPhone] = useState(initialPhone);
  const [paymentPhone, setPaymentPhone] = useState(initialPhone);
  const [password, setPassword] = useState('');
  const [facePhoto, setFacePhoto] = useState(initialPhoto || '');

  // Step 2
  const [vehicleType, setVehicleType] = useState<VehicleType>('moto');
  const [vehicleBrand, setVehicleBrand] = useState(config.defaultVehicleBrand);
  const [vehicleModel, setVehicleModel] = useState(config.defaultVehicleModel);
  const [vehicleColor, setVehicleColor] = useState(config.defaultVehicleColor);
  const [vehicleYear, setVehicleYear] = useState('2023');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [vehiclePhotoUrl, setVehiclePhotoUrl] = useState('');

  // Step 3
  const [island, setIsland] = useState<CanaryIsland>('Gran Canaria');
  const [municipality, setMunicipality] = useState<string>(
    getCanaryIslandConfig('Gran Canaria').defaultMunicipality
  );
  const [iban, setIban] = useState('');
  const [company, setCompany] = useState(t.companyPlaceholder);
  const [licenseNumber, setLicenseNumber] = useState('');
  const [dniFrontPhoto, setDniFrontPhoto] = useState('');
  const [dniBackPhoto, setDniBackPhoto] = useState('');
  const [licensePhoto, setLicensePhoto] = useState('');

  useEffect(() => {
    if (!initialCountryCode) {
      setCountryCode(config.defaultCountryCode);
    }
    setVehicleBrand(config.defaultVehicleBrand);
    setVehicleModel(config.defaultVehicleModel);
    setVehicleColor(config.defaultVehicleColor);
    setCompany(t.companyPlaceholder);
  }, [
    config.mode,
    config.defaultCountryCode,
    config.defaultVehicleBrand,
    config.defaultVehicleModel,
    config.defaultVehicleColor,
    initialCountryCode,
    t.companyPlaceholder,
  ]);

  const isFr = mode !== 'espana';
  const [touchedPhone, setTouchedPhone] = useState(false);
  const [touchedPayPhone, setTouchedPayPhone] = useState(false);
  const phoneCheck =
    touchedPhone || phone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(phone, countryCode, isFr)
      : null;
  const payPhoneCheck =
    touchedPayPhone || paymentPhone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(paymentPhone, countryCode, isFr)
      : null;

  const handleNext = () => {
    logButtonAction(`Siguiente paso registro conductor: ${step} -> ${step + 1}`);
    setError(null);
    if (step === 1) {
      setTouchedPhone(true);
      if (
        !firstName.trim() ||
        !lastName.trim() ||
        !phone.trim() ||
        (!skipPasswordField && password.trim().length < 4) ||
        !facePhoto
      ) {
        setError(t.missingRequiredError);
        return;
      }
      const phoneRes = validateAndCorrectPhone(phone, countryCode, isFr);
      if (!phoneRes.valid) {
        setError(phoneRes.error || t.missingRequiredError);
        return;
      }
      if (phoneRes.normalized !== phone) setPhone(phoneRes.normalized);
      if (!paymentPhone.trim()) {
        setPaymentPhone(phoneRes.normalized);
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setTouchedPayPhone(true);
      if (
        !vehicleBrand.trim() ||
        !vehicleModel.trim() ||
        !vehicleColor.trim() ||
        !vehicleYear.trim() ||
        !vehiclePlate.trim() ||
        !vehiclePhotoUrl ||
        (mode !== 'espana' && !paymentPhone.trim())
      ) {
        setError(t.missingRequiredError);
        return;
      }
      if (paymentPhone.trim()) {
        const payRes = validateAndCorrectPhone(paymentPhone, countryCode, isFr);
        if (!payRes.valid) {
          setError(
            payRes.error ||
              (isFr ? 'Numéro Orange Money invalide.' : 'Número de pago no válido.')
          );
          return;
        }
        if (payRes.normalized !== paymentPhone) setPaymentPhone(payRes.normalized);
      }
      setStep(3);
    }
  };

  const finalizeDriverPayload = async (
    payload: Parameters<DriverRegistrationWizardProps['onSubmitDriverDocs']>[0],
    verificationMethod?: 'email' | 'phone' | 'phone_skipped'
  ) => {
    setSaving(true);
    try {
      await onSubmitDriverDocs({ ...payload, verificationMethod });
    } catch {
      setError(t.authError);
      setPendingVerifyDriver(null);
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    logButtonAction('Finalizar registro conductor');
    setError(null);
    if (
      !licenseNumber.trim() ||
      !dniFrontPhoto ||
      !dniBackPhoto ||
      !licensePhoto
    ) {
      setError(t.missingRequiredError);
      return;
    }
    const cleanPhone = validateAndCorrectPhone(phone, countryCode, isFr).normalized || phone.trim();
    const cleanPayPhone = (
      validateAndCorrectPhone(paymentPhone || phone, countryCode, isFr).normalized ||
      paymentPhone.trim() ||
      cleanPhone
    ).slice(0, 24);
    void unlockAudio();
    const passwordHash = skipPasswordField ? '' : await hashPassword(password);
    const payload: Parameters<DriverRegistrationWizardProps['onSubmitDriverDocs']>[0] = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      countryCode,
      phone: cleanPhone,
      paymentPhone: cleanPayPhone,
      passwordHash,
      photoUrl: facePhoto,
      vehicleType,
      vehicleBrand: vehicleBrand.trim(),
      vehicleModel: vehicleModel.trim(),
      vehicleColor: vehicleColor.trim(),
      vehicleYear: vehicleYear.trim(),
      vehiclePlate: vehiclePlate.trim().toUpperCase(),
      vehiclePhotoUrl,
      company: company.trim() || t.companyPlaceholder,
      licenseNumber: licenseNumber.trim().toUpperCase(),
      dniFrontPhoto,
      dniBackPhoto,
      licensePhoto,
      ...(mode === 'espana'
        ? {
            island,
            municipality:
              municipality.trim() ||
              getCanaryIslandConfig(island).defaultMunicipality,
            iban: iban.replace(/\s+/g, '').toUpperCase().slice(0, 34),
          }
        : {}),
    };
    // Final verification step (Email or Mali +223 WhatsApp/SMS phone) at the end of registration
    setPendingVerifyDriver(payload);
  };

  if (pendingVerifyDriver) {
    return (
      <SignupVerificationScreen
        defaultLocale={isFr ? 'fr' : 'es'}
        countryCode={pendingVerifyDriver.countryCode}
        phone={pendingVerifyDriver.phone}
        email={userEmail}
        emailVerified={isEmailVerified}
        getFirebaseIdToken={getFirebaseIdToken}
        onSendEmailVerification={onSendEmailVerification}
        onRefreshEmailVerified={onRefreshEmailVerified}
        continueLabel={isFr ? 'Terminer mon inscription' : 'Finalizar mi registro'}
        onBack={() => setPendingVerifyDriver(null)}
        onComplete={(method) => void finalizeDriverPayload(pendingVerifyDriver, method)}
      />
    );
  }

  return (
    <form
      onSubmit={(e) => void handleFinish(e)}
      className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-5 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]"
    >
      <div>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-neutral-950">
              {t.driverRegTitle}
            </h2>
            <p className="text-sm font-bold text-[#00A651]">
              {t.stepOfPrefix} {step} {t.stepWord} 4
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logButtonAction(`Atrás registro conductor (paso ${step})`);
              if (step > 1) {
                setStep((s) => (s - 1) as 1 | 2);
              } else {
                void onSwitchRoleSignOut();
              }
            }}
            className="flex h-10 items-center gap-1 rounded-xl bg-neutral-100 px-3 text-xs font-extrabold text-neutral-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.prevStepBtn}</span>
          </button>
        </div>

        {/* 4-step Progress Bar */}
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-colors ${
                idx <= step ? 'bg-[#00A651]' : 'bg-neutral-200'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="mt-5 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.firstNameLabel}
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  maxLength={40}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.lastNameLabel}
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  maxLength={50}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.phoneLabel}
              </label>
              <div className="mt-1 flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value as CountryCode)}
                  aria-label={t.phoneLabel}
                  className="h-12 rounded-2xl border-2 border-neutral-200 bg-neutral-50 px-2.5 text-sm font-extrabold text-neutral-950 focus:border-[#00A651] focus:outline-none"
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
                    setError(null);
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
                  className="h-12 flex-1 rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
              <FieldFeedback
                result={phoneCheck}
                isFr={isFr}
                showValidBadge={touchedPhone}
                validLabel={isFr ? 'Numéro valide' : 'Número válido'}
                onApplySuggestion={(val) => {
                  setPhone(val);
                  setError(null);
                }}
              />
            </div>

            {!skipPasswordField && (
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.passwordLabel}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            )}

            <PhotoPicker
              label={t.facePhotoReqLabel}
              value={facePhoto}
              iconKind="camera"
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setFacePhoto}
            />
          </div>
        )}

        {step === 2 && (
          <div className="mt-5 space-y-3.5">
            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.vehicleTypeLabel}
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {vehicles.map((v) => {
                  const selected = vehicleType === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        logButtonAction(`Elegir vehículo registro conductor: ${v.id}`);
                        setVehicleType(v.id);
                      }}
                      className={`flex flex-col items-center rounded-2xl border-2 p-2 ${
                        selected
                          ? 'border-[#00A651] bg-emerald-50'
                          : 'border-neutral-200 bg-white'
                      }`}
                    >
                      <img
                        src={v.image}
                        alt={v.label}
                        className="h-10 w-full object-contain mix-blend-multiply"
                      />
                      <span className="mt-1 text-sm font-extrabold text-neutral-950">
                        {v.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.brandLabel}
                </label>
                <input
                  type="text"
                  value={vehicleBrand}
                  onChange={(e) => setVehicleBrand(e.target.value)}
                  maxLength={40}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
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
                  maxLength={50}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.colorLabel}
                </label>
                <input
                  type="text"
                  value={vehicleColor}
                  onChange={(e) => setVehicleColor(e.target.value)}
                  maxLength={30}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-neutral-900">
                  {t.yearLabel}
                </label>
                <input
                  type="text"
                  value={vehicleYear}
                  onChange={(e) => setVehicleYear(e.target.value)}
                  maxLength={6}
                  className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
              </div>
            </div>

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
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 font-mono text-base font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {mode === 'espana' ? t.paymentPhoneLabel : 'Numéro Orange Money (obligatoire)'}
              </label>
              <input
                type="tel"
                value={paymentPhone}
                onChange={(e) => {
                  setPaymentPhone(e.target.value);
                  setError(null);
                }}
                onBlur={() => {
                  setTouchedPayPhone(true);
                  const res = validateAndCorrectPhone(paymentPhone, countryCode, isFr);
                  if (res.valid && res.normalized !== paymentPhone) {
                    setPaymentPhone(res.normalized);
                  }
                }}
                maxLength={24}
                placeholder={config.paymentPhonePlaceholder}
                className="mt-1 h-12 w-full rounded-2xl border-2 border-[#FF6600]/40 bg-orange-50/40 px-3.5 text-base font-semibold tabular-nums text-neutral-950 focus:border-[#FF6600] focus:outline-none"
              />
              <FieldFeedback
                result={payPhoneCheck}
                isFr={isFr}
                showValidBadge={touchedPayPhone}
                validLabel={isFr ? 'Numéro Orange Money valide' : 'Número válido'}
                onApplySuggestion={(val) => {
                  setPaymentPhone(val);
                  setError(null);
                }}
              />
            </div>

            <PhotoPicker
              label={t.vehiclePhotoLabel}
              value={vehiclePhotoUrl}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setVehiclePhotoUrl}
            />
          </div>
        )}

        {step === 3 && (
          <div className="mt-5 space-y-3.5">
            {mode === 'espana' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.islandLabel}
                    </label>
                    <select
                      value={island}
                      onChange={(e) => {
                        const next = e.target.value as CanaryIsland;
                        setIsland(next);
                        setMunicipality(getCanaryIslandConfig(next).defaultMunicipality);
                      }}
                      className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 bg-white px-3 text-sm font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                    >
                      {CANARY_ISLANDS.map((isl) => (
                        <option key={isl} value={isl}>
                          {isl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.municipalityLabel}
                    </label>
                    <input
                      type="text"
                      list="reg-canary-municipalities"
                      value={municipality}
                      onChange={(e) => setMunicipality(e.target.value)}
                      maxLength={60}
                      className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3 text-sm font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                    />
                    <datalist id="reg-canary-municipalities">
                      {getCanaryIslandConfig(island).municipalities.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>
                </div>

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
                    className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 font-mono text-sm font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.companyLabel}
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                maxLength={60}
                placeholder={t.companyPlaceholder}
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 text-base font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-neutral-900">
                {t.licenseNumberLabel}
              </label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                maxLength={40}
                placeholder={config.defaultLicensePlaceholder}
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 px-3.5 font-mono text-base font-bold uppercase text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            <PhotoPicker
              label={t.dniFrontLabel}
              value={dniFrontPhoto}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setDniFrontPhoto}
            />

            <PhotoPicker
              label={t.dniBackLabel}
              value={dniBackPhoto}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setDniBackPhoto}
            />

            <PhotoPicker
              label={t.licensePhotoLabel}
              value={licensePhoto}
              uploadLabel={t.uploadPhotoBtn}
              changeLabel={t.changePhotoBtn}
              allowTestPlaceholder={import.meta.env.DEV && mode === 'espana'}
              onChange={setLicensePhoto}
            />
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-600">
            {error}
          </p>
        )}
      </div>

      {step < 3 ? (
        <button
          type="button"
          onClick={handleNext}
          className="mt-6 flex h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-neutral-950 text-lg font-extrabold text-[#FCD116] shadow-lg active:scale-[0.98]"
        >
          <span>{t.nextStepBtn}</span>
          <ArrowRight className="h-5 w-5" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={saving}
          className="mt-6 flex h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-lg font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
        >
          {saving ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <>
              <FileCheck className="h-5 w-5" />
              <span>{t.finishRegBtn}</span>
            </>
          )}
        </button>
      )}
    </form>
  );
}

interface DriverVerificationPendingProps {
  config: AppModeConfig;
  driverName: string;
  vehiclePlate: string;
  onAutoApproveTest: () => Promise<void>;
  onSwitchRoleSignOut: () => Promise<void>;
}

export function DriverVerificationPending({
  config,
  driverName,
  vehiclePlate,
  onAutoApproveTest,
  onSwitchRoleSignOut,
}: DriverVerificationPendingProps) {
  const { t, mode } = config;
  const [approving, setApproving] = useState(false);

  return (
    <div className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-6 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
      <div>
        <div className="flex items-center justify-between text-left">
          <p className="text-sm font-extrabold text-[#00A651]">
            {t.stepOfPrefix} 4 {t.stepWord} 4
          </p>
          <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">
            {driverName} · {vehiclePlate}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="h-2 rounded-full bg-[#00A651]" />
          ))}
        </div>

        <div className="mx-auto mt-14 flex h-24 w-24 items-center justify-center rounded-full bg-amber-100 text-amber-600">
          <Clock className="h-12 w-12" />
        </div>
        <h2 className="mt-6 text-3xl font-extrabold text-neutral-950">
          {t.waitingVerifyTitle}
        </h2>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1.5 font-mono text-xs font-extrabold text-amber-900 ring-1 ring-amber-300">
          <span>en_attente_validation</span>
        </div>
        <p className="mt-3 text-base leading-relaxed text-neutral-600">
          {t.waitingVerifyDesc}
        </p>
      </div>

      <div className="mt-6 space-y-3">
        {import.meta.env.DEV && mode === 'espana' && (
          <button
            type="button"
            disabled={approving}
            onClick={async () => {
              logButtonAction('Aprobar automáticamente conductor test');
              setApproving(true);
              try {
                await onAutoApproveTest();
              } finally {
                setApproving(false);
              }
            }}
            className="flex h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FCD116] px-4 text-base font-extrabold text-neutral-950 shadow-lg active:scale-[0.98]"
          >
            {approving ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <Zap className="h-5 w-5" />
                <span>{t.autoApproveTestBtn}</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            logButtonAction('Cerrar sesión desde verificación pendiente');
            void onSwitchRoleSignOut();
          }}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-red-600 text-base font-extrabold text-white active:scale-[0.98]"
        >
          {t.switchRoleSignOutBtn}
        </button>
      </div>
    </div>
  );
}

interface RoleMismatchPromptProps {
  config: AppModeConfig;
  existingRole: UserMode;
  requestedRole: UserMode;
  onContinueExisting: () => void;
  onResetAndRegisterNew: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function RoleMismatchPrompt({
  config,
  existingRole,
  requestedRole,
  onContinueExisting,
  onResetAndRegisterNew,
  onSignOut,
}: RoleMismatchPromptProps) {
  const { t } = config;
  const [resetting, setResetting] = useState(false);

  const existingLabel = existingRole === 'driver' ? t.roleDriver : t.rolePassenger;
  const requestedLabel = requestedRole === 'driver' ? t.roleDriver : t.rolePassenger;

  return (
    <div className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-neutral-950 px-6 pb-8 pt-12 text-white">
      <div>
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FCD116] text-neutral-950">
          {requestedRole === 'driver' ? (
            <Car className="h-9 w-9" />
          ) : (
            <User className="h-9 w-9" />
          )}
        </div>
        <h2 className="mt-6 text-3xl font-extrabold leading-tight">
          {t.roleConflictTitle}
        </h2>
        <p className="mt-3 text-base text-neutral-300">
          {existingLabel} → {requestedLabel}
        </p>
      </div>

      <div className="mt-6 space-y-3">
        <button
          type="button"
          disabled={resetting}
          onClick={async () => {
            logButtonAction(`Reiniciar rol y registrar nuevo: ${requestedRole}`);
            setResetting(true);
            try {
              await onResetAndRegisterNew();
            } finally {
              setResetting(false);
            }
          }}
          className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] px-4 text-base font-extrabold text-white shadow-lg active:scale-[0.98]"
        >
          {resetting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <span>
              {t.roleConflictResetBtn} ({requestedLabel})
            </span>
          )}
        </button>

        <button
          type="button"
          disabled={resetting}
          onClick={() => {
            logButtonAction(`Entrar en cuenta existente: ${existingRole}`);
            onContinueExisting();
          }}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-white px-4 text-base font-extrabold text-neutral-950 active:scale-[0.98]"
        >
          {t.roleConflictContinueBtn} ({existingLabel})
        </button>

        <button
          type="button"
          disabled={resetting}
          onClick={() => {
            logButtonAction('Volver desde conflicto de rol');
            void onSignOut();
          }}
          className="flex h-12 w-full items-center justify-center rounded-2xl bg-white/10 text-sm font-bold text-neutral-300"
        >
          {t.backBtn}
        </button>
      </div>
    </div>
  );
}

interface EmailVerificationPendingProps {
  config: AppModeConfig;
  email: string;
  phoneAlreadyVerified?: boolean;
  onResend: () => Promise<void>;
  onRefreshVerified: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
}

export function EmailVerificationPending({
  config,
  email,
  phoneAlreadyVerified = false,
  onResend,
  onRefreshVerified,
  onSignOut,
}: EmailVerificationPendingProps) {
  const isFr = config.mode !== 'espana';
  const [busy, setBusy] = useState<'resend' | 'check' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div
      className="pb-safe relative flex h-full w-full flex-col justify-between overflow-y-auto bg-[#030A05] px-6 pb-8 pt-[max(2rem,env(safe-area-inset-top))] text-center text-white"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(20, 128, 62, 0.50) 0%, rgba(8, 52, 26, 0.55) 36%, rgba(3, 10, 5, 1) 80%)',
      }}
    >
      {/* Subtle Mali tricolor top accent strip */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-20 flex h-[3px] w-full opacity-90"
      >
        <span className="flex-1 bg-[#14B53A]" />
        <span className="flex-1 bg-[#FCD116]" />
        <span className="flex-1 bg-[#CE1126]" />
      </div>

      <div className="mx-auto w-full max-w-md">
        <div className="mx-auto mt-8 flex h-20 w-20 items-center justify-center rounded-3xl border border-emerald-400/30 bg-emerald-500/15 text-[#34D399]">
          <Mail className="h-10 w-10" />
        </div>

        {phoneAlreadyVerified && (
          <div className="mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-[#6EE7B7]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {isFr ? 'Numéro vérifié — profil enregistré' : 'Número verificado — perfil guardado'}
            </span>
          </div>
        )}

        <h2 className="mt-5 text-2xl font-extrabold text-white">
          {isFr ? 'Vérifie ton adresse email' : 'Verifica tu correo electrónico'}
        </h2>
        <p className="mt-2 text-sm font-semibold text-neutral-300">
          {isFr
            ? `Un lien de confirmation a été envoyé à `
            : `Hemos enviado un enlace de confirmación a `}
          <span className="break-all font-extrabold text-white">{email}</span>
        </p>
        <p className="mt-3 text-xs leading-relaxed text-neutral-400">
          {phoneAlreadyVerified
            ? isFr
              ? 'Ton inscription est bien enregistrée. Confirme maintenant ton e-mail (pense aux spams) pour débloquer les courses et la messagerie.'
              : 'Tu registro ya está guardado. Confirma ahora tu correo (revisa spam) para activar los viajes y los mensajes.'
            : isFr
              ? 'Ouvre ton email (pense à vérifier les spams), clique sur le lien de confirmation, puis appuie sur le bouton ci-dessous.'
              : 'Abre tu correo (revisa también spam), pulsa el enlace de verificación y luego pulsa el botón de abajo.'}
        </p>
        {feedback && (
          <p className="mt-4 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-100">
            {feedback}
          </p>
        )}
      </div>

      <div className="mx-auto mt-6 w-full max-w-md space-y-2.5 rounded-[28px] border border-white/12 bg-black/45 p-4 shadow-2xl backdrop-blur-xl">
        <button
          type="button"
          disabled={busy !== null}
          onClick={async () => {
            setBusy('check');
            setFeedback(null);
            try {
              const ok = await onRefreshVerified();
              if (!ok) {
                setFeedback(
                  isFr
                    ? 'Email pas encore vérifié. Clique sur le lien reçu dans ta boîte mail.'
                    : 'Correo aún no verificado. Pulsa el enlace que recibiste en tu bandeja.'
                );
              }
            } finally {
              setBusy(null);
            }
          }}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/30 disabled:opacity-60 active:scale-[0.98]"
        >
          {busy === 'check' ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <>
              <RefreshCw className="h-4 w-4" />
              <span>{isFr ? 'J’ai vérifié mon email' : 'Ya he verificado mi email'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={async () => {
            setBusy('resend');
            setFeedback(null);
            try {
              await onResend();
              setFeedback(
                isFr ? 'Nouvel email envoyé !' : '¡Nuevo email enviado!'
              );
            } catch {
              setFeedback(
                isFr
                  ? 'Attends quelques secondes avant de renvoyer.'
                  : 'Espera unos segundos antes de reenviar.'
              );
            } finally {
              setBusy(null);
            }
          }}
          className="flex h-12 w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-sm font-extrabold text-white disabled:opacity-60 active:scale-[0.98]"
        >
          {busy === 'resend' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <span>{isFr ? 'Renvoyer l’email' : 'Reenviar email'}</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="flex h-11 w-full items-center justify-center rounded-full text-sm font-bold text-red-300"
        >
          {config.t.signOutButton}
        </button>
      </div>
    </div>
  );
}

interface ResetPasswordScreenProps {
  config: AppModeConfig;
  oobCode: string;
  onVerifyCode: (code: string) => Promise<string>;
  onConfirmPassword: (code: string, newPassword: string) => Promise<void>;
  onBackToLogin: () => void;
}

export function ResetPasswordScreen({
  config,
  oobCode,
  onVerifyCode,
  onConfirmPassword,
  onBackToLogin,
}: ResetPasswordScreenProps) {
  const isFr = config.mode !== 'espana';
  const [checking, setChecking] = useState(true);
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    setChecking(true);
    setError(null);
    onVerifyCode(oobCode)
      .then((emailAddr) => {
        if (!active) return;
        setTargetEmail(emailAddr);
        setChecking(false);
      })
      .catch(() => {
        if (!active) return;
        setError(
          isFr
            ? 'Ce lien de réinitialisation est invalide ou a expiré.'
            : 'Este enlace de restablecimiento no es válido o ha caducado.'
        );
        setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [oobCode, onVerifyCode, isFr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError(
        isFr
          ? 'Le mot de passe doit contenir au moins 6 caractères.'
          : 'La contraseña debe tener al menos 6 caracteres.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        isFr
          ? 'Les mots de passe ne correspondent pas.'
          : 'Las contraseñas no coinciden.'
      );
      return;
    }
    setSaving(true);
    try {
      await onConfirmPassword(oobCode, newPassword);
      setDone(true);
    } catch {
      setError(
        isFr
          ? 'Impossible de mettre à jour le mot de passe. Demande un nouveau lien.'
          : 'No se pudo actualizar la contraseña. Solicita un nuevo enlace.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-safe flex h-full w-full flex-col justify-between overflow-y-auto bg-white px-6 pb-8 pt-[max(2rem,env(safe-area-inset-top))]">
      <div>
        <div className="flex items-center gap-2">
          <BrandPinMark size="sm" />
          <span className="text-lg font-extrabold tracking-tight text-neutral-950">
            Bamada
          </span>
        </div>

        <div className="mt-10 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-[#00A651]">
            <KeyRound className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-neutral-950">
            {isFr ? 'Nouveau mot de passe' : 'Nueva contraseña'}
          </h1>
          {targetEmail && !done && (
            <p className="mt-1 text-sm font-semibold text-neutral-500">
              {targetEmail}
            </p>
          )}
        </div>

        {checking ? (
          <div className="mt-10 flex flex-col items-center gap-3 text-neutral-500">
            <Loader2 className="h-8 w-8 animate-spin text-[#00A651]" />
            <p className="text-sm font-semibold">
              {isFr ? 'Vérification du lien…' : 'Verificando enlace…'}
            </p>
          </div>
        ) : done ? (
          <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center text-[#008A43]">
            <Check className="mx-auto h-10 w-10" />
            <p className="mt-2 text-base font-extrabold">
              {isFr
                ? 'Mot de passe mis à jour !'
                : '¡Contraseña actualizada!'}
            </p>
            <p className="mt-1 text-xs font-semibold">
              {isFr
                ? 'Tu peux maintenant te connecter avec ton nouveau mot de passe.'
                : 'Ya puedes iniciar sesión con tu nueva contraseña.'}
            </p>
          </div>
        ) : !targetEmail ? (
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-sm font-bold text-red-700">
            {error}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-extrabold text-neutral-700">
                {isFr ? 'Nouveau mot de passe' : 'Nueva contraseña'}
              </label>
              <div className="relative mt-1">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={isFr ? 'Minimum 6 caractères' : 'Mínimo 6 caracteres'}
                  className="h-12 w-full rounded-2xl border-2 border-neutral-200 bg-white pl-3.5 pr-11 text-sm font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-500"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-neutral-700">
                {isFr ? 'Confirmer le mot de passe' : 'Confirmar contraseña'}
              </label>
              <input
                type={showPass ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 h-12 w-full rounded-2xl border-2 border-neutral-200 bg-white px-3.5 text-sm font-semibold text-neutral-950 focus:border-[#00A651] focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-lg disabled:opacity-60 active:scale-[0.98]"
            >
              {saving ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <span>{isFr ? 'Enregistrer le mot de passe' : 'Guardar contraseña'}</span>
              )}
            </button>
          </form>
        )}
      </div>

      <button
        type="button"
        onClick={onBackToLogin}
        className="mt-6 flex h-12 w-full items-center justify-center rounded-2xl bg-neutral-100 text-sm font-extrabold text-neutral-900 active:scale-[0.98]"
      >
        {isFr ? 'Retour à la connexion' : 'Volver a iniciar sesión'}
      </button>
    </div>
  );
}

