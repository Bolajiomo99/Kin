// Live weather and safety alerts for "Before you go out".
// MET Norway first (free, needs a User-Agent), Open-Meteo if that fails, the last good
// forecast if both fail. Cached 15 minutes per ~1 km square. Nothing is ever made up:
// when there is no forecast, Kin says it doesn't know.

export type Condition = 'clear' | 'mostly_clear' | 'partly_cloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'heavy_rain' | 'showers' | 'thunder';

export type Hour = { time: Date; temperature: number | null; humidity: number | null; windKmh: number | null; precipitation: number | null; condition: Condition };

export type Alert = { kind: 'heavy_rain' | 'thunder' | 'heat' | 'dry_air' | 'rain_soon'; text: string };

export type Weather = {
  temperature: number;
  humidity: number | null;
  windKmh: number | null;
  condition: string;
  rain: { text: string; minutes: number | null };
  alerts: Alert[];
  /** One or two sentences Kin says out loud. */
  speech: string;
  source: string;
  stale: boolean;
};

const LABEL: Record<Condition, string> = {
  clear: 'clear sky',
  mostly_clear: 'mostly sunny',
  partly_cloudy: 'partly cloudy',
  cloudy: 'cloudy',
  fog: 'foggy',
  drizzle: 'light drizzle',
  rain: 'rain',
  heavy_rain: 'heavy rain',
  showers: 'rain showers',
  thunder: 'thunderstorms',
};

const MET: Record<string, Condition> = {
  clearsky: 'clear', fair: 'mostly_clear', partlycloudy: 'partly_cloudy', cloudy: 'cloudy', fog: 'fog',
  lightrain: 'drizzle', rain: 'rain', heavyrain: 'heavy_rain', lightrainshowers: 'showers', rainshowers: 'showers',
  heavyrainshowers: 'showers', lightsleet: 'rain', sleet: 'rain', heavysleet: 'rain',
};

export function fromMetSymbol(symbol: string | undefined): Condition {
  const base = String(symbol ?? 'cloudy').split('_')[0];
  return base.includes('thunder') ? 'thunder' : MET[base] ?? 'cloudy';
}

export function fromWmo(code: number | undefined): Condition {
  const c = Number(code ?? 3);
  if (c === 0) return 'clear';
  if (c === 1) return 'mostly_clear';
  if (c === 2) return 'partly_cloudy';
  if (c === 45 || c === 48) return 'fog';
  if (c >= 51 && c <= 57) return 'drizzle';
  if (c === 61 || c === 63 || c === 66) return 'rain';
  if (c === 65 || c === 67) return 'heavy_rain';
  if (c >= 80 && c <= 82) return 'showers';
  if (c >= 95) return 'thunder';
  return 'cloudy';
}

const RAIN_MM = 0.2;
const HEAVY_MM = 5;
const HOT_C = 34;
const DRY_PCT = 40;

/** When rain is next expected in the coming 12 hours. */
export function rainSoon(hours: Hour[], now: Date, timeZone = 'Africa/Lagos'): { text: string; minutes: number | null } {
  for (const h of hours.slice(0, 12)) {
    if ((h.precipitation ?? 0) < RAIN_MM) continue;
    const minutes = Math.max(0, Math.floor((h.time.getTime() - now.getTime()) / 60_000));
    if (minutes <= 10) return { text: 'Rain is expected now', minutes };
    if (minutes < 60) return { text: `Rain in about ${Math.round(minutes / 5) * 5} minutes`, minutes };
    const at = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: true, timeZone }).format(h.time);
    return { text: `Rain likely around ${at}`, minutes };
  }
  return { text: 'No rain expected in the next 12 hours', minutes: null };
}

/** Safety alerts for the next 12 hours, most serious first. */
export function alertsFor(hours: Hour[], now: Date): Alert[] {
  const next = hours.slice(0, 12);
  const out: Alert[] = [];
  if (next.some((h) => h.condition === 'thunder')) out.push({ kind: 'thunder', text: 'Thunderstorms are likely. Stay indoors if you can.' });
  const heavy = next.find((h) => (h.precipitation ?? 0) >= HEAVY_MM);
  if (heavy) out.push({ kind: 'heavy_rain', text: 'Heavy rain is coming. Roads may flood, so take care on the way.' });
  const temps = next.map((h) => h.temperature).filter((t): t is number => t != null);
  if (temps.length && Math.max(...temps) >= HOT_C) out.push({ kind: 'heat', text: `It will get very hot, up to ${Math.round(Math.max(...temps))} degrees. Drink water and keep to the shade.` });
  const hums = next.map((h) => h.humidity).filter((v): v is number => v != null);
  if (hums.length && Math.min(...hums) <= DRY_PCT) out.push({ kind: 'dry_air', text: 'The air is dry and dusty, like harmattan. Cover your nose and drink water.' });
  if (!heavy && !out.some((a) => a.kind === 'thunder')) {
    const r = rainSoon(next, now);
    if (r.minutes != null && r.minutes <= 180) out.push({ kind: 'rain_soon', text: `${r.text}. Take an umbrella.` });
  }
  return out;
}

