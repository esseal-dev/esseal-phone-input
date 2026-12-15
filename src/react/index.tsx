import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PhoneController } from '../core/phoneController';
import type {
  CountryData,
  CountryIso2,
  ParsedPhone,
  PhoneControllerOptions,
  PhoneInputInstance,
  PhoneInputOptions,
  PhoneInputState,
  PhoneValidationResult,
} from '../core/types';
import { createPhoneInput } from '../ui/phoneInput';
import '../ui/style.css';

export interface PhoneInputProps
  extends Omit<
    PhoneInputOptions,
    | 'initialValue'
    | 'hiddenInputName'
    | 'onChange'
    | 'onCountryChange'
    | 'onValidityChange'
    | 'onBlur'
    | 'onFocus'
  > {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  country?: CountryIso2;
  onChange?: (value: string, parsed: ParsedPhone) => void;
  onCountryChange?: (country: CountryData | null) => void;
  onValidityChange?: (validation: PhoneValidationResult) => void;
  onBlur?: (parsed: ParsedPhone) => void;
  onFocus?: (parsed: ParsedPhone) => void;
}

function serializeCountryList(list?: readonly CountryIso2[]): string {
  return list ? list.join(',') : '';
}

/**
 * Controlled or uncontrolled React component wrapping `EssealPhoneInput`.
 */
export const PhoneInput = forwardRef<PhoneInputInstance | null, PhoneInputProps>(
  function PhoneInput(props, ref) {
    const {
      id,
      name,
      value,
      defaultValue,
      country,
      defaultCountry,
      mode,
      onlyCountries,
      excludeCountries,
      preferredCountries,
      strictMode,
      autoDetectCountry,
      locale,
      countryNames,
      engine,
      placeholder,
      autoPlaceholder,
      searchable,
      searchPlaceholder,
      noResultsText,
      autoFocusSearch,
      clearable,
      clearButtonAriaLabel,
      validateOn,
      flagMode,
      flagCdnUrl,
      renderFlag,
      dropdownContainer,
      disabled,
      readOnly,
      required,
      dir,
      geoIpLookup,
      autoDetectLocale,
      ariaLabel,
      countrySelectAriaLabel,
      className,
      onChange,
      onCountryChange,
      onValidityChange,
      onBlur,
      onFocus,
    } = props;

    const hostRef = useRef<HTMLDivElement | null>(null);
    const instanceRef = useRef<PhoneInputInstance | null>(null);

    const callbacksRef = useRef({
      onChange,
      onCountryChange,
      onValidityChange,
      onBlur,
      onFocus,
      flagCdnUrl,
      renderFlag,
      geoIpLookup,
    });
    callbacksRef.current = {
      onChange,
      onCountryChange,
      onValidityChange,
      onBlur,
      onFocus,
      flagCdnUrl,
      renderFlag,
      geoIpLookup,
    };

    // Track latest value so structural remounts preserve user-entered state
    const latestValueRef = useRef<string | undefined>(value ?? defaultValue);
    if (value !== undefined) {
      latestValueRef.current = value;
    }

    useImperativeHandle(ref, () => instanceRef.current as PhoneInputInstance, []);

    const onlyKey = serializeCountryList(onlyCountries);
    const excludeKey = serializeCountryList(excludeCountries);
    const preferredKey = serializeCountryList(preferredCountries);
    const countryNamesKey = countryNames ? JSON.stringify(countryNames) : '';

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;

      const initialCountry =
        country ?? instanceRef.current?.getCountry()?.iso2 ?? defaultCountry;
      const initialVal =
        value !== undefined
          ? value
          : instanceRef.current?.getValue() ?? latestValueRef.current;

      const instance = createPhoneInput(host, {
        defaultCountry: initialCountry,
        initialValue: initialVal,
        mode,
        onlyCountries,
        excludeCountries,
        preferredCountries,
        strictMode,
        autoDetectCountry,
        locale,
        countryNames,
        engine,
        placeholder,
        autoPlaceholder,
        searchable,
        searchPlaceholder,
        noResultsText,
        autoFocusSearch,
        clearable,
        clearButtonAriaLabel,
        validateOn,
        flagMode,
        flagCdnUrl: flagCdnUrl
          ? (iso2) => callbacksRef.current.flagCdnUrl!(iso2)
          : undefined,
        renderFlag: renderFlag
          ? (c) => callbacksRef.current.renderFlag!(c)
          : undefined,
        dropdownContainer,
        hiddenInputName: name,
        disabled,
        readOnly,
        required,
        dir,
        geoIpLookup: geoIpLookup
          ? () => callbacksRef.current.geoIpLookup!()
          : undefined,
        autoDetectLocale,
        ariaLabel,
        countrySelectAriaLabel,
        className,
        onChange: (parsed) => {
          latestValueRef.current = parsed.raw;
          callbacksRef.current.onChange?.(parsed.e164 || parsed.raw, parsed);
        },
        onCountryChange: (nextCountry) => {
          callbacksRef.current.onCountryChange?.(nextCountry);
        },
        onValidityChange: (validation) => {
          callbacksRef.current.onValidityChange?.(validation);
        },
        onBlur: (parsed) => {
          callbacksRef.current.onBlur?.(parsed);
        },
        onFocus: (parsed) => {
          callbacksRef.current.onFocus?.(parsed);
        },
      });

      if (id) {
        instance.input.id = id;
      }

      instanceRef.current = instance;

      return () => {
        instance.destroy();
        instanceRef.current = null;
      };
      // Re-mount cleanly whenever structural/country/behavior options change
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
      mode,
      engine,
      locale,
      onlyKey,
      excludeKey,
      preferredKey,
      countryNamesKey,
      strictMode,
      autoDetectCountry,
      autoPlaceholder,
      searchable,
      searchPlaceholder,
      noResultsText,
      autoFocusSearch,
      clearable,
      clearButtonAriaLabel,
      validateOn,
      flagMode,
      Boolean(renderFlag),
      Boolean(flagCdnUrl),
      dropdownContainer,
      name,
      autoDetectLocale,
      ariaLabel,
      countrySelectAriaLabel,
    ]);

    // Sync lightweight DOM attributes without remounting
    useEffect(() => {
      const instance = instanceRef.current;
      if (!instance) return;
      if (id) {
        instance.input.id = id;
      } else {
        instance.input.removeAttribute('id');
      }
      if (dir) {
        instance.element.dir = dir;
      } else {
        instance.element.removeAttribute('dir');
      }
      instance.element.className = ['epi-root', className].filter(Boolean).join(' ');
      instance.input.readOnly = Boolean(readOnly);
      instance.input.required = Boolean(required);
      if (placeholder !== undefined) {
        instance.input.placeholder = placeholder;
      }
    }, [id, dir, className, readOnly, required, placeholder]);

    // Sync controlled `value`
    useEffect(() => {
      const instance = instanceRef.current;
      if (!instance || value === undefined) return;
      const currentRaw = instance.getValue();
      const currentE164 = instance.getE164();
      if (value !== currentRaw && value !== currentE164) {
        instance.setValue(value);
      }
    }, [value]);

    // Sync controlled `country`
    useEffect(() => {
      const instance = instanceRef.current;
      if (!instance || !country) return;
      if (instance.getCountry()?.iso2 !== country) {
        instance.setCountry(country);
      }
    }, [country]);

    // Sync `disabled`
    useEffect(() => {
      const instance = instanceRef.current;
      if (!instance || disabled === undefined) return;
      instance.setDisabled(disabled);
    }, [disabled]);

    return <div ref={hostRef} />;
  }
);

