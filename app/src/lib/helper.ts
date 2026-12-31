import { useEffect } from 'react';
import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { KinOverlay } from '../../modules/kin-overlay';
import { brainRoute, quickAsk } from '@/brain/agent';
import { tNow } from '@/i18n';
import { useSettings } from '@/state/settings';
import { useSaved } from '@/state/saved';
import { useTasks } from '@/state/tasks';
import { useLaptop } from './laptop';
import { say } from './voice';
import { firstLink, HELPER_SYSTEM, helperAsk, NEEDS_BRAIN, PANEL, parseReminder, tidy, type HelperKind } from './helperPure';

export * from './helperPure';

export type HelperResult = { text: string; copied?: boolean };

/** Does one panel job on some text. Used by the fox in the background and by the helper page. */
export async function runHelper(kind: HelperKind, raw: string, app?: string): Promise<HelperResult> {
  const text = tidy(raw);
  if (!text) return { text: tNow('I could not see any text. Copy something first, then try again.') };
  const lang = useSettings.getState().language;

  if (kind === 'copy') {
    await Clipboard.setStringAsync(text);
    return { text: tNow('Copied.'), copied: true };
  }
  if (kind === 'read') return { text };
  if (kind === 'save') {
    const link = firstLink(text);
    useSaved.getState().add({ url: link ?? `kin://note/${Date.now()}`, title: text.split('\n')[0].slice(0, 80), note: text.slice(0, 2000) });
    return { text: tNow('Saved. Find it in Saved on the Me page.') };
  }
  if (kind === 'laptop_send') {
    const l = useLaptop.getState();
    if (!l.laptops.length) return { text: tNow('Link your laptop first in Settings, Your laptop.') };
    await l.send('clip', text.slice(0, 20_000));
    return { text: tNow('Sent to your laptop. Paste it there.') };
  }
  if (NEEDS_BRAIN.includes(kind) && !(await brainRoute())) return { text: tNow('Kin needs credits or your key for that. Open Kin to set it up.') };

  const out = await quickAsk([{ type: 'text', text: helperAsk(kind, text, { lang, app }) }], { system: HELPER_SYSTEM, effort: 'low', maxTokens: 3000 });
  if (kind === 'remind') {
    const r = parseReminder(out);
    if (!r) return { text: tNow("I couldn't make a reminder from that.") };
    await useTasks.getState().add({ title: r.title, due: r.due, by: 'kin' });
    return { text: r.say };
  }
  if (kind === 'draft' || kind === 'translate') {
    await Clipboard.setStringAsync(out.trim());
    return { text: out.trim(), copied: true };
  }
  return { text: out.trim() };
}

const shortLine = (s: string) => (s.length > 220 ? `${s.slice(0, 217)}…` : s);

/** Keeps the fox's panel labels in the person's language, and spoken in Kin Sight. */
function syncPanel() {
  if (!KinOverlay) return;
  const s = useSettings.getState();
  const speak = s.mode === 'sight' && s.sight.speakPanel;
  KinOverlay.setPanel(
    PANEL.map((p) => ({ id: p.id, label: tNow(p.label) })),
    speak,
    tNow('What do you need? Your choices are:'),
  );
}

/** While the app is alive: do what the fox's panel asks, then answer in the bubble (and out loud in Kin Sight). */
export function useHelperPanel() {
  const lang = useSettings((s) => s.language);
  const mode = useSettings((s) => s.mode);
  const speakPanel = useSettings((s) => s.sight.speakPanel);
  const volumeSos = useSettings((s) => s.mode === 'sight' && s.sight.volumeSos);
  useEffect(() => syncPanel(), [lang, mode, speakPanel]);
  useEffect(() => KinOverlay?.setVolumeSos(volumeSos), [volumeSos]);

  useEffect(() => {
    const fox = KinOverlay;
    if (!fox) return;
    const sub = fox.addListener('onEvent', async (e) => {
      if (e.type !== 'panel' || !e.text) return;
      let job: { do: HelperKind; screen: string; app?: string };
      try {
        job = JSON.parse(e.text);
      } catch {
        return;
      }
      const sight = useSettings.getState().mode === 'sight';
      if (NEEDS_BRAIN.includes(job.do)) fox.say(tNow('On it…'));
      try {
        const r = await runHelper(job.do, job.screen, job.app);
        fox.say(shortLine(r.copied && job.do !== 'copy' ? `${shortLine(r.text)} ${tNow('(copied)')}` : r.text));
        if (sight || job.do === 'read') say(r.text);
      } catch {
        fox.say(tNow("Sorry, I couldn't do that. Open Kin to try again."));
      }
    });
    return () => sub.remove();
  }, []);
}

export const openHelper = (kind: HelperKind) => Linking.openURL(`kin://helper?do=${kind}`);
