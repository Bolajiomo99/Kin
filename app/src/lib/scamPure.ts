// Scam check for an SMS, a WhatsApp message or what a caller said (from live captions).
// Plain rules on the phone, so it works offline and the words never leave it. The server keeps
// the same rules (server/src/sight/scam.ts) for the phone line; a test checks they match.

export type Risk = 'high' | 'medium' | 'low';
export type ScamCheck = { risk: Risk; reasons: string[]; speech: string };

type Rule = { re: RegExp; weight: number; reason: string };

const RULES: Rule[] = [
  { re: /\b(otp|one[\s-]?time (pass)?code|verification code|token code)\b/i, weight: 3, reason: 'asks for a code' },
  { re: /\b(pin|password|cvv|card number|atm card)\b/i, weight: 3, reason: 'asks for your PIN, password or card' },
  { re: /\bbvn\b|\bnin\b/i, weight: 2, reason: 'mentions your BVN or NIN' },
  { re: /\b(blocked|suspended|deactivated|restricted|frozen)\b/i, weight: 2, reason: 'says your account is blocked' },
  { re: /\b(urgent(ly)?|immediately|within (24|48) ?hours|right now|today only)\b/i, weight: 1, reason: 'rushes you' },
  { re: /\b(you (have )?won|winner|lottery|promo|free gift|claim your|cash prize|jackpot)\b/i, weight: 2, reason: 'says you won something' },
  { re: /\b(bit\.ly|tinyurl|t\.co|cutt\.ly|rb\.gy|is\.gd|shorturl)\b/i, weight: 2, reason: 'has a hidden short link' },
  { re: /https?:\/\/\S+/i, weight: 1, reason: 'has a link' },
  { re: /\b(send|transfer|pay)\b[^.]{0,40}\b(fee|charge|deposit|processing)\b/i, weight: 2, reason: 'asks you to pay a fee first' },
  { re: /\b(customer care|bank officer|from your bank|cbn|efcc)\b/i, weight: 1, reason: 'claims to be a bank or official' },
  { re: /\b(wrong (transfer|transaction)|sent (it )?by mistake|reverse (the|my) (money|transfer))\b/i, weight: 2, reason: 'claims money was sent by mistake' },
  { re: /\b(update|verify|confirm|link) (your )?(account|details|bvn|sim)\b/i, weight: 2, reason: 'asks you to update or verify details' },
];

/** Real banks send these; they are only risky when they also ask for something. */
const ALERT_ONLY = /\b(credit|debit) alert\b|\bacct:|\bavail(able)? bal\b/i;

export function checkScam(text: string): ScamCheck {
  const t = String(text ?? '').slice(0, 4000);
  let score = 0;
  const reasons: string[] = [];
  for (const r of RULES) {
    if (r.re.test(t)) {
      score += r.weight;
      if (!reasons.includes(r.reason)) reasons.push(r.reason);
    }
  }
  // A plain bank alert that asks for nothing is fine.
  if (ALERT_ONLY.test(t) && score <= 2 && !/https?:\/\//i.test(t)) return { risk: 'low', reasons: [], speech: 'This looks like a normal bank alert.' };
  const risk: Risk = score >= 4 ? 'high' : score >= 2 ? 'medium' : 'low';
  const why = reasons.slice(0, 2).join(' and ');
  const speech =
    risk === 'high'
      ? `This looks like a scam: it ${why}. Real banks never ask for codes or PINs. I won't open anything in it.`
      : risk === 'medium'
        ? `Be careful with this one: it ${why}. Don't share codes or send money because of it.`
        : 'I see nothing worrying in this.';
  return { risk, reasons, speech };
}
