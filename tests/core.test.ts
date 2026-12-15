import { describe, expect, it, vi } from 'vitest';
import {
  COUNTRIES,
  PhoneController,
  applyMask,
  defaultPhoneEngine,
  detectCountryFromInput,
  filterCountries,
  getCountryByIso2,
  iso2ToFlagEmoji,
} from '../src/core/index';

describe('Country dataset', () => {
  it('contains 240+ unique countries with valid dial codes', () => {
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(240);
    const seen = new Set<string>();
    for (const c of COUNTRIES) {
      expect(seen.has(c.iso2)).toBe(false);
      seen.add(c.iso2);
      expect(c.dialCode).toMatch(/^\d+$/);
      expect(c.minLength).toBeGreaterThan(0);
      expect(c.maxLength).toBeGreaterThanOrEqual(c.minLength);
    }
  });

  it('filters onlyCountries, excludeCountries, and orders preferredCountries', () => {
    const list = filterCountries({
      onlyCountries: ['US', 'GB', 'PK', 'AE'],
      excludeCountries: ['GB'],
      preferredCountries: ['PK', 'AE'],
    });
    expect(list.map((c) => c.iso2)).toEqual(['PK', 'AE', 'US']);
  });

  it('converts ISO2 to flag emoji', () => {
    expect(iso2ToFlagEmoji('PK')).toBe('🇵🇰');
    expect(iso2ToFlagEmoji('US')).toBe('🇺🇸');
  });
});

describe('DefaultPhoneEngine formatting, caret & detection', () => {
  it('applies masks without trailing punctuation', () => {
    expect(applyMask('415', '(###) ###-####')).toBe('(415');
    expect(applyMask('4155', '(###) ###-####')).toBe('(415) 5');
    expect(applyMask('4155552671', '(###) ###-####')).toBe('(415) 555-2671');
  });

  it('preserves caret position when editing in the middle of a formatted number', () => {
    // User typed a digit '9' after '41' in '(415) 555-2671' -> '(4195) 555-2671' with caret at index 4
    const res = defaultPhoneEngine.formatWithCaret('(4195) 555-2671', 4, 'US', 'separate');
    expect(res.value).toBe('(419) 555-52671');
    // Caret should remain right after '419' (index 4), NOT jump to end!
    expect(res.caret).toBe(4);
  });

  it('detects countries and disambiguates shared dial codes via area codes', () => {
    expect(detectCountryFromInput('+923001234567')).toBe('PK');
    expect(detectCountryFromInput('+14155552671')).toBe('US');
    expect(detectCountryFromInput('+14165551234')).toBe('CA');
    expect(detectCountryFromInput('+17875551234')).toBe('PR');
    expect(detectCountryFromInput('00447400123456')).toBe('GB');
  });

  it('handles messy pasted international numbers with trunk prefix (0)', () => {
    const parsed = defaultPhoneEngine.parse('+44 (0) 7400 123456', 'GB');
    expect(parsed.e164).toBe('+447400123456');
    expect(parsed.validation.isValid).toBe(true);
  });

  it('returns granular validation errors', () => {
    expect(defaultPhoneEngine.validate('', 'PK').error).toBe('EMPTY');
    expect(defaultPhoneEngine.validate('abc', 'PK').error).toBe('NOT_A_NUMBER');
    expect(defaultPhoneEngine.validate('300123', 'PK').error).toBe('TOO_SHORT');
    expect(defaultPhoneEngine.validate('3001234567899', 'PK').error).toBe('TOO_LONG');
    expect(defaultPhoneEngine.validate('3001234567', 'PK')).toEqual({
      isValid: true,
      isPossible: true,
      error: null,
    });
  });
});

