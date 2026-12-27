import { AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import type { ValidationResult } from '../utils/validation';

interface FieldFeedbackProps {
  result: ValidationResult | null;
  onApplySuggestion?: (value: string) => void;
  isFr?: boolean;
  showValidBadge?: boolean;
  validLabel?: string;
  theme?: 'light' | 'dark';
}

export function FieldFeedback({
  result,
  onApplySuggestion,
  isFr = true,
  showValidBadge = false,
  validLabel,
  theme = 'light',
}: FieldFeedbackProps) {
  if (!result) return null;
  const isDark = theme === 'dark';

  if (result.valid && !result.suggestion) {
    if (!showValidBadge) return null;
    return (
      <p
        className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-bold ${
          isDark ? 'text-[#6EE7B7]' : 'text-[#008A43]'
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{validLabel || (isFr ? 'Format valide' : 'Formato válido')}</span>
      </p>
    );
  }

  if (result.suggestion && onApplySuggestion) {
    return (
      <div
        className={`mt-1.5 rounded-xl border px-3 py-2 ${
          isDark
            ? 'border-amber-400/35 bg-amber-500/15 text-amber-100'
            : 'border-amber-300/80 bg-amber-50 text-amber-950'
        }`}
      >
        {result.error && (
          <p className="flex items-start gap-1.5 text-[11px] font-semibold leading-snug">
            <AlertCircle
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                isDark ? 'text-amber-300' : 'text-amber-600'
              }`}
            />
            <span>{result.error}</span>
          </p>
        )}
        <button
          type="button"
          onClick={() => onApplySuggestion(result.suggestion!)}
          className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[#18B84A] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm active:scale-95"
        >
          <Sparkles className="h-3 w-3 shrink-0" />
          <span>
            {isFr ? 'Corriger en' : 'Corregir a'} : {result.suggestion}
          </span>
        </button>
      </div>
    );
  }

  if (result.error) {
    return (
      <p
        className={`mt-1.5 flex items-start gap-1.5 text-[11px] font-bold ${
          isDark ? 'text-red-300' : 'text-red-600'
        }`}
      >
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{result.error}</span>
      </p>
    );
  }

  return null;
}
