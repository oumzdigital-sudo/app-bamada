import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CountryCode } from '../types';
import { formatMaliDisplay } from '../services/orangeSmsOtpService';
import { MaliSmsVerifyScreen } from './MaliSmsVerifyScreen';

interface SignupVerificationScreenProps {
  defaultLocale?: 'fr' | 'es';
  countryCode: CountryCode;
  phone: string;
  email: string;
  emailVerified: boolean;
  getFirebaseIdToken?: () => Promise<string | null>;
  onSendEmailVerification?: () => Promise<void>;
  onRefreshEmailVerified?: () => Promise<boolean>;
  continueLabel?: string;
  onBack: () => void;
  onComplete: (method: 'email' | 'phone' | 'phone_skipped') => void;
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

export function SignupVerificationScreen({
  defaultLocale = 'fr',
  countryCode,
  phone,
  email,
  emailVerified,
  getFirebaseIdToken,
  onSendEmailVerification,
  onRefreshEmailVerified,
  continueLabel,
  onBack,
  onComplete,
}: SignupVerificationScreenProps) {
  const [locale, setLocale] = useState<'fr' | 'es'>(defaultLocale);
  const isFr = locale === 'fr';
  const [mode, setMode] = useState<'choose' | 'email' | 'phone'>('choose');

  const [emailSent, setEmailSent] = useState(false);
  const [emailBusy, setEmailBusy] = useState<'send' | 'check' | null>(null);
  const [emailCooldown, setEmailCooldown] = useState(0);
  const [emailConfirmed, setEmailConfirmed] = useState(emailVerified);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailInfo, setEmailInfo] = useState<string | null>(null);

  const hasEmail = email.trim().length > 0;
  const isMaliPhone = countryCode === '+223';
  const formattedPhone = isMaliPhone
    ? formatMaliDisplay(`+223${phone.replace(/\D/g, '')}`)
    : `${countryCode} ${phone}`;