describe('PhoneController (headless)', () => {
  it('auto-detects country on international input and fires callbacks', () => {
    const onChange = vi.fn();
    const onCountryChange = vi.fn();
    const onValidityChange = vi.fn();

    const ctrl = new PhoneController({
      defaultCountry: 'US',
      mode: 'separate',
      onChange,
      onCountryChange,
      onValidityChange,
    });

    ctrl.setValue('+92 300 1234567');

    expect(ctrl.getCountry()?.iso2).toBe('PK');
    expect(ctrl.getValue()).toBe('300 1234567');
    expect(ctrl.getParsed().e164).toBe('+923001234567');
    expect(onCountryChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalled();
    expect(onValidityChange).toHaveBeenCalledWith({
      isValid: true,
      isPossible: true,
      error: null,
    });
  });

  it('caps digits at country maxLength by default even when strictMode is false', () => {
    const separate = new PhoneController({ defaultCountry: 'PK' });
    separate.handleInput('30012345679999', 14);
    expect(separate.getValue()).toBe('300 1234567');
    expect(separate.getParsed().nationalDigits).toBe('3001234567');

    const intl = new PhoneController({
      defaultCountry: 'US',
      mode: 'international',
    });
    intl.handleInput('+1 415 555 26719999', 19);
    expect(intl.getValue()).toBe('+1 (415) 555-2671');
    expect(intl.getParsed().e164).toBe('+14155552671');

    // Allows leading national trunk prefix (e.g. 03001234567 in PK) and caps after it
    const withTrunk = new PhoneController({ defaultCountry: 'PK' });
    withTrunk.handleInput('0300123456799', 13);
    expect(withTrunk.getParsed().nationalDigits).toBe('3001234567');
    expect(withTrunk.getParsed().e164).toBe('+923001234567');

    // Preserves caret position when inserting mid-string at maxLength
    const midEdit = new PhoneController({ defaultCountry: 'US' });
    midEdit.handleInput('(415) 555-2671', 14);
    const res = midEdit.handleInput('(4195) 555-2671', 4);
    expect(res.value).toBe('(419) 555-5267');
    expect(res.caret).toBe(4);
  });

  it('enforces strictMode max length', () => {
    const ctrl = new PhoneController({
      defaultCountry: 'PK',
      strictMode: true,
    });
    ctrl.handleInput('30012345679999', 14);
    expect(ctrl.getParsed().nationalDigits).toBe('3001234567');
  });

  it('searches countries by name, ISO2, and dial code', () => {
    const ctrl = new PhoneController();
    expect(ctrl.searchCountries('pakistan').some((c) => c.iso2 === 'PK')).toBe(true);
    expect(ctrl.searchCountries('+92').some((c) => c.iso2 === 'PK')).toBe(true);
    expect(ctrl.searchCountries('gb').some((c) => c.iso2 === 'GB')).toBe(true);
    expect(getCountryByIso2('PK')?.dialCode).toBe('92');
  });

  it('supports variable-length multi-masks (Brazil 10 vs 11 digits)', () => {
    expect(defaultPhoneEngine.formatAsYouType('1123456789', 'BR', 'separate')).toBe(
      '(11) 2345-6789'
    );
    expect(defaultPhoneEngine.formatAsYouType('11961234567', 'BR', 'separate')).toBe(
      '(11) 96123-4567'
    );
  });

  it('does not trap user when deleting inside dial code in international mode', () => {
    // User had +1 (415) 555-2671 and deleted the "1" -> "+ (415) 555-2671"
    const formatted = defaultPhoneEngine.formatAsYouType(
      '+ (415) 555-2671',
      'US',
      'international'
    );
    expect(formatted).toBe('+4155552671');
  });

  it('resets back to initialCountry and initialValue', () => {
    const ctrl = new PhoneController({
      defaultCountry: 'PK',
      initialValue: '3001234567',
    });
    ctrl.setCountry('US');
    ctrl.setValue('4155552671');
    expect(ctrl.getCountry()?.iso2).toBe('US');

    ctrl.reset();
    expect(ctrl.getCountry()?.iso2).toBe('PK');
    expect(ctrl.getParsed().e164).toBe('+923001234567');
  });
});
