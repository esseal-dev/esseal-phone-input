import { defaultFlagCdnUrl, iso2ToFlagEmoji } from '../core/flags';
import { PhoneController } from '../core/phoneController';
import type {
  CountryData,
  CountryIso2,
  FlagMode,
  ParsedPhone,
  PhoneInputInstance,
  PhoneInputOptions,
  PhoneValidationResult,
  ValidateOn,
} from '../core/types';

let instanceCounter = 0;

function detectCountryFromNavigator(): CountryIso2 | null {
  if (typeof navigator === 'undefined') return null;
  const locales = [...(navigator.languages ?? []), navigator.language].filter(Boolean);

  for (const loc of locales) {
    const parts = loc.split(/[-_]/);
    if (parts.length >= 2) {
      const region = parts[parts.length - 1].toUpperCase();
      if (/^[A-Z]{2}$/.test(region)) {
        return region as CountryIso2;
      }
    }
  }
  return null;
}

function isCoarsePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

export class EssealPhoneInput implements PhoneInputInstance {
  readonly element: HTMLElement;
  readonly input: HTMLInputElement;

  private readonly _controller: PhoneController;
  private readonly _options: PhoneInputOptions;
  private readonly _validateOn: ValidateOn;
  private readonly _idPrefix: string;
  private readonly _ownsInput: boolean;
  private readonly _originalParent: Node | null = null;
  private readonly _originalNextSibling: Node | null = null;

  private readonly _countryBtn: HTMLButtonElement;
  private readonly _flagSlot: HTMLSpanElement;
  private readonly _dialCodeEl: HTMLSpanElement | null = null;
  private readonly _clearBtn: HTMLButtonElement | null = null;
  private readonly _dropdown: HTMLDivElement;
  private readonly _dropdownPortalTarget: HTMLElement | null = null;
  private readonly _searchInput: HTMLInputElement | null = null;
  private readonly _listbox: HTMLUListElement;
  private readonly _hiddenInput: HTMLInputElement | null = null;
  private readonly _form: HTMLFormElement | null = null;

  private _isOpen = false;
  private _touched = false;
  private _filteredCountries: CountryData[] = [];
  private _highlightedIndex = -1;
  private _userHasInteracted = false;
  private _destroyed = false;
  private _typeAheadBuffer = '';
  private _typeAheadTimer: ReturnType<typeof setTimeout> | null = null;

  // Bound event listeners for clean teardown
  private readonly _onInputBound: () => void;
  private readonly _onInputFocusBound: () => void;
  private readonly _onInputBlurBound: () => void;
  private readonly _onKeyDownInputBound: (e: KeyboardEvent) => void;
  private readonly _onTriggerClickBound: (e: MouseEvent) => void;
  private readonly _onTriggerKeyDownBound: (e: KeyboardEvent) => void;
  private readonly _onClearClickBound: (e: MouseEvent) => void;
  private readonly _onDocumentMouseDownBound: (e: MouseEvent) => void;
  private readonly _onDocumentKeyDownBound: (e: KeyboardEvent) => void;
  private readonly _onViewportChangeBound: () => void;
  private readonly _onSearchInputBound: () => void;
  private readonly _onDropdownKeyDownBound: (e: KeyboardEvent) => void;
  private readonly _onListClickBound: (e: MouseEvent) => void;
  private readonly _onListMouseMoveBound: (e: MouseEvent) => void;
  private readonly _onFormResetBound: () => void;
  private readonly _onFormSubmitBound: () => void;

