// When does Kin act alone and when does it ask first?
// Pure logic so it can be tested hard. The one rule that never bends:
// anything touching money, passwords, codes or private documents ALWAYS asks, whatever the settings say.

export type Category = 'email' | 'calendar' | 'social' | 'messages' | 'calls' | 'reminders' | 'phone';
export type Autonomy = 'ask' | 'do' | 'never';
export type Decision = 'do' | 'ask' | 'block';

export type ToolMeta = {
  category: Category | null; // null = harmless, Kin-only things like remembering or reading its own state
  /** Changes something outside Kin (sends, deletes, books, calls). Reading is not acting. */
  acts: boolean;
  /** This tool is sensitive by nature, e.g. paying or reading a bank app. */
  sensitive?: boolean;
};

export type Verdict = { decision: Decision; reason: 'harmless' | 'read' | 'autonomy' | 'sensitive' | 'off' | 'quiet' };

const SENSITIVE = [
  // money
  /\b(pay|payment|paid|transfer|send money|wire|bank|iban|swift|routing|account number|card number|cvv|cvc|credit card|debit card|loan|invoice|bitcoin|crypto|wallet|paypal|venmo|cash ?app|opay|palmpay|moniepoint|kuda|paystack|flutterwave|purchase|buy|checkout|subscribe|subscription|refund|airtime|naira)/i,
  /[₦$€£]\s?\d/,
  // secrets
  /\b(password|passcode|pass code|pin|otp|one[- ]time|verification code|2fa|two[- ]factor|security code|login code|recovery code|seed phrase|private key|secret|token)\b/i,
  // identity & private docs
  /\b(bvn|nin|ssn|social security|passport|driver'?s licen[cs]e|national id|id card|tax id|medical|diagnosis|home address)\b/i,
];

/** True if any string in the arguments looks like it touches money, secrets or identity. */
export function looksSensitive(args: unknown): boolean {
  const text = collect(args).join(' \n ');
  return SENSITIVE.some((r) => r.test(text));
}

function collect(v: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 6 || v == null) return out;
  if (typeof v === 'string') out.push(v);
  else if (typeof v === 'number') out.push(String(v));
  else if (Array.isArray(v)) v.forEach((x) => collect(x, out, depth + 1));
  else if (typeof v === 'object') Object.entries(v as Record<string, unknown>).forEach(([k, x]) => (out.push(k), collect(x, out, depth + 1)));
  return out;
}

export type PolicyInput = {
  meta: ToolMeta;
  args: unknown;
  autonomy: Record<Category, Autonomy>;
  /** Quiet hours: Kin can still read and remind, but asks before acting on your behalf. */
  quiet?: boolean;
};

export function decide({ meta, args, autonomy, quiet }: PolicyInput): Verdict {
  if (meta.category && autonomy[meta.category] === 'never') return { decision: 'block', reason: 'off' };
  // Sensitive beats everything, including "do it for me" and harmless tools.
  if (meta.sensitive || looksSensitive(args)) return { decision: 'ask', reason: 'sensitive' };
  if (!meta.category) return { decision: 'do', reason: 'harmless' };
  if (!meta.acts) return { decision: 'do', reason: 'read' };
  if (quiet) return { decision: 'ask', reason: 'quiet' };
  return autonomy[meta.category] === 'do' ? { decision: 'do', reason: 'autonomy' } : { decision: 'ask', reason: 'autonomy' };
}
