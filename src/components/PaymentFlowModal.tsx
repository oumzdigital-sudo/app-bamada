import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  History,
  Loader2,
  Smartphone,
  Star,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getSafePaymentForMode, type AppModeConfig } from '../config';
import {
  DEFAULT_DRIVER_AVATAR,
  formatDistance,
  formatMoney,
  getPaymentOption,
  getVehicleOption,
} from '../data/locations';
import type { PaymentMethod, Ride } from '../types';
import { logButtonAction } from '../utils/alerts';
import { downloadRideReceipt } from '../utils/receiptDownload';

interface PaymentFlowModalProps {
  ride: Ride;
  config: AppModeConfig;
  defaultPhone: string;
  onConfirmPaid: (paymentRef: string) => Promise<void>;
  onSubmitReview: (rideId: string, rating: number, comment: string) => Promise<void>;
  onOpenHistory: () => void;
  onDone: () => void;
}

/** Deterministic crisp SVG matrix representing a Wave QR code */
function WaveQrCode({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    const size = 15;
    const grid: boolean[][] = [];
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const isFinder = (r: number, c: number) =>
      (r < 5 && c < 5) || (r < 5 && c >= size - 5) || (r >= size - 5 && c < 5);

    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        if (isFinder(r, c)) {
          const lr = r >= size - 5 ? r - (size - 5) : r;
          const lc = c >= size - 5 ? c - (size - 5) : c;
          row.push(
            lr === 0 || lr === 4 || lc === 0 || lc === 4 || (lr === 2 && lc === 2)
          );
        } else {
          hash ^= r * 31 + c * 17;
          hash = Math.imul(hash, 16777619);
          row.push((hash >>> 0) % 2 === 0);
        }
      }
      grid.push(row);
    }
    return grid;
  }, [seed]);

  return (
    <div className="mx-auto w-48 rounded-3xl bg-[#1DC4FF] p-3.5 shadow-md">
      <div className="rounded-2xl bg-white p-2.5">
        <svg viewBox="0 0 15 15" className="h-full w-full" aria-label="Wave QR">
          {cells.map((row, r) =>
            row.map((filled, c) =>
              filled ? (
                <rect
                  key={`${r}-${c}`}
                  x={c + 0.06}
                  y={r + 0.06}
                  width={0.88}
                  height={0.88}
                  rx={0.14}
                  fill="#0A0A0A"
                />
              ) : null
            )
          )}
        </svg>
      </div>
      <p className="mt-2 text-center text-sm font-extrabold text-neutral-950">
        Wave Mali
      </p>
    </div>
  );
}

function renderMethodIcon(method: PaymentMethod) {
  if (method === 'especes') return <Banknote className="h-5 w-5" />;
  if (method === 'carte') return <CreditCard className="h-5 w-5" />;
  if (method === 'paypal') return <Wallet className="h-5 w-5" />;
  return <Smartphone className="h-5 w-5" />;
}

