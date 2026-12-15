import type { CountryIso2 } from './types';

/**
 * Converts an ISO2 country code (e.g. "PK", "US") to its Unicode flag emoji.
 * Zero network dependencies.
 */
export function iso2ToFlagEmoji(iso2: CountryIso2 | string): string {
  const upper = iso2.toUpperCase();
  if (upper.length !== 2) return '';
  const A = 0x1f1e6;
  const first = upper.charCodeAt(0) - 65 + A;
  const second = upper.charCodeAt(1) - 65 + A;
  return String.fromCodePoint(first, second);
}

/**
 * Default SVG flag URL generator (uses flagcdn.com crisp 4:3 SVGs).
 * Can be overridden via `flagCdnUrl` or `renderFlag` options.
 */
export function defaultFlagCdnUrl(iso2: CountryIso2): string {
  return `https://flagcdn.com/${iso2.toLowerCase()}.svg`;
}

/**
 * Resolves a localized country name using browser-native Intl.DisplayNames
 * with graceful fallback to the dataset's English name.
 */
export function createCountryNameResolver(
  locale?: string,
  overrides?: Partial<Record<CountryIso2, string>>
): (iso2: CountryIso2, fallbackName: string) => string {
  let displayNames: Intl.DisplayNames | null = null;

  if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
    try {
      const targetLocale =
        locale ||
        (typeof navigator !== 'undefined' ? navigator.language : 'en') ||
        'en';
      displayNames = new Intl.DisplayNames([targetLocale], { type: 'region' });
    } catch {
      displayNames = null;
    }
  }

  const cache = new Map<CountryIso2, string>();

  return (iso2: CountryIso2, fallbackName: string): string => {
    if (overrides && overrides[iso2]) {
      return overrides[iso2]!;
    }
    const cached = cache.get(iso2);
    if (cached) return cached;

    let resolved = fallbackName;
    if (displayNames) {
      try {
        const localized = displayNames.of(iso2);
        if (localized && localized !== iso2) {
          resolved = localized;
        }
      } catch {
        resolved = fallbackName;
      }
    }
    cache.set(iso2, resolved);
    return resolved;
  };
}
