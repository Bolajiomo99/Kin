/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeAnswer, parseIntent, searchTerms, shorten } from '../src/brain/free.ts';

test('reads what people mean', () => {
  assert.deepEqual(parseIntent('Hey Kin, what is the weather in Lagos?'), { kind: 'weather', place: 'lagos' });
  assert.deepEqual(parseIntent('weather'), { kind: 'weather', place: null });
  assert.deepEqual(parseIntent('what time is it'), { kind: 'time' });
  assert.deepEqual(parseIntent('hello'), { kind: 'hello' });
  assert.deepEqual(parseIntent('No'), { kind: 'okay' });
  assert.deepEqual(parseIntent('Thanks!'), { kind: 'okay' });
  assert.equal(parseIntent('No Woman No Cry').kind, 'ask');
  assert.deepEqual(parseIntent('Hey Kin who is Wizkid?'), { kind: 'ask', query: 'who is Wizkid' });
});

test('keeps only the words worth searching', () => {
  assert.equal(searchTerms('who is Wizkid'), 'Wizkid');
  assert.equal(searchTerms('tell me about the Eiffel Tower'), 'the Eiffel Tower');
  assert.equal(searchTerms('what is the capital of France?'), 'capital of France');
  assert.equal(searchTerms('qui est Victor Hugo'), 'Victor Hugo');
  assert.equal(searchTerms('wer ist Angela Merkel'), 'Angela Merkel');
  assert.equal(searchTerms('quién es Shakira'), 'Shakira');
  assert.equal(searchTerms('who be Davido'), 'Davido');
});

test('spoken answers stay short', () => {
  const long = 'One. Two is here. Three should go. Four too.';
  assert.equal(shorten(long), 'One. Two is here.');
  assert.ok(shorten('word '.repeat(200)).length <= 320);
});

const fake = (routes: Record<string, unknown>) => async (url: string) => {
  const hit = Object.keys(routes).find((k) => url.includes(k));
  return { ok: !!hit, json: async () => (hit ? routes[hit] : {}) };
};

test('uses DuckDuckGo first, then Wikipedia, then Google', async () => {
  const a = await freeAnswer('who is Wizkid', { lang: 'en', fetch: fake({ 'duckduckgo.com': { AbstractText: 'Wizkid is a Nigerian singer. He is famous.', AbstractSource: 'Wikipedia' } }) });
  assert.equal(a.text, 'Wizkid is a Nigerian singer. He is famous.');
  const b = await freeAnswer('who is Wizkid', { lang: 'fr', fetch: fake({ 'duckduckgo.com': {}, 'fr.wikipedia.org/w/api.php': { query: { search: [{ title: 'Wizkid' }] } }, 'page/summary/Wizkid': { extract: 'Wizkid est un chanteur.' } }) });
  assert.equal(b.text, 'Wizkid est un chanteur.');
  const c = await freeAnswer('zzqx nothing', { lang: 'en', fetch: fake({}) });
  assert.match(c.openUrl ?? '', /google\.com\/search\?q=zzqx/);
});

test('tells the weather from Open-Meteo', async () => {
  const a = await freeAnswer('weather in Lagos', { lang: 'en', fetch: fake({
    'geocoding-api': { results: [{ name: 'Lagos', latitude: 6.5, longitude: 3.4 }] },
    'api.open-meteo.com': { current: { temperature_2m: 29.4, weather_code: 63 }, daily: { temperature_2m_max: [31], temperature_2m_min: [24], precipitation_probability_max: [80] } },
  }) });
  assert.equal(a.text, "It's 29°C with rain in Lagos right now. Today goes from 24 to 31°C. There's a 80% chance of rain, so take an umbrella.");
});