export interface UsePhoneInputReturn extends PhoneInputState {
  countries: readonly CountryData[];
  handleInput: (rawValue: string, caret?: number) => { value: string; caret: number };
  setValue: (value: string) => void;
  setCountry: (iso2: CountryIso2) => void;
  reset: () => void;
  validate: () => PhoneValidationResult;
  searchCountries: (query: string) => CountryData[];
}

/**
 * Headless React hook built on `PhoneController` for custom Tailwind / Shadcn / MUI UIs.
 */
export function usePhoneInput(
  options: PhoneControllerOptions = {}
): UsePhoneInputReturn {
  const onlyKey = serializeCountryList(options.onlyCountries);
  const excludeKey = serializeCountryList(options.excludeCountries);
  const preferredKey = serializeCountryList(options.preferredCountries);

  const controller = useMemo(
    () => new PhoneController(options),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [options.mode, options.engine, options.locale, onlyKey, excludeKey, preferredKey]
  );

  const [state, setState] = useState<PhoneInputState>(() => controller.getState());

  const handleInput = useCallback(
    (rawValue: string, caret = rawValue.length) => {
      const res = controller.handleInput(rawValue, caret);
      setState(controller.getState());
      return res;
    },
    [controller]
  );

  const setValue = useCallback(
    (nextValue: string) => {
      setState(controller.setValue(nextValue));
    },
    [controller]
  );

  const setCountry = useCallback(
    (iso2: CountryIso2) => {
      setState(controller.setCountry(iso2));
    },
    [controller]
  );

  const reset = useCallback(() => {
    setState(controller.reset());
  }, [controller]);

  const validate = useCallback(() => controller.validate(), [controller]);

  const searchCountries = useCallback(
    (query: string) => controller.searchCountries(query),
    [controller]
  );

  return {
    ...state,
    countries: controller.countries,
    handleInput,
    setValue,
    setCountry,
    reset,
    validate,
    searchCountries,
  };
}
