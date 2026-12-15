import { COUNTRIES, getCountryByIso2 } from './countries';
import type {
  CountryData,
  CountryIso2,
  DisplayMode,
  FormatWithCaretResult,
  ParsedPhone,
  PhoneEngine,
  PhoneValidationResult,
} from './types';

export function extractDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Normalizes messy pasted phone strings:
 * - Converts leading "00" international prefix to "+"
 * - Removes "(0)" trunk prefix notation common in European/UK numbers (e.g. "+44 (0) 20...")
 */
export function normalizeRawInput(value: string): string {
  let trimmed = value.trim();
  if (trimmed.startsWith('00')) {
    trimmed = `+${trimmed.slice(2)}`;
  }
  if (trimmed.startsWith('+')) {
    trimmed = trimmed.replace(/\(\s*0\s*\)/g, '');
  }
  return trimmed;
}

function countMaskSlots(mask: string): number {
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === '#') count++;
  }
  return count;
}

/**
 * Picks the best formatting mask for a country given the current national digit count.
 */
export function selectMaskForDigits(country: CountryData, digitCount: number): string {
  if (!country.masks || country.masks.length === 0) {
    return country.mask;
  }
  for (const candidate of country.masks) {
    if (digitCount <= countMaskSlots(candidate)) {
      return candidate;
    }
  }
  return country.masks[country.masks.length - 1];
}

/**
 * Applies a formatting mask (e.g. "(###) ###-####") to raw digits.
 * Never appends trailing punctuation when digits run out, so backspacing
 * across delimiters feels natural and never gets stuck.
 */
export function applyMask(digits: string, mask: string): string {
  if (!digits) return '';
  if (!mask) return digits;

  let result = '';
  let digitIndex = 0;

  for (let i = 0; i < mask.length && digitIndex < digits.length; i++) {
    const ch = mask[i];
    if (ch === '#') {
      result += digits[digitIndex++];
    } else {
      result += ch;
    }
  }

  if (digitIndex < digits.length) {
    result += digits.slice(digitIndex);
  }

  return result;
}

/**
 * Computes the caret index in `formatted` corresponding to the same number
 * of significant characters (digits, and optionally leading '+') that appeared
 * before `rawCaret` in `rawInput`.
 */
export function mapCaretPosition(
  rawInput: string,
  rawCaret: number,
  formatted: string,
  countLeadingPlus: boolean
): number {
  const clampedCaret = Math.max(0, Math.min(rawCaret, rawInput.length));
  let targetCount = 0;

  for (let i = 0; i < clampedCaret; i++) {
    const ch = rawInput[i];
    if ((ch >= '0' && ch <= '9') || (countLeadingPlus && ch === '+' && i === 0)) {
      targetCount++;
    }
  }

  if (targetCount === 0) {
    return 0;
  }

  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    const ch = formatted[i];
    if ((ch >= '0' && ch <= '9') || (countLeadingPlus && ch === '+' && i === 0)) {
      seen++;
      if (seen === targetCount) {
        return i + 1;
      }
    }
  }

  return formatted.length;
}

function stripTrunkPrefix(nationalDigits: string, country: CountryData): string {
  if (!country.trunkPrefix) return nationalDigits;
  if (
    nationalDigits.startsWith(country.trunkPrefix) &&
    nationalDigits.length > country.minLength
  ) {
    const stripped = nationalDigits.slice(country.trunkPrefix.length);
    if (stripped.length >= country.minLength && stripped.length <= country.maxLength) {
      return stripped;
    }
  }
  return nationalDigits;
}

/**
 * Extracts national digits from an input string given a country.
 */
export function extractNationalDigits(
  input: string,
  country: CountryData | null
): { nationalDigits: string; hasInternationalPrefix: boolean } {
  const normalized = normalizeRawInput(input);
  const hasPlus = normalized.startsWith('+');
  const digits = extractDigits(normalized);

  if (!country) {
    return { nationalDigits: digits, hasInternationalPrefix: hasPlus };
  }

  if (hasPlus && digits.startsWith(country.dialCode)) {
    const rest = digits.slice(country.dialCode.length);
    return {
      nationalDigits: stripTrunkPrefix(rest, country),
      hasInternationalPrefix: true,
    };
  }

  return {
    nationalDigits: stripTrunkPrefix(digits, country),
    hasInternationalPrefix: hasPlus,
  };
}

/**
 * Detects the best-matching country from an international phone string (e.g. "+1416..." -> CA, "+92..." -> PK).
 */
export function detectCountryFromInput(
  input: string,
  allowedCountries: readonly CountryData[] = COUNTRIES,
  currentCountry: CountryIso2 | null = null
): CountryIso2 | null {
  const normalized = normalizeRawInput(input);
  if (!normalized.startsWith('+')) return null;

  const digits = extractDigits(normalized);
  if (!digits) return null;

  let bestDialLength = 0;
  let candidates: CountryData[] = [];

  for (const country of allowedCountries) {
    if (digits.startsWith(country.dialCode)) {
      if (country.dialCode.length > bestDialLength) {
        bestDialLength = country.dialCode.length;
        candidates = [country];
      } else if (country.dialCode.length === bestDialLength) {
        candidates.push(country);
      }
    }
  }

  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0].iso2;

  const nationalPart = digits.slice(bestDialLength);
  if (nationalPart.length > 0) {
    let bestAreaMatch: CountryData | null = null;
    let bestAreaLen = 0;

    for (const candidate of candidates) {
      if (!candidate.areaCodes) continue;
      for (const area of candidate.areaCodes) {
        if (nationalPart.startsWith(area) && area.length > bestAreaLen) {
          bestAreaLen = area.length;
          bestAreaMatch = candidate;
        }
      }
    }

    if (bestAreaMatch) {
      return bestAreaMatch.iso2;
    }
  }

  if (currentCountry) {
    const keepCurrent = candidates.find((c) => c.iso2 === currentCountry);
    if (keepCurrent) return keepCurrent.iso2;
  }

  candidates.sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
  return candidates[0].iso2;
}

