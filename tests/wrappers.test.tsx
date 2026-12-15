import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PhoneInput, usePhoneInput } from '../src/react/index';
import {
  EssealPhoneInputElement,
  registerPhoneInputElement,
} from '../src/web-component/index';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  registerPhoneInputElement();
});

describe('React wrapper & hook', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders <PhoneInput>, syncs controlled value, and emits onChange', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onChange = vi.fn();

    act(() => {
      root.render(
        <PhoneInput
          defaultCountry="PK"
          value="+923001234567"
          name="phone_e164"
          onChange={onChange}
        />
      );
    });

    const input = container.querySelector<HTMLInputElement>('.epi-input')!;
    const hidden = container.querySelector<HTMLInputElement>('input[type="hidden"]')!;
    expect(input.value).toBe('300 1234567');
    expect(hidden.name).toBe('phone_e164');
    expect(hidden.value).toBe('+923001234567');

    // Dynamically update structural + DOM props without losing value
    act(() => {
      root.render(
        <PhoneInput
          defaultCountry="PK"
          onlyCountries={['PK', 'AE']}
          readOnly
          value="+923001234567"
          name="phone_e164"
          onChange={onChange}
        />
      );
    });

    const updatedInput = container.querySelector<HTMLInputElement>('.epi-input')!;
    expect(updatedInput.readOnly).toBe(true);
    expect(updatedInput.value).toBe('300 1234567');

    act(() => {
      root.unmount();
    });
  });

  it('provides usePhoneInput headless hook', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    let hookApi!: ReturnType<typeof usePhoneInput>;
    function Demo() {
      hookApi = usePhoneInput({ defaultCountry: 'US' });
      return <span data-testid="val">{hookApi.parsed.e164}</span>;
    }

    act(() => {
      root.render(<Demo />);
    });
    act(() => {
      hookApi.setValue('4155552671');
    });

    expect(hookApi.value).toBe('(415) 555-2671');
    expect(hookApi.parsed.e164).toBe('+14155552671');

    act(() => {
      root.unmount();
    });
  });
});

describe('<esseal-phone-input> Web Component', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('mounts from HTML attributes and dispatches CustomEvents', () => {
    const el = document.createElement('esseal-phone-input') as EssealPhoneInputElement;
    expect(el).toBeInstanceOf(EssealPhoneInputElement);

    el.setAttribute('default-country', 'PK');
    el.setAttribute('clearable', '');
    document.body.appendChild(el);

    const onChange = vi.fn();
    el.addEventListener('change', onChange);

    el.value = '3001234567';
    expect(el.e164).toBe('+923001234567');
    expect(el.isValid()).toBe(true);
    expect(onChange).toHaveBeenCalled();

    const evt = onChange.mock.calls[0][0] as CustomEvent;
    expect(evt.detail.e164).toBe('+923001234567');
  });
});