  constructor(target: string | HTMLElement, options: PhoneInputOptions = {}) {
    const resolvedTarget =
      typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;

    if (!resolvedTarget) {
      throw new Error(
        `[esseal-phone-input] Target element not found: ${String(target)}`
      );
    }

    this._options = options;
    this._validateOn = options.validateOn ?? 'blur';
    this._idPrefix = `epi-${++instanceCounter}`;

    let defaultCountry = options.defaultCountry;
    if (!defaultCountry && options.autoDetectLocale) {
      defaultCountry = detectCountryFromNavigator() ?? undefined;
    }

    if (resolvedTarget instanceof HTMLInputElement) {
      this._ownsInput = false;
      this.input = resolvedTarget;
      this._originalParent = this.input.parentNode;
      this._originalNextSibling = this.input.nextSibling;

      this.element = document.createElement('div');
      if (this._originalParent) {
        this._originalParent.insertBefore(this.element, this.input);
      }
    } else {
      this._ownsInput = true;
      this.element = document.createElement('div');
      this.input = document.createElement('input');
      this.input.type = 'tel';
      resolvedTarget.appendChild(this.element);
    }

    const initialValue = options.initialValue ?? this.input.value ?? '';

    this._controller = new PhoneController({
      ...options,
      defaultCountry,
      initialValue,
    });

    // Resolve optional dropdown portal container
    if (options.dropdownContainer) {
      const portalEl =
        typeof options.dropdownContainer === 'string'
          ? document.querySelector<HTMLElement>(options.dropdownContainer)
          : options.dropdownContainer;
      if (portalEl) {
        this._dropdownPortalTarget = portalEl;
      }
    }

    // Configure root wrapper
    this.element.className = ['epi-root', options.className].filter(Boolean).join(' ');
    if (options.dir) {
      this.element.dir = options.dir;
    }
    this.element.dataset.mode = this._controller.mode;

    // Configure input element
    this.input.type = 'tel';
    this.input.autocomplete = this.input.autocomplete || 'tel';
    this.input.inputMode = 'tel';
    this.input.classList.add('epi-input');
    if (options.ariaLabel) {
      this.input.setAttribute('aria-label', options.ariaLabel);
    }
    if (options.disabled) this.input.disabled = true;
    if (options.readOnly) this.input.readOnly = true;
    if (options.required) this.input.required = true;

    // Build country selector trigger button
    this._countryBtn = document.createElement('button');
    this._countryBtn.type = 'button';
    this._countryBtn.className = 'epi-country-btn';
    this._countryBtn.setAttribute('aria-haspopup', 'listbox');
    this._countryBtn.setAttribute('aria-expanded', 'false');
    this._countryBtn.setAttribute('aria-controls', `${this._idPrefix}-listbox`);
    this._countryBtn.setAttribute(
      'aria-label',
      options.countrySelectAriaLabel ?? 'Select country'
    );
    if (options.disabled) this._countryBtn.disabled = true;

    this._flagSlot = document.createElement('span');
    this._flagSlot.className = 'epi-flag-slot';
    this._flagSlot.setAttribute('aria-hidden', 'true');
    this._countryBtn.appendChild(this._flagSlot);

    if (this._controller.mode === 'separate') {
      this._dialCodeEl = document.createElement('span');
      this._dialCodeEl.className = 'epi-dial-code';
      this._countryBtn.appendChild(this._dialCodeEl);
    }

    const chevron = document.createElement('span');
    chevron.className = 'epi-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML =
      '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    this._countryBtn.appendChild(chevron);

    // Optional clear button
    if (options.clearable) {
      this._clearBtn = document.createElement('button');
      this._clearBtn.type = 'button';
      this._clearBtn.className = 'epi-clear-btn';
      this._clearBtn.setAttribute(
        'aria-label',
        options.clearButtonAriaLabel ?? 'Clear phone number'
      );
      this._clearBtn.hidden = true;
      this._clearBtn.innerHTML =
        '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    }

    // Build dropdown container
    this._dropdown = document.createElement('div');
    this._dropdown.className = 'epi-dropdown';
    if (options.dir) {
      this._dropdown.dir = options.dir;
    }
    this._dropdown.hidden = true;

    if (options.searchable !== false) {
      const searchWrap = document.createElement('div');
      searchWrap.className = 'epi-search-wrap';

      this._searchInput = document.createElement('input');
      this._searchInput.type = 'text';
      this._searchInput.className = 'epi-search-input';
      this._searchInput.placeholder =
        options.searchPlaceholder ?? 'Search country or code...';
      this._searchInput.setAttribute('role', 'combobox');
      this._searchInput.setAttribute('aria-autocomplete', 'list');
      this._searchInput.setAttribute('aria-expanded', 'true');
      this._searchInput.setAttribute('aria-controls', `${this._idPrefix}-listbox`);
      this._searchInput.autocomplete = 'off';
      this._searchInput.spellcheck = false;

      searchWrap.appendChild(this._searchInput);
      this._dropdown.appendChild(searchWrap);
    }

    this._listbox = document.createElement('ul');
    this._listbox.id = `${this._idPrefix}-listbox`;
    this._listbox.className = 'epi-listbox';
    this._listbox.setAttribute('role', 'listbox');
    this._listbox.tabIndex = -1;
    this._dropdown.appendChild(this._listbox);

    if (options.hiddenInputName) {
      this._hiddenInput = document.createElement('input');
      this._hiddenInput.type = 'hidden';
      this._hiddenInput.name = options.hiddenInputName;
    }

    // Assemble DOM
    const controlRow = document.createElement('div');
    controlRow.className = 'epi-control';
    controlRow.appendChild(this._countryBtn);
    controlRow.appendChild(this.input);
    if (this._clearBtn) {
      controlRow.appendChild(this._clearBtn);
    }

    this.element.appendChild(controlRow);
    if (this._dropdownPortalTarget) {
      this._dropdown.classList.add('epi-dropdown--portal');
      this._dropdownPortalTarget.appendChild(this._dropdown);
    } else {
      this.element.appendChild(this._dropdown);
    }
    if (this._hiddenInput) {
      this.element.appendChild(this._hiddenInput);
    }

    if (options.disabled) {
      this.element.classList.add('epi-disabled');
    }

    // Bind listeners
    this._onInputBound = this.handleDomInput.bind(this);
    this._onInputFocusBound = this.handleInputFocus.bind(this);
    this._onInputBlurBound = this.handleInputBlur.bind(this);
    this._onKeyDownInputBound = this.handleInputKeyDown.bind(this);
    this._onTriggerClickBound = this.handleTriggerClick.bind(this);
    this._onTriggerKeyDownBound = this.handleTriggerKeyDown.bind(this);
    this._onClearClickBound = this.handleClearClick.bind(this);
    this._onDocumentMouseDownBound = this.handleDocumentMouseDown.bind(this);
    this._onDocumentKeyDownBound = this.handleDocumentKeyDown.bind(this);
    this._onViewportChangeBound = this.positionDropdown.bind(this);
    this._onSearchInputBound = this.handleSearchInput.bind(this);
    this._onDropdownKeyDownBound = this.handleDropdownKeyDown.bind(this);
    this._onListClickBound = this.handleListClick.bind(this);
    this._onListMouseMoveBound = this.handleListMouseMove.bind(this);
    this._onFormResetBound = this.reset.bind(this);
    this._onFormSubmitBound = this.handleFormSubmit.bind(this);

    this.input.addEventListener('input', this._onInputBound);
    this.input.addEventListener('focus', this._onInputFocusBound);
    this.input.addEventListener('blur', this._onInputBlurBound);
    this.input.addEventListener('keydown', this._onKeyDownInputBound);
    this._countryBtn.addEventListener('click', this._onTriggerClickBound);
    this._countryBtn.addEventListener('keydown', this._onTriggerKeyDownBound);
    if (this._clearBtn) {
      this._clearBtn.addEventListener('click', this._onClearClickBound);
    }
    this._dropdown.addEventListener('keydown', this._onDropdownKeyDownBound);
    this._listbox.addEventListener('click', this._onListClickBound);
    this._listbox.addEventListener('mousemove', this._onListMouseMoveBound);
    if (this._searchInput) {
      this._searchInput.addEventListener('input', this._onSearchInputBound);
    }

    this._form = this.input.form ?? this.element.closest('form');
    if (this._form) {
      this._form.addEventListener('reset', this._onFormResetBound);
      this._form.addEventListener('submit', this._onFormSubmitBound);
    }

    this._filteredCountries = [...this._controller.countries];
    this.syncUI();

    if (options.geoIpLookup && !initialValue) {
      void options
        .geoIpLookup()
        .then((iso2) => {
          if (!this._destroyed && !this._userHasInteracted && iso2) {
            this.setCountry(iso2);
          }
        })
        .catch(() => {
          // Ignore lookup failures silently
        });
    }
  }

  getValue(): string {
    return this._controller.getValue();
  }

  getE164(): string {
    return this._controller.getParsed().e164;
  }

  getParsed(): ParsedPhone {
    return this._controller.getParsed();
  }

  getCountry(): CountryData | null {
    return this._controller.getCountry();
  }

  setValue(value: string): void {
    this._userHasInteracted = true;
    this._controller.setValue(value);
    this.syncUI();
  }

  setCountry(iso2: CountryIso2): void {
    this._controller.setCountry(iso2);
    this.syncUI();
  }

  clear(): void {
    this._userHasInteracted = true;
    this._touched = false;
    this._controller.setValue('');
    this.syncUI();
  }

  reset(): void {
    this._userHasInteracted = false;
    this._touched = false;
    this._controller.reset();
    this.syncUI();
  }

  validate(): PhoneValidationResult {
    this._touched = true;
    const result = this._controller.validate();
    this.updateValidityAttributes(result);
    return result;
  }

  isValid(): boolean {
    return this._controller.validate().isValid;
  }

  isTouched(): boolean {
    return this._touched;
  }

  setDisabled(disabled: boolean): void {
    this.input.disabled = disabled;
    this._countryBtn.disabled = disabled;
    if (this._clearBtn) {
      this._clearBtn.disabled = disabled;
    }
    this.element.classList.toggle('epi-disabled', disabled);
    if (disabled && this._isOpen) {
      this.closeDropdown();
    }
    this.updateClearButton();
  }

  focus(): void {
    this.input.focus();
  }

  openDropdown(): void {
    if (this._isOpen || this._countryBtn.disabled || this._options.readOnly) return;

    this._isOpen = true;
    this._dropdown.hidden = false;
    this._countryBtn.setAttribute('aria-expanded', 'true');
    this.element.classList.add('epi-open');

    if (this._searchInput) {
      this._searchInput.value = '';
    }
    this._filteredCountries = [...this._controller.countries];

    const activeCountry = this._controller.getCountry();
    this._highlightedIndex = activeCountry
      ? Math.max(
          0,
          this._filteredCountries.findIndex((c) => c.iso2 === activeCountry.iso2)
        )
      : 0;

    this.renderCountryList();
    this.positionDropdown();
    this.scrollHighlightedIntoView();

    document.addEventListener('mousedown', this._onDocumentMouseDownBound);
    document.addEventListener('keydown', this._onDocumentKeyDownBound);
    if (this._dropdownPortalTarget) {
      window.addEventListener('scroll', this._onViewportChangeBound, {
        capture: true,
        passive: true,
      });
      window.addEventListener('resize', this._onViewportChangeBound, {
        passive: true,
      });
    }

    const autoFocus = this._options.autoFocusSearch ?? 'auto';
    const shouldFocusSearch =
      autoFocus === true || (autoFocus === 'auto' && !isCoarsePointer());

    if (this._searchInput && shouldFocusSearch) {
      this._searchInput.focus();
    } else {
      this._listbox.focus();
    }
  }

  closeDropdown(restoreFocus = false): void {
    if (!this._isOpen) return;

    this._isOpen = false;
    this._dropdown.hidden = true;
    this._dropdown.classList.remove('epi-dropdown--up');
    this._countryBtn.setAttribute('aria-expanded', 'false');
    this.element.classList.remove('epi-open');

    document.removeEventListener('mousedown', this._onDocumentMouseDownBound);
    document.removeEventListener('keydown', this._onDocumentKeyDownBound);
    if (this._dropdownPortalTarget) {
      window.removeEventListener('scroll', this._onViewportChangeBound, {
        capture: true,
      });
      window.removeEventListener('resize', this._onViewportChangeBound);
    }

    if (restoreFocus) {
      this._countryBtn.focus();
    }
  }

  destroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;

    if (this._typeAheadTimer) {
      clearTimeout(this._typeAheadTimer);
    }

    this.closeDropdown(false);
    this.input.removeEventListener('input', this._onInputBound);
    this.input.removeEventListener('focus', this._onInputFocusBound);
    this.input.removeEventListener('blur', this._onInputBlurBound);
    this.input.removeEventListener('keydown', this._onKeyDownInputBound);
    this._countryBtn.removeEventListener('click', this._onTriggerClickBound);
    this._countryBtn.removeEventListener('keydown', this._onTriggerKeyDownBound);
    if (this._clearBtn) {
      this._clearBtn.removeEventListener('click', this._onClearClickBound);
    }
    this._dropdown.removeEventListener('keydown', this._onDropdownKeyDownBound);
    this._listbox.removeEventListener('click', this._onListClickBound);
    this._listbox.removeEventListener('mousemove', this._onListMouseMoveBound);
    if (this._searchInput) {
      this._searchInput.removeEventListener('input', this._onSearchInputBound);
    }
    if (this._form) {
      this._form.removeEventListener('reset', this._onFormResetBound);
      this._form.removeEventListener('submit', this._onFormSubmitBound);
    }

    if (this._dropdownPortalTarget) {
      this._dropdown.remove();
    }

    if (!this._ownsInput && this._originalParent) {
      this.input.classList.remove('epi-input');
      this._originalParent.insertBefore(this.input, this._originalNextSibling);
    }

    this.element.remove();
  }

