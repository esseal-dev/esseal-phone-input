export type CountryIso2 =
  | 'AF' | 'AX' | 'AL' | 'DZ' | 'AS' | 'AD' | 'AO' | 'AI' | 'AG' | 'AR'
  | 'AM' | 'AW' | 'AU' | 'AT' | 'AZ' | 'BS' | 'BH' | 'BD' | 'BB' | 'BY'
  | 'BE' | 'BZ' | 'BJ' | 'BM' | 'BT' | 'BO' | 'BA' | 'BW' | 'BR' | 'IO'
  | 'VG' | 'BN' | 'BG' | 'BF' | 'BI' | 'KH' | 'CM' | 'CA' | 'CV' | 'BQ'
  | 'KY' | 'CF' | 'TD' | 'CL' | 'CN' | 'CX' | 'CC' | 'CO' | 'KM' | 'CD'
  | 'CG' | 'CK' | 'CR' | 'CI' | 'HR' | 'CU' | 'CW' | 'CY' | 'CZ' | 'DK'
  | 'DJ' | 'DM' | 'DO' | 'EC' | 'EG' | 'SV' | 'GQ' | 'ER' | 'EE' | 'SZ'
  | 'ET' | 'FK' | 'FO' | 'FJ' | 'FI' | 'FR' | 'GF' | 'PF' | 'GA' | 'GM'
  | 'GE' | 'DE' | 'GH' | 'GI' | 'GR' | 'GL' | 'GD' | 'GP' | 'GU' | 'GT'
  | 'GG' | 'GN' | 'GW' | 'GY' | 'HT' | 'HN' | 'HK' | 'HU' | 'IS' | 'IN'
  | 'ID' | 'IR' | 'IQ' | 'IE' | 'IM' | 'IL' | 'IT' | 'JM' | 'JP' | 'JE'
  | 'JO' | 'KZ' | 'KE' | 'KI' | 'XK' | 'KW' | 'KG' | 'LA' | 'LV' | 'LB'
  | 'LS' | 'LR' | 'LY' | 'LI' | 'LT' | 'LU' | 'MO' | 'MG' | 'MW' | 'MY'
  | 'MV' | 'ML' | 'MT' | 'MH' | 'MQ' | 'MR' | 'MU' | 'YT' | 'MX' | 'FM'
  | 'MD' | 'MC' | 'MN' | 'ME' | 'MS' | 'MA' | 'MZ' | 'MM' | 'NA' | 'NR'
  | 'NP' | 'NL' | 'NC' | 'NZ' | 'NI' | 'NE' | 'NG' | 'NU' | 'NF' | 'KP'
  | 'MK' | 'MP' | 'NO' | 'OM' | 'PK' | 'PW' | 'PS' | 'PA' | 'PG' | 'PY'
  | 'PE' | 'PH' | 'PL' | 'PT' | 'PR' | 'QA' | 'RE' | 'RO' | 'RU' | 'RW'
  | 'BL' | 'SH' | 'KN' | 'LC' | 'MF' | 'PM' | 'VC' | 'WS' | 'SM' | 'ST'
  | 'SA' | 'SN' | 'RS' | 'SC' | 'SL' | 'SG' | 'SX' | 'SK' | 'SI' | 'SB'
  | 'SO' | 'ZA' | 'KR' | 'SS' | 'ES' | 'LK' | 'SD' | 'SR' | 'SJ' | 'SE'
  | 'CH' | 'SY' | 'TW' | 'TJ' | 'TZ' | 'TH' | 'TL' | 'TG' | 'TK' | 'TO'
  | 'TT' | 'TN' | 'TR' | 'TM' | 'TC' | 'TV' | 'VI' | 'UG' | 'UA' | 'AE'
  | 'GB' | 'US' | 'UY' | 'UZ' | 'VU' | 'VA' | 'VE' | 'VN' | 'WF' | 'EH'
  | 'YE' | 'ZM' | 'ZW';

export interface CountryData {
  iso2: CountryIso2;
  name: string;
  dialCode: string;
  mask: string;
  /** Optional alternate masks ordered by increasing digit count for variable-length numbers. */
  masks?: readonly string[];
  minLength: number;
  maxLength: number;
  example: string;
  priority?: number;
  areaCodes?: readonly string[];
  trunkPrefix?: string;
}

export type DisplayMode = 'separate' | 'international' | 'national';

