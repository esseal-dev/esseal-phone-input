# esseal-phone-input

A lightweight, dependency-free Vanilla TypeScript international phone input with a **headless core**, **accessible DOM UI**, **React & Web Component wrappers**, **opt-in offline WebP/SVG flags**, and an **optional `libphonenumber-js` adapter** for strict telecom validation.

**Product & Live Demo:** [https://esseal.co.uk/products/esseal-phone-input](https://esseal.co.uk/products/esseal-phone-input) — built by [Esseal LTD](https://esseal.co.uk).

## Highlights

- **Zero dependencies & zero external requests by default** — defaults to Unicode emoji flags (`flagMode: 'emoji'`), so strict-CSP and offline apps make zero network calls.
- **Opt-in offline crisp SVG flags** — import `svgFlagRenderer` from `esseal-phone-input/flags` for bundled 4:3 SVGs with zero CDN dependencies.
- **Adapter pattern** — plug in `esseal-phone-input/libphonenumber` (or `esseal-phone-input/libphonenumber/factory` for `/min` or `/max`) when you need carrier-grade validation and number-type detection.
- **Framework-agnostic + first-party wrappers** — Vanilla DOM (`createPhoneInput`), React (`esseal-phone-input/react`), Web Component (`esseal-phone-input/web-component`), headless (`esseal-phone-input/core`), and browser IIFE (`esseal-phone-input.iife.js`).
- **Smart UX** — mid-string caret preservation, variable-length multi-masks, smart paste (`0044...`, `+44 (0) 20...`), blur-first validation (`validateOn: 'blur'`), portal dropdown (`dropdownContainer`), native `<form>` reset/submit support, RTL, and full WAI-ARIA keyboard navigation.

## Installation

```bash
npm install esseal-phone-input
```

Optional peer dependencies (only install if you use them):

```bash
npm install libphonenumber-js   # for strict telecom validation
npm install react               # for esseal-phone-input/react
```

## Quick Start (Vanilla JS / TS)

```ts
import { createPhoneInput } from 'esseal-phone-input';
import 'esseal-phone-input/style.css';

const phone = createPhoneInput('#phone', {
  defaultCountry: 'PK',
  preferredCountries: ['PK', 'US', 'GB', 'AE'],
  clearable: true,
  hiddenInputName: 'phone_e164',
  onChange(parsed) {
    console.log(parsed.e164, parsed.validation);
  },
});
```

## Offline Crisp Flags (Zero Network)

By default, `flagMode` is `'emoji'` (`0 KB`, zero network requests). If you want crisp cross-platform flags (e.g. on Windows) without calling an external CDN, choose between two opt-in offline flag packs:

- **2× Retina WebP Sprite (Recommended, ~70 KB gzipped):** Single image decode for all 243 flags via `esseal-phone-input/flags/sprite`:

```ts
import { createPhoneInput } from 'esseal-phone-input';
import { spriteFlagRenderer } from 'esseal-phone-input/flags/sprite';
import 'esseal-phone-input/style.css';

createPhoneInput('#phone', {
  defaultCountry: 'US',
  renderFlag: spriteFlagRenderer,
});
```

- **Vector SVGs (~485 KB gzipped):** Full-detail 4:3 SVGs via `esseal-phone-input/flags/svg` (`svgFlagRenderer`, `getFlagSvg`, `getFlagDataUri`).

You can also use `flagMode: 'cdn'` (uses `flagcdn.com` or custom `flagCdnUrl`) or `flagMode: 'none'` (ISO2 text badge).

> **Security note:** When supplying a custom `renderFlag`, prefer returning an `HTMLElement`. Returning a `string` assigns `innerHTML` and must only be used with trusted markup.

## Strict Validation (`libphonenumber-js` Adapter)

```ts
import { createPhoneInput } from 'esseal-phone-input';
import { libphonenumberEngine } from 'esseal-phone-input/libphonenumber';
import 'esseal-phone-input/style.css';

createPhoneInput('#phone', {
  defaultCountry: 'US',
  mode: 'international',
  engine: libphonenumberEngine,
});
```

To use a smaller or larger metadata bundle (e.g. `libphonenumber-js/min` or `libphonenumber-js/max`) **without** importing the default `libphonenumber-js` bundle, use the pure factory subpath:

```ts
import * as libMin from 'libphonenumber-js/min';
import { createLibphonenumberEngine } from 'esseal-phone-input/libphonenumber/factory';

const engine = createLibphonenumberEngine(libMin);
```

## React (`esseal-phone-input/react`)

```tsx
import { useState } from 'react';
import { PhoneInput } from 'esseal-phone-input/react';
import 'esseal-phone-input/style.css';

export function SignupPhone() {
  const [e164, setE164] = useState('');

  return (
    <PhoneInput
      name="phone"
      defaultCountry="PK"
      value={e164}
      clearable
      onChange={(nextE164, parsed) => setE164(nextE164)}
    />
  );
}
```

Need full control over markup (Tailwind / shadcn / Radix)? Use `usePhoneInput`:

```tsx
import { usePhoneInput } from 'esseal-phone-input/react';
```

## Web Component (`<esseal-phone-input>`)

```html
<script type="module">
  import 'esseal-phone-input/web-component';
</script>

<esseal-phone-input
  name="phone"
  default-country="GB"
  clearable
  required
></esseal-phone-input>
```

Supports form association (`ElementInternals`), `change`, `country-change`, and `validity-change` events.

## Browser `<script>` / CDN (IIFE)

```html
<link rel="stylesheet" href="dist/style.css" />
<script src="dist/esseal-phone-input.iife.js"></script>
<script>
  const phone = EssealPhoneInput.createPhoneInput('#phone', { defaultCountry: 'US' });
</script>
```

## Options Reference

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `defaultCountry` | `CountryIso2` | First allowed country | Initial selected country |
| `initialValue` | `string` | `''` | Initial phone number |
| `mode` | `'separate' \| 'international' \| 'national'` | `'separate'` | Dial code display mode |
| `onlyCountries` | `CountryIso2[]` | `undefined` | Restrict selectable countries |
| `excludeCountries` | `CountryIso2[]` | `undefined` | Exclude specific countries |
| `preferredCountries` | `CountryIso2[]` | `undefined` | Pin countries to top of list |
| `strictMode` | `boolean` | `false` | Block non-numeric keystrokes on `keydown` (digits are always capped at `maxLength`) |
| `autoDetectCountry` | `boolean` | `true` | Auto-switch country on `+` international input |
| `validateOn` | `'blur' \| 'change' \| 'submit'` | `'blur'` | When invalid styling/ARIA attributes appear |
| `clearable` | `boolean` | `false` | Show clear button when non-empty |
| `searchable` | `boolean` | `true` | Enable country search input (type-ahead when `false`) |
| `autoFocusSearch` | `boolean \| 'auto'` | `'auto'` | Skips search autofocus on coarse touch pointers |
| `dropdownContainer` | `HTMLElement \| string \| null` | `null` | Portal dropdown (e.g. `document.body`) to avoid `overflow: hidden` clipping |
| `flagMode` | `'emoji' \| 'none' \| 'cdn'` | `'emoji'` | Flag display mode |
| `renderFlag` | `(country) => HTMLElement \| string` | `undefined` | Custom flag renderer (e.g. `svgFlagRenderer`) |
| `hiddenInputName` | `string` | `undefined` | Hidden `<input>` name submitting E.164 value |
| `geoIpLookup` | `() => Promise<CountryIso2 \| null \| undefined>` | `undefined` | Async country detection before user interaction |
| `autoDetectLocale` | `boolean` | `false` | Fallback to `navigator.language` region |
| `locale` / `countryNames` | `string` / `Partial<Record<CountryIso2, string>>` | Browser locale | Localize country names via `Intl.DisplayNames` |
| `dir` | `'ltr' \| 'rtl' \| 'auto'` | `undefined` | Layout direction |
| `engine` | `PhoneEngine` | `defaultPhoneEngine` | Formatting/validation engine |

## CSS Variables

Override any `--epi-*` token on `:root` or `.epi-root`:

- `--epi-font-family`, `--epi-font-size`, `--epi-height`, `--epi-radius`
- `--epi-bg`, `--epi-bg-hover`, `--epi-bg-selected`
- `--epi-text`, `--epi-text-muted`
- `--epi-border`, `--epi-border-focus`, `--epi-border-error`
- `--epi-ring`, `--epi-ring-error`, `--epi-shadow`
- `--epi-dropdown-max-height`, `--epi-z-index`

## Development

```bash
npm test
npm run build
npm run playground
```
