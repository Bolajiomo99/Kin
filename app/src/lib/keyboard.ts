import { useEffect, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';

// On newer Android, one back press can close the keyboard and also go back a screen.
// We remember when the keyboard was last open so that press only closes the keyboard.

let open = false;
let closedAt = 0;
let started = false;

function start() {
  if (started) return;
  started = true;
  Keyboard.addListener('keyboardDidShow', () => (open = true));
  Keyboard.addListener('keyboardDidHide', () => {
    open = false;
    closedAt = Date.now();
  });
}

/** Call once near the root of the app. */
export function useKeyboardBackGuard() {
  useEffect(() => {
    start();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (open || Keyboard.isVisible()) {
        Keyboard.dismiss();
        return true;
      }
      return Date.now() - closedAt < 400;
    });
    return () => sub.remove();
  }, []);
}

/** True while the on-screen keyboard is showing. */
export function useKeyboardVisible(): boolean {
  const [shown, setShown] = useState(Keyboard.isVisible());
  useEffect(() => {
    start();
    const a = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => (a.remove(), b.remove());
  }, []);
  return shown;
}
