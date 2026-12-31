import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

// Bridge to Kin's Android side: the floating fox, the "Hey Kin" listener and phone control.
// It is optional so the app still runs where the native code isn't built (web, Expo Go).

export type OverlayEvent = { type: 'tap' | 'longPress' | 'dismiss' | 'wake' | 'wakeError' | 'notification' | 'panel' | 'panelOpen' | 'sos' | 'wakeStranger' | 'bankAlert' | 'tag'; text?: string | null };
export type PhoneAction = 'open_app' | 'find_contact' | 'call' | 'dial' | 'sms' | 'whatsapp' | 'read_screen' | 'tap' | 'type' | 'global' | 'notifications' | 'reply';

type KinOverlayModule = {
  isFullBuild(): boolean;
  setTexts(texts: { floating: string; listening: string; heard: string; channel: string; wakeChannel: string; updated: string; reopen?: string }): void;
  canDrawOverlays(): boolean;
  openOverlaySettings(): void;
  showBubble(opts: { stage: string; size: string; edge: string; wander: boolean; text?: string }): boolean;
  say(text: string): void;
  /** The fox's helper panel: button labels, and whether to read them out (Kin Sight). */
  setPanel(items: { id: string; label: string }[], speak: boolean, intro: string | null): void;
  /** Kin Sight: volume down five times quickly opens SOS (needs Kin's accessibility helper). */
  setVolumeSos(on: boolean): void;
  hideBubble(): void;
  isShowing(): boolean;
  /** `reopen`: open Kin by itself after the phone restarts, so "Hey Kin" works again (newer builds). */
  startWakeWord(opts: { sensitivity: string; chime: boolean; pauseLowBattery: boolean; screenOff: boolean; onlyMyVoice?: boolean; reopen?: boolean }): void;
  pauseWakeWord(ms: number): void;
  stopWakeWord(): void;
  wakeStatus(): 'off' | 'loading' | 'downloading' | 'listening' | 'paused' | 'error';
  clearWakeNotice(): void;
  isLocked(): boolean;
  requestUnlock(): Promise<boolean>;
  /** Whether Android lets "Hey Kin" light up the locked screen (Android 14 and newer can refuse). Newer builds only. */
  canWakeScreen?(): boolean;
  openWakeScreenSettings?(): void;
  /** Reading NFC stickers while a screen asks for them; each gives a `tag` event with the sticker's number. Newer builds only. */
  canReadTags?(): boolean;
  watchTags?(on: boolean): void;
  /** Goes back to the lock screen when a talk is over. Newer builds only. */
  leaveLockScreen?(): void;
  isBatteryFree(): boolean;
  openBatterySettings(): void;
  isAccessibilityOn(): boolean;
  openAccessibilitySettings(): void;
  isNotificationAccessOn(): boolean;
  openNotificationAccessSettings(): void;
  /** Records plain 16 kHz mono sound for the voiceprint check (base64). */
  recordPcm(seconds: number): Promise<string>;
  /** A few seconds of talking turned into a voice fingerprint on the phone (null if too little speech). Newer builds only. */
  voiceSample?(seconds: number): Promise<number[] | null>;
  /** The voices "Hey Kin" answers: { threshold, voices: [{ name, role, vec }] } as JSON. Newer builds only. */
  setVoices?(json: string): void;
  clearVoices?(): void;
  /** Who woke Kin last and when (ms). `who` is null when the voice check was off. */
  lastWake?(): { who: string | null; at: number };
  /** Bank alerts seen while Kin was closed (taken once). Newer builds only. */
  takeBankAlerts?(): { text: string; at: number }[];
  wakeOnLan(macs: string[], broadcast: string | null): Promise<{ ok: boolean; detail?: string | null }>;
  /** Installing a newer Kin from the website. Newer builds only. */
  canInstall?(): boolean;
  openInstallSettings?(): void;
  updateProgress?(): number;
  installUpdate?(url: string, sha256: string, size: number): Promise<{ ok: boolean; detail?: string | null }>;
  phone(action: PhoneAction, args: Record<string, string>): Promise<{ ok: boolean; detail?: string | null }>;
  addListener(event: 'onEvent', cb: (e: OverlayEvent) => void): EventSubscription;
};

export const KinOverlay = requireOptionalNativeModule<KinOverlayModule>('KinOverlay');
