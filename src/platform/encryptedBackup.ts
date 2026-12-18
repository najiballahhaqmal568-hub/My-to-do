// Format v1 fixes its KDF parameters so an imported file cannot increase the work factor.
const encoder = new TextEncoder();
function encode(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
function decode(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}
export async function seal(text: string, password: string) {
  if (password.length < 12) throw new Error('Short passphrase');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt), encoder.encode(text));
  return JSON.stringify({ encrypted: 'my-to-do-v1', salt: encode(salt), iv: encode(iv), data: encode(new Uint8Array(data)) });
}
export async function unseal(text: string, password: string) {
  const file = JSON.parse(text);
  if (file.encrypted !== 'my-to-do-v1' || !password) throw new Error('Invalid encrypted backup');
  const salt = decode(file.salt);
  const iv = decode(file.iv);
  if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid parameters');
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await key(password, salt), decode(file.data));
  return new TextDecoder().decode(data);
}