  private handleDomInput(): void {
    this._userHasInteracted = true;
    const rawValue = this.input.value;
    const caret = this.input.selectionStart ?? rawValue.length;

    const result = this._controller.handleInput(rawValue, caret);
    this.syncUI();

    if (document.activeElement === this.input) {
      try {
        this.input.setSelectionRange(result.caret, result.caret);
      } catch {
        // Ignore if input type/state doesn't support selectionRange
      }
    }
  }

  private handleInputFocus(): void {
    this._options.onFocus?.(this._controller.getParsed());
  }

  private handleInputBlur(): void {
    this._touched = true;
    this.updateValidityAttributes(this._controller.getParsed().validation);
    this._options.onBlur?.(this._controller.getParsed());
  }

  private handleFormSubmit(): void {
    if (this._hiddenInput) {
      this._hiddenInput.value = this._controller.getParsed().e164;
    }
    if (this._validateOn === 'submit') {
      this.validate();
    }
  }

  private handleClearClick(e: MouseEvent): void {
    e.preventDefault();
    this.clear();
    this.input.focus();
  }

  private handleInputKeyDown(e: KeyboardEvent): void {
    if (!this._controller.strictMode) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const allowedControlKeys = [
      'Backspace',
      'Delete',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Home',
      'End',
      'Tab',
      'Enter',
      'Escape',
    ];
    if (allowedControlKeys.includes(e.key)) return;

    const isDigit = e.key >= '0' && e.key <= '9';
    const isLeadingPlus =
      e.key === '+' &&
      (this.input.selectionStart ?? 0) === 0 &&
      !this.input.value.includes('+');

    if (!isDigit && !isLeadingPlus) {
      e.preventDefault();
    }
  }

