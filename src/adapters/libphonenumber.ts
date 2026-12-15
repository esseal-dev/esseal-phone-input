import {
  AsYouType,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
} from 'libphonenumber-js';
import type { PhoneEngine } from '../core/types';
import {
  createLibphonenumberEngine,
  type LibphonenumberModule,
} from './libphonenumberFactory';

export { createLibphonenumberEngine };
export type { LibphonenumberModule };

/**
 * Ready-to-use PhoneEngine powered by `libphonenumber-js`.
 */
export const libphonenumberEngine: PhoneEngine = createLibphonenumberEngine({
  AsYouType,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
});
