import type { CountryData, CountryIso2 } from '../core/types';
import { SVG_FLAGS } from './svgFlags';

export { SVG_FLAGS };

/**
 * Returns the raw inline `<svg>` markup for a country (4:3 aspect ratio).
 */
export function getFlagSvg(iso2: CountryIso2): string {
  return SVG_FLAGS[iso2] ?? '';
}

/**
 * Returns a self-contained `data:image/svg+xml` URI for a country flag.
 * Zero external network requests and zero SVG `<defs>` ID collisions across instances.
 */
export function getFlagDataUri(iso2: CountryIso2): string {
  const svg = SVG_FLAGS[iso2];
  if (!svg) return '';
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Ready-to-use `renderFlag` option using the bundled offline SVG flag pack.
 *
 * @example
 * ```ts
 * import { createPhoneInput } from 'esseal-phone-input';
 * import { svgFlagRenderer } from 'esseal-phone-input/flags';
 *
 * createPhoneInput('#phone', { renderFlag: svgFlagRenderer });
 * ```
 */
export function svgFlagRenderer(country: CountryData): HTMLElement {
  const wrapper = document.createElement('span');
  wrapper.className = 'epi-flag-svg-wrap';

  const uri = getFlagDataUri(country.iso2);
  if (!uri) {
    const badge = document.createElement('span');
    badge.className = 'epi-flag-badge';
    badge.textContent = country.iso2;
    wrapper.appendChild(badge);
    return wrapper;
  }

  const img = document.createElement('img');
  img.className = 'epi-flag-img';
  img.alt = '';
  img.width = 20;
  img.height = 15;
  img.decoding = 'async';
  img.src = uri;

  wrapper.appendChild(img);
  return wrapper;
}
