// Plain iPhone helpers, kept apart so they can be tested without a phone.

export type Shortcut = 'talk' | 'helper' | 'read' | 'money' | 'sos';

/** Where a Siri shortcut lands. Kin Sight's pages work for everyone. */
export function shortcutPage(name: string, now = Date.now()): { pathname: string; params?: Record<string, string> } | null {
  switch (name) {
    case 'talk':
      // A new time each visit, so the talking screen listens again.
      return { pathname: '/hey', params: { at: String(now) } };
    case 'helper':
      return { pathname: '/helper' };
    case 'read':
    case 'money':
      return { pathname: '/sight/look', params: { mode: name } };
    case 'sos':
      return { pathname: '/sight/sos', params: { kind: 'sos' } };
    default:
      return null;
  }
}

/** Apps an iPhone lets Kin open by name. iPhones have no list of installed apps to look through. */
const SCHEMES: Record<string, string> = {
  whatsapp: 'whatsapp://',
  'whatsapp business': 'whatsapp-smb://',
  telegram: 'tg://',
  instagram: 'instagram://',
  facebook: 'fb://',
  messenger: 'fb-messenger://',
  x: 'twitter://',
  twitter: 'twitter://',
  tiktok: 'snssdk1233://',
  snapchat: 'snapchat://',
  youtube: 'youtube://',
  linkedin: 'linkedin://',
  spotify: 'spotify://',
  'apple music': 'music://',
  music: 'music://',
  gmail: 'googlegmail://',
  mail: 'message://',
  'google maps': 'comgooglemaps://',
  maps: 'maps://',
  chrome: 'googlechrome://',
  safari: 'https://www.google.com',
  uber: 'uber://',
  bolt: 'bolt://',
  netflix: 'nflx://',
  zoom: 'zoomus://',
  photos: 'photos-redirect://',
  messages: 'sms:',
  phone: 'tel:',
  facetime: 'facetime://',
  calendar: 'calshow://',
  notes: 'mobilenotes://',
  reminders: 'x-apple-reminderkit://',
  shortcuts: 'shortcuts://',
  'app store': 'itms-apps://',
  settings: 'app-settings:',
};

export function appLink(name: string): string | null {
  const n = name.toLowerCase().replace(/\bapp$/, '').trim();
  return SCHEMES[n] ?? null;
}

/** iPhones want "&body=" after the number where Android wants "?body=". */
export const smsLink = (to: string | null, text: string, ios: boolean) => `sms:${to ?? ''}${ios ? '&' : '?'}body=${encodeURIComponent(text)}`;

/** The fox on the Home Screen changes through the day by itself, without the app open. */
export function widgetDay(now: Date): { at: Date; hour: number }[] {
  const out = [{ at: now, hour: now.getHours() }];
  for (let d = 0; d < 3; d++)
    for (const hour of [6, 12, 18, 22]) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hour);
      if (at > now) out.push({ at, hour });
    }
  return out;
}

export const nightHour = (h: number) => h >= 22 || h < 6;

export type StoreKind = 'apple' | 'play' | 'paystack';
export function storeFor(os: string, flavor: string | undefined): StoreKind {
  if (os === 'ios') return 'apple';
  return flavor === 'full' ? 'paystack' : 'play';
}