export function PaymentFlowModal({
  ride,
  config,
  defaultPhone,
  onConfirmPaid,
  onSubmitReview,
  onOpenHistory,
  onDone,
}: PaymentFlowModalProps) {
  const { t, mode, payments } = config;
  const currency = ride.currency ?? config.currency;
  const vehicle = getVehicleOption(ride.vehicleType, mode);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>(() =>
    getSafePaymentForMode(mode, ride.paymentMethod)
  );
  const option = getPaymentOption(selectedMethod, mode);

  const [step, setStep] = useState<'input' | 'waiting' | 'receipt'>(
    ride.paymentStatus === 'paid' ? 'receipt' : 'input'
  );
  const [phone, setPhone] = useState(
    defaultPhone || `${config.defaultCountryCode} `
  );
  const [cardNumber, setCardNumber] = useState('4532 •••• •••• 4242');
  const [cardExpiry, setCardExpiry] = useState('09/29');
  const [cardCvc, setCardCvc] = useState('123');
  const [paypalEmail, setPaypalEmail] = useState('pasajero@test.com');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptRef, setReceiptRef] = useState(
    ride.paymentRef || `BKO-${ride.id.slice(0, 6).toUpperCase()}`
  );
  const [doneLocked, setDoneLocked] = useState(false);

  const [rating, setRating] = useState<number>(ride.reviewRating ?? 5);
  const [reviewComment, setReviewComment] = useState<string>(ride.reviewComment ?? '');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSaved, setReviewSaved] = useState<boolean>(Boolean(ride.reviewRating));
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [downloadingReceipt, setDownloadingReceipt] = useState(false);
  const [receiptDownloaded, setReceiptDownloaded] = useState(false);

  useEffect(() => {
    if (ride.paymentStatus === 'paid' && step !== 'receipt') {
      if (ride.paymentRef) {
        setReceiptRef(ride.paymentRef);
      }
      setDoneLocked(true);
      const timer = window.setTimeout(() => setDoneLocked(false), 450);
      setStep('receipt');
      return () => window.clearTimeout(timer);
    }
  }, [ride.paymentStatus, ride.paymentRef, step]);

  useEffect(() => {
    if (ride.reviewRating) {
      setRating(ride.reviewRating);
      setReviewComment(ride.reviewComment ?? '');
      setReviewSaved(true);
    }
  }, [ride.reviewRating, ride.reviewComment]);

  const finalizePayment = async () => {
    if (submitting) return;
    if (ride.paymentStatus === 'paid') {
      if (ride.paymentRef) setReceiptRef(ride.paymentRef);
      setStep('receipt');
      return;
    }
    if (selectedMethod === 'orange_money' || ride.paymentMethod === 'orange_money') {
      setError(
        mode === 'espana'
          ? 'Orange Money se confirma automáticamente cuando PayDunya envía la confirmación.'
          : 'Orange Money est confirmé automatiquement dès réception du webhook PayDunya.'
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    const prefix = mode === 'espana' ? 'LPA' : 'BKO';
    const methodTag =
      selectedMethod === 'especes'
        ? 'CASH'
        : selectedMethod.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 5);
    const ref = `${prefix}-${methodTag}-${Date.now().toString(36).slice(-5).toUpperCase()}`.slice(
      0,
      60
    );
    try {
      await onConfirmPaid(ref);
      setReceiptRef(ref);
      setDoneLocked(true);
      window.setTimeout(() => setDoneLocked(false), 450);
      setStep('receipt');
    } catch {
      setError(t.confirmPaymentError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMobileRequest = () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8) {
      setError(t.invalidPhoneError);
      return;
    }
    setError(null);
    setStep('waiting');
  };

  const handleCardSubmit = () => {
    if (
      cardNumber.replace(/\D/g, '').length < 8 ||
      cardExpiry.trim().length < 4 ||
      cardCvc.trim().length < 3
    ) {
      setError(t.invalidCardError);
      return;
    }
    void finalizePayment();
  };

  const handleDownloadReceipt = async () => {
    if (downloadingReceipt) return;
    setDownloadingReceipt(true);
    try {
      await downloadRideReceipt(
        {
          ...ride,
          paymentMethod: selectedMethod,
          reviewRating: ride.reviewRating ?? (reviewSaved ? rating : undefined),
          reviewComment: ride.reviewComment ?? (reviewSaved ? reviewComment : undefined),
        },
        config,
        receiptRef
      );
      setReceiptDownloaded(true);
    } finally {
      setDownloadingReceipt(false);
    }
  };

  const handleSubmitReview = async () => {
    if (reviewSubmitting || reviewSaved) return;
    setReviewSubmitting(true);
    setReviewError(null);
    try {
      await onSubmitReview(ride.id, rating, reviewComment);
      setReviewSaved(true);
    } catch {
      setReviewError(t.orderError);
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div className="absolute inset-0 z-[800] flex flex-col bg-white">
      {/* Screen 8 & 9 Clean Header */}
      <header className="pt-safe flex shrink-0 items-center justify-between border-b border-neutral-100 bg-white px-4 pb-3 pt-3.5">
        <button
          type="button"
          disabled={step === 'receipt' && doneLocked}
          onClick={() => {
            if (step === 'waiting') {
              logButtonAction('Volver a selección de pago');
              setStep('input');
              return;
            }
            logButtonAction('Cerrar flujo de pago');
            if (!doneLocked) onDone();
          }}
          aria-label={t.backBtn}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-900 active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <h2 className="text-lg font-extrabold text-neutral-950">
          {step === 'receipt'
            ? ride.status === 'completed'
              ? t.rateYourTripTitle
              : t.paymentSuccessTitle
            : t.paymentTitle}
        </h2>

        {step === 'receipt' ? (
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-[#008A43]">
            {t.receiptPaidTag}
          </span>
        ) : (
          <span className="w-11" aria-hidden="true" />
        )}
      </header>

      <div className="pb-safe flex-1 overflow-y-auto px-5 pb-6">
        {step === 'receipt' ? (
          /* SCREEN 9: Valora tu viaje & Recibo */
          <div className="flex min-h-full flex-col justify-between pt-5">
            <div>
              {ride.status === 'completed' ? (
                <div className="text-center">
                  <img
                    src={ride.driverPhoto || DEFAULT_DRIVER_AVATAR}
                    alt={ride.driverName || t.driverLabel}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = DEFAULT_DRIVER_AVATAR;
                    }}
                    className="mx-auto h-20 w-20 rounded-full object-cover ring-4 ring-emerald-50"
                  />
                  <h3 className="mt-3 text-xl font-extrabold text-neutral-950">
                    {ride.driverName || t.driverLabel}
                  </h3>
                  <p className="mt-0.5 text-sm font-medium text-neutral-500">
                    {vehicle.label}
                    {ride.driverPlate ? ` · ${ride.driverPlate}` : ''}
                  </p>

                  {reviewSaved ? (
                    <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#008A43]">
                          <CheckCircle2 className="h-4 w-4" />
                          {t.reviewSubmittedTitle}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sm font-extrabold tabular-nums text-neutral-950">
                          <Star className="h-4 w-4 fill-[#FCD116] text-[#FCD116]" />
                          {rating}/5
                        </span>
                      </div>
                      {reviewComment.trim() && (
                        <p className="mt-2 rounded-xl bg-white px-3 py-2 text-sm text-neutral-700">
                          {reviewComment}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="mt-5">
                      <div className="flex items-center justify-center gap-2.5">
                        {[1, 2, 3, 4, 5].map((starVal) => (
                          <button
                            key={starVal}
                            type="button"
                            onClick={() => {
                              logButtonAction(`Valorar conductor: ${starVal} estrellas`);
                              setRating(starVal);
                            }}
                            aria-label={`${starVal} / 5`}
                            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-50 ring-1 ring-neutral-200 transition-transform active:scale-90"
                          >
                            <Star
                              className={`h-7 w-7 ${
                                starVal <= rating
                                  ? 'fill-[#FCD116] text-[#FCD116]'
                                  : 'text-neutral-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>

                      <textarea
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        maxLength={400}
                        rows={3}
                        placeholder={t.rateYourTripPlaceholder}
                        className="mt-4 w-full resize-none rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-neutral-950 placeholder:text-neutral-400 focus:border-[#00A651] focus:bg-white focus:outline-none"
                      />

                      {reviewError && (
                        <p className="mt-1.5 text-xs font-bold text-red-600">
                          {reviewError}
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={reviewSubmitting}
                        onClick={() => {
                          logButtonAction('Enviar reseña al conductor');
                          void handleSubmitReview();
                        }}
                        className="mt-3 flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-sm disabled:opacity-60 active:scale-[0.98]"
                      >
                        {reviewSubmitting ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <span>{t.sendBtn}</span>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-2 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#00A651] text-white shadow-md">
                    <CheckCircle2 className="h-9 w-9" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-neutral-600">
                    {t.thanksRiding}
                  </p>
                  <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#00A651]">
                    {formatMoney(ride.priceFcfa, currency)}
                  </p>
                </div>
              )}

              {/* Compact Paid Summary Card */}
              <div className="mt-5 divide-y divide-neutral-200/80 rounded-2xl border border-neutral-200 bg-neutral-50/60 px-4 text-sm">
                <div className="flex items-center justify-between py-3">
                  <span className="text-neutral-500">{t.receiptTotalLabel}</span>
                  <span className="text-base font-extrabold tabular-nums text-[#00A651]">
                    {formatMoney(ride.priceFcfa, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="text-neutral-500">{t.receiptLabel}</span>
                  <span className="font-mono font-bold text-neutral-950">
                    {receiptRef}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="text-neutral-500">{t.paymentLabel}</span>
                  <span className="font-bold text-neutral-950">{option.label}</span>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="shrink-0 text-neutral-500">{t.tripLabel}</span>
                  <span className="truncate text-right font-semibold text-neutral-950">
                    {ride.pickupLabel} → {ride.dropoffLabel}
                  </span>
                </div>
                {ride.distanceKm > 0 && (
                  <div className="flex items-center justify-between py-3">
                    <span className="text-neutral-500">{t.receiptDistanceLabel}</span>
                    <span className="font-bold tabular-nums text-neutral-950">
                      {formatDistance(ride.distanceKm)}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={downloadingReceipt}
                onClick={() => {
                  logButtonAction('Descargar recibo');
                  void handleDownloadReceipt();
                }}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white text-sm font-extrabold text-neutral-900 active:scale-[0.98]"
              >
                {downloadingReceipt ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : receiptDownloaded ? (
                  <Check className="h-4 w-4 text-[#00A651]" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>
                  {receiptDownloaded ? t.receiptDownloadedBtn : t.downloadReceiptBtn}
                </span>
              </button>
            </div>

            {ride.status === 'in_progress' ? (
              <button
                type="button"
                disabled={doneLocked}
                onClick={() => {
                  logButtonAction('Volver al viaje activo desde recibo');
                  if (!doneLocked) onDone();
                }}
                className="mt-5 flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-sm disabled:opacity-80 active:scale-[0.98]"
              >
                <span>{t.backToActiveRideBtn}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={doneLocked}
                  onClick={() => {
                    logButtonAction('Ver historial desde recibo');
                    if (!doneLocked) onOpenHistory();
                  }}
                  className="flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-neutral-100 text-sm font-extrabold text-neutral-900 active:scale-[0.98]"
                >
                  <History className="h-4 w-4" />
                  <span>{t.viewHistoryBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={doneLocked}
                  onClick={() => {
                    logButtonAction('Nuevo viaje desde recibo');
                    if (!doneLocked) onDone();
                  }}
                  className="flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-sm font-extrabold text-white shadow-sm disabled:opacity-80 active:scale-[0.98]"
                >
                  <span>{t.newRideButton}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        ) : step === 'waiting' ? (
          /* SCREEN 8B: Mobile money confirmation wait */
          <div className="flex min-h-full flex-col justify-between pt-6 text-center">
            <div>
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-[#00A651]">
                <Smartphone className="h-10 w-10" />
              </div>
              <h3 className="mt-5 text-2xl font-extrabold text-neutral-950">
                {t.confirmOnPhoneTitle}
              </h3>
              <p className="mt-2.5 text-base text-neutral-600">
                {selectedMethod === 'orange_money' &&
                  `Valide la demande Orange Money envoyée au ${phone} (ou compose #144#).`}
                {selectedMethod === 'moov_money' &&
                  `Valide la demande Moov Money envoyée au ${phone}.`}
                {selectedMethod === 'bizum' &&
                  `Abre tu app del banco para aceptar el Bizum enviado al ${phone}.`}
              </p>
              <p className="mt-6 text-4xl font-extrabold tabular-nums text-neutral-950">
                {formatMoney(ride.priceFcfa, currency)}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2 text-sm font-bold text-[#00A651]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{t.waitingValidation}</span>
              </div>
              {error && (
                <p className="mt-4 text-sm font-semibold text-red-600">{error}</p>
              )}
            </div>

            <div className="mt-8 space-y-2.5">
              {selectedMethod === 'orange_money' || ride.paymentMethod === 'orange_money' ? (
                <div className="rounded-2xl border border-[#FF6600]/35 bg-[#FF6600]/10 px-4 py-3.5 text-center text-sm font-bold text-[#CC5200]">
                  {mode === 'espana'
                    ? 'Esperando confirmación automática de PayDunya… No es necesario confirmar manualmente.'
                    : 'En attente de confirmation automatique PayDunya… Aucune validation manuelle requise.'}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    logButtonAction('Confirmar pago móvil enviado');
                    void finalizePayment();
                  }}
                  className="flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-sm disabled:opacity-60 active:scale-[0.98]"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <span>{t.confirmPaidButton}</span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  logButtonAction('Cambiar número de pago móvil');
                  setStep('input');
                }}
                className="h-12 w-full rounded-2xl bg-neutral-100 text-sm font-bold text-neutral-900"
              >
                {t.changeNumberButton}
              </button>
            </div>
          </div>
        ) : (
          /* SCREEN 8: Pago — Fare summary + Radio method list + Contextual details + CTA */
          <div className="flex min-h-full flex-col justify-between pt-5">
            <div>
              {/* Centered Fare Summary */}
              <div className="rounded-2xl border border-neutral-100 bg-neutral-50 px-4 py-5 text-center">
                <p className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                  {t.rideAmountLabel}
                </p>
                <p className="mt-1.5 text-4xl font-extrabold tabular-nums text-neutral-950">
                  {formatMoney(ride.priceFcfa, currency)}
                </p>
                <p className="mt-1.5 truncate text-sm font-medium text-neutral-600">
                  {ride.pickupLabel} → {ride.dropoffLabel}
                </p>
              </div>

              {/* Payment Method Radio Cards */}
              <p className="mt-5 text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                {t.choosePaymentMethodTitle}
              </p>
              <div className="mt-2.5 space-y-2">
                {payments.map((p) => {
                  const isSelected = selectedMethod === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        logButtonAction(`Seleccionar método de pago: ${p.id}`);
                        setSelectedMethod(p.id);
                        setError(null);
                      }}
                      className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all active:scale-[0.99] ${
                        isSelected
                          ? 'border-[#00A651] bg-emerald-50/40 ring-1 ring-[#00A651]'
                          : 'border-neutral-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${p.accentBg} ${p.accentText}`}
                        >
                          {renderMethodIcon(p.id)}
                        </span>
                        <span className="text-base font-bold text-neutral-950">
                          {p.label}
                        </span>
                      </div>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? 'border-[#00A651] bg-[#00A651] text-white'
                            : 'border-neutral-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Contextual Payment Method Input / Details */}
              <div className="mt-5">
                {selectedMethod === 'especes' && (
                  <div className="flex items-center gap-3 rounded-2xl bg-neutral-50 p-4 ring-1 ring-neutral-200/70">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00A651]">
                      <Banknote className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-neutral-800">
                      {t.cashInstructionPrefix}{' '}
                      <span className="font-extrabold tabular-nums">
                        {formatMoney(ride.priceFcfa, currency)}
                      </span>{' '}
                      {t.cashInstructionSuffix}
                    </p>
                  </div>
                )}

                {option.requiresPhone && (
                  <div>
                    <label className="block text-sm font-bold text-neutral-900">
                      {t.numberLabelPrefix} {option.label}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={config.paymentPhonePlaceholder}
                      className="mt-1.5 h-14 w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 text-lg font-bold tabular-nums text-neutral-950 focus:border-[#00A651] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                {selectedMethod === 'wave' && (
                  <div className="text-center">
                    <WaveQrCode seed={`${ride.id}-${ride.priceFcfa}`} />
                    <p className="mt-3 text-sm font-medium text-neutral-600">
                      {t.waveScanHint}
                    </p>
                  </div>
                )}

                {selectedMethod === 'paypal' && (
                  <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#003087]">
                      <Wallet className="h-4 w-4" />
                      <span>{t.paypalTestNotice}</span>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-neutral-900">
                        {t.paypalAccountLabel}
                      </label>
                      <input
                        type="email"
                        value={paypalEmail}
                        onChange={(e) => setPaypalEmail(e.target.value)}
                        className="mt-1.5 h-12 w-full rounded-xl border border-blue-200 bg-white px-3.5 text-sm font-bold text-neutral-950 focus:border-[#003087] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {selectedMethod === 'carte' && (
                  <div className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500">
                      <CreditCard className="h-4 w-4" />
                      <span>{t.testCardNotice}</span>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-neutral-900">
                        {t.cardNumberLabel}
                      </label>
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        className="mt-1 h-12 w-full rounded-xl border border-neutral-200 bg-white px-3.5 font-mono text-base font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-sm font-bold text-neutral-900">
                          {t.cardExpiryLabel}
                        </label>
                        <input
                          type="text"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          className="mt-1 h-12 w-full rounded-xl border border-neutral-200 bg-white px-3.5 font-mono text-base font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-neutral-900">
                          {t.cardCvcLabel}
                        </label>
                        <input
                          type="text"
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value)}
                          className="mt-1 h-12 w-full rounded-xl border border-neutral-200 bg-white px-3.5 font-mono text-base font-bold text-neutral-950 focus:border-[#00A651] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {error && (
                  <p className="mt-3 text-center text-sm font-semibold text-red-600">
                    {error}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                logButtonAction(`Ejecutar pago (${selectedMethod})`);
                if (option.requiresPhone) {
                  handleSendMobileRequest();
                } else if (selectedMethod === 'carte') {
                  handleCardSubmit();
                } else {
                  void finalizePayment();
                }
              }}
              className="mt-6 flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A651] text-base font-extrabold text-white shadow-sm disabled:opacity-60 active:scale-[0.98]"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <span>
                    {selectedMethod === 'especes'
                      ? t.cashHandedButton
                      : option.requiresPhone
                        ? t.sendRequestButton
                        : selectedMethod === 'wave'
                          ? t.waveScannedButton
                          : selectedMethod === 'paypal'
                            ? t.paypalActionButton
                            : t.payNowButton}
                  </span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

