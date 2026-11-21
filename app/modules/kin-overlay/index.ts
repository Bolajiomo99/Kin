import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

// Bridge to Kin's Android side: the floating fox, the "Hey Kin" listener and phone control.
// It is optional so the app still runs in places where the native code isn't built (web, Expo Go).

export type OverlayEvent = { type: 'tap' | 'longPress' | 'dismiss' | 'wake' | 'heard'; text?: string };

type KinOverlayModule = {
  canDrawOverlays(): boolean;
  openOverlaySettings(): void;
  showBubble(opts: { stage: string; mood: string; text?: string }): void;
  say(text: string): void;
  hideBubble(): void;
  isShowing(): boolean;
  startWakeWord(opts: { phrase: string; sensitivity: number; screenOff: boolean }): void;
  stopWakeWord(): void;
  isAccessibilityOn(): boolean;
  openAccessibilitySettings(): void;
  isFullBuild(): boolean;
  phone(action: string, args: Record<string, string>): Promise<{ ok: boolean; detail?: string }>;
  addListener(event: 'onEvent', cb: (e: OverlayEvent) => void): EventSubscription;
};

export const KinOverlay = requireOptionalNativeModule<KinOverlayModule>('KinOverlay');
