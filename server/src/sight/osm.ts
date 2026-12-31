// Places and walking directions from OpenStreetMap, for people who aren't signed in and for when
// there is no Google Maps key. Free public services with strict manners: one request a second for
// the whole of Kin, a real User-Agent, answers kept, and "© OpenStreetMap contributors" in the app.
//   https://operations.osmfoundation.org/policies/nominatim/   https://routing.openstreetmap.de/about.html

const UA = 'KinSight/1.0 (+https://kinmi.me; hello@kinmi.me)';
const NOMINATIM = 'https://nominatim.openstreetmap.org';
const ROUTER = 'https://routing.openstreetmap.de/routed-foot';
const KEEP_MS = 24 * 3600_000;
const FAR_M = 15_000; // further than anyone should be told to walk

export type Point = { lat: number; lon: number };
export type WalkStep = { text: string; distanceM: number; maneuver: string | null; lat: number; lon: number };
export type WalkPlan = { place: { name: string; address: string | null } & Point; distanceM: number; minutes: number; steps: WalkStep[] };

export class MapError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

const metres = (a: Point, b: Point) => {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6_371_000;
};

type Maneuver = { type: string; modifier?: string; location: [number, number]; exit?: number };
type OsrmStep = { distance: number; name?: string; maneuver: Maneuver };

/** One map instruction in plain words, meant to be heard. */
export function stepWords(s: OsrmStep): string {
  const { type, modifier: m = '', exit } = s.maneuver;
  const on = s.name ? ` onto ${s.name}` : '';
  const along = s.name ? ` along ${s.name}` : '';
  const far = s.distance >= 10 ? ` for ${Math.round(s.distance / 5) * 5} metres` : '';
  if (type === 'arrive') return m === 'left' || m === 'right' ? `the place should be on your ${m}` : 'you should be there';
  if (type === 'depart') return `walk${along || ' straight ahead'}${far}`;
  if (type === 'roundabout' || type === 'rotary') return `go around the roundabout${exit ? ` and leave at exit ${exit}` : ''}${on}`;
  if (m === 'uturn') return `turn all the way around${on}, then walk${far || ' on'}`;
  if (!m || m === 'straight') return `keep straight${along}${far}`;
  const turn = m.startsWith('slight') ? `bear ${m.slice(7)}` : m.startsWith('sharp') ? `turn sharp ${m.slice(6)}` : `turn ${m}`;
  return `${turn}${on}${far ? `, then walk${far}` : ''}`;
}

export function osmMaps(f: typeof fetch, gapMs = 1100) {
  const kept = new Map<string, { at: number; body: unknown }>();
  const lines = new Map<string, { tail: Promise<unknown>; waiting: number }>();

  async function get<T>(host: string, url: string): Promise<T> {
    const have = kept.get(url);
    if (have && Date.now() - have.at < KEEP_MS) return have.body as T;
    const line = lines.get(host) ?? { tail: Promise.resolve(), waiting: 0 };
    lines.set(host, line);
    if (line.waiting >= 8) throw new MapError(503, 'busy');
    line.waiting += 1;
    const mine = line.tail.then(async () => {
      const r = await f(url, { headers: { 'user-agent': UA, 'accept-language': 'en' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new MapError(r.status === 400 ? 404 : 502, r.status === 400 ? 'no_route' : 'maps_unavailable');
      return (await r.json()) as T;
    });
    // The next request waits a second after this one, whether it worked or not.
    line.tail = mine.catch(() => {}).then(() => new Promise((r) => setTimeout(r, gapMs)));
    try {
      const body = await mine;
      if (kept.size > 2000) kept.delete(kept.keys().next().value!);
      kept.set(url, { at: Date.now(), body });
      return body;
    } catch (e) {
      throw e instanceof MapError ? e : new MapError(502, 'maps_unavailable');
    } finally {
      line.waiting -= 1;
    }
  }

  type Hit = { lat: string; lon: string; name?: string; display_name: string };

  async function find(at: Point, said: string): Promise<{ name: string; address: string | null } & Point> {
    const q = said.replace(/^(the|a|an|my)\s+/i, '').replace(/\b(nearest|closest|nearby|near me|around here)\b/gi, ' ').replace(/^\s*(the|a|an)\s+/i, '').replace(/\s+/g, ' ').trim();
    if (!q) throw new MapError(404, 'place_not_found');
    // Close by first, then the whole town.
    for (const box of [0.03, 0.15]) {
      const p = { lat: Number(at.lat.toFixed(2)), lon: Number(at.lon.toFixed(2)) };
      const u = new URLSearchParams({ q, format: 'jsonv2', limit: '15', bounded: '1', viewbox: [p.lon - box, p.lat + box, p.lon + box, p.lat - box].map((n) => n.toFixed(3)).join(',') });
      const hits = await get<Hit[]>('nominatim', `${NOMINATIM}/search?${u}`);
      const best = (Array.isArray(hits) ? hits : []).map((h) => ({ h, lat: Number(h.lat), lon: Number(h.lon) })).sort((a, b) => metres(at, a) - metres(at, b))[0];
      if (best) {
        const parts = best.h.display_name.split(', ');
        const name = best.h.name || parts[0] || q;
        return { name, address: parts.filter((x) => x !== name).slice(0, 2).join(', ') || null, lat: best.lat, lon: best.lon };
      }
    }
    throw new MapError(404, 'place_not_found');
  }

  return {
    /** The street and area at a point. Rounded to about ten metres. */
    async address(p: Point): Promise<string | null> {
      const u = new URLSearchParams({ lat: p.lat.toFixed(4), lon: p.lon.toFixed(4), format: 'jsonv2', zoom: '18' });
      const r = await get<{ name?: string; address?: Record<string, string> }>('nominatim', `${NOMINATIM}/reverse?${u}`);
      const a = r.address ?? {};
      const bits = [r.name, [a.house_number, a.road].filter(Boolean).join(' '), a.neighbourhood ?? a.suburb ?? a.quarter, a.city ?? a.town ?? a.village ?? a.county];
      return [...new Set(bits.filter(Boolean))].join(', ') || null;
    },

    async walk(from: Point, to: string, known: Point | null): Promise<WalkPlan> {
      const place = known ? { name: to, address: null, ...known } : await find(from, to);
      if (metres(from, place) > FAR_M) throw new MapError(404, 'no_route');
      const at = (p: Point) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
      const r = await get<{ routes?: { distance: number; legs: { steps: OsrmStep[] }[] }[] }>('router', `${ROUTER}/route/v1/foot/${at(from)};${at(place)}?steps=true&overview=false`);
      const route = r.routes?.[0];
      const steps = route?.legs[0]?.steps ?? [];
      if (!route || !steps.length) throw new MapError(404, 'no_route');
      return {
        place,
        distanceM: Math.round(route.distance),
        minutes: Math.max(1, Math.round(route.distance / 67)), // an easy 4 km an hour
        // Each step ends where the next one begins, which is where the next words are said.
        steps: steps.map((s, i) => {
          const end = steps[i + 1]?.maneuver.location ?? s.maneuver.location;
          return { text: stepWords(s), distanceM: Math.round(s.distance), maneuver: s.maneuver.modifier && !['arrive', 'depart'].includes(s.maneuver.type) ? s.maneuver.modifier : null, lat: end[1], lon: end[0] };
        }),
      };
    },
  };
}
