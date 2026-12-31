import { requestRecordingPermissionsAsync } from 'expo-audio';
import { KinOverlay } from '../../modules/kin-overlay';
import { KinIos } from '../../modules/kin-ios';
import { api } from './api';

const mic = KinOverlay ?? KinIos;

// Your voice as a key: Kin learns it once (about 20 seconds of talking), then a few
// seconds of your voice can prove it's you before money moves. Checked on Kin's server.

export const ENROL_LINES = [
  'My name is {name}, and this is my voice for Kin.',
  'I use Kin Sight to read, to send money and to stay safe.',
  'Today is a good day, and I am talking to my Kin.',
  'One, two, three, four, five, six, seven, eight, nine, ten.',
  'Kin, please remember my voice and only listen to me for money.',
];

export const CHECK_LINE = 'Say: "Kin, it is me, please send it."';

export const canRecord = () => !!mic?.recordPcm;

async function clip(seconds: number) {
  if (!mic) throw new Error('no_recorder');
  const perm = await requestRecordingPermissionsAsync();
  if (!perm.granted) throw new Error('no_mic');
  return mic.recordPcm(seconds);
}

/** One enrolment clip; gives how far along Kin is (0–100) and whether the voice is saved. */
export async function enrolClip(seconds = 5, restart = false) {
  const pcm = await clip(seconds);
  return api<{ percent: number; saved: boolean }>('/sight/voiceprint/enroll', { body: { pcm, restart } });
}

export const finishEnrol = () => api<{ percent: number; saved: boolean }>('/sight/voiceprint/enroll', { body: { done: true } });
export const forgetVoice = () => api('/sight/voiceprint', { method: 'DELETE' });

/** A few seconds of voice: a passed check gives a job id the money step can use. */
export async function voiceCheck(): Promise<{ pass: boolean; job: string | null }> {
  const pcm = await clip(4);
  const r = await api<{ pass: boolean; job: string }>('/sight/voiceprint/check', { body: { pcm } });
  return { pass: r.pass, job: r.pass ? r.job : null };
}
