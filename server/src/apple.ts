import { X509Certificate, verify } from 'node:crypto';

// Checks an App Store purchase. Apple signs every purchase with a certificate that leads back to
// its own root, so the server can trust it without a key or a call to Apple.

/** SHA-256 of "Apple Root CA - G3". */
export const APPLE_ROOT = '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';

// Apple marks the certificates it uses for App Store receipts; its other certificates don't count.
const LEAF_MARK = Buffer.from('060a2a864886f7636406' + '0b01', 'hex'); // 1.2.840.113635.100.6.11.1
const MIDDLE_MARK = Buffer.from('060a2a864886f7636406' + '0201', 'hex'); // 1.2.840.113635.100.6.2.1

export type AppleConfig = { bundleId: string; root: string };
export type ApplePurchase = { transactionId: string; productId: string; bundleId: string; environment: string; quantity: number; revoked: boolean };

const part = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

/** The purchase inside Apple's signed text, or null when anything about it is off. */
export function readApplePurchase(jws: string, { bundleId, root }: AppleConfig): ApplePurchase | null {
  try {
    const [head, body, sig, extra] = jws.split('.');
    if (!head || !body || !sig || extra !== undefined) return null;
    const { alg, x5c } = part(head) as { alg?: string; x5c?: string[] };
    if (alg !== 'ES256' || !Array.isArray(x5c) || x5c.length !== 3) return null;
    const [leaf, middle, top] = x5c.map((c) => new X509Certificate(Buffer.from(c, 'base64')));
    if (top.fingerprint256 !== root) return null;
    if (!middle.ca || !top.ca || !leaf.checkIssued(middle) || !middle.checkIssued(top)) return null;
    if (!leaf.verify(middle.publicKey) || !middle.verify(top.publicKey) || !top.verify(top.publicKey)) return null;
    if (!leaf.raw.includes(LEAF_MARK) || !middle.raw.includes(MIDDLE_MARK)) return null;
    if (!verify('sha256', Buffer.from(`${head}.${body}`), { key: leaf.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'))) return null;

    const t = part(body) as Record<string, unknown>;
    // The certificates have to be good on the day Apple signed, not today.
    const at = Number(t.signedDate);
    if (!at || [leaf, middle, top].some((c) => at < Date.parse(c.validFrom) || at > Date.parse(c.validTo))) return null;
    if (t.bundleId !== bundleId || typeof t.transactionId !== 'string' || typeof t.productId !== 'string') return null;
    return {
      transactionId: t.transactionId,
      productId: t.productId,
      bundleId,
      environment: String(t.environment ?? ''),
      quantity: Math.min(10, Math.max(1, Math.floor(Number(t.quantity ?? 1)) || 1)),
      revoked: !!t.revocationDate,
    };
  } catch {
    return null;
  }
}