export function shape(hours: Hour[], now: Date, source: string, stale = false): Weather {
  const usable = hours.filter((h) => h.temperature != null);
  if (!usable.length) throw new Error('no_usable_hours');
  const cur = usable[0];
  const rain = rainSoon(usable, now);
  const alerts = alertsFor(usable, now);
  const temp = Math.round(cur.temperature!);
  const first = `It's ${temp} degrees and ${LABEL[cur.condition]}.`;
  const second = alerts[0]?.text ?? `${rain.text}.`;
  return {
    temperature: temp,
    humidity: cur.humidity == null ? null : Math.round(cur.humidity),
    windKmh: cur.windKmh == null ? null : Math.round(cur.windKmh),
    condition: LABEL[cur.condition],
    rain,
    alerts,
    speech: `${first} ${second}`,
    source,
    stale,
  };
}

/** Hours from now on: the latest hour that has started, then the rest. */
function fromNow(hours: Hour[], now: Date): Hour[] {
  let i = 0;
  hours.forEach((h, k) => {
    if (h.time.getTime() <= now.getTime() + 5 * 60_000) i = k;
  });
  return hours.slice(i);
}

type Fetch = typeof fetch;
const UA = 'KinSight/1.0 (+https://kinmi.me; hello@kinmi.me)';

export async function fromMet(lat: number, lon: number, f: Fetch, now: Date): Promise<Hour[]> {
  const r = await f(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`met_${r.status}`);
  const j = (await r.json()) as { properties: { timeseries: { time: string; data: { instant: { details: Record<string, number> }; next_1_hours?: Next; next_6_hours?: Next } }[] } };
  type Next = { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
  const hours = j.properties.timeseries.map((e) => {
    const d = e.data.instant.details;
    const n = e.data.next_1_hours ?? e.data.next_6_hours ?? {};
    return {
      time: new Date(e.time),
      temperature: d.air_temperature ?? null,
      humidity: d.relative_humidity ?? null,
      windKmh: d.wind_speed == null ? null : d.wind_speed * 3.6,
      precipitation: n.details?.precipitation_amount ?? null,
      condition: fromMetSymbol(n.summary?.symbol_code),
    };
  });
  return fromNow(hours, now);
}

export async function fromOpenMeteo(lat: number, lon: number, f: Fetch, now: Date): Promise<Hour[]> {
  const q = new URLSearchParams({
    latitude: String(lat), longitude: String(lon),
    hourly: 'temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code',
    forecast_hours: '24', past_hours: '1', timezone: 'UTC', wind_speed_unit: 'kmh',
  });
  const r = await f(`https://api.open-meteo.com/v1/forecast?${q}`, { headers: { 'User-Agent': UA } });
  const j = (await r.json().catch(() => ({}))) as { error?: boolean; hourly?: Record<string, (number | string)[]> };
  if (!r.ok || j.error || !j.hourly) throw new Error(`open_meteo_${r.status}`);
  const h = j.hourly;
  const hours = (h.time as string[]).map((t, i) => ({
    time: new Date(`${t}Z`),
    temperature: (h.temperature_2m[i] as number) ?? null,
    humidity: (h.relative_humidity_2m[i] as number) ?? null,
    windKmh: (h.wind_speed_10m[i] as number) ?? null,
    precipitation: (h.precipitation[i] as number) ?? null,
    condition: fromWmo(h.weather_code[i] as number),
  }));
  return fromNow(hours, now);
}

const TTL = 15 * 60_000;

/** Weather for a point, with caching and a fallback chain. */
export function weatherSource(f: Fetch = fetch) {
  const cache = new Map<string, { at: number; data: Weather }>();
  return async function get(lat: number, lon: number, now = new Date()): Promise<Weather | null> {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('bad_point');
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const hit = cache.get(key);
    if (hit && now.getTime() - hit.at < TTL) return hit.data;
    for (const [name, src] of [['MET Norway', fromMet], ['Open-Meteo', fromOpenMeteo]] as const) {
      try {
        const data = shape(await src(lat, lon, f, now), now, name);
        cache.set(key, { at: now.getTime(), data });
        if (cache.size > 5000) cache.delete(cache.keys().next().value!);
        return data;
      } catch {
        // try the next one
      }
    }
    return hit ? { ...hit.data, stale: true } : null;
  };
}