  private handleTriggerClick(e: MouseEvent): void {
    e.preventDefault();
    if (this._isOpen) {
      this.closeDropdown(true);
    } else {
      this.openDropdown();
    }
  }

  private handleTriggerKeyDown(e: KeyboardEvent): void {
    if (
      e.key === 'ArrowDown' ||
      e.key === 'ArrowUp' ||
      e.key === 'Enter' ||
      e.key === ' '
    ) {
      e.preventDefault();
      this.openDropdown();
    }
  }

  private handleDocumentMouseDown(e: MouseEvent): void {
    const target = e.target as Node;
    if (!this.element.contains(target) && !this._dropdown.contains(target)) {
      this.closeDropdown(false);
    }
  }

  private handleDocumentKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this._isOpen) {
      e.preventDefault();
      this.closeDropdown(true);
    }
  }

  private handleSearchInput(): void {
    const query = this._searchInput?.value ?? '';
    this._filteredCountries = this._controller.searchCountries(query);
    this._highlightedIndex = this._filteredCountries.length > 0 ? 0 : -1;
    this.renderCountryList();
  }

  private handleDropdownKeyDown(e: KeyboardEvent): void {
    const count = this._filteredCountries.length;

    if (e.key === 'ArrowDown') {
      if (count === 0) return;
      e.preventDefault();
      this._highlightedIndex = (this._highlightedIndex + 1) % count;
      this.updateHighlightedOption();
      this.scrollHighlightedIntoView();
    } else if (e.key === 'ArrowUp') {
      if (count === 0) return;
      e.preventDefault();
      this._highlightedIndex = (this._highlightedIndex - 1 + count) % count;
      this.updateHighlightedOption();
      this.scrollHighlightedIntoView();
    } else if (e.key === 'Home') {
      if (count === 0) return;
      e.preventDefault();
      this._highlightedIndex = 0;
      this.updateHighlightedOption();
      this.scrollHighlightedIntoView();
    } else if (e.key === 'End') {
      if (count === 0) return;
      e.preventDefault();
      this._highlightedIndex = count - 1;
      this.updateHighlightedOption();
      this.scrollHighlightedIntoView();
    } else if (e.key === 'Enter') {
      if (count === 0) return;
      e.preventDefault();
      if (this._highlightedIndex >= 0 && this._highlightedIndex < count) {
        this.selectCountry(this._filteredCountries[this._highlightedIndex]);
      }
    } else if (e.key === 'Tab') {
      this.closeDropdown(false);
    } else if (
      !this._searchInput &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      // Type-ahead jump when searchable: false
      this.handleTypeAhead(e.key);
    }
  }

  private handleTypeAhead(char: string): void {
    if (this._typeAheadTimer) {
      clearTimeout(this._typeAheadTimer);
    }
    this._typeAheadBuffer += char.toLowerCase();
    this._typeAheadTimer = setTimeout(() => {
      this._typeAheadBuffer = '';
    }, 600);

    const matchIdx = this._filteredCountries.findIndex((c) =>
      c.name.toLowerCase().startsWith(this._typeAheadBuffer)
    );
    if (matchIdx !== -1) {
      this._highlightedIndex = matchIdx;
      this.updateHighlightedOption();
      this.scrollHighlightedIntoView();
    }
  }

  private handleListClick(e: MouseEvent): void {
    const option = (e.target as HTMLElement).closest<HTMLLIElement>('[data-iso2]');
    if (!option) return;
    const iso2 = option.dataset.iso2 as CountryIso2;
    const found = this._controller.findCountry(iso2);
    if (found) {
      this.selectCountry(found);
    }
  }

  private handleListMouseMove(e: MouseEvent): void {
    const option = (e.target as HTMLElement).closest<HTMLLIElement>('[data-index]');
    if (!option) return;
    const idx = Number(option.dataset.index);
    if (!Number.isNaN(idx) && idx !== this._highlightedIndex) {
      this._highlightedIndex = idx;
      this.updateHighlightedOption();
    }
  }

  private selectCountry(country: CountryData): void {
    this._userHasInteracted = true;
    this._controller.setCountry(country.iso2);
    this.syncUI();
    this.closeDropdown(false);
    this.input.focus();
  }

  private syncUI(): void {
    const state = this._controller.getState();

    if (this.input.value !== state.value) {
      this.input.value = state.value;
    }

    if (this._options.placeholder !== undefined) {
      this.input.placeholder = this._options.placeholder;
    } else if (this._options.autoPlaceholder !== false) {
      this.input.placeholder = state.placeholder;
    }

    if (state.country) {
      this._flagSlot.innerHTML = '';
      this._flagSlot.appendChild(this.buildFlagElement(state.country));
      if (this._dialCodeEl) {
        this._dialCodeEl.textContent = `+${state.country.dialCode}`;
      }
      this._countryBtn.title = `${state.country.name} (+${state.country.dialCode})`;
    }

    if (this._hiddenInput) {
      this._hiddenInput.value = state.parsed.e164;
    }

    this.updateClearButton();
    this.updateValidityAttributes(state.parsed.validation);
  }

  private updateClearButton(): void {
    if (!this._clearBtn) return;
    const hasValue = this._controller.getValue().length > 0;
    const blocked = this.input.disabled || this.input.readOnly;
    this._clearBtn.hidden = !hasValue || blocked;
  }

  private updateValidityAttributes(validation: PhoneValidationResult): void {
    const hasValue = this._controller.getValue().trim().length > 0;
    if (!hasValue) {
      this.input.removeAttribute('aria-invalid');
      this.element.dataset.valid = '';
      return;
    }

    const shouldShow =
      this._validateOn === 'change' || (this._touched && this._validateOn !== 'submit')
        ? true
        : this._touched && this._validateOn === 'submit';

    if (!shouldShow && !validation.isValid) {
      this.input.removeAttribute('aria-invalid');
      this.element.dataset.valid = '';
      return;
    }

    if (validation.isValid) {
      this.input.setAttribute('aria-invalid', 'false');
      this.element.dataset.valid = 'true';
    } else if (shouldShow) {
      this.input.setAttribute('aria-invalid', 'true');
      this.element.dataset.valid = 'false';
    }
  }

  private buildFlagElement(country: CountryData): HTMLElement {
    if (this._options.renderFlag) {
      const rendered = this._options.renderFlag(country);
      if (typeof rendered === 'string') {
        const span = document.createElement('span');
        span.className = 'epi-flag-custom';
        span.innerHTML = rendered;
        return span;
      }
      return rendered;
    }

    const mode: FlagMode = this._options.flagMode ?? 'emoji';

    if (mode === 'none') {
      const badge = document.createElement('span');
      badge.className = 'epi-flag-badge';
      badge.textContent = country.iso2;
      return badge;
    }

    if (mode === 'emoji') {
      const span = document.createElement('span');
      span.className = 'epi-flag-emoji';
      span.textContent = iso2ToFlagEmoji(country.iso2);
      return span;
    }

    // 'cdn' (or legacy 'svg' alias): external SVG via flagCdnUrl with offline ISO badge fallback
    const wrapper = document.createElement('span');
    wrapper.className = 'epi-flag-svg-wrap';

    const img = document.createElement('img');
    img.className = 'epi-flag-img';
    img.alt = '';
    img.width = 20;
    img.height = 15;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = (this._options.flagCdnUrl ?? defaultFlagCdnUrl)(country.iso2);
    img.onerror = () => {
      wrapper.innerHTML = '';
      const fallback = document.createElement('span');
      fallback.className = 'epi-flag-badge';
      fallback.textContent = country.iso2;
      wrapper.appendChild(fallback);
    };

    wrapper.appendChild(img);
    return wrapper;
  }

  private renderCountryList(): void {
    this._listbox.innerHTML = '';

    if (this._filteredCountries.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'epi-empty';
      empty.textContent = this._options.noResultsText ?? 'No countries found';
      this._listbox.appendChild(empty);
      return;
    }

    const activeIso2 = this._controller.getCountry()?.iso2;
    const frag = document.createDocumentFragment();

    this._filteredCountries.forEach((country, idx) => {
      const li = document.createElement('li');
      li.id = `${this._idPrefix}-opt-${country.iso2}`;
      li.className = 'epi-option';
      li.setAttribute('role', 'option');
      li.dataset.iso2 = country.iso2;
      li.dataset.index = String(idx);

      const isSelected = country.iso2 === activeIso2;
      li.setAttribute('aria-selected', String(isSelected));
      if (isSelected) li.classList.add('epi-option--selected');
      if (idx === this._highlightedIndex) li.classList.add('epi-option--highlighted');

      const flag = document.createElement('span');
      flag.className = 'epi-option-flag';
      flag.setAttribute('aria-hidden', 'true');
      flag.appendChild(this.buildFlagElement(country));

      const name = document.createElement('span');
      name.className = 'epi-option-name';
      name.textContent = country.name;

      const dial = document.createElement('span');
      dial.className = 'epi-option-dial';
      dial.textContent = `+${country.dialCode}`;

      li.appendChild(flag);
      li.appendChild(name);
      li.appendChild(dial);
      frag.appendChild(li);
    });

    this._listbox.appendChild(frag);
    this.syncActiveDescendant();
  }

  private updateHighlightedOption(): void {
    const items = this._listbox.querySelectorAll<HTMLLIElement>('.epi-option');
    items.forEach((item, idx) => {
      item.classList.toggle('epi-option--highlighted', idx === this._highlightedIndex);
    });
    this.syncActiveDescendant();
  }

  private syncActiveDescendant(): void {
    const target = this._searchInput ?? this._listbox;
    const active = this._filteredCountries[this._highlightedIndex];
    if (active) {
      target.setAttribute(
        'aria-activedescendant',
        `${this._idPrefix}-opt-${active.iso2}`
      );
    } else {
      target.removeAttribute('aria-activedescendant');
    }
  }

  private scrollHighlightedIntoView(): void {
    const highlighted = this._listbox.querySelector<HTMLLIElement>(
      '.epi-option--highlighted'
    );
    if (highlighted && typeof highlighted.scrollIntoView === 'function') {
      highlighted.scrollIntoView({ block: 'nearest' });
    }
  }

  private positionDropdown(): void {
    const rect = this.element.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const shouldFlipUp = spaceBelow < 260 && spaceAbove > spaceBelow;
    this._dropdown.classList.toggle('epi-dropdown--up', shouldFlipUp);

    if (this._dropdownPortalTarget) {
      const gap = 6;
      this._dropdown.style.position = 'fixed';
      this._dropdown.style.left = `${rect.left}px`;
      this._dropdown.style.width = `${rect.width}px`;
      if (shouldFlipUp) {
        this._dropdown.style.top = 'auto';
        this._dropdown.style.bottom = `${window.innerHeight - rect.top + gap}px`;
      } else {
        this._dropdown.style.bottom = 'auto';
        this._dropdown.style.top = `${rect.bottom + gap}px`;
      }
    }
  }
}

/**
 * Factory helper to create and mount an EssealPhoneInput instance.
 */
export function createPhoneInput(
  target: string | HTMLElement,
  options?: PhoneInputOptions
): PhoneInputInstance {
  return new EssealPhoneInput(target, options);
}
