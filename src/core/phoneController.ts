import { filterCountries, getCountryByIso2 } from './countries';
import {
  defaultPhoneEngine,
  extractDigits,
  mapCaretPosition,
  normalizeRawInput,
} from './defaultEngine';
import { createCountryNameResolver } from './flags';
import type {
  CountryData,
  CountryIso2,
  DisplayMode,
  FormatWithCaretResult,
  ParsedPhone,
  PhoneControllerOptions,
  PhoneEngine,
  PhoneInputState,
  PhoneValidationResult,
} from './types';

const MAX_E164_DIGITS = 15;

export class PhoneController {
  readonly countries: readonly CountryData[];
  readonly mode: DisplayMode;
  readonly strictMode: boolean;
  readonly autoDetectCountry: boolean;
  readonly engine: PhoneEngine;

  private _country: CountryData | null = null;
  private _value = '';
  private _lastParsed: ParsedPhone;
  private _lastValidState: boolean | null = null;
  private readonly _initialCountry: CountryData | null;
  private readonly _initialValueInput: string;
  private readonly _resolveCountryName: (iso2: CountryIso2, fallback: string) => string;
  private readonly _onChange?: (parsed: ParsedPhone) => void;
  private readonly _onCountryChange?: (country: CountryData | null) => void;
  private readonly _onValidityChange?: (validation: PhoneValidationResult) => void;

  constructor(options: PhoneControllerOptions = {}) {
    this.mode = options.mode ?? 'separate';
    this.strictMode = options.strictMode ?? false;
    this.autoDetectCountry = options.autoDetectCountry ?? true;
    this.engine = options.engine ?? defaultPhoneEngine;
    this._onChange = options.onChange;
    this._onCountryChange = options.onCountryChange;
    this._onValidityChange = options.onValidityChange;

    this._resolveCountryName = createCountryNameResolver(
      options.locale,
      options.countryNames
    );

    const filtered = filterCountries({
      onlyCountries: options.onlyCountries,
      excludeCountries: options.excludeCountries,
      preferredCountries: options.preferredCountries,
    });

    this.countries = filtered.map((c) => ({
      ...c,
      name: this._resolveCountryName(c.iso2, c.name),
    }));

    // Pick initial country
    const requested = options.defaultCountry
      ? this.countries.find((c) => c.iso2 === options.defaultCountry!.toUpperCase()) ?? null
      : null;

    this._country = requested ?? this.countries[0] ?? null;
    this._initialCountry = this._country;
    this._initialValueInput = options.initialValue ?? '';

    this.applyInitialState();
    this._lastParsed = this.engine.parse(this._value, this._country?.iso2 ?? null);
    this._lastValidState = this._lastParsed.validation.isValid;
  }

  private applyInitialState(): void {
    this._country = this._initialCountry;
    if (this._initialValueInput) {
      const normalized = normalizeRawInput(this._initialValueInput);
      if (this.autoDetectCountry && normalized.startsWith('+')) {
        const detected = this.engine.detectCountry(
          normalized,
          this.countries,
          this._country?.iso2 ?? null
        );
        if (detected) {
          this._country = this.findCountry(detected) ?? this._country;
        }
      }
      const clamped = this.clampInputDigits(
        this._initialValueInput,
        this._initialValueInput.length
      );
      this._value = this.engine.formatAsYouType(
        clamped.value,
        this._country?.iso2 ?? null,
        this.mode
      );
    } else {
      this._value = '';
    }
  }

  findCountry(iso2: CountryIso2 | string | null | undefined): CountryData | null {
    if (!iso2) return null;
    const upper = iso2.toUpperCase();
    return this.countries.find((c) => c.iso2 === upper) ?? null;
  }

  getState(): PhoneInputState {
    return {
      value: this._value,
      country: this._country,
      parsed: this._lastParsed,
      placeholder: this.getPlaceholder(),
    };
  }

  getValue(): string {
    return this._value;
  }

  getCountry(): CountryData | null {
    return this._country;
  }

  getParsed(): ParsedPhone {
    return this._lastParsed;
  }

  getPlaceholder(): string {
    if (!this._country) return '';
    return this.engine.getExampleNumber(this._country.iso2, this.mode);
  }

  validate(): PhoneValidationResult {
    return this.engine.validate(this._value, this._country?.iso2 ?? null);
  }

  searchCountries(query: string): CountryData[] {
    const q = query.trim().toLowerCase();
    if (!q) return [...this.countries];
    const qDigits = q.replace(/^\+/, '');

    return this.countries.filter((c) => {
      const englishName = getCountryByIso2(c.iso2)?.name.toLowerCase() ?? '';
      return (
        c.name.toLowerCase().includes(q) ||
        englishName.includes(q) ||
        c.iso2.toLowerCase().includes(q) ||
        c.dialCode.startsWith(qDigits) ||
        `+${c.dialCode}`.startsWith(q)
      );
    });
  }

