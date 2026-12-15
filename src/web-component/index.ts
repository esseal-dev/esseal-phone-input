import type {
  CountryData,
  CountryIso2,
  DisplayMode,
  FlagMode,
  ParsedPhone,
  PhoneEngine,
  PhoneInputInstance,
  PhoneInputOptions,
  PhoneValidationResult,
  ValidateOn,
} from '../core/types';
import { createPhoneInput } from '../ui/phoneInput';
import '../ui/style.css';

const OBSERVED_ATTRIBUTES = [
  'default-country',
  'value',
  'mode',
  'flag-mode',
  'name',
  'placeholder',
  'disabled',
  'readonly',
  'required',
  'strict',
  'clearable',
  'searchable',
  'validate-on',
  'dir',
  'locale',
] as const;

export class EssealPhoneInputElement extends HTMLElement {
  static formAssociated = true;

  static get observedAttributes(): readonly string[] {
    return OBSERVED_ATTRIBUTES;
  }

  private _instance: PhoneInputInstance | null = null;
  private _internals: ElementInternals | null = null;
  private _engine: PhoneEngine | undefined;
  private _syncingFromEvent = false;

  constructor() {
    super();
    if (typeof this.attachInternals === 'function') {
      try {
        this._internals = this.attachInternals();
      } catch {
        this._internals = null;
      }
    }
  }

  get instance(): PhoneInputInstance | null {
    return this._instance;
  }

  get value(): string {
    return this._instance?.getValue() ?? this.getAttribute('value') ?? '';
  }

  set value(val: string) {
    if (this._instance) {
      this._instance.setValue(val);
    } else {
      this.setAttribute('value', val);
    }
  }

  get e164(): string {
    return this._instance?.getE164() ?? '';
  }

  get country(): CountryData | null {
    return this._instance?.getCountry() ?? null;
  }

  get engine(): PhoneEngine | undefined {
    return this._engine;
  }

  set engine(nextEngine: PhoneEngine | undefined) {
    this._engine = nextEngine;
    if (this.isConnected) {
      this.mount();
    }
  }

  connectedCallback(): void {
    this.mount();
  }

  disconnectedCallback(): void {
    this._instance?.destroy();
    this._instance = null;
  }

  attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null
  ): void {
    if (oldValue === newValue || !this._instance) return;

    if (name === 'value' && !this._syncingFromEvent) {
      this._instance.setValue(newValue ?? '');
      return;
    }
    if (name === 'disabled') {
      this._instance.setDisabled(newValue !== null);
      return;
    }
    if (name === 'default-country' && newValue) {
      this._instance.setCountry(newValue.toUpperCase() as CountryIso2);
      return;
    }

    // For structural attributes, remount cleanly
    this.mount();
  }

  formResetCallback(): void {
    this._instance?.reset();
    this.syncFormInternals();
  }

  formDisabledCallback(disabled: boolean): void {
    this._instance?.setDisabled(disabled);
  }

  getParsed(): ParsedPhone | null {
    return this._instance?.getParsed() ?? null;
  }

  validate(): PhoneValidationResult | null {
    const result = this._instance?.validate() ?? null;
    this.syncFormInternals();
    return result;
  }

  isValid(): boolean {
    return this._instance?.isValid() ?? false;
  }

  setCountry(iso2: CountryIso2): void {
    this._instance?.setCountry(iso2);
  }

  clear(): void {
    this._instance?.clear();
  }

  private mount(): void {
    this._instance?.destroy();
    this.innerHTML = '';

    const options: PhoneInputOptions = {
      defaultCountry:
        (this.getAttribute('default-country')?.toUpperCase() as CountryIso2) ||
        undefined,
      initialValue: this.getAttribute('value') ?? undefined,
      mode: (this.getAttribute('mode') as DisplayMode) || undefined,
      flagMode: (this.getAttribute('flag-mode') as FlagMode) || undefined,
      hiddenInputName: this._internals
        ? undefined
        : this.getAttribute('name') ?? undefined,
      placeholder: this.getAttribute('placeholder') ?? undefined,
      disabled: this.hasAttribute('disabled'),
      readOnly: this.hasAttribute('readonly'),
      required: this.hasAttribute('required'),
      strictMode: this.hasAttribute('strict'),
      clearable: this.hasAttribute('clearable'),
      searchable: this.getAttribute('searchable') !== 'false',
      validateOn: (this.getAttribute('validate-on') as ValidateOn) || undefined,
      dir: (this.getAttribute('dir') as 'ltr' | 'rtl' | 'auto') || undefined,
      locale: this.getAttribute('locale') ?? undefined,
      engine: this._engine,
      onChange: (parsed) => {
        this._syncingFromEvent = true;
        this.syncFormInternals(parsed);
        this.dispatchEvent(
          new CustomEvent('change', {
            detail: parsed,
            bubbles: true,
            composed: true,
          })
        );
        this._syncingFromEvent = false;
      },
      onCountryChange: (country) => {
        this.dispatchEvent(
          new CustomEvent('country-change', {
            detail: country,
            bubbles: true,
            composed: true,
          })
        );
      },
      onValidityChange: (validation) => {
        this.dispatchEvent(
          new CustomEvent('validity-change', {
            detail: validation,
            bubbles: true,
            composed: true,
          })
        );
      },
    };

    this._instance = createPhoneInput(this, options);
    this.syncFormInternals();
  }

  private syncFormInternals(parsed?: ParsedPhone): void {
    if (!this._internals || !this._instance) return;
    const data = parsed ?? this._instance.getParsed();
    this._internals.setFormValue(data.e164 || data.raw);

    if (typeof this._internals.setValidity === 'function') {
      const hasValue = data.raw.trim().length > 0;
      if (this.hasAttribute('required') && !hasValue) {
        this._internals.setValidity(
          { valueMissing: true },
          'Please enter a phone number.',
          this._instance.input
        );
      } else if (hasValue && !data.validation.isValid) {
        this._internals.setValidity(
          { customError: true },
          `Invalid phone number (${data.validation.error ?? 'INVALID'}).`,
          this._instance.input
        );
      } else {
        this._internals.setValidity({});
      }
    }
  }
}

export function registerPhoneInputElement(
  tagName = 'esseal-phone-input'
): typeof EssealPhoneInputElement {
  if (typeof customElements !== 'undefined' && !customElements.get(tagName)) {
    customElements.define(tagName, EssealPhoneInputElement);
  }
  return EssealPhoneInputElement;
}

registerPhoneInputElement();
