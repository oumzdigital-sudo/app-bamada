import { CountryCode } from '../types';

export interface ValidationResult {
  valid: boolean;
  /** Cleaned / normalized value ready to save or submit. */
  normalized: string;
  /** Suggested corrected value when a typo or formatting issue can be fixed in 1 tap. */
  suggestion?: string;
  /** Friendly human-readable message explaining what is wrong. */
  error?: string;
  /** True when the value is valid only after applying the suggested correction. */
  needsCorrection?: boolean;
}

const EMAIL_DOMAIN_CORRECTIONS: Record<string, string> = {
  // Gmail
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmali.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gimail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmil.com': 'gmail.com',
  'gmaul.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gmail.cmo': 'gmail.com',
  'gmail.cim': 'gmail.com',
  'gmail.comn': 'gmail.com',
  'gmail.comm': 'gmail.com',
  'gmail.fr': 'gmail.com',
  'gmail.ml': 'gmail.com',
  'gmail.es': 'gmail.com',
  'gmailcom': 'gmail.com',
  // Yahoo
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yhaoo.com': 'yahoo.com',
  'yaoo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.cm': 'yahoo.com',
  'yaho.fr': 'yahoo.fr',
  'yahooo.fr': 'yahoo.fr',
  'yahoo.f': 'yahoo.fr',
  'yahoo.fe': 'yahoo.fr',
  // Hotmail
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotamil.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'homail.com': 'hotmail.com',
  'htmail.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmail.cm': 'hotmail.com',
  'hotmal.fr': 'hotmail.fr',
  'hotmial.fr': 'hotmail.fr',
  // Outlook
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'oulook.com': 'outlook.com',
  'outloook.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'outlook.co': 'outlook.com',
  'outlok.fr': 'outlook.fr',
  // iCloud
  'iclud.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'iclod.com': 'icloud.com',
  'icloud.con': 'icloud.com',
  'icloud.co': 'icloud.com',
  // Orange / Live
  'oragne.fr': 'orange.fr',
  'ornage.fr': 'orange.fr',
  'orang.fr': 'orange.fr',
  'lve.com': 'live.com',
  'live.con': 'live.com',
};

const KNOWN_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.fr',
  'hotmail.com',
  'hotmail.fr',
  'outlook.com',
  'outlook.fr',
  'icloud.com',
  'live.com',
  'live.fr',
  'orange.fr',
];

const STRICT_EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,12}$/i;

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function suggestEmailDomain(domain: string): string | undefined {
  const lower = domain.toLowerCase();
  if (EMAIL_DOMAIN_CORRECTIONS[lower]) return EMAIL_DOMAIN_CORRECTIONS[lower];
  if (KNOWN_EMAIL_DOMAINS.includes(lower)) return undefined;

  let best: string | undefined;
  let bestDist = 3;
  for (const candidate of KNOWN_EMAIL_DOMAINS) {
    // Only suggest when domain length is close enough to avoid false positives on custom corporate domains
    if (Math.abs(candidate.length - lower.length) > 2) continue;
    const d = levenshtein(lower, candidate);
    if (d > 0 && d < bestDist && d <= 2) {
      bestDist = d;
      best = candidate;
    }
  }
  return best;
}

