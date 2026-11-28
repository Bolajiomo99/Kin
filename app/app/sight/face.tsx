import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CaptureType, JobType, UseSmileIDBuilder } from '@smileid/usesmileid';
import { api, ApiError } from '@/lib/api';
import { faceAnalyzer } from '@/lib/smileFace';
import { speak } from '@/lib/sight';
import { setFaceResult } from '@/lib/faceCheck';
import { Button, Header, Screen } from '@/ui/sight/kit';
import { Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Face check with Smile ID: the first time it learns your face, after that it checks it's
// really you (and a live person, not a photo) before money moves.

type Start = { partnerId: string; environment: 'sandbox' | 'production'; token: string; mode: 'enrol' | 'check'; userId: string | null; callbackUrl: string };

export default function FaceCheck() {
  const t = useT();
  const { why } = useLocalSearchParams<{ why?: string }>();
  const [start, setStart] = useState<Start | null>(null);
  const [msg, setMsg] = useState('');
  const [waiting, setWaiting] = useState(false);
  const done = useRef(false);

  const tell = (s: string) => {
    setMsg(s);
    speak(s);
  };

  useEffect(() => {
    api<Start>('/sight/face/start', { method: 'POST' })
      .then((s) => {
        setStart(s);
        speak(
          s.mode === 'enrol'
            ? "First, I'll learn your face. Hold the phone at arm's length in front of your face, in good light. I'll tell you when it's done."
            : `Face check${why ? ` to ${why}` : ''}. Hold the phone at arm's length in front of your face, in good light.`,
        );
      })
      .catch((e) => {
        tell(e instanceof ApiError && e.message === 'face_not_ready' ? 'The face check is not switched on yet.' : "I couldn't start the face check. Check the internet and try again.");
        finish(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (jobId: string | null) => {
    if (done.current) return;
    done.current = true;
    setFaceResult(jobId);
    setTimeout(() => router.back(), jobId ? 600 : 2500);
  };

  /** Smile ID sends its answer to our server; wait for it (up to a minute). */
  const waitForResult = async (jobId: string, userId: string) => {
    setWaiting(true);
    tell('Checking your face. Please wait.');
    const sent = await api<{ pass: boolean; waiting: boolean }>('/sight/face/sent', { body: { jobId, userId } }).catch(() => null);
    let pass = !!sent?.pass;
    for (let i = 0; !pass && i < 30 && sent?.waiting !== false; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const r = await api<{ pass: boolean; done: boolean }>(`/sight/face/result?job=${encodeURIComponent(jobId)}`).catch(() => null);
      pass = !!r?.pass;
      if (r?.done) break;
    }
    tell(pass ? 'Face check passed.' : "The face check didn't pass. Try again in good light, with nothing covering your face.");
    finish(pass ? jobId : null);
  };

  if (!start || waiting) {
    return (
      <Screen>
        <Header title={t('Face check')} />
        <View style={{ alignItems: 'center', gap: 16, paddingTop: 40 }}>
          <ActivityIndicator size="large" />
          {msg ? (
            <Text v="titleM" center>
              {msg}
            </Text>
          ) : null}
          <Button v="ghost" label={t('Cancel')} onPress={() => finish(null)} />
        </View>
      </Screen>
    );
  }

  return (
    <UseSmileIDBuilder
      builder={(b) => {
        b.network((n) => {
          n.config((c) => {
            c.jobType = start.mode === 'enrol' ? JobType.smartSelfieEnrollment : JobType.smartSelfieAuthentication;
            c.token = start.token;
            c.onTokenExpired = async () => (await api<Start>('/sight/face/start', { method: 'POST' })).token;
            c.partnerConfig((p) => {
              p.partnerId = start.partnerId;
              p.callbackUrl = start.callbackUrl;
              p.useSandbox = start.environment !== 'production';
            });
          });
        });
        if (start.mode === 'check' && start.userId) b.userId = start.userId;
        b.ml((m) => {
          m.analyzers((a) => {
            a.forCaptureType(CaptureType.selfie, (face) => face.add(faceAnalyzer));
          });
        });
        b.screens((s) => {
          s.instructions();
          s.capture((c) => {
            c.captureType = CaptureType.selfie;
          });
          s.preview();
          s.processing();
        });
        b.onResult = (result) => {
          if (result.status === 'success') waitForResult(result.value.jobId, result.value.userId);
          else if (result.status === 'cancelled') finish(null);
          else if (result.status === 'failure') {
            tell("The face check didn't work. Please try again.");
            finish(null);
          }
        };
      }}
    />
  );
}
