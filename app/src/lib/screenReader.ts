import { AccessibilityInfo } from 'react-native';

/** Whether TalkBack or VoiceOver is on. It reads buttons itself, so Kin doesn't talk over it. */
let on = false;
AccessibilityInfo.isScreenReaderEnabled()
  .then((x) => (on = x))
  .catch(() => {});
AccessibilityInfo.addEventListener('screenReaderChanged', (x) => (on = x));
export const screenReaderOn = () => on;

/** Short lines go to the screen reader, in the person's own voice and speed, after what it is saying now. */
export const announce = (text: string) => AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
