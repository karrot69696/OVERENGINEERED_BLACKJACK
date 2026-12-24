/** Signed cookies. There is no session table: the signature is what makes a cookie trustworthy. */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

export const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const keyFor = (secret: string) =>
  crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

/** `purpose` keeps a cookie made for one thing from being accepted for another. */
export async function seal(secret: string, purpose: string, value: object, maxAge: number): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify({ ...value, exp: Date.now() + maxAge * 1000 })));
  const mac = await crypto.subtle.sign('HMAC', await keyFor(secret), encoder.encode(`${purpose}.${body}`));
  return `${body}.${toBase64Url(new Uint8Array(mac))}`;
}

export async function unseal<T>(secret: string, purpose: string, token: string | undefined): Promise<T | null> {
  const [body, mac] = token?.split('.') ?? [];
  if (!body || !mac) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await keyFor(secret), fromBase64Url(mac), encoder.encode(`${purpose}.${body}`));
    if (!ok) return null;
    const value = JSON.parse(decoder.decode(fromBase64Url(body))) as T & { exp: number };
    return value.exp > Date.now() ? value : null;
  } catch {
    return null; // not base64 or not JSON: somebody typed it by hand
  }
}

export function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return undefined;
}

export function cookie(request: Request, name: string, value: string, maxAge: number): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
