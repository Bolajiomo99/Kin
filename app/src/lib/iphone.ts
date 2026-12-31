// The iPhone-only parts of Kin (see iphone.ios.ts). On Android these do nothing.

export type IslandState = 'on' | 'off' | 'blocked';

/** Siri shortcuts, the Home Screen fox and sound, kept in step while the app is open. */
export function useIphone(): void {}
export function setIsland(_on: boolean): IslandState {
  return 'off';
}

export const siriAt = () => 0;
