import type {
  AsYouType,
  CountryCode,
  PhoneNumber,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
} from 'libphonenumber-js';
import { getCountryByIso2 } from '../core/countries';
import {
  detectCountryFromInput,
  extractDigits,
  mapCaretPosition,
  normalizeRawInput,
} from '../core/defaultEngine';
import type {
  CountryData,
  CountryIso2,
  DisplayMode,
  FormatWithCaretResult,
  ParsedPhone,
  PhoneEngine,
  PhoneValidationResult,
  ValidationErrorCode,
} from '../core/types';

export interface LibphonenumberModule {
  AsYouType: typeof AsYouType;
  parsePhoneNumberFromString: typeof parsePhoneNumberFromString;
  validatePhoneNumberLength: typeof validatePhoneNumberLength;
}

function mapLengthError(
  error: ReturnType<typeof validatePhoneNumberLength>
): ValidationErrorCode | null {
  switch (error) {
    case 'TOO_SHORT':
      return 'TOO_SHORT';
    case 'TOO_LONG':
      return 'TOO_LONG';
    case 'INVALID_COUNTRY':
      return 'INVALID_COUNTRY_CODE';
    case 'NOT_A_NUMBER':
      return 'NOT_A_NUMBER';
    case 'INVALID_LENGTH':
      return 'INVALID_FORMAT';
    default:
      return null;
  }
}

/**
 * Creates a PhoneEngine backed by any `libphonenumber-js` build
 * (`libphonenumber-js`, `libphonenumber-js/min`, `libphonenumber-js/max`, or `libphonenumber-js/mobile`)
 * without statically importing the default `libphonenumber-js` metadata bundle.
 */
export function createLibphonenumberEngine(lib: LibphonenumberModule): PhoneEngine {
  return {
    name: 'libphonenumber-js',

    formatAsYouType(
      input: string,
      countryIso2: CountryIso2 | null,
      mode: DisplayMode
    ): string {
      const normalized = normalizeRawInput(input);
      const hasPlus = normalized.startsWith('+');
      const digits = extractDigits(normalized);

      if (!digits) {
        return hasPlus && mode === 'international' ? '+' : '';
      }

      const country = getCountryByIso2(countryIso2);

      if (mode === 'international') {
        if (hasPlus && country && !digits.startsWith(country.dialCode)) {
          return `+${digits}`;
        }
        const typer = new lib.AsYouType(country?.iso2 as CountryCode | undefined);
        const toFormat = hasPlus
          ? `+${digits}`
          : country
            ? `+${country.dialCode}${digits}`
            : digits;
        return typer.input(toFormat);
      }

      let nationalDigits = digits;
      if (hasPlus && country && digits.startsWith(country.dialCode)) {
        nationalDigits = digits.slice(country.dialCode.length);
      }

      const typer = new lib.AsYouType(country?.iso2 as CountryCode | undefined);
      return typer.input(nationalDigits);
    },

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
    },

    validate(input: string, countryIso2: CountryIso2 | null): PhoneValidationResult {
      const trimmed = normalizeRawInput(input);
      if (!trimmed) {
        return { isValid: false, isPossible: false, error: 'EMPTY' };
      }

      const digits = extractDigits(trimmed);
      if (!digits) {
        return { isValid: false, isPossible: false, error: 'NOT_A_NUMBER' };
      }

      const cc = countryIso2 as CountryCode | undefined;
      const parsed: PhoneNumber | undefined = lib.parsePhoneNumberFromString(
        trimmed,
        cc
      );

      if (parsed) {
        const isValid = parsed.isValid();
        const isPossible = parsed.isPossible();
        const numberType = parsed.getType();
        if (isValid) {
          return {
            isValid: true,
            isPossible: true,
            error: null,
            numberType: numberType ?? undefined,
          };
        }
        const lengthErr = mapLengthError(lib.validatePhoneNumberLength(trimmed, cc));
        return {
          isValid: false,
          isPossible,
          error: lengthErr ?? 'INVALID_FORMAT',
          numberType: numberType ?? undefined,
        };
      }

      const lengthErr = mapLengthError(lib.validatePhoneNumberLength(trimmed, cc));
      return {
        isValid: false,
        isPossible: false,
        error: lengthErr ?? 'INVALID_FORMAT',
      };
    },

    parse(input: string, countryIso2: CountryIso2 | null): ParsedPhone {
      const normalized = normalizeRawInput(input);
      const rawDigits = extractDigits(normalized);
      const cc = countryIso2 as CountryCode | undefined;
      const parsed = lib.parsePhoneNumberFromString(normalized, cc);
      const validation = this.validate(input, countryIso2);
      const fallbackCountry = getCountryByIso2(countryIso2);

      if (parsed) {
        const resolvedCountry = (parsed.country as CountryIso2 | undefined) ?? countryIso2;
        return {
          raw: input,
          rawDigits,
          nationalDigits: String(parsed.nationalNumber),
          dialCode: String(parsed.countryCallingCode),
          country: resolvedCountry,
          e164: parsed.number,
          national: parsed.formatNational(),
          international: parsed.formatInternational(),
          validation,
        };
      }

      const dialCode = fallbackCountry?.dialCode ?? '';
      return {
        raw: input,
        rawDigits,
        nationalDigits: rawDigits,
        dialCode,
        country: fallbackCountry?.iso2 ?? null,
        e164: dialCode && rawDigits ? `+${dialCode}${rawDigits}` : '',
        national: input,
        international: dialCode && rawDigits ? `+${dialCode} ${rawDigits}` : input,
        validation,
      };
    },

    detectCountry(
      input: string,
      allowedCountries: readonly CountryData[],
      currentCountry: CountryIso2 | null
    ): CountryIso2 | null {
      const normalized = normalizeRawInput(input);
      if (normalized.startsWith('+')) {
        const typer = new lib.AsYouType();
        typer.input(normalized);
        const detected = typer.getCountry() as CountryIso2 | undefined;
        if (detected && allowedCountries.some((c) => c.iso2 === detected)) {
          return detected;
        }
      }
      return detectCountryFromInput(input, allowedCountries, currentCountry);
    },

    getExampleNumber(countryIso2: CountryIso2, mode: DisplayMode): string {
      const country = getCountryByIso2(countryIso2);
      if (!country) return '';
      if (mode === 'international') {
        return `+${country.dialCode} ${country.example}`;
      }
      return country.example;
    },
  };
}