export function validateAndCorrectEmail(raw: string, isFr = true): ValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: isFr
        ? 'Veuillez saisir votre adresse e-mail.'
        : 'Por favor, introduce tu correo electrónico.',
    };
  }

  // Strip accidental spaces inside the address, convert comma dots (gmail,com -> gmail.com), lowercase
  const cleaned = trimmed
    .replace(/\s+/g, '')
    .replace(/,([a-z]{2,})$/i, '.$1')
    .replace(/\.{2,}/g, '.')
    .toLowerCase();

  const hadBasicTypo = cleaned !== trimmed;

  if (!cleaned.includes('@')) {
    return {
      valid: false,
      normalized: cleaned,
      error: isFr
        ? 'Il manque le symbole « @ » dans votre adresse e-mail (ex : nom@gmail.com).'
        : 'Falta el símbolo "@" en tu correo (ej.: nombre@gmail.com).',
    };
  }

  const parts = cleaned.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      valid: false,
      normalized: cleaned,
      error: isFr
        ? 'Adresse e-mail incomplète. Exemple valide : mamadou@gmail.com.'
        : 'Correo incompleto. Ejemplo válido: mamadou@gmail.com.',
    };
  }

  const [local, domain] = parts;

  // Missing dot in domain like "mamadou@gmailcom" or "mamadou@gmail"
  if (!domain.includes('.')) {
    const fixedDomain = EMAIL_DOMAIN_CORRECTIONS[domain] || (
      ['gmail', 'yahoo', 'hotmail', 'outlook', 'icloud'].includes(domain)
        ? `${domain}.com`
        : undefined
    );
    if (fixedDomain) {
      const suggestion = `${local}@${fixedDomain}`;
      return {
        valid: false,
        normalized: cleaned,
        suggestion,
        needsCorrection: true,
        error: isFr
          ? `Votre e-mail semble incomplet. Vouliez-vous dire ${suggestion} ?`
          : `Tu correo parece incompleto. ¿Quisiste decir ${suggestion}?`,
      };
    }
    return {
      valid: false,
      normalized: cleaned,
      error: isFr
        ? 'Ajoutez une extension de domaine valide (ex : .com, .fr).'
        : 'Añade un dominio válido (ej.: .com, .fr).',
    };
  }

  const domainSuggestion = suggestEmailDomain(domain);
  if (domainSuggestion) {
    const suggestion = `${local}@${domainSuggestion}`;
    return {
      valid: false,
      normalized: cleaned,
      suggestion,
      needsCorrection: true,
      error: isFr
        ? `Petite faute détectée dans « @${domain} ». Vouliez-vous dire ${suggestion} ?`
        : `Parece haber un error en "@${domain}". ¿Quisiste decir ${suggestion}?`,
    };
  }

  if (!STRICT_EMAIL_RE.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      suggestion: hadBasicTypo && STRICT_EMAIL_RE.test(cleaned) ? cleaned : undefined,
      error: isFr
        ? 'Format d’e-mail invalide. Exemple : mamadou@gmail.com.'
        : 'Formato de correo no válido. Ejemplo: mamadou@gmail.com.',
    };
  }

  if (hadBasicTypo && trimmed.toLowerCase() !== cleaned) {
    return {
      valid: true,
      normalized: cleaned,
      suggestion: cleaned,
      needsCorrection: true,
      error: isFr
        ? `Nous pouvons nettoyer automatiquement votre e-mail en ${cleaned}.`
        : `Podemos corregir automáticamente tu correo a ${cleaned}.`,
    };
  }

  return {
    valid: true,
    normalized: cleaned,
  };
}

function formatMaliDigits(digits: string): string {
  return digits.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
}

function formatSpainDigits(digits: string): string {
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}

function formatBeninDigits(digits: string): string {
  return digits.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
}