/**
 * Flag rendering mode:
 * - `'emoji'` (default): zero-network Unicode flag emojis
 * - `'none'`: crisp ISO2 text badge (zero network)
 * - `'cdn'`: external SVG images via `flagCdnUrl` (defaults to flagcdn.com)
 * - `'svg'`: deprecated alias for `'cdn'` (use `renderFlag: svgFlagRenderer` from `esseal-phone-input/flags` for offline SVGs)
 */
export type FlagMode = 'emoji' | 'none' | 'cdn' | 'svg';

export type ValidateOn = 'blur' | 'change' | 'submit';

export type ValidationErrorCode =
  | 'EMPTY'
  | 'NOT_A_NUMBER'
  | 'INVALID_COUNTRY_CODE'
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'INVALID_FORMAT';

export interface PhoneValidationResult {
  isValid: boolean;
  isPossible: boolean;
  error: ValidationErrorCode | null;
  numberType?: string;
}

export interface ParsedPhone {
  raw: string;
  rawDigits: string;
  nationalDigits: string;
  dialCode: string;
  country: CountryIso2 | null;
  e164: string;
  national: string;
  international: string;
  validation: PhoneValidationResult;
}

export interface FormatWithCaretResult {
  value: string;
  caret: number;
}

export interface PhoneEngine {
  readonly name: string;
  formatAsYouType(
    input: string,
    country: CountryIso2 | null,
    mode: DisplayMode
  ): string;
  formatWithCaret(
    input: string,
    caret: number,
    country: CountryIso2 | null,
    mode: DisplayMode
  ): FormatWithCaretResult;
  parse(input: string, country: CountryIso2 | null): ParsedPhone;
  validate(input: string, country: CountryIso2 | null): PhoneValidationResult;
  detectCountry(
    input: string,
    allowedCountries: readonly CountryData[],
    currentCountry: CountryIso2 | null
  ): CountryIso2 | null;
  getExampleNumber(country: CountryIso2, mode: DisplayMode): string;
}

export interface PhoneControllerOptions {
  defaultCountry?: CountryIso2;
  initialValue?: string;
  mode?: DisplayMode;
  onlyCountries?: readonly CountryIso2[];
  excludeCountries?: readonly CountryIso2[];
  preferredCountries?: readonly CountryIso2[];
  strictMode?: boolean;
  autoDetectCountry?: boolean;
  locale?: string;
  countryNames?: Partial<Record<CountryIso2, string>>;
  engine?: PhoneEngine;
  onChange?: (parsed: ParsedPhone) => void;
  onCountryChange?: (country: CountryData | null) => void;
  onValidityChange?: (validation: PhoneValidationResult) => void;
}

export interface PhoneInputState {
  value: string;
  country: CountryData | null;
  parsed: ParsedPhone;
  placeholder: string;
}

export interface PhoneInputOptions extends PhoneControllerOptions {
  placeholder?: string;
  autoPlaceholder?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  noResultsText?: string;
  autoFocusSearch?: boolean | 'auto';
  clearable?: boolean;
  clearButtonAriaLabel?: string;
  validateOn?: ValidateOn;
  flagMode?: FlagMode;
  flagCdnUrl?: (iso2: CountryIso2) => string;
  /**
   * Custom flag renderer.
   * Security note: returning an `HTMLElement` is preferred; returning a string assigns `innerHTML`
   * and must only be used with trusted markup.
   */
  renderFlag?: (country: CountryData) => string | HTMLElement;
  dropdownContainer?: HTMLElement | string | null;
  hiddenInputName?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  dir?: 'ltr' | 'rtl' | 'auto';
  geoIpLookup?: () => Promise<CountryIso2 | null | undefined>;
  autoDetectLocale?: boolean;
  ariaLabel?: string;
  countrySelectAriaLabel?: string;
  className?: string;
  onBlur?: (parsed: ParsedPhone) => void;
  onFocus?: (parsed: ParsedPhone) => void;
}

export interface PhoneInputInstance {
  readonly element: HTMLElement;
  readonly input: HTMLInputElement;
  getValue(): string;
  getE164(): string;
  getParsed(): ParsedPhone;
  getCountry(): CountryData | null;
  setValue(value: string): void;
  setCountry(iso2: CountryIso2): void;
  clear(): void;
  reset(): void;
  validate(): PhoneValidationResult;
  isValid(): boolean;
  isTouched(): boolean;
  setDisabled(disabled: boolean): void;
  openDropdown(): void;
  closeDropdown(): void;
  focus(): void;
  destroy(): void;
}
