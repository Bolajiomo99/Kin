import { useCallback, useEffect, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { speechLocale, tNow } from '@/i18n';
import { useSettings } from '@/state/settings';
import { hush, say } from './voice';
import { pauseWake } from './overlay';
import { heardProblem } from './sightPure';

// Push-to-talk speech to text. Words appear live while you talk; `onFinal` gets the full sentence.

/** Speech events reach every mounted screen, so only the one that started listening may use them. */
let owner: symbol | null = null;

/** `onProblem` may deal with a problem itself (return true), for example silence after an answer. */
export function useListen(onFinal: (text: string) => void, onProblem?: (code: string) => boolean) {
  const me = useRef(Symbol('listen')).current;
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;
  const problemRef = useRef(onProblem);
  problemRef.current = onProblem;
  const retried = useRef(false);
  const got = useRef(false);

  const mine = () => owner === me;
  /** Kin Sight can't show a small red line, so it says what went wrong. */
  const tell = (code: string) => {
    if (useSettings.getState().mode === 'sight') say(tNow(heardProblem(code)));
  };

  const begin = (lang: string) => ExpoSpeechRecognitionModule.start({ lang, interimResults: true, continuous: false, addsPunctuation: true });

  useSpeechRecognitionEvent('start', () => mine() && setListening(true));
  useSpeechRecognitionEvent('end', () => {
    if (!mine()) return;
    setListening(false);
    setPartial('');
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!mine()) return;
    const text = e.results[0]?.transcript ?? '';
    if (e.isFinal) {
      setPartial('');
      if (text.trim() && !got.current) {
        got.current = true;
        finalRef.current(text.trim());
      }
    } else setPartial(text);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!mine()) return;
    setListening(false);
    if (e.error === 'aborted') return;
    // Not every phone knows every accent: try plain English once before giving up.
    if (e.error === 'language-not-supported' && !retried.current) {
      retried.current = true;
      return begin('en-US');
    }
    setError(e.error === 'no-speech' ? null : e.message);
    if (!problemRef.current?.(e.error)) tell(e.error);
  });

  useEffect(
    () => () => {
      if (owner !== me) return;
      owner = null;
      ExpoSpeechRecognitionModule.abort();
    },
    [me],
  );

  const start = useCallback(async () => {
    owner = me;
    retried.current = false;
    got.current = false;
    setError(null);
    hush();
    pauseWake(30_000);
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setError('mic');
        return tell('not-allowed');
      }
      // Pidgin isn't a recognizer language yet; Nigerian English understands it best.
      // People can pick any language to talk in; otherwise Kin listens in the app's language.
      const s = useSettings.getState();
      begin(s.talkLanguage ?? speechLocale[s.language]);
    } catch {
      setError('mic');
      tell('unknown');
    }
  }, [me]);

  const stop = useCallback(() => ExpoSpeechRecognitionModule.stop(), []);

  return { listening, partial, error, start, stop };
}