  /**
   * Caps input digits to the active country's maxLength (accounting for dial code
   * and optional national trunk prefix), or ITU-T E.164 max (15) if no country is active.
   */
  private clampInputDigits(rawInput: string, caret: number): FormatWithCaretResult {
    const normalized = normalizeRawInput(rawInput);
    const hasPlus = normalized.startsWith('+');
    const digits = extractDigits(normalized);

    let maxTotal = MAX_E164_DIGITS;
    if (this._country) {
      const dial = this._country.dialCode;
      const trunk = this._country.trunkPrefix;
      const includesDialCode =
        this.mode === 'international' || (hasPlus && digits.startsWith(dial));

      if (includesDialCode) {
        const nationalPart = digits.startsWith(dial) ? digits.slice(dial.length) : digits;
        const trunkExtra =
          this.mode !== 'international' &&
          trunk &&
          nationalPart.startsWith(trunk) &&
          nationalPart.length > this._country.minLength
            ? trunk.length
            : 0;
        maxTotal = dial.length + trunkExtra + this._country.maxLength;
      } else {
        const trunkExtra =
          trunk && digits.startsWith(trunk) && digits.length > this._country.minLength
            ? trunk.length
            : 0;
        maxTotal = trunkExtra + this._country.maxLength;
      }
    }

    if (digits.length <= maxTotal) {
      return { value: rawInput, caret };
    }

    const trimmedDigits = digits.slice(0, maxTotal);
    const nextValue = hasPlus ? `+${trimmedDigits}` : trimmedDigits;
    const nextCaret = mapCaretPosition(
      rawInput,
      caret,
      nextValue,
      this.mode === 'international'
    );
    return { value: nextValue, caret: nextCaret };
  }

  /**
   * Handles user typing / input with caret preservation, digit capping,
   * and automatic country detection on international prefixes.
   */
  handleInput(rawInput: string, caret: number): FormatWithCaretResult {
    // Detect country from '+' or '00' prefix
    const normalized = normalizeRawInput(rawInput);
    if (this.autoDetectCountry && normalized.startsWith('+')) {
      const detectedIso2 = this.engine.detectCountry(
        normalized,
        this.countries,
        this._country?.iso2 ?? null
      );
      if (detectedIso2 && detectedIso2 !== this._country?.iso2) {
        const nextCountry = this.findCountry(detectedIso2);
        if (nextCountry) {
          this._country = nextCountry;
          this._onCountryChange?.(nextCountry);
        }
      }
    }

    const clamped = this.clampInputDigits(rawInput, caret);

    const formatted = this.engine.formatWithCaret(
      clamped.value,
      clamped.caret,
      this._country?.iso2 ?? null,
      this.mode
    );

    this._value = formatted.value;
    this.emitUpdates();

    return formatted;
  }

  /**
   * Resets controller back to initial country and initialValue.
   */
  reset(): PhoneInputState {
    const prevIso2 = this._country?.iso2 ?? null;
    this.applyInitialState();
    if ((this._country?.iso2 ?? null) !== prevIso2) {
      this._onCountryChange?.(this._country);
    }
    this.emitUpdates();
    return this.getState();
  }

  /**
   * Programmatically sets the value (e.g. from external state or paste).
   */
  setValue(rawValue: string): PhoneInputState {
    this.handleInput(rawValue, rawValue.length);
    return this.getState();
  }

  /**
   * Changes the active country and re-formats the existing national number.
   */
  setCountry(iso2: CountryIso2): PhoneInputState {
    const next = this.findCountry(iso2);
    if (!next || next.iso2 === this._country?.iso2) {
      return this.getState();
    }

    const prevNational = this._lastParsed.nationalDigits;
    this._country = next;

    if (prevNational) {
      const inputToFormat =
        this.mode === 'international'
          ? `+${next.dialCode}${prevNational}`
          : prevNational;
      this._value = this.engine.formatAsYouType(inputToFormat, next.iso2, this.mode);
    } else if (this.mode === 'international' && this._value.trim().startsWith('+')) {
      this._value = `+${next.dialCode}`;
    }

    this._onCountryChange?.(next);
    this.emitUpdates();

    return this.getState();
  }

  private emitUpdates(): void {
    const parsed = this.engine.parse(this._value, this._country?.iso2 ?? null);
    this._lastParsed = parsed;

    this._onChange?.(parsed);

    if (this._lastValidState !== parsed.validation.isValid) {
      this._lastValidState = parsed.validation.isValid;
      this._onValidityChange?.(parsed.validation);
    }
  }
}
