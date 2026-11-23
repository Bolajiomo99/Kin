import { useCallback, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { speechLocale } from '@/i18n';
import { useSettings } from '@/state/settings';
import { hush } from './voice';
import { pauseWake } from './overlay';

// Push-to-talk speech to text. Words appear live while you talk; `onFinal` gets the full sentence.
export function useListen(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (e) => {
    const text = e.results[0]?.transcript ?? '';
    if (e.isFinal) {
      setPartial('');
      if (text.trim()) finalRef.current(text.trim());
    } else setPartial(text);
  });
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    setError(e.error === 'no-speech' ? null : e.message);
  });

  const start = useCallback(async () => {
    setError(null);
    hush();
    pauseWake(30_000);
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      setError('mic');
      return;
    }
    // Pidgin isn't a recognizer language yet; Nigerian English understands it best.
    // People can pick any language to talk in; otherwise Kin listens in the app's language.
    const s = useSettings.getState();
    ExpoSpeechRecognitionModule.start({ lang: s.talkLanguage ?? speechLocale[s.language], interimResults: true, continuous: false, addsPunctuation: true });
  }, []);

  const stop = useCallback(() => ExpoSpeechRecognitionModule.stop(), []);

  return { listening, partial, error, start, stop };
}
