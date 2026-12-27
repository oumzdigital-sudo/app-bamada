import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatMaliDisplay,
  isOrangeSmsEnabled,
  isOrangeSmsOtpConfigured,
  sendMaliSmsOtp,
  sendMaliWhatsAppOtp,
  verifyMaliSmsOtp,
  type SmsOtpChannel,
  type SmsOtpLocale,
  type SmsOtpPurpose,
} from '../services/orangeSmsOtpService';
import { validateAndCorrectPhone } from '../utils/validation';
import { FieldFeedback } from './FieldFeedback';

interface MaliSmsVerifyScreenProps {
  defaultLocale?: SmsOtpLocale;
  purpose?: SmsOtpPurpose;
  initialPhone?: string;
  getFirebaseIdToken?: () => Promise<string | null>;
  allowSkipWhenUnconfigured?: boolean;
  onSkip?: () => void;
  continueLabel?: string;
  onBack: () => void;
  onVerified?: (phoneE164: string, verificationId?: string) => void;
  onContinue?: (phoneE164: string, verificationId?: string) => void;
}

function MaliFlagBadge() {
  return (
    <svg
      viewBox="0 0 18 12"
      className="h-3.5 w-[21px] shrink-0 overflow-hidden rounded-[3px] shadow-sm"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="6" height="12" fill="#14B53A" />
      <rect x="6" y="0" width="6" height="12" fill="#FCD116" />
      <rect x="12" y="0" width="6" height="12" fill="#CE1126" />
    </svg>
  );
}

