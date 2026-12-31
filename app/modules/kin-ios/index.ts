import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

// Bridge to Kin's iPhone side. Null on Android and wherever the native code isn't built.

export type TextResult = 'sent' | 'cancelled' | 'failed' | 'unavailable';

type KinIosModule = {
  /** The page a Siri shortcut asked for (like "/(tabs)/chat?voice=1"), taken once. */
  takeShortcut(): string | null;
  canText(): boolean;
  composeText(numbers: string[], text: string): Promise<TextResult>;
  findContact(name: string): Promise<{ name: string; number: string }[]>;
  /** Records plain 16 kHz mono sound for the voice check (base64). */
  recordPcm(seconds: number): Promise<string>;
  speakLoud(): Promise<void>;
  addListener(event: 'onShortcut', cb: () => void): EventSubscription;
};

export const KinIos = requireOptionalNativeModule<KinIosModule>('KinIos');
