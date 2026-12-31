import { Linking, Platform, Share } from 'react-native';
import { KinIos } from '../../modules/kin-ios';
import { smsLink } from '@/lib/iphonePure';
import { registerTool, schema } from './tools';
import { useSaved } from '@/state/saved';

// Play Store build: Kin opens the app with the message ready, and you press send yourself.
// The Full APK adds tools that can send directly (see phoneTools).

const apps: Record<string, (text: string, to: string | null) => string | null> = {
  whatsapp: (t, to) => `whatsapp://send?${to ? `phone=${to.replace(/[^\d]/g, '')}&` : ''}text=${encodeURIComponent(t)}`,
  telegram: (t) => `tg://msg?text=${encodeURIComponent(t)}`,
  x: (t) => `https://x.com/intent/post?text=${encodeURIComponent(t)}`,
  facebook: () => null,
  instagram: () => null,
  youtube: () => 'https://www.youtube.com/upload',
  tiktok: () => null,
  snapchat: () => null,
  linkedin: (t) => `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(t)}`,
  sms: (t, to) => smsLink(to, t, Platform.OS === 'ios'),
};

registerTool<{ app: string; text: string; to: string | null }>({
  def: schema('compose_in_app', 'Open a messaging or social app with a message or post already written, so the user only has to press send. For WhatsApp or SMS you can pass a phone number with country code.', {
    app: { type: 'string', enum: Object.keys(apps), description: 'Which app.' },
    text: { type: 'string', description: 'The message or post.' },
    to: { type: ['string', 'null'], description: 'Phone number with country code, or null.' },
  }),
  meta: { category: 'social', acts: true },
  describe: (a) => `Open ${a.app} with: "${a.text.length > 140 ? `${a.text.slice(0, 139)}…` : a.text}"`,
  run: async (a) => {
    if (a.app === 'sms' && KinIos?.canText()) {
      const r = await KinIos.composeText(a.to ? [a.to] : [], a.text);
      if (r === 'sent') return 'The user sent the text.';
      if (r === 'cancelled') return 'The user closed the text without sending it.';
    }
    const url = apps[a.app]?.(a.text, a.to);
    // openURL fails when the app isn't installed; then we fall back to the share sheet.
    if (url && (await Linking.openURL(url).then(() => true, () => false))) return `Opened ${a.app}. The user will press send.`;
    await Share.share({ message: a.text });
    return `Opened the share sheet so the user can pick ${a.app}.`;
  },
});

registerTool<{ url: string; title: string | null; note: string | null }>({
  def: schema(
    'save_post',
    'Keep a post or video (YouTube, TikTok, Instagram, Facebook, X, anything with a link) in the user\'s Saved list in Kin so they can find it later. Saves the link, not the video file.',
    {
      url: { type: 'string', description: 'The link to the post or video.' },
      title: { type: ['string', 'null'], description: 'A short title, or null.' },
      note: { type: ['string', 'null'], description: 'Why they saved it, or null.' },
    },
  ),
  meta: { category: null, acts: false },
  describe: (a) => `Save: ${a.title ?? a.url}`,
  run: async (a) => {
    if (!/^https?:\/\//i.test(a.url.trim())) return 'That is not a link. Ask the user to share or paste the link.';
    const s = useSaved.getState().add(a);
    return `Saved to Kin (${s.app}).`;
  },
});

registerTool<{ query: string | null }>({
  def: schema('find_saved', 'Look through the posts and videos the user saved in Kin.', {
    query: { type: ['string', 'null'], description: 'Words or app name to search for, or null for the latest.' },
  }),
  meta: { category: null, acts: false },
  describe: (a) => `Look in Saved${a.query ? `: ${a.query}` : ''}`,
  run: async (a) => {
    const q = a.query?.toLowerCase() ?? '';
    const hits = useSaved
      .getState()
      .items.filter((i) => !q || `${i.title} ${i.app} ${i.note ?? ''} ${i.url}`.toLowerCase().includes(q))
      .slice(0, 15);
    return hits.length ? hits.map((i) => `- ${i.app}: ${i.title} (${i.url})${i.note ? ` — ${i.note}` : ''}`).join('\n') : 'Nothing saved that matches.';
  },
});

registerTool<{ url: string }>({
  def: schema('open_link', 'Open a link or saved post in its app (YouTube, TikTok and so on) or the browser.', {
    url: { type: 'string', description: 'The link.' },
  }),
  meta: { category: null, acts: false },
  describe: (a) => `Open ${a.url}`,
  run: async (a) => ((await Linking.openURL(a.url).then(() => true, () => false)) ? 'Opened.' : "Couldn't open that link."),
});