export class DefaultPhoneEngine implements PhoneEngine {
  readonly name = 'default';

  formatAsYouType(
    input: string,
    countryIso2: CountryIso2 | null,
    mode: DisplayMode
  ): string {
    const country = getCountryByIso2(countryIso2);
    const normalized = normalizeRawInput(input);
    const hasPlus = normalized.startsWith('+');
    const digits = extractDigits(normalized);

    if (!digits) {
      return hasPlus && mode === 'international' ? '+' : '';
    }

    if (!country) {
      return hasPlus ? `+${digits}` : digits;
    }

    if (mode === 'international') {
      // If user explicitly entered '+' and is editing/deleting the dial code itself,
      // don't trap them by forcefully re-prepending `country.dialCode`.
      if (hasPlus && !digits.startsWith(country.dialCode)) {
        return `+${digits}`;
      }

      let nationalPart = digits;
      if (digits.startsWith(country.dialCode)) {
        nationalPart = digits.slice(country.dialCode.length);
      }
      if (!nationalPart) {
        return `+${country.dialCode}`;
      }
      const mask = selectMaskForDigits(country, nationalPart.length);
      const formattedNational = applyMask(nationalPart, mask);
      return `+${country.dialCode} ${formattedNational}`;
    }

    // 'separate' or 'national' mode: display only national formatted digits
    let nationalPart = digits;
    if (hasPlus && digits.startsWith(country.dialCode)) {
      nationalPart = digits.slice(country.dialCode.length);
      if (
        country.trunkPrefix &&
        nationalPart.startsWith(country.trunkPrefix) &&
        nationalPart.length > country.minLength
      ) {
        nationalPart = nationalPart.slice(country.trunkPrefix.length);
      }
    }

    const mask = selectMaskForDigits(country, nationalPart.length);
    return applyMask(nationalPart, mask);
  }

  formatWithCaret(
    input: string,
    caret: number,
    countryIso2: CountryIso2 | null,
    mode: DisplayMode
  ): FormatWithCaretResult {
    const formatted = this.formatAsYouType(input, countryIso2, mode);
    const nextCaret = mapCaretPosition(
      input,
      caret,
      formatted,
      mode === 'international'
    );
    return { value: formatted, caret: nextCaret };
  }

  validate(input: string, countryIso2: CountryIso2 | null): PhoneValidationResult {
    const trimmed = input.trim();
    if (!trimmed) {
      return { isValid: false, isPossible: false, error: 'EMPTY' };
    }

    const digits = extractDigits(trimmed);
    if (!digits) {
      return { isValid: false, isPossible: false, error: 'NOT_A_NUMBER' };
    }

    const country = getCountryByIso2(countryIso2);
    if (!country) {
      return { isValid: false, isPossible: false, error: 'INVALID_COUNTRY_CODE' };
    }

    const normalized = normalizeRawInput(trimmed);
    if (normalized.startsWith('+') && !digits.startsWith(country.dialCode)) {
      return { isValid: false, isPossible: false, error: 'INVALID_COUNTRY_CODE' };
    }

    const { nationalDigits } = extractNationalDigits(trimmed, country);

    if (nationalDigits.length === 0 || nationalDigits.length < country.minLength) {
      return { isValid: false, isPossible: false, error: 'TOO_SHORT' };
    }

    if (nationalDigits.length > country.maxLength) {
      return { isValid: false, isPossible: false, error: 'TOO_LONG' };
    }

    return { isValid: true, isPossible: true, error: null };
  }

  parse(input: string, countryIso2: CountryIso2 | null): ParsedPhone {
    const country = getCountryByIso2(countryIso2);
    const rawDigits = extractDigits(input);
    const { nationalDigits } = extractNationalDigits(input, country);
    const dialCode = country?.dialCode ?? '';
    const validation = this.validate(input, country?.iso2 ?? null);

    const mask = country ? selectMaskForDigits(country, nationalDigits.length) : '';
    const national = country ? applyMask(nationalDigits, mask) : rawDigits;
    const e164 =
      country && nationalDigits.length > 0 ? `+${dialCode}${nationalDigits}` : '';
    const international =
      country && nationalDigits.length > 0
        ? `+${dialCode} ${national}`
        : country && input.trim().startsWith('+')
          ? `+${dialCode}`
          : '';

    return {
      raw: input,
      rawDigits,
      nationalDigits,
      dialCode,
      country: country?.iso2 ?? null,
      e164,
      national,
      international,
      validation,
    };
  }

  detectCountry(
    input: string,
    allowedCountries: readonly CountryData[],
    currentCountry: CountryIso2 | null
  ): CountryIso2 | null {
    return detectCountryFromInput(input, allowedCountries, currentCountry);
  }

  getExampleNumber(countryIso2: CountryIso2, mode: DisplayMode): string {
    const country = getCountryByIso2(countryIso2);
    if (!country) return '';
    if (mode === 'international') {
      return `+${country.dialCode} ${country.example}`;
    }
    return country.example;
  }
}

export const defaultPhoneEngine = new DefaultPhoneEngine();