export function validateAndCorrectPhone(
  raw: string,
  countryCode: CountryCode = '+223',
  isFr = true,
): ValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: isFr
        ? 'Veuillez saisir votre numéro de téléphone.'
        : 'Por favor, introduce tu número de teléfono.',
    };
  }

  // Strip everything except digits
  let digits = trimmed.replace(/\D/g, '');
  let strippedPrefix = false;

  if (countryCode === '+223') {
    // Strip redundant international prefix (+223 / 00223 / 223) when user pastes full number
    if (digits.startsWith('00223') && digits.length >= 13) {
      digits = digits.slice(5);
      strippedPrefix = true;
    } else if (digits.startsWith('223') && digits.length >= 11) {
      digits = digits.slice(3);
      strippedPrefix = true;
    } else if (digits.startsWith('0') && digits.length === 9) {
      digits = digits.slice(1);
      strippedPrefix = true;
    }

    if (digits.length < 8) {
      return {
        valid: false,
        normalized: formatMaliDigits(digits),
        error: isFr
          ? `Numéro malien trop court (${digits.length}/8 chiffres). Ex : 70 12 34 56.`
          : `Número de Malí demasiado corto (${digits.length}/8 dígitos). Ej.: 70 12 34 56.`,
      };
    }

    if (digits.length > 8) {
      const candidate = formatMaliDigits(digits.slice(0, 8));
      return {
        valid: false,
        normalized: formatMaliDigits(digits),
        suggestion: candidate,
        needsCorrection: true,
        error: isFr
          ? `Un numéro malien (+223) comporte exactement 8 chiffres. Trop long (${digits.length} chiffres).`
          : `Un número de Malí (+223) tiene exactamente 8 dígitos (${digits.length} introducidos).`,
      };
    }

    // Valid Malian mobile prefixes start with 5, 6, 7, 8, or 9 (landlines start with 2 or 4)
    if (!/^[56789]/.test(digits)) {
      return {
        valid: false,
        normalized: formatMaliDigits(digits),
        error: isFr
          ? 'Un numéro mobile malien (+223) commence par 5, 6, 7, 8 ou 9 (ex : 70 12 34 56).'
          : 'Un número móvil de Malí (+223) empieza por 5, 6, 7, 8 o 9 (ej.: 70 12 34 56).',
      };
    }

    const formatted = formatMaliDigits(digits);
    const hasInvalidChars = /[^\d\s+-]/.test(trimmed);
    const needsFormatFix = strippedPrefix || hasInvalidChars || trimmed !== formatted;

    return {
      valid: true,
      normalized: formatted,
      suggestion: needsFormatFix ? formatted : undefined,
      needsCorrection: strippedPrefix || hasInvalidChars,
      error: strippedPrefix
        ? (isFr
            ? `L’indicatif +223 est déjà sélectionné — corrigeons en ${formatted}.`
            : `El prefijo +223 ya está seleccionado — corregimos a ${formatted}.`)
        : undefined,
    };
  }

  if (countryCode === '+34') {
    if (digits.startsWith('0034') && digits.length >= 13) {
      digits = digits.slice(4);
      strippedPrefix = true;
    } else if (digits.startsWith('34') && digits.length >= 11) {
      digits = digits.slice(2);
      strippedPrefix = true;
    }

    if (digits.length !== 9) {
      return {
        valid: false,
        normalized: formatSpainDigits(digits),
        error: isFr
          ? `Un numéro espagnol (+34) comporte 9 chiffres (${digits.length}/9). Ex : 612 345 678.`
          : `Un número español (+34) tiene 9 dígitos (${digits.length}/9). Ej.: 612 345 678.`,
      };
    }

    if (!/^[6789]/.test(digits)) {
      return {
        valid: false,
        normalized: formatSpainDigits(digits),
        error: isFr
          ? 'Un numéro espagnol (+34) commence par 6, 7, 8 ou 9.'
          : 'Un número español (+34) empieza por 6, 7, 8 o 9.',
      };
    }

    const formatted = formatSpainDigits(digits);
    return {
      valid: true,
      normalized: formatted,
      suggestion: strippedPrefix ? formatted : undefined,
      needsCorrection: strippedPrefix,
    };
  }

  // +229 Benin (8 or 10 digits with 01 prefix since 2024)
  if (digits.startsWith('00229') && digits.length >= 13) {
    digits = digits.slice(5);
    strippedPrefix = true;
  } else if (digits.startsWith('229') && digits.length >= 11) {
    digits = digits.slice(3);
    strippedPrefix = true;
  }

  if (digits.length < 8 || digits.length > 10) {
    return {
      valid: false,
      normalized: formatBeninDigits(digits),
      error: isFr
        ? `Un numéro béninois (+229) comporte 8 ou 10 chiffres (${digits.length} saisis).`
        : `Un número de Benín (+229) tiene 8 o 10 dígitos (${digits.length} introducidos).`,
    };
  }

  const formatted = formatBeninDigits(digits);
  return {
    valid: true,
    normalized: formatted,
    suggestion: strippedPrefix ? formatted : undefined,
    needsCorrection: strippedPrefix,
  };
}

export function normalizeFullPhone(raw: string, countryCode: CountryCode = '+223'): string {
  const res = validateAndCorrectPhone(raw, countryCode, true);
  return `${countryCode} ${res.normalized}`.trim();
}
