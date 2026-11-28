// Today with Kin: one small gift a day (a story, a fun fact, a joke or a kind word), chosen by the
// date so it stays the same all day. Treats bought with moon stars add more to choose from.

export type Gift = { id: string; kind: 'story' | 'fact' | 'joke' | 'kind'; title: string; text: string; pack?: string };

export const GIFTS: Gift[] = [
  // Folk tales, retold short for the ear.
  { id: 's1', kind: 'story', title: 'Tortoise and the feast in the sky', text: 'Long ago, the birds were invited to a feast in the sky. Tortoise begged each bird for one feather and flew up with them. He told them, at feasts in the sky, everyone takes a new name, and his name was All of You. When the food came, the hosts said, this is for all of you. So Tortoise ate it all. The angry birds took back their feathers, and Tortoise fell, and cracked his shell. That is why his shell is patched to this day. Greed always falls.' },
  { id: 's2', kind: 'story', title: 'Why the sky is far away', text: 'Once, the sky was so close you could touch it. When people were hungry, they broke off a piece and ate it. But some took more than they needed and threw the rest away. The sky grew sad and rose higher and higher, until no hand could reach it. Now we must farm for our food. Take only what you need.' },
  { id: 's3', kind: 'story', title: 'The hunter and the drum', text: 'A hunter found a little drum in the forest. When he played it softly, rain came for the dry farms. His neighbours asked him to play it loud, for more rain. He said, a drum played too loud breaks, and rain that comes too hard washes the seeds away. They listened, and the village had good harvests for many years. Gentle and steady is strong.' },
  { id: 's4', kind: 'story', title: 'The lion and the little mouse', text: 'A lion caught a little mouse. The mouse said, let me go, and one day I will help you. The lion laughed, but let her go. Later, the lion was caught in a hunter’s net. The mouse came and chewed the ropes until the lion was free. No friend is too small.' },
  { id: 's5', kind: 'story', title: 'Ijapa and the yams', text: 'Ijapa the tortoise wanted yams without working, so he sang a sweet song at the farm gate every night while he stole. The farmer heard the song and set a sticky trap shaped like a girl. Ijapa greeted her, she did not answer, so he slapped her and got stuck. In the morning, the whole village knew who the singer was. A sweet song cannot hide a bad deed.' },
  { id: 's6', kind: 'story', pack: 'stories-1', title: 'The calabash of wisdom', text: 'Tortoise gathered all the wisdom of the world into one calabash, to keep it for himself. He tied it on his belly and tried to climb a tall tree to hide it. He slipped and slipped. His small son called up, father, tie it on your back. Tortoise saw that even a child had wisdom he had missed. He laughed, broke the calabash, and wisdom spread to everyone.' },
  { id: 's7', kind: 'story', pack: 'stories-1', title: 'The girl who counted stars', text: 'A girl in Kano could not see, but she counted the stars by their stories. Each night her grandmother told her one, and she kept them all. When the grandmother grew old and forgot, the girl told the stories back to her, one each night. What we give, comes back to us.' },
  { id: 's8', kind: 'story', pack: 'stories-1', title: 'Why the bat flies at night', text: 'The bat borrowed money from the birds, and then from the animals. When the birds asked for it, the bat said, look at my teeth, I am an animal. When the animals asked, the bat said, look at my wings, I am a bird. Soon both groups came together, and the bat had to hide. Now it only flies at night. Be one person to everyone.' },
  { id: 's9', kind: 'story', pack: 'stories-1', title: 'The three friends at the river', text: 'Three friends reached a deep river. The strong one wanted to swim, the clever one wanted to build a bridge, and the quiet one listened. She heard a canoe paddle downstream. She called out, and a kind fisherman carried them across. Sometimes the answer comes to those who listen.' },
  { id: 's10', kind: 'story', pack: 'stories-1', title: 'The king who lost his crown', text: 'A king lost his crown and ordered everyone to search. A poor boy found it in the market and brought it back. The king asked, why did you not keep it? The boy said, a crown on the wrong head is only heavy. The king made him an adviser. Honesty is its own crown.' },
  // Fun facts
  { id: 'f1', kind: 'fact', title: 'A fun fact', text: 'Louis Braille made his reading dots when he was only fifteen years old.' },
  { id: 'f2', kind: 'fact', title: 'A fun fact', text: 'An elephant can hear sounds through its feet, from the ground, many kilometres away.' },
  { id: 'f3', kind: 'fact', title: 'A fun fact', text: 'Honey never goes bad. Honey found in very old tombs could still be eaten.' },
  { id: 'f4', kind: 'fact', title: 'A fun fact', text: 'The Niger River is over four thousand kilometres long, and passes through five countries.' },
  { id: 'f5', kind: 'fact', title: 'A fun fact', text: 'Your nose can remember about fifty thousand different smells.' },
  { id: 'f6', kind: 'fact', title: 'A fun fact', text: 'Bats find their way in the dark by listening to echoes. You can do it a little too, with a click of your tongue.' },
  // Kind words
  { id: 'k1', kind: 'kind', title: 'A kind word', text: 'You do not have to do everything today. One small step is still a step. I am proud of you.' },
  { id: 'k2', kind: 'kind', title: 'A kind word', text: 'The people who know you are lucky. Remember that when the day is hard.' },
  { id: 'k3', kind: 'kind', title: 'A kind word', text: 'Rest is not lazy. Even the moon takes nights off.' },
  // Jokes (a pack)
  { id: 'j1', kind: 'joke', pack: 'jokes-1', title: 'A joke', text: 'Why did the tomato blush? Because it saw the salad dressing!' },
  { id: 'j2', kind: 'joke', pack: 'jokes-1', title: 'A joke', text: 'What do you call a fish with no eyes? A fsh!' },
  { id: 'j3', kind: 'joke', pack: 'jokes-1', title: 'A joke', text: 'Why did the keke napep go to school? To get a little more drive!' },
  { id: 'j4', kind: 'joke', pack: 'jokes-1', title: 'A joke', text: 'Why are ghosts bad liars? Because you can see right through them!' },
  { id: 'j5', kind: 'joke', pack: 'jokes-1', title: 'A joke', text: 'What did the zero say to the eight? Nice belt!' },
];

/** What can be given, with the treats the person owns. */
export const giftsFor = (owned: string[]) => GIFTS.filter((g) => !g.pack || owned.includes(g.pack));

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** Today's gift: fixed for the day; a new treat's gifts come first the day after buying. */
export function giftOfDay(day: string, owned: string[]): Gift {
  const list = giftsFor(owned);
  return list[hash(day) % list.length];
}

/** Another one, when the person asks for more (stories only, not today's). */
export function anotherStory(day: string, owned: string[], n: number): Gift {
  const list = giftsFor(owned).filter((g) => g.kind === 'story');
  return list[(hash(day) + n + 1) % list.length];
}

/** Soft rain for sleep: filtered noise as a mono 16-bit WAV that loops cleanly. */
export function rainWav(seconds = 6, rate = 16000, seed = 7): Uint8Array {
  const n = seconds * rate;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  let x = seed;
  let low = 0;
  const fade = rate / 2;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    const white = x / 0x3fffffff - 1;
    low = low * 0.92 + white * 0.08;
    // Cross-fade the ends so the loop has no seam.
    const edge = Math.min(1, i / fade, (n - i) / fade) * 0.5 + 0.5;
    const drop = (x & 0xfff) === 0 ? 0.5 : 0;
    v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, (low * 2.2 + drop) * edge * 0.5)) * 32767), true);
  }
  return new Uint8Array(buf);
}
