// Web Push with nothing but the platform's own cryptography: the signature that says who sends (VAPID,
// RFC 8292) and the envelope only the browser can open (RFC 8291, aes128gcm).

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface VapidKeys {
  /** The public key as the browser wants it: 65 bytes, base64url. */
  publicKey: string;
  /** The private key as a JWK. */
  privateKey: JsonWebKey;
}

const text = new TextEncoder();
export const toUrl = (bytes: Uint8Array): string => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromUrl = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

async function hkdf(secret: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, length: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** The message in the browser's envelope. `own` and `salt` are only given in tests. */
export async function seal(message: string, to: PushTarget, own?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array<ArrayBuffer>> {
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = own ?? ((await crypto.subtle.generateKey(curve, true, ['deriveBits'])) as CryptoKeyPair);
  const mine = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const theirs = fromUrl(to.p256dh);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, curve, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(shared, fromUrl(to.auth), join(text.encode('WebPush: info\0'), theirs, mine), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(ikm, salt, text.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const nonce = await hkdf(ikm, salt, text.encode('Content-Encoding: nonce\0'), 12);
  // 2 marks the last (and only) record.
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(text.encode(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, box);
}

export async function vapidHeader(endpoint: string, keys: VapidKeys, about: string, now: number): Promise<string> {
  const part = (v: unknown) => toUrl(text.encode(JSON.stringify(v)));
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: about })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(head)));
  return `vapid t=${head}.${toUrl(signature)}, k=${keys.publicKey}`;
}

export async function sendPush(to: PushTarget, message: string, keys: VapidKeys, about: string, now: number, go: typeof fetch): Promise<number> {
  const res = await go(to.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(to.endpoint, keys, about, now), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high' },
    body: await seal(message, to)
  });
  void res.body?.cancel();
  return res.status;
}
