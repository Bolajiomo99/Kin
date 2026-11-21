import { Linking, Share } from 'react-native';
import { registerTool, schema } from './tools';

// Play Store build: Kin opens the app with the message ready, and you press send yourself.
// The Full APK adds tools that can send directly (see phoneTools).

const apps: Record<string, (text: string, to: string | null) => string | null> = {
  whatsapp: (t, to) => `whatsapp://send?${to ? `phone=${to.replace(/[^\d]/g, '')}&` : ''}text=${encodeURIComponent(t)}`,
  telegram: (t) => `tg://msg?text=${encodeURIComponent(t)}`,
  x: (t) => `https://x.com/intent/post?text=${encodeURIComponent(t)}`,
  facebook: () => null,
  instagram: () => null,
  linkedin: (t) => `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(t)}`,
  sms: (t, to) => `sms:${to ?? ''}?body=${encodeURIComponent(t)}`,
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
    const url = apps[a.app]?.(a.text, a.to);
    // openURL fails when the app isn't installed; then we fall back to the share sheet.
    if (url && (await Linking.openURL(url).then(() => true, () => false))) return `Opened ${a.app}. The user will press send.`;
    await Share.share({ message: a.text });
    return `Opened the share sheet so the user can pick ${a.app}.`;
  },
});