export function MaliSmsVerifyScreen({
  defaultLocale = 'fr',
  purpose = 'verify_phone',
  initialPhone = '',
  getFirebaseIdToken,
  allowSkipWhenUnconfigured = false,
  onSkip,
  continueLabel,
  onBack,
  onVerified,
  onContinue,
}: MaliSmsVerifyScreenProps) {
  const [locale, setLocale] = useState<SmsOtpLocale>(defaultLocale);
  const isFr = locale === 'fr';
  const configured = isOrangeSmsOtpConfigured();
  const smsEnabled = isOrangeSmsEnabled();
  const isSignupStep = purpose === 'signup';

  const [channel, setChannel] = useState<SmsOtpChannel>('whatsapp');
  const [step, setStep] = useState<'phone' | 'code' | 'verified'>('phone');
  const [phone, setPhone] = useState(initialPhone);
  const [sentPhoneE164, setSentPhoneE164] = useState('');
  const [touchedPhone, setTouchedPhone] = useState(false);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [expiresLeft, setExpiresLeft] = useState(0);
  const [verificationId, setVerificationId] = useState<string | undefined>(undefined);

  const isWhatsApp = channel === 'whatsapp';

  const phoneCheck =
    touchedPhone || phone.replace(/\D/g, '').length >= 3
      ? validateAndCorrectPhone(phone, '+223', isFr)
      : null;

  useEffect(() => {
    if (cooldownLeft <= 0 && expiresLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setExpiresLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft > 0, expiresLeft > 0]);

  const formatMmSs = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setTouchedPhone(true);
    setErrorMsg(null);
    setInfoMsg(null);

    if (channel === 'sms' && !smsEnabled) {
      setErrorMsg(
        isFr
          ? 'SMS Orange Mali sera activé dès réception de la carte SIM. Utilisez WhatsApp.'
          : 'SMS Orange Mali se activará cuando haya SIM disponible. Usa WhatsApp.',
      );
      return;
    }

    const check = validateAndCorrectPhone(phone, '+223', isFr);
    if (!check.valid) {
      setErrorMsg(
        check.error ||
          (isFr
            ? 'Veuillez saisir un numéro malien (+223) valide.'
            : 'Introduce un número de Malí (+223) válido.'),
      );
      return;
    }

    setPhone(check.normalized);
    setLoading(true);
    try {
      const firebaseIdToken = getFirebaseIdToken ? (await getFirebaseIdToken()) || undefined : undefined;
      const res = isWhatsApp
        ? await sendMaliWhatsAppOtp({
            phone: check.normalized,
            purpose,
            locale,
            firebaseIdToken,
          })
        : await sendMaliSmsOtp({
            phone: check.normalized,
            purpose,
            locale,
            firebaseIdToken,
          });

      if (!res.ok) {
        if (res.retryAfterSeconds && res.errorCode === 'RATE_LIMIT_RESEND') {
          setCooldownLeft(res.retryAfterSeconds);
        }
        setErrorMsg(
          res.message ||
            (isFr
              ? 'Impossible d’envoyer le code.'
              : 'No se pudo enviar el código.'),
        );
        return;
      }

      setSentPhoneE164(res.phone || `+223${check.normalized.replace(/\D/g, '')}`);
      setCooldownLeft(res.resendCooldownSeconds ?? 60);
      setExpiresLeft(res.expiresInSeconds ?? 300);
      setAttemptsRemaining(5);
      setCode('');
      setStep('code');
      setInfoMsg(
        isWhatsApp
          ? isFr
            ? 'Code à 6 chiffres envoyé sur WhatsApp. Valable 5 minutes.'
            : 'Código de 6 cifras enviado por WhatsApp. Válido durante 5 minutos.'
          : isFr
            ? 'Code SMS à 6 chiffres envoyé via Orange Mali. Valable 5 minutes.'
            : 'Código SMS de 6 cifras enviado por Orange Mali. Válido durante 5 minutos.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (code.length !== 6) {
      setErrorMsg(
        isFr
          ? 'Saisissez les 6 chiffres du code reçu.'
          : 'Introduce las 6 cifras del código recibido.',
      );
      return;
    }

    setLoading(true);
    try {
      const targetPhone = sentPhoneE164 || phone;
      const firebaseIdToken = getFirebaseIdToken ? (await getFirebaseIdToken()) || undefined : undefined;
      const res = await verifyMaliSmsOtp({
        phone: targetPhone,
        code,
        purpose,
        locale,
        firebaseIdToken,
      });

      if (!res.ok || !res.verified) {
        if (typeof res.attemptsRemaining === 'number') {
          setAttemptsRemaining(res.attemptsRemaining);
        }
        setErrorMsg(
          res.message ||
            (isFr ? 'Code incorrect.' : 'Código incorrecto.'),
        );
        return;
      }

      const verifiedPhone = res.phone || targetPhone;
      setSentPhoneE164(verifiedPhone);
      setVerificationId(res.verificationId);
      setStep('verified');
      onVerified?.(verifiedPhone, res.verificationId);
    } finally {
      setLoading(false);
    }
  };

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
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={isFr ? 'Retour' : 'Volver'}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white backdrop-blur-sm active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/30 px-3 py-1.5 backdrop-blur-sm">
            <MaliFlagBadge />
            <span className="text-xs font-extrabold tracking-wide text-white">
              Mali • +223
            </span>
          </div>

          <div className="flex rounded-full border border-white/12 bg-white/[0.06] p-0.5">
            <button
              type="button"
              onClick={() => setLocale('fr')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-all ${
                isFr ? 'bg-[#18B84A] text-white shadow-sm' : 'text-neutral-300'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setLocale('es')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-all ${
                !isFr ? 'bg-[#18B84A] text-white shadow-sm' : 'text-neutral-300'
              }`}
            >
              ES
            </button>
          </div>
        </div>

        {/* Title */}
        <div className="mt-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/15 text-[#34D399]">
            {step === 'verified' ? (
              <ShieldCheck className="h-7 w-7" />
            ) : isWhatsApp ? (
              <MessageCircle className="h-7 w-7" />
            ) : (
              <MessageSquareText className="h-7 w-7" />
            )}
          </div>
          <h1 className="mt-3 text-balance text-2xl font-extrabold tracking-tight text-white">
            {step === 'verified'
              ? isFr
                ? 'Numéro vérifié !'
                : '¡Número verificado!'
              : step === 'code'
                ? isFr
                  ? isWhatsApp
                    ? 'Entrez le code WhatsApp'
                    : 'Entrez le code SMS'
                  : isWhatsApp
                    ? 'Introduce el código WhatsApp'
                    : 'Introduce el código SMS'
                : isFr
                  ? 'Vérifier mon numéro (+223)'
                  : 'Verificar mi número (+223)'}
          </h1>
          <p className="mt-1.5 text-sm font-medium text-neutral-300">
            {step === 'verified'
              ? isFr
                ? `Votre numéro malien est confirmé via ${isWhatsApp ? 'WhatsApp' : 'SMS Orange Mali'}.`
                : `Tu número de Malí ha sido confirmado por ${isWhatsApp ? 'WhatsApp' : 'SMS Orange Mali'}.`
              : step === 'code'
                ? isFr
                  ? `Code à 6 chiffres envoyé au ${formatMaliDisplay(sentPhoneE164)} via ${isWhatsApp ? 'WhatsApp' : 'SMS Orange'}.`
                  : `Código de 6 cifras enviado al ${formatMaliDisplay(sentPhoneE164)} por ${isWhatsApp ? 'WhatsApp' : 'SMS Orange'}.`
                : isSignupStep
                  ? isFr
                    ? 'Dernière étape : vérifiez votre numéro +223 avec un code à 6 chiffres.'
                    : 'Último paso: verifica tu número +223 con un código de 6 cifras.'
                  : isFr
                    ? 'Seuls les numéros déjà inscrits dans Bamada peuvent recevoir un code.'
                    : 'Solo los números ya registrados en Bamada pueden recibir un código.'}
          </p>
        </div>

        {!configured && step !== 'verified' && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/15 p-3.5 text-amber-100">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <p className="text-xs font-semibold leading-relaxed">
              {isFr
                ? 'WhatsApp Business Cloud API n’est pas encore activé sur le serveur. Configurez VITE_SMS_EDGE_FUNCTION_URL et les secrets Supabase (voir README_WHATSAPP_META.md).'
                : 'WhatsApp Business Cloud API aún no está activado en el servidor. Configura VITE_SMS_EDGE_FUNCTION_URL y los secretos en Supabase (ver README_WHATSAPP_META.md).'}
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-400/35 bg-red-500/15 p-3.5 text-red-100">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
            <p className="text-sm font-semibold leading-snug">{errorMsg}</p>
          </div>
        )}

        {infoMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-3.5 text-[#6EE7B7]">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-xs font-bold leading-snug">{infoMsg}</p>
          </div>
        )}

        {/* Main Frosted Dark Card */}
        <div className="mt-5 rounded-[28px] border border-white/12 bg-black/45 p-4 shadow-2xl backdrop-blur-xl">
          {step === 'phone' && (
            <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-4">
              {/* Channel selector: WhatsApp first (active), Orange SMS secondary (disabled until SIM) */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-neutral-200">
                  {isFr ? 'Canal de réception du code' : 'Canal para recibir el código'}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setChannel('whatsapp');
                    setErrorMsg(null);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all ${
                    isWhatsApp
                      ? 'border-[#20C95A]/60 bg-emerald-500/15 shadow-sm'
                      : 'border-white/12 bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#18B84A] text-white">
                      <MessageCircle className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          WhatsApp
                        </span>
                        <span className="rounded-md bg-[#18B84A]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6EE7B7]">
                          {isFr ? 'Recommandé' : 'Recomendado'}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-neutral-300">
                        {isFr
                          ? 'Code instantané sur votre WhatsApp +223'
                          : 'Código instantáneo en tu WhatsApp +223'}
                      </p>
                    </div>
                  </div>
                  <CheckCircle2
                    className={`h-5 w-5 shrink-0 ${isWhatsApp ? 'text-[#34D399]' : 'text-white/25'}`}
                  />
                </button>

                <button
                  type="button"
                  disabled={!smsEnabled}
                  onClick={() => {
                    if (!smsEnabled) return;
                    setChannel('sms');
                    setErrorMsg(null);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all ${
                    !smsEnabled
                      ? 'cursor-not-allowed border-dashed border-white/15 bg-white/[0.02] opacity-65'
                      : channel === 'sms'
                        ? 'border-[#20C95A]/60 bg-emerald-500/15 shadow-sm'
                        : 'border-white/12 bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-neutral-300">
                      <MessageSquareText className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-neutral-200">
                          {isFr ? 'SMS Orange Mali' : 'SMS Orange Malí'}
                        </span>
                        {!smsEnabled && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-extrabold text-neutral-300">
                            <Lock className="h-2.5 w-2.5" />
                            {isFr ? 'En attente SIM' : 'Pendiente SIM'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-medium text-neutral-400">
                        {!smsEnabled
                          ? isFr
                            ? 'Option secondaire désactivée jusqu’à activation de la SIM Orange.'
                            : 'Opción secundaria desactivada hasta disponer de la SIM Orange.'
                          : isFr
                            ? 'Envoi par SMS classique Orange Mali'
                            : 'Envío por SMS clásico Orange Malí'}
                      </p>
                    </div>
                  </div>
                </button>
              </div>

              {/* Mali Phone Input */}
              <div>
                <label className="block text-xs font-extrabold text-neutral-200">
                  {isFr ? 'Numéro mobile Mali (+223)' : 'Número móvil de Malí (+223)'}
                </label>
                <div className="mt-1.5 flex gap-2">
                  <div className="flex h-12 shrink-0 items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.06] px-3 text-sm font-extrabold text-white">
                    <MaliFlagBadge />
                    <span>+223</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setErrorMsg(null);
                    }}
                    onBlur={() => {
                      setTouchedPhone(true);
                      const res = validateAndCorrectPhone(phone, '+223', isFr);
                      if (res.valid && res.normalized !== phone) {
                        setPhone(res.normalized);
                      }
                    }}
                    maxLength={20}
                    placeholder="70 12 34 56"
                    className="h-12 flex-1 rounded-2xl border border-white/15 bg-white/[0.06] px-3.5 text-base font-bold tabular-nums text-white placeholder:text-neutral-400 focus:border-[#20C95A] focus:outline-none"
                  />
                </div>
                <FieldFeedback
                  theme="dark"
                  result={phoneCheck}
                  isFr={isFr}
                  showValidBadge={touchedPhone}
                  validLabel={isFr ? 'Numéro malien valide' : 'Número de Malí válido'}
                  onApplySuggestion={(val) => {
                    setPhone(val);
                    setErrorMsg(null);
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={loading || cooldownLeft > 0}
                className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/30 transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    {isWhatsApp ? (
                      <MessageCircle className="h-4 w-4" />
                    ) : (
                      <MessageSquareText className="h-4 w-4" />
                    )}
                    <span>
                      {cooldownLeft > 0
                        ? isFr
                          ? `Réessayer dans ${cooldownLeft}s`
                          : `Reintentar en ${cooldownLeft}s`
                        : isWhatsApp
                          ? isFr
                            ? 'Envoyer le code sur WhatsApp'
                            : 'Enviar código por WhatsApp'
                          : isFr
                            ? 'Envoyer le code SMS'
                            : 'Enviar código SMS'}
                    </span>
                  </>
                )}
              </button>

              <p className="text-center text-[11px] font-medium leading-relaxed text-neutral-400">
                {isFr
                  ? 'Le code expire après 5 minutes. Maximum 5 tentatives et 60 secondes entre deux envois.'
                  : 'El código caduca a los 5 minutos. Máximo 5 intentos y 60 segundos entre envíos.'}
              </p>

              {allowSkipWhenUnconfigured && !configured && onSkip && (
                <button
                  type="button"
                  onClick={onSkip}
                  className="flex h-[46px] w-full items-center justify-center rounded-full border border-white/15 bg-white/[0.06] px-4 text-xs font-extrabold text-neutral-200 transition-transform active:scale-[0.98]"
                >
                  {isFr
                    ? 'Passer pour l’instant (WhatsApp non configuré)'
                    : 'Omitir por ahora (WhatsApp sin configurar)'}
                </button>
              )}
            </form>
          )}

          {step === 'code' && (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-neutral-300">
                  <span>{isFr ? 'Code à 6 chiffres' : 'Código de 6 cifras'}</span>
                  {expiresLeft > 0 ? (
                    <span className="tabular-nums text-[#6EE7B7]">
                      {isFr ? 'Expire dans' : 'Caduca en'} {formatMmSs(expiresLeft)}
                    </span>
                  ) : (
                    <span className="text-red-300">
                      {isFr ? 'Code expiré' : 'Código caducado'}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setErrorMsg(null);
                  }}
                  placeholder="• • • • • •"
                  className="mt-2 h-14 w-full rounded-2xl border border-white/15 bg-white/[0.06] px-4 text-center font-mono text-2xl font-extrabold tracking-[0.45em] text-white placeholder:text-neutral-500 focus:border-[#20C95A] focus:outline-none"
                />
                {attemptsRemaining !== null && (
                  <p className="mt-1.5 text-center text-[11px] font-bold text-neutral-300">
                    {isFr
                      ? `Tentatives restantes : ${attemptsRemaining} / 5`
                      : `Intentos restantes: ${attemptsRemaining} / 5`}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || code.length !== 6 || expiresLeft === 0}
                className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/30 transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>{isFr ? 'Vérifier le code' : 'Verificar código'}</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setCode('');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="text-xs font-bold text-neutral-300 underline"
                >
                  {isFr ? 'Changer de numéro' : 'Cambiar número'}
                </button>

                <button
                  type="button"
                  disabled={loading || cooldownLeft > 0}
                  onClick={() => void handleSendOtp()}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#6EE7B7] disabled:text-neutral-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>
                    {cooldownLeft > 0
                      ? isFr
                        ? `Renvoyer (${cooldownLeft}s)`
                        : `Reenviar (${cooldownLeft}s)`
                      : isFr
                        ? 'Renvoyer le code'
                        : 'Reenviar código'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {step === 'verified' && (
            <div className="space-y-4 text-center">
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-4 text-[#6EE7B7]">
                <p className="text-xs font-extrabold uppercase tracking-wider">
                  {isFr ? 'Téléphone confirmé' : 'Teléfono confirmado'}
                </p>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-white">
                  {formatMaliDisplay(sentPhoneE164)}
                </p>
                {verificationId && (
                  <p className="mt-1 text-[11px] font-semibold text-emerald-200/80">
                    {isFr ? 'Réf.' : 'Ref.'} {verificationId.slice(0, 8).toUpperCase()}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (onContinue) {
                    onContinue(sentPhoneE164, verificationId);
                  } else {
                    onBack();
                  }
                }}
                className="flex h-[52px] w-full items-center justify-center rounded-full bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/30 active:scale-[0.98]"
              >
                {continueLabel ||
                  (isSignupStep
                    ? isFr
                      ? 'Terminer mon inscription'
                      : 'Finalizar mi registro'
                    : isFr
                      ? 'Continuer vers la connexion'
                      : 'Continuar al inicio de sesión')}
              </button>
            </div>
          )}
        </div>
      </div>

      <p className="mx-auto mt-6 max-w-sm text-center text-[11px] font-medium text-neutral-400">
        {isFr
          ? 'Votre accès par Google et e-mail reste toujours disponible.'
          : 'Tu acceso con Google y correo sigue siempre disponible.'}
      </p>
    </div>
  );
}
