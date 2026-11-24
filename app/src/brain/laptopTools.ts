import { registerTool, schema } from './tools';
import { useLaptop } from '@/lib/laptop';
import { laptopWish } from '@/lib/laptopWish';

// The user's laptop, through Kin on the laptop. Only shown once a laptop is linked.

const linked = () => useLaptop.getState().laptops.length > 0;

registerTool<{ request: string; confirmed: boolean }>({
  def: schema(
    'tell_laptop',
    "Do something on the user's linked laptop: open a site or app, play/pause or skip music, change volume, take a screenshot, find and send a file, ring it, lock it, sleep, shut down or restart, or any task done on its screen. Describe the request in plain words. Shutting down or restarting needs confirmed=true, only after the user said yes.",
    {
      request: { type: 'string', description: 'What to do on the laptop, in plain words.' },
      confirmed: { type: 'boolean', description: 'True only if the user already agreed to shut down or restart.' },
    },
  ),
  meta: { category: 'phone', acts: true },
  available: linked,
  describe: (a) => `On your laptop: ${a.request}`,
  run: async (a) => {
    const r = await laptopWish(a.request, { confirmed: a.confirmed });
    if (!r.ok && r.needsYes) return `Ask the user: "${r.say}" If they say yes, call tell_laptop again with confirmed=true.`;
    if (!r.ok) return `Error: ${r.say}`;
    return `${r.say}${r.note ? ` Note: ${r.note}` : ''} The laptop reports back on the Laptop screen.`;
  },
});

registerTool<{ text: string }>({
  def: schema('send_to_laptop', "Put text or a link on the user's laptop clipboard (and show it there).", { text: { type: 'string', description: 'The text or link.' } }),
  meta: { category: 'phone', acts: true },
  available: linked,
  describe: (a) => `Send to your laptop: ${a.text.slice(0, 80)}`,
  run: async (a) => {
    const link = /^https?:\/\/\S+$/.test(a.text.trim());
    await useLaptop.getState().send(link ? 'link' : 'text', a.text);
    return 'Sent to the laptop.';
  },
});
