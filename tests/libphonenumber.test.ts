import { describe, expect, it } from 'vitest';
import { PhoneController } from '../src/core/index';
import { libphonenumberEngine } from '../src/adapters/libphonenumber';

describe('libphonenumber-js adapter', () => {
  it('formats and validates strict international numbers', () => {
    const ctrl = new PhoneController({
      defaultCountry: 'US',
      mode: 'international',
      engine: libphonenumberEngine,
    });

    ctrl.setValue('+14155552671');
    const parsed = ctrl.getParsed();
    expect(parsed.e164).toBe('+14155552671');
    expect(parsed.country).toBe('US');
    expect(parsed.validation.isValid).toBe(true);
    expect(parsed.validation.error).toBeNull();
  });

  it('rejects impossible/invalid telecom prefixes that simple length checks might miss', () => {
    const res = libphonenumberEngine.validate('+1 000 000 0000', 'US');
    expect(res.isValid).toBe(false);
  });

  it('detects Pakistan and UK numbers accurately', () => {
    const pk = libphonenumberEngine.parse('+923001234567', 'PK');
    expect(pk.e164).toBe('+923001234567');
    expect(pk.validation.isValid).toBe(true);

    const gb = libphonenumberEngine.parse('+44 7400 123456', 'GB');
    expect(gb.e164).toBe('+447400123456');
    expect(gb.validation.isValid).toBe(true);
  });

  it('caps digits in PhoneController even with libphonenumberEngine and strictMode: false', () => {
    const ctrl = new PhoneController({
      defaultCountry: 'US',
      mode: 'international',
      engine: libphonenumberEngine,
    });

    ctrl.handleInput('+1 415 555 26719999', 19);
    expect(ctrl.getValue()).toBe('+1 415 555 2671');
    expect(ctrl.getParsed().e164).toBe('+14155552671');
  });

  it('reports TOO_SHORT and TOO_LONG accurately', () => {
    expect(libphonenumberEngine.validate('30012', 'PK').error).toBe('TOO_SHORT');
    expect(libphonenumberEngine.validate('3001234567890123', 'PK').error).toBe('TOO_LONG');
  });
});
