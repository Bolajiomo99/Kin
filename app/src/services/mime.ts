// Gmail speaks raw RFC 2822 in base64url. Tiny helpers, kept pure for tests.

const b64chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += b64chars[(n >> 18) & 63] + b64chars[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += b64chars[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += b64chars[n & 63];
  }
  return out;
}

export function fromBase64Url(s: string): string {
  const clean = s.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const bytes: number[] = [];
  let buf = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = b64chars.indexOf(ch);
    if (v < 0) continue;
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buf >> bits) & 255);
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** Encode a header value so names and subjects with accents or emoji survive. */
const encodeHeader = (v: string) => (/^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${toBase64Url(v).replace(/-/g, '+').replace(/_/g, '/')}?=`);

export function buildEmail(m: { to: string; subject: string; body: string; cc?: string; inReplyTo?: string }): string {
  for (const v of [m.to, m.cc ?? '', m.subject]) if (/[\r\n]/.test(v)) throw new Error('Bad header');
  const lines = [
    `To: ${m.to}`,
    m.cc ? `Cc: ${m.cc}` : null,
    `Subject: ${encodeHeader(m.subject)}`,
    m.inReplyTo ? `In-Reply-To: ${m.inReplyTo}` : null,
    m.inReplyTo ? `References: ${m.inReplyTo}` : null,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    m.body,
  ].filter((l) => l !== null);
  return toBase64Url(lines.join('\r\n'));
}

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };

/** Best plain-text body from a Gmail payload; falls back to stripped HTML. */
export function plainBody(p: Part): string {
  const find = (x: Part, type: string): string | null => {
    if (x.mimeType === type && x.body?.data) return fromBase64Url(x.body.data);
    for (const c of x.parts ?? []) {
      const f = find(c, type);
      if (f) return f;
    }
    return null;
  };
  const text = find(p, 'text/plain');
  if (text) return text;
  const html = find(p, 'text/html');
  return html ? html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() : '';
}
