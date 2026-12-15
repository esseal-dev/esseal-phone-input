import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPhoneInput } from '../src/index';
import { spriteFlagRenderer } from '../src/flags/sprite';
import { svgFlagRenderer } from '../src/flags/svg';

describe('EssealPhoneInput DOM UI', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('wraps an existing <input> and restores it on destroy()', () => {
    const host = document.createElement('div');
    const input = document.createElement('input');
    input.id = 'my-phone';
    host.appendChild(input);
    document.body.appendChild(host);

    const instance = createPhoneInput(input, {
      defaultCountry: 'PK',
      hiddenInputName: 'phone_e164',
    });

    expect(instance.input).toBe(input);
    expect(host.querySelector('.epi-root')).not.toBeNull();
    expect(host.querySelector('.epi-dial-code')?.textContent).toBe('+92');

    instance.setValue('3001234567');
    expect(instance.getValue()).toBe('300 1234567');
    expect(instance.getE164()).toBe('+923001234567');

    const hidden = host.querySelector<HTMLInputElement>('input[type="hidden"]');
    expect(hidden?.name).toBe('phone_e164');
    expect(hidden?.value).toBe('+923001234567');

    instance.destroy();
    expect(host.querySelector('.epi-root')).toBeNull();
    expect(host.querySelector('#my-phone')).toBe(input);
  });

  it('defaults to emoji flags (zero network requests) and supports offline spriteFlagRenderer & svgFlagRenderer', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const emojiInst = createPhoneInput(container, { defaultCountry: 'PK' });
    expect(container.querySelector('.epi-flag-emoji')?.textContent).toBe('🇵🇰');
    emojiInst.destroy();

    const spriteInst = createPhoneInput(container, {
      defaultCountry: 'PK',
      renderFlag: spriteFlagRenderer,
    });
    const spriteEl = container.querySelector<HTMLElement>('.epi-flag-sprite');
    expect(spriteEl).not.toBeNull();
    expect(spriteEl?.style.backgroundImage).toContain('data:image/webp;base64,');
    spriteInst.destroy();

    const svgInst = createPhoneInput(container, {
      defaultCountry: 'PK',
      renderFlag: svgFlagRenderer,
    });
    const img = container.querySelector<HTMLImageElement>('.epi-flag-img');
    expect(img).not.toBeNull();
    expect(img?.src.startsWith('data:image/svg+xml;utf8,')).toBe(true);
    svgInst.destroy();
  });

  it('defers invalid styling until blur by default, and supports validateOn: "change"', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const inst = createPhoneInput(container, { defaultCountry: 'PK' });
    inst.input.value = '3';
    inst.input.dispatchEvent(new Event('input', { bubbles: true }));

    // Should NOT turn red while user is still typing
    expect(inst.element.dataset.valid).toBe('');
    expect(inst.input.getAttribute('aria-invalid')).toBeNull();

    // Turns invalid after blur
    inst.input.dispatchEvent(new Event('blur'));
    expect(inst.element.dataset.valid).toBe('false');
    expect(inst.input.getAttribute('aria-invalid')).toBe('true');
    inst.destroy();

    const live = createPhoneInput(container, {
      defaultCountry: 'PK',
      validateOn: 'change',
    });
    live.input.value = '3';
    live.input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(live.element.dataset.valid).toBe('false');
    live.destroy();
  });

  it('supports dropdownContainer portal and cleans it up on destroy()', () => {
    const wrapper = document.createElement('div');
    document.body.appendChild(wrapper);

    const inst = createPhoneInput(wrapper, {
      defaultCountry: 'US',
      dropdownContainer: document.body,
    });

    inst.openDropdown();
    const portalDropdown = Array.from(document.body.children).find((el) =>
      el.classList.contains('epi-dropdown--portal')
    ) as HTMLDivElement | undefined;
    expect(portalDropdown).toBeDefined();
    expect(portalDropdown?.hidden).toBe(false);

    // Clicking inside the portaled search input must not close the dropdown
    const search = portalDropdown!.querySelector<HTMLInputElement>('.epi-search-input')!;
    search.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(portalDropdown?.hidden).toBe(false);

    inst.destroy();
    expect(
      Array.from(document.body.children).find((el) =>
        el.classList.contains('epi-dropdown--portal')
      )
    ).toBeUndefined();
  });

  it('handles native <form> reset and clearable button', () => {
    const form = document.createElement('form');
    document.body.appendChild(form);

    const inst = createPhoneInput(form, {
      defaultCountry: 'PK',
      initialValue: '3001234567',
      clearable: true,
      hiddenInputName: 'phone',
    });

    const clearBtn = form.querySelector<HTMLButtonElement>('.epi-clear-btn')!;
    expect(clearBtn.hidden).toBe(false);

    clearBtn.click();
    expect(inst.getValue()).toBe('');
    expect(clearBtn.hidden).toBe(true);

    form.reset();
    expect(inst.getE164()).toBe('+923001234567');
    inst.destroy();
  });

  it('caps typed digits at country maxLength even when strictMode is false', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const inst = createPhoneInput(container, { defaultCountry: 'US' });
    inst.input.value = '4155552671999999';
    inst.input.dispatchEvent(new Event('input', { bubbles: true }));

    expect(inst.input.value).toBe('(415) 555-2671');
    expect(inst.getE164()).toBe('+14155552671');
    inst.destroy();
  });

  it('blocks non-numeric keys in strictMode', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const inst = createPhoneInput(container, {
      defaultCountry: 'PK',
      strictMode: true,
    });

    const letterEvent = new KeyboardEvent('keydown', {
      key: 'a',
      bubbles: true,
      cancelable: true,
    });
    inst.input.dispatchEvent(letterEvent);
    expect(letterEvent.defaultPrevented).toBe(true);

    const digitEvent = new KeyboardEvent('keydown', {
      key: '3',
      bubbles: true,
      cancelable: true,
    });
    inst.input.dispatchEvent(digitEvent);
    expect(digitEvent.defaultPrevented).toBe(false);
    inst.destroy();
  });

  it('supports type-ahead when searchable is false', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const inst = createPhoneInput(container, {
      onlyCountries: ['US', 'GB', 'PK'],
      defaultCountry: 'US',
      searchable: false,
    });

    inst.openDropdown();
    const dropdown = container.querySelector<HTMLDivElement>('.epi-dropdown')!;
    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', bubbles: true }));
    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(inst.getCountry()?.iso2).toBe('PK');
    inst.destroy();
  });

  it('resolves geoIpLookup asynchronously if user has not interacted yet', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const inst = createPhoneInput(container, {
      defaultCountry: 'US',
      geoIpLookup: async () => 'AE',
    });

    await vi.waitFor(() => {
      expect(inst.getCountry()?.iso2).toBe('AE');
    });
    inst.destroy();
  });

  it('opens searchable dropdown, filters countries, and selects via click', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const instance = createPhoneInput(container, {
      defaultCountry: 'US',
    });

    const trigger = container.querySelector<HTMLButtonElement>('.epi-country-btn')!;
    trigger.click();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const search = container.querySelector<HTMLInputElement>('.epi-search-input')!;
    search.value = 'Pakistan';
    search.dispatchEvent(new Event('input', { bubbles: true }));

    const options = container.querySelectorAll<HTMLLIElement>('.epi-option');
    expect(options.length).toBe(1);
    expect(options[0].dataset.iso2).toBe('PK');

    options[0].click();
    expect(instance.getCountry()?.iso2).toBe('PK');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    instance.destroy();
  });

  it('supports keyboard navigation (ArrowDown + Enter + Escape)', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const instance = createPhoneInput(container, {
      onlyCountries: ['US', 'PK', 'GB'],
      defaultCountry: 'US',
    });

    instance.openDropdown();
    const dropdown = container.querySelector<HTMLDivElement>('.epi-dropdown')!;

    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(instance.getCountry()?.iso2).toBe('PK');

    instance.openDropdown();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(dropdown.hidden).toBe(true);

    instance.destroy();
  });
});
