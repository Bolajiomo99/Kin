/**
 * Free answers for people without a Claude key.
 * Everything here runs on the phone and talks to open, keyless sources
 * (DuckDuckGo quick answers, Wikipedia, Open-Meteo), so it costs nobody anything
 * but the user's own data.
 */

export type { Lang } from '../i18n/strings';
import type { Lang } from '../i18n/strings';

/** Turns an English line into the user's language. The app passes its own; tests use plain English. */
export type Tr = (english: string, vars?: Record<string, string | number>) => string;
const plain: Tr = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

export type FreeIntent =
  | { kind: 'hello' }
  | { kind: 'okay' }
  | { kind: 'time' }
  | { kind: 'date' }
  | { kind: 'weather'; place: string | null }
  | { kind: 'ask'; query: string };

export type FreeAnswer = { text: string; openUrl?: string; source?: string };

type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Work out what someone wants from a plain sentence. */
export function parseIntent(raw: string): FreeIntent {
  const text = clean(raw.replace(/^(hey|hi|hello|ok|okay)?\s*,?\s*kin\b[,!.]?\s*/i, ''));
  const t = text.toLowerCase().replace(/[?!.]+$/, '');
  if (!t || /^(hi|hello|hey|good (morning|afternoon|evening)|how far|how are you)\b/.test(t) || /^(你好|您好|嗨|早上好|晚上好|مرحبا|مرحبًا|السلام عليكم|أهلا|أهلًا|صباح الخير|مساء الخير)/.test(t)) return { kind: 'hello' };
  if (/^(what|wetin) (can|fit) you do( for me)?$|^(help|what do you do)$/.test(t)) return { kind: 'hello' };
  if (/^(no|nope|nah|yes|yeah|yep|ok|okay|alright|fine|cool|thanks|thank you|thanks a lot|no thanks|no thank you|never ?mind|bye|goodbye|non|oui|merci|nein|ja|danke|sí|gracias|não|sim|obrigad[oa]|нет|да|спасибо|hayır|evet|teşekkürler|不|不用|好|好的|谢谢|謝謝|لا|نعم|شكرا|شكرًا)$/.test(t)) return { kind: 'okay' };
  if ((/\b(what('s| is)? the )?time( is it| now)?$/.test(t) || /几点|現在幾點|现在几点|كم الساعة/.test(t)) && t.length < 30) return { kind: 'time' };
  if (/\b(what('s| is)? )?(the )?(date|day) (is it )?today$|^what day is it$/.test(t) || /今天几号|今天星期几|今天是几月几号|ما تاريخ اليوم|ما هو اليوم|أي يوم اليوم/.test(t)) return { kind: 'date' };
  const w = t.match(/\b(weather|temperature|rain|forecast)\b(?:.*?\b(?:in|for|at)\s+([a-z][a-z .'-]+))?/);
  if (w) return { kind: 'weather', place: w[2] ? clean(w[2]).replace(/\b(today|tomorrow|now|right now)$/, '').trim() || null : null };
  const zw = t.match(/^(.+?)(?:的)?(?:天气|气温)/);
  if (zw) return { kind: 'weather', place: zw[1].replace(/^(今天|明天|现在)/, '').trim() || null };
  if (/天气|气温/.test(t)) return { kind: 'weather', place: null };
  const aw = t.match(/(?:الطقس|الجو|درجة الحرارة)(?:.*?\sفي\s+(.+))?/);
  if (aw) return { kind: 'weather', place: aw[1] ? clean(aw[1]).replace(/\s*(اليوم|غدا|غدًا|الآن)$/, '').trim() || null : null };
  return { kind: 'ask', query: text.replace(/[?]+$/, '') };
}

/** Turn a question into the words worth searching for. */
export function searchTerms(q: string): string {
  return clean(
    q
      .replace(/^(please\s+)?(can you\s+)?(tell me|search( for)?|look up|google|find( out)?)\s+(about\s+)?/i, '')
      .replace(/^(who|what|where|when|which)\s+(is|are|was|were)\s+(the\s+|a\s+|an\s+)?/i, '')
      .replace(/^(who|wetin|wey)\s+be\s+/i, '')
      .replace(/^(qui|que|qu'|où)\s*(est|sont|était)(-ce que|-ce qu')?\s+(le\s+|la\s+|les\s+|l')?/i, '')
      .replace(/^(wer|was|wo)\s+(ist|sind|war)\s+(der\s+|die\s+|das\s+)?/i, '')
      .replace(/^(quién|qué|dónde)\s+(es|son|era)\s+(el\s+|la\s+|los\s+|las\s+)?/i, '')
      .replace(/^(how (old|tall|big) is)\s+/i, '')
      .replace(/^(define|meaning of|what does)\s+/i, '')
      .replace(/\s+mean$/i, '')
      .replace(/[?!.]+$/, ''),
  );
}

/** Keep spoken answers short: first two sentences, under ~320 characters. */
export function shorten(s: string, max = 320): string {
  const text = clean(s.replace(/\s*\([^)]*\)/g, ''));
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text];
  let out = '';
  for (const sen of sentences.slice(0, 2)) {
    if ((out + sen).length > max && out) break;
    out += sen;
  }
  out = out.trim() || text;
  return out.length > max ? `${out.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : out;
}

/** Search Wikipedia in the language the question is written in, falling back to the app's. */
export function wikiLang(l: Lang, query = ''): string {
  if (/[\u0600-\u06FF]/.test(query)) return l === 'ug' ? 'ug' : 'ar';
  if (/[\u4E00-\u9FFF]/.test(query)) return 'zh';
  if (/[\u0400-\u04FF]/.test(query) && !['ru', 'uk', 'kk', 'ky', 'tt'].includes(l)) return 'ru';
  if (l === 'pcm') return 'en';
  return l === 'zhHant' ? 'zh' : l;
}
export const googleUrl = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

const WEATHER: Record<number, string> = {
  0: 'clear skies', 1: 'mostly clear', 2: 'partly cloudy', 3: 'cloudy', 45: 'foggy', 48: 'foggy',
  51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain',
  80: 'rain showers', 81: 'rain showers', 82: 'strong rain showers', 95: 'thunderstorms', 96: 'thunderstorms', 99: 'thunderstorms',
};

const HEADERS = { 'User-Agent': 'KinApp/1.0 (https://kinmi.me)', Accept: 'application/json' };

async function getJson<T>(f: Fetch, url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const r = await f(url, { headers: HEADERS, signal });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

async function weather(f: Fetch, place: string | null, home: string | null, tr: Tr, signal?: AbortSignal): Promise<FreeAnswer> {
  const where = place ?? home;
  if (!where) return { text: tr('Which city should I check? Say something like "weather in Lagos".') };
  const geo = await getJson<{ results?: { name: string; latitude: number; longitude: number; country?: string }[] }>(
    f, `https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(where)}`, signal);
  const g = geo?.results?.[0];
  if (!g) return { text: tr("I couldn't find {place} on my map.", { place: where }), openUrl: googleUrl(`weather ${where}`) };
  const w = await getJson<{ current?: { temperature_2m: number; weather_code: number }; daily?: { temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: number[] } }>(
    f, `https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto`, signal);
  if (!w?.current) return { text: tr("The weather service isn't answering right now."), openUrl: googleUrl(`weather ${where}`) };
  const sky = tr(WEATHER[w.current.weather_code] ?? 'mixed weather');
  const hi = w.daily?.temperature_2m_max?.[0];
  const lo = w.daily?.temperature_2m_min?.[0];
  const rain = w.daily?.precipitation_probability_max?.[0];
  let text = tr("It's {temp}°C with {sky} in {place} right now.", { temp: Math.round(w.current.temperature_2m), sky, place: g.name });
  if (hi !== undefined && lo !== undefined) text += ' ' + tr('Today goes from {lo} to {hi}°C.', { lo: Math.round(lo), hi: Math.round(hi) });
  if (rain !== undefined && rain >= 50) text += ' ' + tr("There's a {rain}% chance of rain, so take an umbrella.", { rain });
  return { text, source: 'Open-Meteo' };
}

async function lookup(f: Fetch, query: string, lang: Lang, tr: Tr, signal?: AbortSignal): Promise<FreeAnswer> {
  const terms = searchTerms(query) || query;
  const ddg = await getJson<{ Answer?: string; AbstractText?: string; AbstractSource?: string; Definition?: string }>(
    f, `https://api.duckduckgo.com/?q=${encodeURIComponent(terms)}&format=json&no_html=1&skip_disambig=1`, signal);
  const quick = ddg?.Answer && typeof ddg.Answer === 'string' ? ddg.Answer : ddg?.AbstractText || ddg?.Definition;
  if (quick) return { text: shorten(quick), source: ddg?.AbstractSource || 'DuckDuckGo' };

  const wl = wikiLang(lang, query);
  const found = await getJson<{ query?: { search?: { title: string }[] } }>(
    f, `https://${wl}.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&origin=*&srsearch=${encodeURIComponent(terms)}`, signal);
  const title = found?.query?.search?.[0]?.title;
  if (title) {
    const sum = await getJson<{ extract?: string; type?: string }>(
      f, `https://${wl}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`, signal);
    if (sum?.extract && sum.type !== 'disambiguation') return { text: shorten(sum.extract), source: 'Wikipedia' };
  }
  return { text: tr("I couldn't find a quick answer, so I opened Google for you."), openUrl: googleUrl(query) };
}

/** Answer without Claude. Never throws. */
export async function freeAnswer(
  raw: string,
  opts: { lang: Lang; userName?: string; home?: string | null; now?: Date; fetch?: Fetch; signal?: AbortSignal; t?: Tr; locale?: string },
): Promise<FreeAnswer> {
  const f = opts.fetch ?? (globalThis.fetch as unknown as Fetch);
  const now = opts.now ?? new Date();
  const intent = parseIntent(raw);
  const tr = opts.t ?? plain;
  const loc = opts.locale ?? [];
  switch (intent.kind) {
    case 'hello':
      return { text: opts.userName ? tr('Hi {name}! Ask me anything, like "who is Wizkid" or "weather in Abuja".', { name: opts.userName }) : tr('Hi! Ask me anything, like "who is Wizkid" or "weather in Abuja".') };
    case 'okay':
      return { text: tr('Okay.') };
    case 'time':
      return { text: tr("It's {time}.", { time: now.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' }) }) };
    case 'date':
      return { text: tr('Today is {date}.', { date: now.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) }) };
    case 'weather':
      return weather(f, intent.place, opts.home ?? null, tr, opts.signal);
    default:
      return lookup(f, intent.query, opts.lang, tr, opts.signal);
  }
}
