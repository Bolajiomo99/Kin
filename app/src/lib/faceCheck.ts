import { router } from 'expo-router';

// Opens the face check screen and waits for its answer: the passed job id, or null.

let pending: ((job: string | null) => void) | null = null;

export function faceCheck(why: string): Promise<string | null> {
  pending?.(null);
  return new Promise((resolve) => {
    pending = resolve;
    router.push({ pathname: '/sight/face', params: { why } });
  });
}

export function setFaceResult(job: string | null) {
  pending?.(job);
  pending = null;
}
