import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { storeFor, type StoreKind } from './iphonePure';

// Which build this is. Full+ adds the phone helper (Accessibility) and notification reading,
// which Play Protect blocks when installed from a browser, so the plain Full build leaves them out.
export function hasPhoneHelper(): boolean {
  return Constants.expoConfig?.extra?.helper === true;
}

/** Who takes the money for credits. App Store and Play Store builds must use the store's own payment; the website builds use Paystack. */
export const creditStore = (): StoreKind => storeFor(Platform.OS, Constants.expoConfig?.extra?.flavor);
