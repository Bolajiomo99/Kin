import Constants from 'expo-constants';

// Which build this is. Full+ adds the phone helper (Accessibility) and notification reading,
// which Play Protect blocks when installed from a browser, so the plain Full build leaves them out.
export function hasPhoneHelper(): boolean {
  return Constants.expoConfig?.extra?.helper === true;
}