  useEffect(() => {
    setEmailConfirmed(emailVerified);
  }, [emailVerified]);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setEmailCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [emailCooldown > 0]);

  const handleSendEmail = async () => {
    if (!onSendEmailVerification || emailCooldown > 0) return;
    setEmailBusy('send');
    setEmailError(null);
    setEmailInfo(null);
    try {
      await onSendEmailVerification();
      setEmailSent(true);
      setEmailCooldown(30);
      setEmailInfo(
        isFr
          ? 'Lien de confirmation envoyé ! Vérifiez votre boîte mail et vos spams.'
          : '¡Enlace de confirmación enviado! Revisa tu bandeja de entrada y spam.'
      );
    } catch {
      setEmailError(
        isFr
          ? 'Impossible d’envoyer l’e-mail pour le moment. Patientez quelques secondes ou choisissez le téléphone.'
          : 'No se pudo enviar el correo ahora. Espera unos segundos o elige verificar por teléfono.'
      );
    } finally {
      setEmailBusy(null);
    }
  };

  const handleCheckEmail = async () => {
    if (!onRefreshEmailVerified) return;
    setEmailBusy('check');
    setEmailError(null);
    setEmailInfo(null);
    try {
      const ok = await onRefreshEmailVerified();
      if (ok) {
        setEmailConfirmed(true);
        setEmailInfo(
          isFr
            ? 'Adresse e-mail confirmée avec succès !'
            : '¡Correo electrónico confirmado con éxito!'
        );
      } else {
        setEmailError(
          isFr
            ? 'E-mail pas encore vérifié. Cliquez sur le lien reçu dans votre boîte mail puis réessayez.'
            : 'Correo aún no verificado. Pulsa el enlace que recibiste en tu bandeja y vuelve a intentarlo.'
        );
      }
    } catch {
      setEmailError(
        isFr
          ? 'Impossible de vérifier le statut pour le moment.'
          : 'No se pudo comprobar el estado ahora mismo.'
      );
    } finally {
      setEmailBusy(null);
    }
  };

  if (mode === 'phone') {
    return (
      <MaliSmsVerifyScreen
        defaultLocale={locale}
        purpose="signup"
        initialPhone={phone}
        getFirebaseIdToken={getFirebaseIdToken}
        allowSkipWhenUnconfigured
        continueLabel={
          continueLabel ||
          (isFr ? 'Terminer mon inscription' : 'Finalizar mi registro')
        }
        onBack={() => setMode('choose')}
        onSkip={() => onComplete('phone_skipped')}
        onContinue={() => onComplete('phone')}
      />
    );
  }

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
            onClick={() => {
              if (mode === 'email') {
                setMode('choose');
                setEmailError(null);
                setEmailInfo(null);
              } else {
                onBack();
              }
            }}
            aria-label={isFr ? 'Retour' : 'Volver'}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white backdrop-blur-sm active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/30 px-3 py-1.5 backdrop-blur-sm">
            {isMaliPhone ? <MaliFlagBadge /> : <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />}
            <span className="text-xs font-extrabold tracking-wide text-white">
              {isFr ? 'Dernière étape' : 'Último paso'}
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
            {mode === 'email' ? (
              <Mail className="h-7 w-7" />
            ) : (
              <ShieldCheck className="h-7 w-7" />
            )}
          </div>
          <h1 className="mt-3 text-balance text-2xl font-extrabold tracking-tight text-white">
            {mode === 'email'
              ? emailConfirmed
                ? isFr
                  ? 'E-mail vérifié !'
                  : '¡Correo verificado!'
                : isFr
                  ? 'Vérifiez votre e-mail'
                  : 'Verifica tu correo'
              : isFr
                ? 'Vérifiez votre compte'
                : 'Verifica tu cuenta'}
          </h1>
          <p className="mt-1.5 text-sm font-medium text-neutral-300">
            {mode === 'email'
              ? isFr
                ? 'Confirmez votre adresse e-mail pour activer votre compte Bamada.'
                : 'Confirma tu correo electrónico para activar tu cuenta Bamada.'
              : isFr
                ? 'Choisissez comment vérifier votre inscription : par e-mail ou par téléphone.'
                : 'Elige cómo verificar tu registro: por correo electrónico o por teléfono.'}
          </p>
        </div>

        {/* Frosted Dark Glass Card */}
        <div className="mt-5 rounded-[28px] border border-white/12 bg-black/45 p-4 shadow-2xl backdrop-blur-xl">
          {mode === 'choose' && (
            <div className="space-y-3">
              {/* Option 1: Email */}
              <button
                type="button"
                disabled={!hasEmail}
                onClick={() => {
                  setEmailError(null);
                  setEmailInfo(null);
                  setMode('email');
                }}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-left transition-all hover:border-[#20C95A]/50 hover:bg-emerald-500/10 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-[#34D399]">
                    <Mail className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-white">
                        {isFr ? 'Par e-mail' : 'Por correo electrónico'}
                      </span>
                      {emailConfirmed && (
                        <span className="rounded-md bg-[#18B84A]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6EE7B7]">
                          {isFr ? 'Vérifié' : 'Verificado'}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs font-medium text-neutral-300">
                      {hasEmail
                        ? email
                        : isFr
                          ? 'Aucun e-mail associé'
                          : 'Sin correo asociado'}
                    </p>
                  </div>
                </div>
                <CheckCircle2
                  className={`h-5 w-5 shrink-0 ${
                    emailConfirmed ? 'text-[#34D399]' : 'text-white/25'
                  }`}
                />
              </button>

              {/* Option 2: Phone (+223 WhatsApp / SMS) */}
              <button
                type="button"
                disabled={!isMaliPhone}
                onClick={() => setMode('phone')}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#20C95A]/40 bg-emerald-500/12 px-4 py-3.5 text-left transition-all hover:border-[#20C95A]/70 hover:bg-emerald-500/18 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#18B84A] text-white">
                    <MessageCircle className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-white">
                        {isFr ? 'Par téléphone' : 'Por teléfono'}
                      </span>
                      <span className="rounded-md bg-[#18B84A]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6EE7B7]">
                        WhatsApp
                      </span>
                    </div>
                    <p className="truncate text-xs font-medium text-neutral-300">
                      {isMaliPhone
                        ? `${formattedPhone} • ${isFr ? 'Code à 6 chiffres' : 'Código de 6 cifras'}`
                        : isFr
                          ? 'Disponible pour les numéros Mali (+223)'
                          : 'Disponible para números de Malí (+223)'}
                    </p>
                  </div>
                </div>
                <CheckCircle2 className="h-5 w-5 shrink-0 text-white/25" />
              </button>

              <p className="pt-1 text-center text-[11px] font-medium leading-relaxed text-neutral-400">
                {isFr
                  ? 'La vérification par e-mail active immédiatement toutes les courses. La vérification téléphone confirme votre numéro +223 via WhatsApp (SMS Orange en attente de SIM).'
                  : 'Verificar por correo activa de inmediato todos los viajes. Verificar por teléfono confirma tu número +223 por WhatsApp (SMS Orange pendiente de SIM).'}
              </p>
            </div>
          )}

          {mode === 'email' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/12 bg-white/[0.05] p-3.5 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                  {isFr ? 'Adresse e-mail' : 'Correo electrónico'}
                </p>
                <p className="mt-1 break-all text-sm font-extrabold text-white">
                  {email}
                </p>
              </div>

              {emailError && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-red-400/35 bg-red-500/15 p-3 text-red-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  <p className="text-xs font-semibold leading-snug">{emailError}</p>
                </div>
              )}

              {emailInfo && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/15 p-3 text-[#6EE7B7]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="text-xs font-bold leading-snug">{emailInfo}</p>
                </div>
              )}

              {emailConfirmed ? (
                <button
                  type="button"
                  onClick={() => onComplete('email')}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#18B84A] text-base font-extrabold text-white shadow-lg shadow-[#18B84A]/30 active:scale-[0.98]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {continueLabel ||
                      (isFr ? 'Terminer mon inscription' : 'Finalizar mi registro')}
                  </span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={emailBusy !== null || emailCooldown > 0}
                    onClick={() => void handleSendEmail()}
                    className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#18B84A] text-sm font-extrabold text-white shadow-lg shadow-[#18B84A]/30 transition-transform active:scale-[0.98] disabled:opacity-60"
                  >
                    {emailBusy === 'send' ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <Mail className="h-4 w-4" />
                        <span>
                          {emailCooldown > 0
                            ? isFr
                              ? `Renvoyer dans ${emailCooldown}s`
                              : `Reenviar en ${emailCooldown}s`
                            : emailSent
                              ? isFr
                                ? 'Renvoyer le lien'
                                : 'Reenviar enlace'
                              : isFr
                                ? 'Envoyer le lien de confirmation'
                                : 'Enviar enlace de confirmación'}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={emailBusy !== null}
                    onClick={() => void handleCheckEmail()}
                    className="flex h-[48px] w-full items-center justify-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 text-sm font-extrabold text-[#6EE7B7] active:scale-[0.98] disabled:opacity-60"
                  >
                    {emailBusy === 'check' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4" />
                        <span>
                          {isFr ? 'J’ai vérifié mon e-mail' : 'Ya verifiqué mi correo'}
                        </span>
                      </>
                    )}
                  </button>

                  {isMaliPhone && (
                    <button
                      type="button"
                      onClick={() => setMode('phone')}
                      className="flex h-10 w-full items-center justify-center gap-1.5 text-xs font-bold text-neutral-300 underline"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#34D399]" />
                      <span>
                        {isFr
                          ? 'Vérifier plutôt par téléphone (WhatsApp)'
                          : 'Verificar mejor por teléfono (WhatsApp)'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="mx-auto mt-6 max-w-sm text-center text-[11px] font-medium text-neutral-400">
        {isFr
          ? 'Votre compte est protégé. Vous pouvez changer de méthode avant de valider.'
          : 'Tu cuenta está protegida. Puedes cambiar de método antes de confirmar.'}
      </p>
    </div>
  );
}
