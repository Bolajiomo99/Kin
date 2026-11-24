// Talking to Kin's server as this laptop: linking with the code from the phone, waiting for
// work, reporting how a job went, and sending clipboard, text, links and files to the phone.

export class KinLink {
  constructor(config, fetchImpl = globalThis.fetch) {
    this.config = config;
    this.f = fetchImpl;
  }

  async call(method, path, { body, raw, query, timeoutMs = 60_000 } = {}) {
    const url = `${this.config.server}${path}${query ? `?${new URLSearchParams(query)}` : ''}`;
    const headers = {};
    if (this.config.token) headers['x-kin-device'] = this.config.token;
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (raw !== undefined) headers['content-type'] = 'application/octet-stream';
    let res;
    try {
      res = await this.f(url, { method, headers, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined), signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      throw new Error(e?.name === 'TimeoutError' ? 'Kin took too long to answer' : "couldn't reach Kin (is this laptop online?)");
    }
    if (res.status === 204) return {};
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.say ?? data.error ?? `Kin answered ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /** Links this laptop with the 6-digit code shown on the phone. */
  hello(code, info) {
    return this.call('POST', '/laptop/hello', { body: { code: String(code).replace(/\D/g, ''), ...info } });
  }

  /** Waits up to 25 seconds for jobs and things sent from the phone. */
  inbox(wait = 25) {
    return this.call('GET', '/laptop/inbox', { query: { wait }, timeoutMs: (wait + 15) * 1000 });
  }

  report(id, state, result, data) {
    return this.call('POST', `/laptop/items/${encodeURIComponent(id)}/state`, { body: { state, result, data } });
  }

  send(kind, text) {
    return this.call('POST', '/laptop/send', { body: { kind, text } });
  }

  upload(bytes, name, type = 'application/octet-stream', job = null) {
    return this.call('POST', '/laptop/files', { raw: bytes, query: { name, type, ...(job ? { job } : {}) }, timeoutMs: 180_000 });
  }

  async download(id) {
    const res = await this.f(`${this.config.server}/laptop/files/${encodeURIComponent(id)}`, { headers: { 'x-kin-device': this.config.token }, signal: AbortSignal.timeout(180_000) });
    if (!res.ok) throw new Error(res.status === 410 ? 'that file has expired' : `couldn't get the file (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }

  update(info) {
    return this.call('PUT', '/laptop/me', { body: info });
  }

  unlink() {
    return this.call('DELETE', '/laptop/me');
  }
}

/**
 * Keeps asking for work and hands each item to `onItem`. Backs off when offline and stops
 * when the server says this laptop isn't linked any more.
 */
export async function pollForever(link, onItem, { stopped = () => false, onState = () => {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let delay = 2000;
  while (!stopped()) {
    try {
      const { items } = await link.inbox(25);
      onState('online');
      delay = 2000;
      for (const item of items ?? []) await onItem(item);
    } catch (e) {
      if (e.status === 401) {
        onState('unlinked');
        return;
      }
      onState('offline');
      await wait(delay);
      delay = Math.min(delay * 2, 60_000);
    }
  }
}
