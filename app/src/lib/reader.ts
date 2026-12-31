import { Vibration } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { buzzWords, expiryIn, NOTE_BUZZ, noteFromPrint, oneNoteIn, type Naira } from './notesPure';

// Reading on the phone itself, with no internet and no credits. The reader is part of newer Kin
// apps; on an older one this gives null and Kin says so.

type Reader = { readText(uri: string): Promise<{ text: string; lines: number }> };
const reader = requireOptionalNativeModule<Reader>('KinReader');

export const canReadOffline = () => !!reader;

/** What Kin can tell from the print alone, or null when this app or this mode can't. */
export async function seeOffline(mode: string, uri: string): Promise<{ text: string; note?: Naira } | null> {
  if (!reader || !['read', 'money', 'medicine', 'form'].includes(mode)) return null;
  const { text } = await reader.readText(uri);
  const words = text.trim();
  if (mode === 'money') {
    const g = noteFromPrint(words);
    if (g.sure) return { note: g.value, text: `${g.value.toLocaleString('en-NG')} naira. That is ${buzzWords(g.value)}.` };
    return { text: g.why === 'no_text' ? 'I cannot see a note. Hold it flat, a hand and a half from the phone, in good light.' : 'I am not sure which note this is, so I will not guess. Turn it over or open it flat, then try again.' };
  }
  if (!words) return { text: 'I cannot see any words. Move the phone a little further away, or turn the paper over.' };
  if (mode === 'medicine') {
    const exp = expiryIn(words);
    return { text: `${exp ? `${exp.say} ` : 'I could not find the expiry date. Turn the pack and try again. '}The pack says: ${words.replace(/\n+/g, '. ')}. Please check with a pharmacist before you take it.` };
  }
  return { text: words };
}

/** Lets the hand feel which note it was. */
export function feelNote(n: Naira) {
  Vibration.vibrate(NOTE_BUZZ[n]);
}
export function feelNoteIn(answer: string) {
  const n = oneNoteIn(answer);
  if (n) feelNote(n);
}
