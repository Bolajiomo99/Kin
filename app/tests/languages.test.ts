/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { langs, en, dictionaries } from '../src/i18n/strings.ts';

const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(' ');
const load = async (lang: string): Promise<Record<string, string>> =>
  (await import(`../src/i18n/phrases/${lang}.ts`))[lang];

const keyed = Object.keys(en) as (keyof typeof en)[];
const registry = readFileSync(new URL('../src/i18n/phrases/index.ts', import.meta.url), 'utf8');

for (const lang of langs) {
  if (lang === 'en') continue;

  test(`${lang} has every line on every screen`, async () => {
    // French was the first full table, so its English keys are the list every language must cover.
    const lines = Object.keys(await load('fr'));
    const table = await load(lang);
    assert.ok(registry.includes(`from './${lang}'`), `${lang} is not registered in phrases/index.ts`);
    assert.deepEqual(lines.filter((k) => !(k in table)), []);
    const short: Record<string, string> = dictionaries[lang] ?? table;
    assert.deepEqual(keyed.filter((k) => !(k in short)), []);
  });

  test(`${lang} keeps every {name} and {n} slot`, async () => {
    const table = await load(lang);
    const broken = Object.keys(table).filter((k) => {
      const english = k in en ? en[k as keyof typeof en] : k;
      return holes(english) !== holes(table[k]);
    });
    assert.deepEqual(broken, []);
  });
}
