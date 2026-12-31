import { createHash } from 'node:crypto';

// Kin's voice in Yorùbá, Igbo and Hausa, made by Spitch (https://spitch.app). Kin's words are
// written in English, so they are translated first. Sounds are kept, because Kin repeats itself.

export type NaijaLang = 'yo' | 'ig' | 'ha';
const VOICE: Record<NaijaLang, string> = { yo: 'sade', ig: 'amara', ha: 'amina' };
export const isNaija = (x: unknown): x is NaijaLang => x === 'yo' || x === 'ig' || x === 'ha';

export function spitch(key: string, f: typeof fetch) {
  const kept = new Map<string, string>();
  const ask = async (path: string, body: object) => {
    const r = await f(`https://api.spitch.app/v1/${path}`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`spitch_${path}_${r.status}`);
    return r;
  };
  /** The spoken line as a base64 MP3. */
  return async (text: string, lang: NaijaLang): Promise<string> => {
    const id = createHash('sha256').update(`${lang}|${text}`).digest('hex');
    const have = kept.get(id);
    if (have) return have;
    const tr = (await (await ask('translate', { text, source: 'en', target: lang })).json()) as { text?: string };
    const sound = await ask('speech', { text: tr.text || text, voice: VOICE[lang], language: lang, format: 'mp3' });
    const audio = Buffer.from(await sound.arrayBuffer()).toString('base64');
    if (kept.size >= 300) kept.delete(kept.keys().next().value!);
    kept.set(id, audio);
    return audio;
  };
}
